// Guarda una còpia de l'app i de les sessions xifrades perquè, un cop oberta, funcioni sense internet.
// Només s'activa a la versió web (http/https). Els fitxers d/<nom llarg>.bin no canvien mai (si canvia
// el contingut, canvia el nom): primer la còpia guardada. La resta: primer la xarxa, per agafar les
// actualitzacions, i la còpia si no hi ha connexió.
const CACHE = 'tertulia-v1';

// En instal·lar-se, guarda tota l'app (la llista la fa eines/publica.mjs), no només el que es demani
// després: si no, en recarregar sense internet no hi hauria ni la pàgina.
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    try {
      const llista = await (await fetch('app-fitxers.json', { cache: 'no-cache' })).json();
      await (await caches.open(CACHE)).addAll(llista);
    } catch (err) { /* sense llista o sense xarxa: es guardarà a mesura que es faci servir */ }
  })());
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const fix = /\/d\/[0-9a-f]{24,}\.bin$/.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (fix) {
      const desat = await cache.match(req);
      if (desat) return desat;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    }
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const desat = await cache.match(req, { ignoreSearch: true });
      if (desat) return desat;
      throw err;
    }
  })());
});
