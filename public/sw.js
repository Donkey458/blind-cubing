/* Offline-Cache für die gehostete Version (https). Bei Änderungen an Dateien VERSION hochzählen.
   tools/check-site.js prüft, dass jede Datei hier existiert und jede Seite/JS-Datei hier steht. */
const VERSION = 'bc-v37';
const FILES = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/lang-en.js', 'js/i18n.js', 'js/cube.js', 'js/puzzles.js', 'js/solver.js', 'js/smartcube.js', 'js/app.js', 'js/sync.js', 'js/player3d.js', 'js/trainer.js', 'js/memo.js', 'js/charts.js', 'js/widgets.js', 'js/customw.js', 'js/timer.js',
  'js/alg-data.js', 'js/algs.js', 'js/scramble.js', 'js/scrdlg.js', 'js/op-data.js', 'js/m2-data.js', 'js/guide.js', 'js/saved.js', 'js/ocr.js', 'js/quiz.js', 'js/setups.js',
  'js/backup.js', 'js/profile.js',
  'vendor/three.min.js',
  'icons/icon-192.png', 'icons/icon-512.png',
  // vendor/ocr (ca. 8 MB) wird nicht vorab geladen, sondern beim ersten Foto über den fetch-Handler zwischengespeichert
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Netz zuerst (damit Änderungen sofort ankommen), sonst aus dem Cache. Nur erfolgreiche Antworten speichern.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if(e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;   // Konto-API nie cachen
  e.respondWith(
    // cache:'no-cache': immer beim Server nachfragen (304 ist billig), sonst liefert der HTTP-Cache alte Skripte zu neuer index.html
    fetch(e.request.mode === 'navigate' ? e.request : new Request(e.request, {cache:'no-cache'})).then(r => { if(r.ok){ const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request, {ignoreSearch:true}).then(r => r || caches.match('index.html')))
  );
});
