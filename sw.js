const version='shift-board-public-v2';
const cacheName=`${version}:${self.registration.scope}`;
const fallback=new URL('./index.html',self.registration.scope).href;
const files=['./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('shift-board-')&&k.endsWith(`:${self.registration.scope}`)&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  if(req.mode==='navigate')event.respondWith(fetch(req).catch(()=>caches.open(cacheName).then(c=>c.match(fallback))));
  else if(files.some(path=>new URL(path,self.registration.scope).href===req.url))event.respondWith(caches.open(cacheName).then(c=>c.match(req)).then(cached=>cached||fetch(req)));
});
