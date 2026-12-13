// Date come testo "AAAA-MM-GG" (ora locale), periodi e nomi in italiano. Niente DOM: si prova con Node.

export const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
export const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
export const GIORNI_BREVI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];

const due = n => String(n).padStart(2, '0');
export const isoDa = d => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
export const dataDa = s => { const [a, m, g] = s.split('-').map(Number); return new Date(a, m - 1, g, 12); };

let oggiFinto = null; // per le prove
export const impostaOggi = s => { oggiFinto = s; };
export const oggi = () => oggiFinto || isoDa(new Date());

export const valida = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && isoDa(dataDa(s)) === s;
export function piuGiorni(s, n) { const d = dataDa(s); d.setDate(d.getDate() + n); return isoDa(d); }
export function piuMesi(s, n) {
  const d = dataDa(s), g = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(g, ultimo));
  return isoDa(d);
}
export const giorniTra = (a, b) => Math.round((dataDa(b) - dataDa(a)) / 86400000);
export const mese = s => s.slice(0, 7);                // "2026-12"
export const anno = s => Number(s.slice(0, 4));
export const inizioMese = s => s.slice(0, 7) + '-01';
export const fineMese = s => { const d = dataDa(inizioMese(s)); return isoDa(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
export const meseDopo = m => piuMesi(m + '-01', 1).slice(0, 7);
export const mesePrima = m => piuMesi(m + '-01', -1).slice(0, 7);
export function mesiTra(da, a) { // elenco "AAAA-MM" da..a compresi
  const out = [];
  for (let m = mese(da); m <= mese(a); m = meseDopo(m)) out.push(m);
  return out;
}

// "2026-12-13" → "13 dic" · con anno "13 dic 2026" · lungo "sabato 13 dicembre"
export function testoData(s, { anno: conAnno = false, lungo = false, giorno = false } = {}) {
  if (!s) return '';
  const d = dataDa(s);
  const base = lungo ? `${d.getDate()} ${MESI[d.getMonth()]}` : `${d.getDate()} ${MESI_BREVI[d.getMonth()]}`;
  const g = giorno || lungo ? (lungo ? GIORNI[d.getDay()] : GIORNI_BREVI[d.getDay()]) + ' ' : '';
  return g + base + (conAnno ? ' ' + d.getFullYear() : '');
}
export function testoRelativo(s) {
  const n = giorniTra(oggi(), s);
  if (n === 0) return 'oggi';
  if (n === -1) return 'ieri';
  if (n === 1) return 'domani';
  if (n > 1 && n < 7) return `tra ${n} giorni`;
  if (n < -1 && n > -7) return `${-n} giorni fa`;
  return testoData(s, { anno: anno(s) !== anno(oggi()) });
}
export const nomeMese = m => { const [a, n] = m.split('-').map(Number); return `${MESI[n - 1]} ${a}`; };
export const nomeMeseBreve = m => MESI_BREVI[Number(m.slice(5, 7)) - 1];

// ---------------------------------------------------------------- periodi
// { tipo: 'mese', mese: '2026-12' } · { tipo: 'anno', anno: 2026 } · { tipo: 'intervallo', da, a } · { tipo: 'tutto' }

export function limiti(p) {
  if (p.tipo === 'mese') return { da: p.mese + '-01', a: fineMese(p.mese + '-01') };
  if (p.tipo === 'anno') return { da: `${p.anno}-01-01`, a: `${p.anno}-12-31` };
  if (p.tipo === 'intervallo') return { da: p.da, a: p.a };
  return { da: '0000-01-01', a: '9999-12-31' };
}
export const dentro = (s, p) => { const l = limiti(p); return s >= l.da && s <= l.a; };

export function nomePeriodo(p) {
  if (p.tipo === 'mese') { const t = nomeMese(p.mese); return t[0].toUpperCase() + t.slice(1); }
  if (p.tipo === 'anno') return `Anno ${p.anno}`;
  if (p.tipo === 'intervallo') return `${testoData(p.da, { anno: true })} – ${testoData(p.a, { anno: true })}`;
  return 'Tutto';
}
export function spostaPeriodo(p, verso) {
  if (p.tipo === 'mese') return { ...p, mese: verso > 0 ? meseDopo(p.mese) : mesePrima(p.mese) };
  if (p.tipo === 'anno') return { ...p, anno: p.anno + verso };
  if (p.tipo === 'intervallo') {
    const n = giorniTra(p.da, p.a) + 1;
    return { ...p, da: piuGiorni(p.da, verso * n), a: piuGiorni(p.a, verso * n) };
  }
  return p;
}
// Quanti mesi (anche frazionari) copre il periodo, fino a oggi: per le medie mensili
export function mesiNelPeriodo(p) {
  const l = limiti(p), fine = l.a < oggi() ? l.a : oggi();
  if (fine < l.da) return 0;
  return mesiTra(l.da, fine).length;
}

// Date scritte a mano o nei file: "13/12/2026", "13-12-26", "2026-12-13", "13 dicembre 2026", "December 13, 2026", numero di Excel
const NOMI = {
  gen: 1, gennaio: 1, jan: 1, january: 1, feb: 2, febbraio: 2, february: 2, mar: 3, marzo: 3, march: 3,
  apr: 4, aprile: 4, april: 4, mag: 5, maggio: 5, may: 5, giu: 6, giugno: 6, jun: 6, june: 6,
  lug: 7, luglio: 7, jul: 7, july: 7, ago: 8, agosto: 8, aug: 8, august: 8, set: 9, sett: 9, settembre: 9, sep: 9, sept: 9, september: 9,
  ott: 10, ottobre: 10, oct: 10, october: 10, nov: 11, novembre: 11, november: 11, dic: 12, dicembre: 12, dec: 12, december: 12,
};
export function leggiData(v, { annoPredefinito = null } = {}) {
  if (v == null || v === '') return null;
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(String(v).trim())) {
    const n = Number(v);
    if (n > 20000 && n < 80000) { // numero di serie di Excel (giorni dal 30/12/1899)
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
      return `${d.getUTCFullYear()}-${due(d.getUTCMonth() + 1)}-${due(d.getUTCDate())}`;
    }
    return null;
  }
  let s = String(v).trim().toLowerCase().split(/\s*(?:→|->)\s*/)[0];
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return componi(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2,4}))?(?!\d)/);
  if (m) {
    let a = m[3] ? +m[3] : annoPredefinito;
    if (a == null) return null;
    if (a < 100) a += 2000;
    return componi(a, +m[2], +m[1]);
  }
  m = s.match(/^(?:[a-zì]+,?\s+)?(\d{1,2})\s+([a-z]+)\.?\s*(\d{4})?/); // "13 dicembre 2026", "sab 13 dic"
  if (m && NOMI[m[2]]) return componi(m[3] ? +m[3] : annoPredefinito, NOMI[m[2]], +m[1]);
  m = s.match(/^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})/); // "december 13, 2026"
  if (m && NOMI[m[1]]) return componi(+m[3], NOMI[m[1]], +m[2]);
  return null;
}
function componi(a, m, g) {
  if (a == null || !m || !g) return null;
  const s = `${a}-${due(m)}-${due(g)}`;
  return valida(s) ? s : null;
}
