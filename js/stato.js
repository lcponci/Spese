// Scelte di visualizzazione condivise da tutte le pagine: il periodo e l'interruttore «quanto pago / quanto costo».
// Il periodo riparte dal mese in corso a ogni apertura dell'app; l'interruttore invece si ricorda.

import { oggi, mese } from './calcoli/date.js';
import { h, segmenti, sostituisci } from './ui.js';
import { nomePeriodo, spostaPeriodo, limiti } from './calcoli/date.js';

const K = 'spiccioli.vista';
let periodo = (() => { try { return JSON.parse(sessionStorage.getItem(K + '.periodo')) || null; } catch { return null; } })() || { tipo: 'mese', mese: mese(oggi()) };
let modo = localStorage.getItem(K + '.modo') === 'costo' ? 'costo' : 'pago';
const ascoltatori = new Set();

export const periodoAttuale = () => periodo;
export const modoAttuale = () => modo;
export const ascolta = f => { ascoltatori.add(f); return () => ascoltatori.delete(f); };
const avvisa = () => { for (const f of ascoltatori) f(); };

export function impostaPeriodo(p) { periodo = p; sessionStorage.setItem(K + '.periodo', JSON.stringify(p)); avvisa(); }
export function impostaModo(m) { modo = m; localStorage.setItem(K + '.modo', m); avvisa(); }
export function annoDelPeriodo() {
  const adesso = Number(oggi().slice(0, 4));
  if (periodo.tipo === 'tutto') return adesso;
  return Math.min(adesso, Number(limiti(periodo).a.slice(0, 4)));
}

export const NOMI_MODO = { pago: 'Quanto pago', costo: 'Quanto costo' };
export const SPIEGA_MODO = {
  pago: 'Solo le spese fatte con i tuoi soldi (anche quelle a debito, perché poi li restituisci).',
  costo: 'Tutto quello che consumi, anche le cose pagate dagli altri e i regali ricevuti.',
};

// La barra in alto: ‹ Dicembre 2026 › · Mese/Anno/Date · Pago/Costo
export function barraPeriodo({ conModo = true } = {}) {
  const barra = h('div.barra-periodo');
  const disegna = () => {
    if (barra.dataset.disegnata && !barra.isConnected) { via(); return; } // la pagina è cambiata
    barra.dataset.disegnata = '1';
    const p = periodo;
    const titolo = h('button.periodo-nome', { type: 'button', onclick: () => scegliDate(barra), 'aria-label': 'Scegli il periodo' }, nomePeriodo(p));
    sostituisci(barra, 
      h('div.periodo-scorri', {},
        h('button.icona-tasto', { type: 'button', 'aria-label': 'Periodo precedente', onclick: () => impostaPeriodo(spostaPeriodo(p, -1)), disabled: p.tipo === 'tutto' }, '‹'),
        titolo,
        h('button.icona-tasto', { type: 'button', 'aria-label': 'Periodo successivo', onclick: () => impostaPeriodo(spostaPeriodo(p, 1)), disabled: p.tipo === 'tutto' }, '›')),
      segmenti(p.tipo, [['mese', 'Mese'], ['anno', 'Anno'], ['intervallo', 'Date']], v => {
        const fine = limiti(p).a > oggi() || p.tipo === 'tutto' ? oggi() : limiti(p).a;
        if (v === 'mese') impostaPeriodo({ tipo: 'mese', mese: mese(fine) });
        else if (v === 'anno') impostaPeriodo({ tipo: 'anno', anno: Number(fine.slice(0, 4)) });
        else scegliDate(barra);
      }, { etichetta: 'Tipo di periodo' }),
      conModo ? segmenti(modo, [['pago', 'Pago'], ['costo', 'Costo']], impostaModo, { etichetta: 'Quanto pago o quanto costo' }) : null,
    );
  };
  const via = ascolta(disegna);
  disegna();
  return barra;
}

function scegliDate(barra) {
  const vecchio = barra.querySelector('.scegli-date');
  if (vecchio) { vecchio.remove(); return; }
  const l = periodo.tipo === 'tutto' ? { da: oggi().slice(0, 8) + '01', a: oggi() } : limiti(periodo);
  const da = h('input', { type: 'date', value: l.da }), a = h('input', { type: 'date', value: l.a });
  const anni = [];
  for (let y = Number(oggi().slice(0, 4)); y >= Number(oggi().slice(0, 4)) - 4; y--) anni.push(y);
  const pannello = h('div.scegli-date', {},
    h('div.riga-campi', {}, h('label', {}, 'Dal', da), h('label', {}, 'Al', a),
      h('button.tasto.primario', { type: 'button', onclick: () => { if (da.value && a.value) impostaPeriodo({ tipo: 'intervallo', da: da.value <= a.value ? da.value : a.value, a: da.value <= a.value ? a.value : da.value }); } }, 'Mostra')),
    h('div.scorciatoie', {},
      h('button.chip', { type: 'button', onclick: () => impostaPeriodo({ tipo: 'intervallo', da: piuGiorniLocale(oggi(), -29), a: oggi() }) }, 'Ultimi 30 giorni'),
      h('button.chip', { type: 'button', onclick: () => impostaPeriodo({ tipo: 'intervallo', da: piuGiorniLocale(oggi(), -89), a: oggi() }) }, 'Ultimi 3 mesi'),
      h('button.chip', { type: 'button', onclick: () => impostaPeriodo({ tipo: 'intervallo', da: piuGiorniLocale(oggi(), -364), a: oggi() }) }, 'Ultimi 12 mesi'),
      h('button.chip', { type: 'button', onclick: () => impostaPeriodo({ tipo: 'tutto' }) }, 'Da sempre'),
    ));
  barra.append(pannello);
}
const piuGiorniLocale = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
