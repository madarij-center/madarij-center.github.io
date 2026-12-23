/* MADARIJ: приложение на телефоне. Страницу всегда берём свежую из сети
   (чтобы правки появлялись сразу), картинки и озвучку — из памяти телефона. */
const CACHE = 'alh-v8';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k!==CACHE) await caches.delete(k);
  await self.clients.claim(); })()); });
self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if(req.method!=='GET' || url.origin!==location.origin) return;          // Supabase и прочее — мимо
  const asset = /\.(webp|png|svg|mp3|woff2?)$/i.test(url.pathname);
  if(asset){
    e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(req); if(hit) return hit;
      const r = await fetch(req); if(r.ok) c.put(req, r.clone()); return r; }));
  } else if(/\/app\.(js|css)$/.test(url.pathname)){
    // код и стили сайта: свежие из сети, без сети — последняя сохранённая версия
    e.respondWith(fetch(req).then(r => { if(r.ok){ const cp=r.clone(); caches.open(CACHE).then(c=>c.put(url.pathname, cp)); } return r; })
      .catch(async () => (await caches.match(req)) || (await caches.match(url.pathname)) || Response.error()));
  } else {
    e.respondWith(fetch(req).then(r => { if(r.ok && (req.mode==='navigate')){ const cp=r.clone(); const root=new URL('./',location).pathname; caches.open(CACHE).then(c=>c.put((url.pathname===root||url.pathname===root+'index.html') ? './' : req, cp)); } return r; })
      .catch(async () => (await caches.match(req)) || (req.mode==='navigate' ? caches.match('./') : Response.error())));
  }
});
