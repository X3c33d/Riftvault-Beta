/* Cache only app assets. Never cache collection data or camera images. */
const CACHE = 'riftvault-beta-0.4.0-dev';
const ASSETS = ['./','./index.html','./app.js','./vision.js','./collection.js','./scanner.js','./csv-import.js','./deck-lab.js','./manifest.json','./icon.svg'];
self.addEventListener('install', event => event.waitUntil(
  caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('riftvault-beta-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});