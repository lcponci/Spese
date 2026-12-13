// I conti: da movimenti a «voci» di spesa e di entrata, totali, persone, contanti.
//
// Una voce è un pezzo di spesa (o di entrata) con la sua categoria: un movimento semplice dà una voce,
// un movimento diviso in righe dà una voce per riga. Ogni voce sa se conta in «quanto pago» e/o in
// «quanto costo». I trasferimenti (prelievi, debiti, sdebiti, prestiti, restituzioni) non danno voci.

import { dentro, limiti, mesiTra, mese, piuMesi, inizioMese } from './date.js';
import { arrotonda } from '../formati/csv.js';

const SOLO_PERSONA = new Set(['Sdebito', 'Prestato', 'Restituito']); // mai spese né entrate
const SOLO_COSTO = new Set(['Pagato da altri', 'Regalo ricevuto']);   // spese che non ho pagato io

// modo: 'pago' | 'costo'
export function voci(modello) {
  const out = [];
  const movs = modello.movimenti;
  for (const m of movs.values()) {
    if (m.tipo === 'Trasferimento') continue;
    const parti = m.righe.length ? m.righe : [m];
    let orig = null;
    if (m.tipo === 'Rimborso' && m.collegato) orig = movs.get(m.collegato) || null;
    parti.forEach((p, i) => {
      const sit = p.situazione || m.situazione;
      const persona = p.persona || m.persona;
      const base = {
        mov: m, riga: m.righe.length ? i : -1, data: m.data, nome: p.nome || m.nome, esercente: m.esercente,
        categoria: p.categoria || m.categoria || 'Altro', sottocategoria: p.categoria ? p.sottocategoria : (p.sottocategoria || m.sottocategoria),
        persona, situazione: sit,
      };
      if (m.tipo === 'Uscita') {
        if (SOLO_PERSONA.has(sit)) return;
        out.push({ ...base, natura: 'uscita', importo: p.importo, pago: !SOLO_COSTO.has(sit), costo: true });
      } else if (m.tipo === 'Entrata') {
        if (SOLO_PERSONA.has(sit) || sit === 'Debito') return;
        out.push({ ...base, natura: 'entrata', importo: p.importo, pago: true, costo: true });
      } else if (m.tipo === 'Rimborso') {
        // il rimborso abbassa la spesa: stessa categoria, nel giorno della spesa rimborsata
        const pagoOrig = orig ? !SOLO_COSTO.has(orig.situazione) : true;
        out.push({
          ...base, natura: 'uscita', importo: -p.importo, pago: pagoOrig, costo: true, orig: orig?.id || '',
          data: orig?.data || m.data, esercente: m.esercente || orig?.esercente || '',
          categoria: p.categoria || m.categoria || orig?.categoria || 'Altro',
          sottocategoria: p.categoria || m.categoria ? (p.sottocategoria || m.sottocategoria) : orig?.sottocategoria || '',
        });
      }
    });
  }
  return out;
}

export const filtra = (vs, { periodo, modo = 'pago', natura = 'uscita', categoria, sottocategoria, esercente, persona } = {}) =>
  vs.filter(v => v.natura === natura && v[modo]
    && (!periodo || dentro(v.data, periodo))
    && (categoria == null || v.categoria === categoria)
    && (sottocategoria == null || (v.sottocategoria || '') === sottocategoria)
    && (esercente == null || v.esercente === esercente)
    && (persona == null || v.persona === persona));

export const somma = vs => arrotonda(vs.reduce((s, v) => s + v.importo, 0));

export function totali(vs, periodo, modo) {
  const uscite = somma(filtra(vs, { periodo, modo, natura: 'uscita' }));
  const entrate = somma(filtra(vs, { periodo, modo, natura: 'entrata' }));
  // quanto mi hanno pagato gli altri (solo per spiegare la differenza tra i due modi)
  const daAltri = somma(vs.filter(v => v.natura === 'uscita' && v.costo && !v.pago && dentro(v.data, periodo)));
  return { uscite, entrate, differenza: arrotonda(entrate - uscite), daAltri };
}

// Raggruppa per chiave → [{ chiave, totale, n, voci }], dal più grande
export function raggruppa(vs, chiave) {
  const mappa = new Map();
  for (const v of vs) {
    const k = typeof chiave === 'function' ? chiave(v) : v[chiave] || '';
    if (!mappa.has(k)) mappa.set(k, { chiave: k, totale: 0, n: 0, voci: [] });
    const g = mappa.get(k);
    g.totale += v.importo; g.n++; g.voci.push(v);
  }
  return [...mappa.values()].map(g => ({ ...g, totale: arrotonda(g.totale) })).sort((a, b) => b.totale - a.totale);
}

// Mese per mese: [{ mese: 'AAAA-MM', totale, perCategoria: Map }]
export function perMese(vs, mesi, { modo = 'pago', natura = 'uscita', categoria, sottocategoria, esercente } = {}) {
  const scelte = filtra(vs, { modo, natura, categoria, sottocategoria, esercente });
  const out = mesi.map(m => ({ mese: m, totale: 0, perCategoria: new Map() }));
  const indice = new Map(out.map(o => [o.mese, o]));
  for (const v of scelte) {
    const o = indice.get(mese(v.data));
    if (!o) continue;
    o.totale += v.importo;
    const k = categoria != null && sottocategoria == null ? (v.sottocategoria || '') : v.categoria;
    o.perCategoria.set(k, (o.perCategoria.get(k) || 0) + v.importo);
  }
  for (const o of out) { o.totale = arrotonda(o.totale); for (const [k, x] of o.perCategoria) o.perCategoria.set(k, arrotonda(x)); }
  return out;
}

