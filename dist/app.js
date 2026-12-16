'use strict';
const $ = id => document.getElementById(id);
const $el = (tag, cls, content) => {const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined)el.textContent=content;return el;};
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
let items=[], editId=null, draftPhotos=[], photoWork=0, processing=false, token='', state='empty', saving=false;
const config=window.COLLECTION_CONFIG||{};
const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(config.url||'')&&(config.publishableKey||'').startsWith('sb_publishable_');
const admin=document.body.dataset.page==='admin';
let authClient=null,storageKey='';
const fields='id,name,price,description,image_path,created_at';
const bucket='watch-photos';
const httpErr=(status,message)=>Object.assign(new Error(message),{status});
async function api(path,options={},session=''){
 if(session&&session===token&&authClient){
  const current=await authClient.auth.getSession();
  if(current.error||!current.data.session)throw httpErr(401,'Session ended.');
  session=current.data.session.access_token;
 }
 const headers=new Headers(options.headers);
 headers.set('apikey',config.publishableKey);
 if(session)headers.set('Authorization','Bearer '+session);
 if(typeof options.body==='string')headers.set('Content-Type','application/json');
 const response=await fetch(config.url+path,{...options,headers,cache:'no-store'});
 if(!response.ok)throw httpErr(response.status,'Could not complete that request.');
 return response.status===204?null:response.json();
}
// A gallery is a group of up to eight JPEGs in the existing watch folder.
 // The thumbnail filename carries the group ID and count. Legacy paths still
 // resolve as exactly one photo. The stored image_path always names a real JPEG.
 const maxPhotos=8;
 const photoUrl=path=>config.url+'/storage/v1/object/public/'+bucket+'/'+path;
 function galleryPaths(cover){
  const m=/^([0-9a-f-]{36}\/[0-9a-f-]{23}-)c041ec710([2-8])01\.jpg$/.exec(cover);
  return m?Array.from({length:Number(m[2])},(_,i)=>m[1]+'c041ec710'+m[2]+'0'+(i+1)+'.jpg'):[cover];
 }
 function newGalleryPaths(id,count){
  if(count===1)return [id+'/'+crypto.randomUUID()+'.jpg'];
  const thumbnail=id+'/'+crypto.randomUUID().slice(0,24)+'c041ec710'+count+'01.jpg';
  return galleryPaths(thumbnail);
 }
 function fromRow(w){return {...w,price:Number(w.price),paths:galleryPaths(w.image_path),image:photoUrl(w.image_path)};}
