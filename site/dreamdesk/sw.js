// Guarda la app en caché para que abra rápido y funcione aunque la web tarde.
// La versión cambia en cada publicación (la pone el despliegue de GitHub).
const VERSION = 'dreamdesk-__BUILD__';
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(VERSION).then(c => c.addAll([
    './', './index.html', './manifest.webmanifest', './lib/three.module.js', './lib/peerjs.min.js',
    './lib/addons/RoundedBoxGeometry.js', './lib/addons/BufferGeometryUtils.js',
    './js/main.js', './js/lobby.js', './js/desk.js', './js/decor.js', './js/panels.js', './js/settings.js', './js/net.js', './js/music.js',
    './icons/icon-192.png', './icons/icon-512.png',
  ])));
});
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
// primero la red (para recibir mejoras), si no hay, la caché
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request)));
});