// Media mensile degli n mesi prima del periodo (per il confronto nel dettaglio di una categoria)
export function mediaPrecedente(vs, periodo, n = 6, filtro = {}) {
  const inizio = limiti(periodo).da;
  if (inizio < '1900') return null;
  const da = piuMesi(inizioMese(inizio), -n);
  const mesi = mesiTra(da, piuMesi(inizioMese(inizio), -1));
  const scelte = filtra(vs, filtro).filter(v => v.data >= da && v.data < inizio);
  // contano solo i mesi da quando ci sono dati (il primo movimento in assoluto)
  const primo = vs.reduce((p, v) => (v.data && v.data < p ? v.data : p), '9999');
  const validi = mesi.filter(m => m >= mese(primo));
  if (!validi.length) return null;
  return { media: arrotonda(somma(scelte) / validi.length), mesi: validi.length };
}

// Quanto è costato davvero un movimento (le sue voci + i rimborsi collegati), nel modo scelto
export function importoEffettivo(vs, id, modo = 'pago') {
  return arrotonda(vs.filter(v => v.natura === 'uscita' && v[modo] && (v.mov.id === id || v.orig === id)).reduce((s, v) => s + v.importo, 0));
}

// Le spese più grandi di un anno: movimenti in uscita ordinati per importo effettivo
export function speseGrandi(modello, vs, annoN, modo = 'pago', n = 10) {
  const per = new Map();
  for (const v of vs) {
    if (v.natura !== 'uscita' || !v[modo]) continue;
    const id = v.orig || v.mov.id;
    const m = modello.movimenti.get(id) || v.mov;
    if (m.tipo !== 'Uscita' || Number(m.data.slice(0, 4)) !== annoN) continue;
    per.set(id, (per.get(id) || 0) + v.importo);
  }
  return [...per.entries()].map(([id, t]) => ({ mov: modello.movimenti.get(id), importo: arrotonda(t) }))
    .filter(x => x.mov && x.importo > 0).sort((a, b) => b.importo - a.importo).slice(0, n);
}

// ---------------------------------------------------------------- persone

// Saldo con ogni persona: positivo = mi deve, negativo = le devo
export const EFFETTO = { Debito: -1, Sdebito: +1, Prestato: +1, Restituito: -1 };
export function persone(modello) {
  const mappa = new Map();
  const tocca = nome => {
    if (!mappa.has(nome)) mappa.set(nome, { nome, saldo: 0, storia: [] });
    return mappa.get(nome);
  };
  for (const p of modello.persone) if (p.nome) tocca(p.nome);
  for (const m of modello.movimenti.values()) {
    const parti = m.righe.length ? m.righe.map((r, i) => ({ ...r, i })) : [{ ...m, i: -1 }];
    let segnato = false;
    for (const p of parti) {
      const sit = p.situazione || m.situazione;
      const nome = p.persona || m.persona;
      if (!nome) continue;
      const e = EFFETTO[sit] || 0;
      const x = tocca(nome);
      x.saldo += e * p.importo;
      x.storia.push({ mov: m, riga: p.i, situazione: sit || '', importo: p.importo, effetto: arrotonda(e * p.importo) });
      segnato = true;
    }
    if (!segnato && m.persona) tocca(m.persona).storia.push({ mov: m, riga: -1, situazione: m.situazione || '', importo: m.importo, effetto: 0 });
  }
  for (const x of mappa.values()) {
    x.saldo = arrotonda(x.saldo);
    x.storia.sort((a, b) => (a.mov.data < b.mov.data ? 1 : a.mov.data > b.mov.data ? -1 : 0));
  }
  return [...mappa.values()].sort((a, b) => Math.abs(b.saldo) - Math.abs(a.saldo) || a.nome.localeCompare(b.nome));
}

// ---------------------------------------------------------------- conti (Intesa, Contanti)

// Di quanto il movimento cambia il saldo del conto
export function effettoSulConto(m, conto) {
  let e = 0;
  if (m.conto === conto) {
    if (m.tipo === 'Uscita') e = -m.importo;
    else if (m.tipo === 'Entrata' || m.tipo === 'Rimborso') e = m.importo;
    else if (m.tipo === 'Trasferimento') {
      if (m.verso) e = -m.importo;
      else e = ['Debito', 'Restituito', 'Regalo ricevuto'].includes(m.situazione) ? m.importo : -m.importo;
    }
  }
  if (m.tipo === 'Trasferimento' && m.verso === conto && m.conto !== conto) e += m.importo;
  return arrotonda(e);
}

// Contanti che dovrei avere nel portafoglio.
// impostazioni.contanti = { data, importo, gia: [id dei movimenti di quel giorno già contati] }
export function contanti(modello, finoA = '9999-12-31') {
  const punto = modello.impostazioni?.contanti || null;
  const gia = new Set(punto?.gia || []);
  let saldo = punto ? Number(punto.importo) || 0 : 0;
  const movimenti = [];
  for (const m of modello.movimenti.values()) {
    if (m.data > finoA) continue;
    if (punto && (m.data < punto.data || (m.data === punto.data && gia.has(m.id)))) continue;
    const e = effettoSulConto(m, 'Contanti');
    if (!e) continue;
    saldo += e;
    movimenti.push({ mov: m, effetto: e });
  }
  movimenti.sort((a, b) => (a.mov.data < b.mov.data ? 1 : -1));
  return { saldo: arrotonda(saldo), punto, movimenti };
}

// ---------------------------------------------------------------- esercenti

export function esercenti(vs, periodo, modo) {
  return raggruppa(filtra(vs, { periodo, modo }).filter(v => v.esercente), 'esercente')
    .map(g => ({ ...g, nome: g.chiave, categorie: raggruppa(g.voci, 'categoria') }));
}
