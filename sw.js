// Dopo la prima apertura l'app funziona anche senza rete: in palestra spesso non prende.
// A ogni modifica dei file va cambiato il numero. «reload»: presi dalla rete, mai dalla memoria del browser, che può averli vecchi.
const VERSIONE = 'alzata-4';
const FILE = ['./', 'index.html', 'stile.css', 'manifest.webmanifest', 'icone/180.png', 'icone/512.png',
  'src/app.mjs', 'src/alzata.mjs', 'src/disco.mjs', 'src/disegna.mjs', 'src/trova.mjs',
  'vendor/mediapipe/vision_bundle.mjs', 'vendor/mediapipe/vision_wasm_internal.js', 'vendor/mediapipe/vision_wasm_internal.wasm',
  'vendor/mediapipe/pose_landmarker_full.task', 'vendor/mediapipe/pose_landmarker_lite.task'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSIONE).then((c) => c.addAll(FILE.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((nomi) => Promise.all(nomi.filter((n) => n.startsWith('alzata-') && n !== VERSIONE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r ?? fetch(e.request)));
});
