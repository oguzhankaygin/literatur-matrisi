const CACHE = 'literatur-matrisi-v1';
const FILES = [
  './', './index.html', './app.js', './stil.css', './sw.js', './.nojekyll', './manifest.webmanifest',
  './ikon.svg', './ikon-192.png', './ikon-512.png',
  './lib/openalex.js', './lib/crossref.js', './lib/bibtex.js', './lib/ris.js',
  './lib/kural.js', './lib/claude.js', './lib/disa.js', './lib/ornek.js', './lib/normal.js'
];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.filter(path => !path.endsWith('.png')));
    await Promise.all(FILES.filter(path => path.endsWith('.png')).map(path => cache.add(path).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('literatur-matrisi-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    let response;
    try {
      response = await fetch(request);
    } catch (error) {
      const cached = await cache.match(request, {ignoreSearch: true});
      if (cached) return cached;
      throw error;
    }
    if (response.ok && response.type === 'basic') await cache.put(request, response.clone()).catch(() => {});
    return response;
  })());
});
