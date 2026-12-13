// La «posta»: frasi dette a Siri e scontrini letti dall'iPhone, arrivati come issue nel repository privato dei dati.
// (I Comandi Rapidi dell'iPhone creano una issue: è il modo più semplice per scrivere su GitHub senza aprire l'app.)
//
// - Frase (titolo qualsiasi): diventa subito un movimento (id "q<numero>"), segnato «da controllare» se l'app ha dubbi.
// - Scontrino (titolo che inizia con «Scontrino», testo nel corpo): resta in attesa finché non lo confermi nell'app.
// Quando il movimento è salvato su GitHub, la issue viene chiusa (resta come registro).

import * as archivio from './archivio.js';
import { github, repo } from './sincro.js';
import { leggiFrase } from '../calcoli/frase.js';
import { leggiScontrino } from '../calcoli/scontrino.js';
import { nuovoMovimento } from '../calcoli/modello.js';
import { isoDa } from '../calcoli/date.js';
import { idDaNome } from '../calcoli/categorie.js';

let scontrini = []; // in attesa di conferma: [{ numero, quando, testo, proposta }]
export const scontriniInAttesa = () => scontrini;

const giornoLocale = iso => isoDa(new Date(iso));
export const idDaIssue = n => 'q' + n;

export async function controllaPosta() {
  let issues;
  try {
    issues = await github(`${repo()}/issues?state=open&per_page=60&sort=created&direction=asc`);
  } catch (e) {
    if (e.stato === 403) return { errore: 'Il token non può leggere le issue: Siri e gli scontrini dall\'iPhone non arrivano. Aggiungi il permesso «Issues: Read and write».' };
    throw e;
  }
  if (!issues) return { errore: 'Non riesco a leggere le issue del repository.' };
  const salvati = new Set(); // movimenti già su GitHub (nella base)
  const m = archivio.modello();
  for (const p of archivio.percorsiBase()) if (/^movimenti\//.test(p)) for (const r of (archivio.testoBase(p) || '').matchAll(/^(q\d+),/gm)) salvati.add(r[1]);
  const ops = [];
  const nuoviScontrini = [];
  let chiusi = 0;
  for (const is of issues) {
    if (is.pull_request) continue;
    const id = idDaIssue(is.number);
    if (salvati.has(id)) { await chiudi(is.number); chiusi++; continue; }
    if (m.movimenti.has(id)) continue; // in coda, la chiudo al prossimo giro
    const titolo = (is.title || '').trim(), corpo = (is.body || '').trim();
    const quando = giornoLocale(is.created_at);
    if (/^scontrino/i.test(titolo)) {
      nuoviScontrini.push({ numero: is.number, quando, testo: corpo || titolo.replace(/^scontrino[:\s-]*/i, ''), proposta: leggiScontrino(corpo, m, { quando }) });
      continue;
    }
    const r = leggiFrase(titolo + (corpo ? ' ' + corpo : ''), m, { quando });
    const mov = nuovoMovimento({
      ...r, id, fonte: 'siri', importo: r.importo ?? 0, controllare: r.dubbi.length > 0,
      note: `Detto a Siri: «${titolo}»`,
    });
    // come nei tasti: se non dico niente, sono contanti (tranne quando ha pagato qualcun altro)
    const pagatoDaAltri = mov.tipo === 'Uscita' && ['Debito', 'Pagato da altri', 'Regalo ricevuto'].includes(mov.situazione);
    if (!mov.conto && !pagatoDaAltri && !(mov.tipo === 'Trasferimento' && mov.verso)) { mov.conto = 'Contanti'; mov.metodo = mov.metodo || 'Contanti'; }
    ops.push({ t: 'mov', v: mov });
    if (mov.persona && !m.persone.some(p => p.nome === mov.persona)) ops.push({ t: 'tab', tab: 'persone', v: { id: idDaNome(mov.persona), nome: mov.persona, note: '' } });
  }
  scontrini = nuoviScontrini;
  if (ops.length) archivio.modifica(ops, ops.length === 1 ? 'Spesa detta a Siri' : `${ops.length} spese dette a Siri`);
  return { scontrini: scontrini.length, nuoveOperazioni: ops.length > 0, arrivati: ops.filter(o => o.t === 'mov').length, chiusi };
}

export async function chiudi(numero) {
  try { await github(`${repo()}/issues/${numero}`, { metodo: 'PATCH', corpo: { state: 'closed', state_reason: 'completed' } }); } catch (e) { console.warn('Issue non chiusa', e); }
}

// Scontrino confermato (il movimento è già nella coda) o scartato
export function togliScontrino(numero) { scontrini = scontrini.filter(s => s.numero !== numero); }
export async function scartaScontrino(numero) { togliScontrino(numero); await chiudi(numero); }
