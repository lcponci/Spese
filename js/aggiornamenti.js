// Aggiornamenti dell'app (come in UniOne). La copia sul dispositivo (service worker, sw.js) si rinnova da sola, ma:
//  - sull'iPhone l'app aperta dalla Home resta spesso in sottofondo e, quando ci torni, non ricontrolla:
//    qui lo facciamo a ogni ritorno;
//  - la pagina già aperta resterebbe quella vecchia: quando la versione nuova prende il posto
//    della vecchia, la pagina si ricarica una volta e compare un avviso.

import { notifica } from './ui.js';
import { VERSIONE_APP } from './versione.js';

const SEGNO = 'spiccioli.aggiornata';
let registrazione = null;

export function avviaAggiornamenti() {
  if (!('serviceWorker' in navigator) || ['localhost', '127.0.0.1'].includes(location.hostname)) return;
  const avevaGiaUnaVersione = Boolean(navigator.serviceWorker.controller);
  let ricaricata = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!avevaGiaUnaVersione || ricaricata) return; // prima installazione: la pagina è già quella giusta
    if (document.body.classList.contains('con-foglio')) return; // sta scrivendo qualcosa: aggiorno alla prossima apertura
    ricaricata = true;
    try { sessionStorage.setItem(SEGNO, '1'); } catch { /* */ }
    location.reload();
  });
  navigator.serviceWorker.register('sw.js').then(r => {
    registrazione = r;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}); });
  }).catch(() => {});
  try {
    if (sessionStorage.getItem(SEGNO)) {
      sessionStorage.removeItem(SEGNO);
      setTimeout(() => notifica(`App aggiornata alla versione ${VERSIONE_APP}.`, { durata: 6000 }), 600);
    }
  } catch { /* */ }
}

// Tasto «Cerca aggiornamenti» (Impostazioni).
export async function cercaAggiornamenti() {
  const r = registrazione || await navigator.serviceWorker?.getRegistration?.().catch(() => null);
  if (!r) { notifica('Qui l\'app viene caricata sempre dalla rete: è già l\'ultima versione.'); return; }
  notifica('Cerco una versione nuova…', { durata: 2000 });
  try { await r.update(); } catch { notifica('Non riesco a controllare: sei senza connessione?'); return; }
  if (r.installing || r.waiting) notifica('Trovata una versione nuova: tra un attimo la pagina si ricarica.', { durata: 6000 });
  else notifica(`Hai già l'ultima versione (${VERSIONE_APP}).`);
}
