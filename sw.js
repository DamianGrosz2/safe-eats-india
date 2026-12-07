// Answers from cache at once, refreshes in the background: opens instantly on bad mobile data and offline.
const C = 'safe-eats-v3'; // raise on a release that changes the app and the city files together
const SHELL = ['./', 'app.css', 'app.js', 'logic.js', 'vendor/leaflet.js', 'vendor/leaflet.css', 'manifest.webmanifest', 'icon-180.png', 'data/index.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(async c => {
  await c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
  const idx = await (await c.match('data/index.json')).json();
  await Promise.allSettled(idx.cities.map(x => c.add(new Request(`data/${x.id}.json`, { cache: 'reload' })))); // every city offline
  self.skipWaiting();
})));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('safe-eats-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; // map tiles go straight to the network
  e.respondWith(caches.open(C).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
