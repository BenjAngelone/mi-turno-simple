// Service worker de un negocio: guarda su app en caché para abrir rápido y sin conexión.
// El build completa VERSION y SHELL: cada publicación nueva invalida la caché sola.
const VERSION = '__VERSION__';
const SHELL = __SHELL__;
const FONTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(VERSION.split(':')[0] + ':') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Tipografías de Google: caché primero, se guardan la primera vez que cargan.
  if (FONTS.includes(url.origin)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy));
        return res;
      })),
    );
    return;
  }

  if (url.origin !== location.origin) return;

  // Navegación: red primero (para ver lo último publicado), caché si no hay conexión.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put('./', copy));
        return res;
      }).catch(() => caches.match('./')),
    );
    return;
  }

  // Archivos versionados (?v=...): caché primero.
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
