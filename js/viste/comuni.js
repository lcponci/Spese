// Pezzi usati da più pagine: riga di un movimento, elenco per giorno, intestazioni, schede numeriche.

import { h, euro, pallino, vai } from '../ui.js';
import { testoData, testoRelativo, oggi } from '../calcoli/date.js';
import { indiceCategorie } from '../calcoli/categorie.js';
import * as archivio from '../dati/archivio.js';

export const categorie = () => indiceCategorie(archivio.modello().categorie);

// Segno e colore dell'importo di un movimento come lo vede l'utente
export function aspettoImporto(m) {
  if (m.tipo === 'Entrata' || m.tipo === 'Rimborso') return { segno: '+', classe: 'entrata' };
  if (m.tipo === 'Trasferimento') return { segno: '', classe: 'neutro' };
  return { segno: '−', classe: 'uscita' };
}

export function iconaMovimento(m) {
  const c = categorie();
  if (m.tipo === 'Trasferimento') {
    if (m.verso === 'Contanti') return { icona: '🏧', colore: 'var(--c-grigio)' };
    if (m.verso === 'Salvadanaio' || m.conto === 'Salvadanaio') return { icona: '🐷', colore: 'var(--c-grigio)' };
    if (m.situazione) return { icona: '🤝', colore: 'var(--c-grigio)' };
    return { icona: '🔁', colore: 'var(--c-grigio)' };
  }
  if (m.righe?.length) {
    const cats = [...new Set(m.righe.map(r => r.categoria).filter(Boolean))];
    if (cats.length > 1) return { icona: '🧾', colore: 'var(--c-grigio)' };
    if (cats.length === 1) return { icona: c.icona(cats[0]), colore: c.colore(cats[0]) };
  }
  return { icona: c.icona(m.categoria, m.sottocategoria), colore: c.colore(m.categoria) };
}

export function descriviSituazione(sit, persona) {
  if (!sit) return persona ? `con ${persona}` : '';
  const p = persona || 'qualcuno';
  return {
    Debito: `debito con ${p}`, Sdebito: `ridati a ${p}`, Prestato: `prestati a ${p}`, Restituito: `ridati da ${p}`,
    'Pagato da altri': `pagato da ${p}`, 'Regalo ricevuto': `regalo da ${p}`,
  }[sit] || sit;
}

export function rigaMovimento(m, { mostraData = false, importo = null, onclick = null } = {}) {
  const { icona, colore } = iconaMovimento(m);
  const a = aspettoImporto(m);
  const sotto = [];
  if (m.esercente && m.esercente !== m.nome) sotto.push(m.esercente);
  if (m.righe?.length) sotto.push(`diviso in ${m.righe.length}`);
  else if (m.categoria && m.tipo !== 'Trasferimento') sotto.push(m.sottocategoria ? `${m.categoria} › ${m.sottocategoria}` : m.categoria);
  if (m.tipo === 'Trasferimento' && m.verso) sotto.push(`${m.conto} → ${m.verso}`);
  if (m.situazione || m.persona) sotto.push(descriviSituazione(m.situazione, m.persona));
  if (mostraData) sotto.unshift(testoData(m.data, { anno: m.data.slice(0, 4) !== oggi().slice(0, 4) }));
  const val = importo ?? m.importo;
  return h('li', {}, h('button.mov', { type: 'button', onclick: onclick || (() => apriMovimento(m.id)) },
    pallino(colore, icona),
    h('span.mov-testo', {}, h('span.mov-nome', {}, m.nome || m.esercente || '(senza nome)',
      m.controllare ? h('span.etichetta.attenzione', { title: 'Da controllare' }, 'da controllare') : null,
      m.ricorrenza ? h('span.etichetta', { title: 'Spesa ricorrente' }, '↻') : null),
    h('span.mov-sotto', {}, sotto.join(' · '))),
    h('span.mov-importo.' + a.classe, {}, a.segno + euro(val).replace('-', ''))));
}

// Movimenti raggruppati per giorno (dal più recente)
export function elencoPerGiorno(movimenti, { limite = 0, importoDi = null } = {}) {
  const ordinati = [...movimenti].sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id < a.id ? -1 : 1));
  const tagliati = limite ? ordinati.slice(0, limite) : ordinati;
  const gruppi = [];
  for (const m of tagliati) {
    if (!gruppi.length || gruppi[gruppi.length - 1].data !== m.data) gruppi.push({ data: m.data, movs: [] });
    gruppi[gruppi.length - 1].movs.push(m);
  }
  const box = h('div.per-giorno');
  for (const g of gruppi) {
    box.append(h('h4.giorno', {}, testoRelativo(g.data) === testoData(g.data, { anno: g.data.slice(0, 4) !== oggi().slice(0, 4) }) ? testoData(g.data, { giorno: true, anno: g.data.slice(0, 4) !== oggi().slice(0, 4) }) : `${testoRelativo(g.data)} · ${testoData(g.data, { giorno: true })}`),
      h('ul.movimenti', {}, g.movs.map(m => rigaMovimento(m, { importo: importoDi ? importoDi(m) : null }))));
  }
  if (limite && ordinati.length > limite) box.append(h('p.tenue.centro', {}, `… e altri ${ordinati.length - limite}`));
  return box;
}

export const scheda = (titolo, ...contenuto) => h('section.scheda', {}, titolo ? h('h3.scheda-titolo', {}, titolo) : null, ...contenuto);
export const titoloPagina = (testo, ...destra) => h('header.titolo-pagina', {}, h('h1', {}, testo), destra.length ? h('div.titolo-azioni', {}, ...destra) : null);
export const indietro = (testo = 'Indietro') => h('button.indietro', { type: 'button', onclick: () => (history.length > 1 ? history.back() : vai('#/')) }, '‹ ' + testo);

// L'apertura del movimento sta in movimento.js; qui un rinvio per evitare import circolari
let apri = null;
export const registraApriMovimento = f => { apri = f; };
export const apriMovimento = id => apri?.(id);
