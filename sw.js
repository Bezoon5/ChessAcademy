/* Chess Academy service worker.
   Network first: when online you always get the newest files from GitHub Pages,
   and a copy is kept so the app still opens offline. You don't need to edit this file to release an update. */
const CACHE = 'chess-academy';
const CORE = ['./', 'index.html', 'css/app.css', 'js/chess.js', 'js/pieces.js', 'js/lessons.js', 'js/courses.js', 'js/board.js', 'js/net.js', 'js/peerjs.min.js', 'js/app.js', 'js/history.js', 'js/puzzles-data.js', 'js/puzzles.js', 'js/analysis.js', 'js/engine.js', 'img/hero.jpg', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'version.json'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => fetch(u, { cache: 'reload' }).then(r => r.ok && c.put(u, r)).catch(() => {})))));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000));
      const res = await Promise.race([fetch(req, { cache: 'no-cache' }), timeout]);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') { const page = await cache.match('index.html'); if (page) return page; }
      throw err;
    }
  })());
});
