// Service worker: conserva una copia dell'app sul dispositivo, così si apre anche senza rete.
// I dati veri non passano di qui: arrivano da GitHub e restano nella memoria del browser (IndexedDB).
// Quando si cambia l'app, aumentare VERSIONE (lo controlla strumenti/controlla.mjs).
// Attenzione: sullo stesso indirizzo (lcponci.github.io) c'è anche UniOne: qui si toccano solo le copie «spiccioli-».

const VERSIONE = 'spiccioli-0.1.2';
const FILE_APP = [
  'css/app.css',
  'icone/icona-180.png',
  'icone/icona-192.png',
  'icone/icona-32.png',
  'icone/icona-512.png',
  'icone/icona-maskable-512.png',
  'icone/nuova-180.png',
  'icone/nuova-192.png',
  'icone/nuova-512.png',
  'js/aggiornamenti.js',
  'js/app.js',
  'js/calcoli/categorie.js',
  'js/calcoli/conti.js',
  'js/calcoli/date.js',
  'js/calcoli/esercenti.js',
  'js/calcoli/frase.js',
  'js/calcoli/importa.js',
  'js/calcoli/intesa.js',
  'js/calcoli/modello.js',
  'js/calcoli/notion.js',
  'js/calcoli/ricorrenti.js',
  'js/calcoli/scontrino.js',
  'js/dati/archivio.js',
  'js/dati/db.js',
  'js/dati/posta.js',
  'js/dati/prova.js',
  'js/dati/sincro.js',
  'js/formati/csv.js',
  'js/formati/xlsx.js',
  'js/formati/zip.js',
  'js/grafici/grafici.js',
  'js/stato.js',
  'js/ui.js',
  'js/versione.js',
  'js/viste/abbonamenti.js',
  'js/viste/aggiungi.js',
  'js/viste/benvenuto.js',
  'js/viste/categoria.js',
  'js/viste/comuni.js',
  'js/viste/esercenti.js',
  'js/viste/guida.js',
  'js/viste/home.js',
  'js/viste/importa.js',
  'js/viste/impostazioni.js',
  'js/viste/movimento.js',
  'js/viste/persone.js',
  'js/viste/tabella.js',
  './', 'index.html', 'nuova.html', 'manifest.webmanifest', 'manifest-nuova.webmanifest',
];

self.addEventListener('install', e => {
  // cache: 'reload' = file presi davvero dalla rete, non dalla memoria del browser (che potrebbe averne una copia vecchia)
  e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE_APP.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(nomi => Promise.all(nomi.filter(n => n.startsWith('spiccioli-') && n !== VERSIONE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // GitHub, il lettore degli scontrini e tutto ciò che non è dell'app: sempre dalla rete
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const base = new URL('./', location).pathname;
  if (!url.pathname.startsWith(base)) return; // UniOne o altre app sullo stesso indirizzo
  e.respondWith(caches.open(VERSIONE).then(c => c.match(e.request, { ignoreSearch: true }).then(copia => copia || fetch(e.request).then(r => {
    if (r.ok) c.put(e.request, r.clone());
    return r;
  }).catch(() => (e.request.mode === 'navigate' ? c.match(url.pathname.endsWith('nuova.html') ? 'nuova.html' : 'index.html') : Response.error())))));
});
