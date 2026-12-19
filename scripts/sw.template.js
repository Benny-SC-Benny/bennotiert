// Service Worker: legt beim Installieren die ganze App in den Zwischenspeicher,
// danach läuft sie ohne Internet. Die Liste der Dateien und die Version setzt der Build ein.
const VERSION = '__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(r, { ignoreSearch: true, ignoreVary: true }).then(
      (treffer) =>
        treffer || (r.mode === 'navigate' ? caches.match('./index.html') : undefined) || fetch(r),
    ),
  );
});
