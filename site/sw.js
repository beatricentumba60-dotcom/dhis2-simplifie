// Fonctionnement hors ligne : seuls les fichiers de l'application sont mis en cache, jamais les réponses de DHIS2.
const V = 'dhis2-simplifie-1.3.0';
const F = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/app.js', 'js/donnees.js', 'js/moteur.js', 'js/tableur.js', 'js/indicateurs.js', 'polices/archivo.woff2', 'icons/icone-180.png', 'icons/icone-192.png', 'icons/icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('dhis2-simplifie-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (/\.enc$|publication\.json$/.test(new URL(e.request.url).pathname)) return; // données chiffrées : jamais dans ce cache
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(k => k.put(e.request, c))); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
