'use strict';
const $ = id => document.getElementById(id);
const $el = (tag, cls, content) => {const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined)el.textContent=content;return el;};
const creditLinks=[
 ['Jonathan Borba on Pexels','https://www.pexels.com/photo/close-up-photo-of-a-wristwatch-14525782/'],
 ['Vishnu Panday on Pexels','https://www.pexels.com/photo/person-in-black-suit-wearing-leather-strap-wristwatch-12123470/'],
 ['Tony Litvyak on Pexels','https://www.pexels.com/photo/silver-and-black-wristwatch-12915491/'],
 ['Andrey Matveev on Pexels','https://www.pexels.com/photo/silver-and-black-analog-watch-5867254/'],
 ['Saqi Jugno on Pexels','https://www.pexels.com/photo/silver-analog-wristwatch-on-the-table-12280793/'],
 ['Arjunn. la on Pexels','https://www.pexels.com/photo/elegant-silver-wristwatch-with-black-dial-close-up-29138342/']
];
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
let items=[], editId=null, photoData='', photoWork=0, token='', state='empty', saving=false;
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
function fromRow(w){return {...w,price:Number(w.price),image:config.url+'/storage/v1/object/public/'+bucket+'/'+w.image_path};}
async function loadWatches(session=''){
 const rows=await api('/rest/v1/watches?select='+fields+'&order=created_at.desc',{},session);
 return rows.map(fromRow);
}
async function uploadPhoto(id,src){
 const photo=await (await fetch(src)).blob();
 const path=id+'/'+crypto.randomUUID()+'.jpg';
 await api('/storage/v1/object/'+bucket+'/'+path,{method:'POST',body:photo,headers:{'Content-Type':'image/jpeg'}},token);
 return path;
}
async function cleanupPhoto(path){
 if(path)try{await api('/storage/v1/object/'+bucket+'/'+path,{method:'DELETE'},token);}catch{}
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
function detail(w){
 const photo=picture(w);photo.loading='eager';
 const data=$el('div');
 const title=$el('h2','',w.name);title.id='detailTitle';data.append(title,$el('p','price',fmt(w.price)));
 if(w.description)data.append($el('p','',w.description));
 const contact=$el('div','seller-actions');contact.append(watchText(w));data.append(contact);
 const layout=$el('div','detail');layout.append(photo,data);$('detailBody').replaceChildren(layout);$('details').showModal();
}
function credits(){
 const layout=$el('div','creditbody'),title=$el('h2','','Photo credits');title.id='detailTitle';
 const list=$el('ul');creditLinks.forEach(([name,url])=>{const li=$el('li'),a=$el('a','',name);a.href=url;a.target='_blank';a.rel='noopener';li.append(a);list.append(li);});
 layout.append(title,$el('p','','Photos illustrate the mockup and do not represent inventory.'),list);$('detailBody').replaceChildren(layout);$('details').showModal();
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
  await cleanupPhoto(target.image_path);
 }catch(err){if(!expired(err))$('status').textContent='Couldn’t remove the watch. Refresh and try again.';}
 finally{saving=false;}
});
function error(message){$('error').textContent=message;$('error').hidden=!message;}
function setPhoto(src){photoData=src;$('thumb').hidden=!src;$('photoPrompt').textContent=src?'Photo added.':'One clear photo is enough.';if(src)$('thumb').src=src;else $('thumb').removeAttribute('src');}
function reset(){photoWork++;editId=null;$('publish').disabled=false;$('listingForm').reset();setPhoto('');error('');$('formTitle').textContent='Add a watch';$('publish').textContent='Publish watch';$('cancel').hidden=true;}
function editWatch(w){reset();editId=w.id;$('formTitle').textContent='Edit watch';$('name').value=w.name;$('price').value=w.price;$('description').value=w.description;setPhoto(w.image);$('publish').textContent='Save changes';$('cancel').hidden=false;selectPanel('editor');$('formTitle').focus();}
function selectPanel(panel,goTop=true){
 const edit=panel==='editor';$('manage').dataset.panel=panel;
 $('addTab').setAttribute('aria-pressed',String(edit));$('listTab').setAttribute('aria-pressed',String(!edit));
 if(goTop&&matchMedia('(max-width: 760px)').matches)scrollTo(0,0);
}
$('addTab')?.addEventListener('click',()=>{reset();selectPanel('editor');$('formTitle').focus();});
$('listTab')?.addEventListener('click',()=>{selectPanel('inventory');$('inventoryTitle').focus();});
$('choosePhoto')?.addEventListener('click',()=>$('photo').click());
$('takePhoto')?.addEventListener('click',()=>$('camera').click());
async function receivePhoto(event){
 const input=event.currentTarget,file=input.files[0];input.value='';if(!file)return;
 const token=++photoWork;
 error('');
 if(file.size>20*1024*1024){$('publish').disabled=false;error('Choose a photo smaller than 20 MB.');return;}
 $('publish').disabled=true;
 const url=URL.createObjectURL(file);
 try {
  const img=new Image();img.src=url;await img.decode();
  const ratio=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#f6f5ef';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  if(token===photoWork)setPhoto(canvas.toDataURL('image/jpeg',.82));
 }catch{if(token===photoWork)error('Couldn’t open that photo. Try a JPG, PNG or WebP.');}
 finally{URL.revokeObjectURL(url);if(token===photoWork)$('publish').disabled=false;}
}
$('photo')?.addEventListener('change',receivePhoto);
$('camera')?.addEventListener('change',receivePhoto);
$('listingForm')?.addEventListener('submit',async ev=>{
 ev.preventDefault();if(saving)return;error('');
 const name=$('name').value.trim(),price=Number($('price').value),description=$('description').value.trim();
 if(!photoData){error('Choose a photo before publishing.');$('choosePhoto').focus();return;}
 if(!name||!Number.isFinite(price)||price<=0){error('Enter a watch name and a price greater than zero.');return;}
 const old=items.find(w=>w.id===editId),id=old?.id||crypto.randomUUID();
 const newPhoto=photoData.startsWith('data:image/jpeg');
 let uploaded='';
 saving=true;$('publish').disabled=true;
 try{
  if(newPhoto)uploaded=await uploadPhoto(id,photoData);
  const entry={id,name,price,description,image_path:uploaded||old?.image_path};
  const result=await api('/rest/v1/watches'+(old?'?id=eq.'+encodeURIComponent(id):''),{method:old?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(entry)},token);
  if(!result?.length)throw httpErr(403,'Listing was not saved.');
  const row=fromRow(result[0]);
  items=old?items.map(w=>w.id===id?row:w):[row,...items];
  list();reset();
  $('status').textContent=old?'Changes saved.':'Watch published.';
  selectPanel('inventory');$('inventoryTitle').focus();
  if(uploaded&&old)await cleanupPhoto(old.image_path);
 }catch(err){if(!expired(err))error('Couldn’t confirm the save. Check Listed watches before retrying.');}
 finally{saving=false;$('publish').disabled=false;}
});
$('cancel')?.addEventListener('click',reset);
$('sort')?.addEventListener('change',catalog);
$('credits')?.addEventListener('click',credits);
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
  if(new URLSearchParams(location.search).get('view')==='admin'||location.hash==='#admin'){location.replace('/admin/');return;}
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
