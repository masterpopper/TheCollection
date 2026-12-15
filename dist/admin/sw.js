'use strict';
// Do not cache accounts, catalog requests, user photos, or credentials.
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.mode !== 'navigate' || url.origin !== self.location.origin || url.pathname !== '/admin/') return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>The Collection Admin</title><body style="font:18px system-ui;background:#101411;color:#eef3ef;padding:2rem"><h1>You’re offline</h1><p>Connect to the internet, then reopen The Collection Admin to manage watches.</p></body></html>',
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8'}}
  )));
});
