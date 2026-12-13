// CSV: lettura (qualsiasi separatore: virgola, punto e virgola, tabulazione) e scrittura.
// I file dei dati usano la virgola (così github.com li mostra come tabella), decimali col punto,
// date AAAA-MM-GG, senza BOM. Le esportazioni per Excel usano invece ';' e la virgola decimale.

const BOM = '﻿';

// Testo → matrice di celle (array di array di stringhe)
export function leggiMatrice(testo, sep = null) {
  if (!testo) return [];
  if (testo.startsWith(BOM)) testo = testo.slice(1);
  sep ??= indovinaSeparatore(testo);
  const tabella = [];
  let riga = [], campo = '', virgolette = false, dentro = false;
  for (let i = 0; i < testo.length; i++) {
    const c = testo[i];
    if (virgolette) {
      if (c === '"') {
        if (testo[i + 1] === '"') { campo += '"'; i++; } else virgolette = false;
      } else campo += c;
    } else if (c === '"' && !dentro) { virgolette = true; dentro = true; }
    else if (c === sep) { riga.push(campo); campo = ''; dentro = false; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && testo[i + 1] === '\n') i++;
      riga.push(campo); campo = ''; dentro = false;
      tabella.push(riga); riga = [];
    } else { campo += c; dentro = true; }
  }
  if (campo !== '' || riga.length) { riga.push(campo); tabella.push(riga); }
  return tabella.filter(r => r.some(v => v.trim() !== ''));
}

// Testo → { colonne, righe: [{colonna: valore}] }
export function leggiCsv(testo, sep = null) {
  const m = leggiMatrice(testo, sep);
  if (!m.length) return { colonne: [], righe: [] };
  const colonne = m[0].map(c => c.trim());
  const righe = m.slice(1).map(r => {
    const o = {};
    colonne.forEach((c, j) => { o[c] = (r[j] ?? '').trim(); });
    return o;
  });
  return { colonne, righe };
}

export function indovinaSeparatore(testo) {
  const fine = testo.search(/\r?\n/);
  const prima = fine < 0 ? testo : testo.slice(0, fine);
  const conta = ch => prima.split(ch).length - 1;
  const pv = conta(';'), v = conta(','), t = conta('\t');
  if (t > pv && t > v) return '\t';
  return pv > v ? ';' : ',';
}

function campo(valore, sep) {
  const s = valore == null ? '' : String(valore);
  return s.includes(sep) || /["\r\n]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

// { colonne, righe } → testo. Per i dati: sep ','; per Excel: sep ';' e bom: true
export function scriviCsv({ colonne, righe }, { sep = ',', bom = false, crlf = false } = {}) {
  const a = crlf ? '\r\n' : '\n';
  const linee = [colonne.map(c => campo(c, sep)).join(sep)];
  for (const r of righe) linee.push(colonne.map(c => campo(r[c], sep)).join(sep));
  return (bom ? BOM : '') + linee.join(a) + a;
}

// ---------------------------------------------------------------- valori

// Importi scritti in tutti i modi: "4,50" "4.50" "€ 4,50" "-1.234,56" "1,234.56" "4,50 €" → numero (null se non è un numero)
export function numero(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).trim().replace(/[€\s ]|EUR/gi, '');
  if (!s) return null;
  let segno = 1;
  if (/^\(.*\)$/.test(s)) { segno = -1; s = s.slice(1, -1); }
  if (s.startsWith('-')) { segno = -segno; s = s.slice(1); } else if (s.startsWith('+')) s = s.slice(1);
  if (s.endsWith('-')) { segno = -segno; s = s.slice(0, -1); }
  const pv = s.lastIndexOf(','), pp = s.lastIndexOf('.');
  if (pv >= 0 && pp >= 0) {
    // il separatore che viene dopo è quello dei decimali
    s = pv > pp ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (pv >= 0) {
    s = (s.split(',').length > 2 || /,\d{3}$/.test(s) && s.split(',')[0].length > 3 ? s.replace(/,/g, '') : s.replace(',', '.'));
  } else if (pp >= 0 && s.split('.').length > 2) {
    s = s.replace(/\./g, ''); // 1.234.567
  }
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null;
  const n = Number(s) * segno;
  return Number.isFinite(n) ? n : null;
}

// Numero → testo per i file dei dati ("4.5" → "4.50")
export const testoImporto = n => (n == null || !Number.isFinite(n) ? '' : (Math.round(n * 100) / 100).toFixed(2));
export const arrotonda = n => Math.round(n * 100) / 100;

export const si = v => /^(sì|si|s|yes|y|true|1|x|vero)$/i.test(String(v ?? '').trim());
