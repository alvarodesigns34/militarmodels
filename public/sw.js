// __VERSION__ y __FILES__ los rellena build.mjs: cada despliegue con cambios crea una caché nueva.
const PREFIX = 'cazas-',
  CACHE = PREFIX + '__VERSION__',
  FILES = __FILES__;

self.addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches
      .keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Página: primero la red (para recibir versiones nuevas) y, si falla o tarda más de 4 s, la copia guardada. */
async function page(req) {
  const saved = await caches.match('./', { cacheName: CACHE });
  const net = fetch(req).then(r => (r.ok || !saved ? r : saved));
  if (!saved) return net;
  return Promise.race([net.catch(() => saved), new Promise(r => setTimeout(r, 4000, saved))]).then(r => r.clone());
}

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(e.request.mode === 'navigate' ? page(e.request) : caches.match(e.request).then(r => r || fetch(e.request)));
});
