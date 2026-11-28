/* SLVS FTTH Map – offline support. App files: network first (updates arrive), cache when offline.
   Map library: cache first. Map tiles: cache first, keeps the most recent 3000 tiles. */
const V = 'slvs-ftth-v35b';
const APP = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const LIBS = ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await c.addAll(APP);
    for (const u of LIBS) { try { await c.add(new Request(u, { mode: 'no-cors' })); } catch (err) {} }
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== V && k !== 'tiles') await caches.delete(k);
    await self.clients.claim();
  })());
});
async function trimTiles(c) {
  const keys = await c.keys();
  for (let i = 0; i < keys.length - 3000; i++) await c.delete(keys[i]);
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/tile\.openstreetmap\.org|arcgisonline\.com/.test(url.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open('tiles');
      const hit = await c.match(req);
      if (hit) return hit;
      try { const r = await fetch(req); if (r.ok || r.type === 'opaque') { c.put(req, r.clone()); trimTiles(c); } return r; }
      catch (err) { return hit || Response.error(); }
    })());
    return;
  }
  if (url.hostname === 'unpkg.com') {
    e.respondWith((async () => {
      const c = await caches.open(V);
      const hit = await c.match(req, { ignoreVary: true }) || await c.match(req.url);
      if (hit) return hit;
      const r = await fetch(req); c.put(req, r.clone()); return r;
    })());
    return;
  }
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(V);
      try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }
      catch (err) { return (await c.match(req, { ignoreSearch: true })) || (await c.match('index.html')); }
    })());
  }
});