async function loadWatches(session=''){
 const rows=await api('/rest/v1/watches?select='+fields+'&order=created_at.desc',{},session);
 return rows.map(fromRow);
}
async function uploadPhoto(path,draft){
 let photo=draft.blob;
 if(!photo){
  const response=await fetch(draft.src);
  if(!response.ok)throw new Error('Could not read a saved photo.');
  photo=await response.blob();
 }
 await api('/storage/v1/object/'+bucket+'/'+path,{method:'POST',body:photo,headers:{'Content-Type':'image/jpeg'}},token);
}
async function cleanupPhotos(paths){
 const results=await Promise.allSettled(paths.map(path=>api('/storage/v1/object/'+bucket+'/'+path,{method:'DELETE'},token)));
 return results.every(result=>result.status==='fulfilled'||result.reason?.status===404);
}
const fmt=n=>n===null?'Not for sale':money.format(n);
function picture(w){const im=$el('img');im.src=w.image;im.alt=w.name;if(w.position)im.style.objectPosition=w.position;if(w.contain)im.classList.add('cover-watch');im.loading='lazy';return im;}
const sellerPhone='+14134780150';
function showSeller(w){
 const dialog=$('sellerDialog');
 $('sellerAbout').textContent=w?'Ask about '+w.name+'.':'Ask about a watch or arrange a purchase.';
 $('sellerStatus').textContent='';
 const separator=/iPad|iPhone|iPod/.test(navigator.userAgent)?'&':'?';
 $('sellerSms').href='sms:'+sellerPhone+(w?separator+'body='+encodeURIComponent('Hi, I’m interested in the '+w.name+' watch. Is it available?'):'');
 dialog.showModal();
}
function watchText(w){
 const button=$el('button','primary watch-contact','Text about this watch');
 button.type='button';
 button.setAttribute('aria-label','Contact the seller about '+w.name);
 button.setAttribute('aria-haspopup','dialog');
 button.addEventListener('click',()=>showSeller(w));
 return button;
}
$('contactNav')?.addEventListener('click',()=>showSeller());
$('contactSection')?.addEventListener('click',()=>showSeller());
$('copySeller')?.addEventListener('click',async()=>{
 try{await navigator.clipboard.writeText(sellerPhone);$('sellerStatus').textContent='Number copied.';}
 catch{$('sellerStatus').textContent='Select and copy the number above.';}
});
function catalog(){
 if(!$('catalog'))return;
 $('sortControl').hidden=items.length<2;
 const ordered=items.slice(), sort=$('sort').value;
 if(sort!=='featured')ordered.sort((a,b)=>a.price===null?(b.price===null?0:1):b.price===null?-1:(a.price-b.price)*(sort==='low'?1:-1));
 const nodes=ordered.map(w=>{
  const outer=$el('article','card'),btn=$el('button');btn.type='button';
  const media=$el('div','mat');media.append(picture(w));
  const copy=$el('div','cardcopy'),meta=$el('div','productmeta');
  meta.append($el('h3','',w.name),$el('span','price',fmt(w.price)));
  copy.append(meta,$el('p','kind',w.kind||'Watch listing'));
  btn.append(media,copy);btn.addEventListener('click',()=>detail(w));outer.append(btn,watchText(w));return outer;
 });
 $('catalog').replaceChildren(...(nodes.length?nodes:[$el('p','emptycatalog',(state==='loading'?'Loading watches…':state==='error'?'The collection is temporarily unavailable.':'No watches are listed yet.'))]));
}
function galleryView(w){
 const paths=w.paths;
 const view=$el('div','viewer'),photo=picture(w);
 photo.loading='eager';
 const frame=$el('div','viewer-frame');frame.append(photo);view.append(frame);
 if(paths.length<2)return view;
 let index=0,start=null;
 const count=$el('span','viewer-count');count.setAttribute('aria-live','polite');
 const step=(delta,label,icon)=>{
  const b=$el('button','outline',icon);b.type='button';b.setAttribute('aria-label',label);
  b.addEventListener('click',()=>select(index+delta));return b;
 };
 const strip=$el('div','viewer-strip');
 const buttons=paths.map((path,i)=>{
  const b=$el('button','viewer-thumb');b.type='button';b.setAttribute('aria-label','Show photo '+(i+1));
  const im=$el('img');im.alt='';im.src=photoUrl(path);b.append(im);
  b.addEventListener('click',()=>select(i));strip.append(b);return b;
 });
 function select(i){
  index=(i+paths.length)%paths.length;
  photo.src=photoUrl(paths[index]);photo.alt=w.name+', photo '+(index+1)+' of '+paths.length;
  count.textContent=(index+1)+' / '+paths.length;
  buttons.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===index)));
 }
 const controls=$el('div','viewer-controls');
 controls.append(step(-1,'Previous photo','‹'),count,step(1,'Next photo','›'));view.append(controls,strip);
 view.addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();select(index+(event.key==='ArrowRight'?1:-1));}
 });
 frame.addEventListener('touchstart',event=>{start=event.touches[0]?.clientX??null;},{passive:true});
 frame.addEventListener('touchend',event=>{
  const delta=(event.changedTouches[0]?.clientX??start)-start;
  if(start!==null&&Math.abs(delta)>45)select(index+(delta>0?-1:1));start=null;
 },{passive:true});
 select(0);return view;
}
function detail(w){
 const data=$el('div');
 const title=$el('h2','',w.name);title.id='detailTitle';data.append(title,$el('p','price',fmt(w.price)));
 if(w.description)data.append($el('p','',w.description));
 const contact=$el('div','seller-actions');contact.append(watchText(w));data.append(contact);
 const layout=$el('div','detail');layout.append(galleryView(w),data);$('detailBody').replaceChildren(layout);$('details').showModal();
}
function list(){
 $('count').textContent=items.length+' '+(items.length===1?'watch':'watches');$('empty').hidden=!!items.length;
 $('list').replaceChildren(...items.map(w=>{
  const row=$el('div','listrow'),label=$el('div'),edit=$el('button','outline','Edit');edit.type='button';edit.setAttribute('aria-label','Edit '+w.name);
  label.append($el('strong','',w.name),$el('small','',fmt(w.price)));
  const controls=$el('div','row-actions'), remove=$el('button','remove-btn','Remove');remove.type='button';remove.setAttribute('aria-label','Remove '+w.name);remove.addEventListener('click',()=>askRemove(w));controls.append(edit,remove);
  edit.addEventListener('click',()=>editWatch(w));row.append(picture(w),label,controls);return row;
 }));
}
let removal=null;
function askRemove(w){removal=w;$('removeCopy').textContent='“'+w.name+'” will disappear from the collection.';const d=$('removeDialog');d.returnValue='cancel';d.showModal();}
$('removeDialog')?.addEventListener('close',async()=>{
 const target=removal;removal=null;
 if(!target||$('removeDialog').returnValue!=='remove'||saving)return;
 saving=true;
 try {
  const rows=await api('/rest/v1/watches?id=eq.'+encodeURIComponent(target.id),{method:'DELETE',headers:{Prefer:'return=representation'}},token);
  if(!rows?.length)throw httpErr(403,'Listing was not removed.');
  items=items.filter(w=>w.id!==target.id);if(editId===target.id)reset();
  list();$('status').textContent='Removed “'+target.name+'” from the collection.';
  if(!await cleanupPhotos(galleryPaths(rows[0].image_path)))$('status').textContent+=' Some stored photos could not be cleaned up.';
 }catch(err){if(!expired(err))$('status').textContent='Couldn’t remove the watch. Refresh and try again.';}
 finally{saving=false;}
});
function error(message){$('error').textContent=message;$('error').hidden=!message;}
function renderDraft(){
 const locked=saving||processing;
 $('publish').disabled=locked;
 $('choosePhoto').disabled=$('takePhoto').disabled=locked||draftPhotos.length>=maxPhotos;
 $('photoPrompt').textContent=processing?'Preparing photos…':draftPhotos.length+' / '+maxPhotos+' photos. First photo is the thumbnail.';
 $('photoGrid').replaceChildren(...draftPhotos.map((draft,index)=>{
  const tile=$el('div','draft-tile'),img=$el('img');img.src=draft.src;img.alt='Photo '+(index+1);
  const thumb=$el('button','outline',index===0?'Thumbnail':'Make thumbnail');thumb.type='button';thumb.disabled=locked||index===0;
  thumb.setAttribute('aria-label',index===0?'Photo 1 is the thumbnail':'Use photo '+(index+1)+' as thumbnail');
  thumb.addEventListener('click',()=>{draftPhotos.unshift(...draftPhotos.splice(index,1));renderDraft();});
  const remove=$el('button','outline draft-remove','×');remove.type='button';remove.disabled=locked;
  remove.setAttribute('aria-label','Remove photo '+(index+1));
  remove.addEventListener('click',()=>{discardDraft(draftPhotos.splice(index,1));renderDraft();});
  tile.append(img,thumb,remove);return tile;
 }));
}
function discardDraft(drafts){for(const draft of drafts)if(draft.blob)URL.revokeObjectURL(draft.src);}
function reset(){photoWork++;processing=false;editId=null;$('listingForm').reset();discardDraft(draftPhotos);draftPhotos=[];renderDraft();error('');$('formTitle').textContent='Add a watch';$('publish').textContent='Publish watch';$('cancel').hidden=true;}
function editWatch(w){if(saving)return;reset();editId=w.id;$('formTitle').textContent='Edit watch';$('name').value=w.name;$('price').value=w.price;$('description').value=w.description;draftPhotos=w.paths.map(path=>({path,src:photoUrl(path)}));renderDraft();$('publish').textContent='Save changes';$('cancel').hidden=false;selectPanel('editor');$('formTitle').focus();}
function selectPanel(panel,goTop=true){
 const edit=panel==='editor';$('manage').dataset.panel=panel;
 $('addTab').setAttribute('aria-pressed',String(edit));$('listTab').setAttribute('aria-pressed',String(!edit));
 if(goTop&&matchMedia('(max-width: 760px)').matches)scrollTo(0,0);
}
$('addTab')?.addEventListener('click',()=>{if(saving)return;reset();selectPanel('editor');$('formTitle').focus();});
$('listTab')?.addEventListener('click',()=>{selectPanel('inventory');$('inventoryTitle').focus();});
$('choosePhoto')?.addEventListener('click',()=>$('photo').click());
$('takePhoto')?.addEventListener('click',()=>$('camera').click());
async function preparePhoto(file){
 const url=URL.createObjectURL(file);
 try {
  const img=new Image();img.src=url;await img.decode();
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  for(const [side,quality] of [[1200,.84],[1200,.72],[1000,.73],[820,.68],[640,.60]]){
   const ratio=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight));
   canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));
   canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
   ctx.fillStyle='#f6f5ef';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob&&blob.size<=350*1024)return {blob,src:URL.createObjectURL(blob)};
  }
  throw new Error('Could not compress photo.');
 }finally{URL.revokeObjectURL(url);}
}
async function receivePhoto(event){
 const input=event.currentTarget,files=Array.from(input.files);input.value='';
 if(!files.length||processing||saving)return;
 const job=++photoWork,available=maxPhotos-draftPhotos.length;
 let failed=0;
 processing=true;error('');renderDraft();
 try{
  for(const file of files.slice(0,available)){
   try{
    const draft=await preparePhoto(file);
    if(job!==photoWork){discardDraft([draft]);return;}
    draftPhotos.push(draft);
   }catch{failed++;}
  }
 }finally{
  if(job===photoWork){
   processing=false;renderDraft();
   if(failed||files.length>available)error([failed?'Some photos couldn’t be opened or compressed. Try JPG, PNG or WebP.':'',files.length>available?'Only the first '+available+' selected photos could fit (8 per watch).':''].filter(Boolean).join(' '));
  }
 }
}
$('photo')?.addEventListener('change',receivePhoto);
$('camera')?.addEventListener('change',receivePhoto);
$('listingForm')?.addEventListener('submit',async ev=>{
 ev.preventDefault();if(saving||processing)return;error('');
 const name=$('name').value.trim(),price=Number($('price').value),description=$('description').value.trim();
 if(!draftPhotos.length){error('Choose at least one photo before publishing.');$('choosePhoto').focus();return;}
 if(!name||!Number.isFinite(price)||price<=0){error('Enter a watch name and a price greater than zero.');return;}
 const old=items.find(w=>w.id===editId),id=old?.id||crypto.randomUUID();
 const changed=!old||draftPhotos.length!==old.paths.length||draftPhotos.some((d,i)=>d.path!==old.paths[i]);
 const paths=changed?newGalleryPaths(id,draftPhotos.length):old.paths;
 const attempted=[];let writingRow=false,committed=false;
 saving=true;renderDraft();
 try{
  if(changed)for(let index=0;index<paths.length;index++){
   attempted.push(paths[index]);await uploadPhoto(paths[index],draftPhotos[index]);
  }
  const entry={id,name,price,description,image_path:paths[0]};
  const filter=old?'?id=eq.'+encodeURIComponent(id)+'&image_path=eq.'+encodeURIComponent(old.image_path):'';
  writingRow=true;
  const result=await api('/rest/v1/watches'+filter,{method:old?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(entry)},token);
  if(!result?.length)throw httpErr(409,'Listing changed elsewhere; reload first.');
  committed=true;
  const row=fromRow(result[0]);
  items=old?items.map(w=>w.id===id?row:w):[row,...items];
  list();reset();
  $('status').textContent=old?'Changes saved.':'Watch published.';
  selectPanel('inventory');$('inventoryTitle').focus();
  if(changed&&old&&!await cleanupPhotos(old.paths))$('status').textContent+=' Some old photos could not be cleaned up.';
 }catch(err){
  // An interrupted row write can have committed. Never remove its photos unless
  // the write was rejected definitively or the row write was never attempted.
  if(attempted.length&&!committed&&(!writingRow||(err.status>=400&&err.status<500)))await cleanupPhotos(attempted);
  if(!expired(err))error(err.status===409?'The listing changed. Reload before editing again.':'Couldn’t confirm the save. Check Listed watches before retrying.');
 }finally{saving=false;renderDraft();}
});
$('cancel')?.addEventListener('click',()=>{if(!saving)reset();});
$('sort')?.addEventListener('change',catalog);
function updateGate(){
 $('adminGate').hidden=!!token;
 $('adminContent').hidden=!token;
}
function expired(err){
 if(err.status!==401)return false;
 token='';items=[];updateGate();$('loginError').textContent='Your session expired. Sign in again.';return true;
}
async function openSellerSession(session){
 const allowed=await api('/rest/v1/rpc/is_collection_seller',{method:'POST',body:'{}'},session.access_token);
 if(allowed!==true)throw httpErr(403,'Seller access not enabled.');
 items=await loadWatches(session.access_token);token=session.access_token;
 $('signIn').reset();selectPanel('editor',false);list();updateGate();
}
function clearStoredSession(){try{localStorage.removeItem(storageKey);}catch{}}
async function signOutLocal(){
 try{await authClient.auth.signOut({scope:'local'});}
 catch{}
 finally{clearStoredSession();}
}
async function init(){
 if(!admin){
  const params=new URLSearchParams(location.search);
  if(params.get('view')==='admin'||location.hash==='#admin'){location.replace('/admin/');return;}
  if(params.get('preview')==='admin'&&$('adminPreview')){
   $('adminPreview').hidden=false;
   document.querySelectorAll('a[href="/"], a[href="/#collection"]').forEach(a=>{
    a.setAttribute('href','/?preview=admin'+(a.hash||''));
   });
  }
  if(configured){state='loading';catalog();try{items=await loadWatches();state='empty';}catch{state='error';}}
  catalog();return;
 }
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/admin/sw.js',{scope:'/admin/'}).catch(()=>{});
 if(!configured)return;
 if(!window.supabase){$('gateMessage').textContent='Sign-in couldn’t load. Reload to try again.';return;}
 storageKey='collection-seller-v1:'+new URL(config.url).hostname;
 authClient=window.supabase.createClient(config.url,config.publishableKey,{auth:{storageKey,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 const form=$('signIn');
 const message=$('gateMessage');
 const report=$('loginError');
 message.textContent='Checking this device for a seller session…';
 authClient.auth.onAuthStateChange((event,session)=>{
  if(event==='TOKEN_REFRESHED'&&token&&session)token=session.access_token;
  if(event==='SIGNED_OUT'&&token){token='';items=[];updateGate();report.textContent='Sign in again to manage watches.';}
 });
 try {
  const restored=await authClient.auth.getSession();
  if(restored.data.session)await openSellerSession(restored.data.session);
 }catch(err){
  if(err.status===401||err.status===403)await signOutLocal();
  report.textContent=err.status===403?'This account doesn’t have seller access.':'Couldn’t restore your session. Sign in again.';
 }
 message.textContent='Sign in with your seller username.';
 form.hidden=false;
 renderDraft();
 form.addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;report.textContent='';
  const email=window.collectionIdentity.toSellerLogin($('sellerUsername').value),password=$('sellerPassword').value;
  if(!email){report.textContent='Enter a username using letters, numbers, underscores or hyphens.';button.disabled=false;$('sellerUsername').focus();return;}
  try {
   const result=await authClient.auth.signInWithPassword({email,password});
   if(result.error||!result.data.session)throw result.error??new Error('Missing session.');
   await openSellerSession(result.data.session);
  }catch(err){
   if(err.status===403)await signOutLocal();
   report.textContent=err.status===403?'This account doesn’t have seller access.':'Couldn’t sign in. Check your username and password and try again.';
  }finally{button.disabled=false;}
 });
 $('signOut').addEventListener('click',async()=>{
  if(saving)return;
  const button=$('signOut');button.disabled=true;
  token='';items=[];list();reset();updateGate();
  form.hidden=true;message.textContent='Signing out…';
  await signOutLocal();
  button.disabled=false;form.hidden=false;message.textContent='Sign in with your seller username.';
  $('sellerUsername').focus();
 });
}
init();
