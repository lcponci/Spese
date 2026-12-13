// Dai file del repository dei dati al «modello» in memoria, e ritorno.
//
// File:
//   movimenti/AAAA.csv  un movimento per riga; le righe di un movimento diviso seguono il movimento,
//                       con id "<id>.1", "<id>.2"… e la colonna padre = id del movimento
//   categorie.csv  regole.csv  persone.csv  ricorrenti.csv  impostazioni.json
// Tutti gli altri file del repository vengono lasciati come sono.
//
// Ogni modifica è un'«operazione» (op). Le op si applicano al modello; i file si riscrivono dal modello.

import { leggiCsv, scriviCsv, numero, testoImporto, si } from '../formati/csv.js';
import { PREDEFINITE } from './categorie.js';

export const TIPI = ['Uscita', 'Entrata', 'Rimborso', 'Trasferimento'];
export const CONTI = ['Intesa', 'Contanti'];
export const METODI = ['Carta', 'Contanti', 'Bonifico', 'Altro'];
export const SITUAZIONI = ['Debito', 'Sdebito', 'Prestato', 'Restituito', 'Pagato da altri', 'Regalo ricevuto'];

export const COLONNE = {
  movimenti: ['id', 'data', 'tipo', 'importo', 'nome', 'esercente', 'categoria', 'sottocategoria', 'conto', 'verso', 'metodo',
    'ricorrenza', 'persona', 'situazione', 'collegato', 'note', 'fonte', 'controllare', 'rif', 'padre'],
  categorie: ['id', 'nome', 'genitore', 'tipo', 'colore', 'icona', 'ordine', 'archiviata'],
  regole: ['id', 'cerca', 'esercente', 'categoria', 'sottocategoria', 'tipo', 'persona', 'situazione', 'note'],
  persone: ['id', 'nome', 'note'],
  ricorrenti: ['id', 'nome', 'esercente', 'importo', 'frequenza', 'prossimo', 'categoria', 'sottocategoria', 'conto', 'metodo',
    'attivo', 'origine', 'cerca', 'note'],
};
export const TABELLE = ['categorie', 'regole', 'persone', 'ricorrenti'];
const MOV = /^movimenti\/(\d{4})\.csv$/;

// ---------------------------------------------------------------- movimento normalizzato

export function nuovoMovimento(v = {}) {
  const m = {
    id: '', data: '', tipo: 'Uscita', importo: 0, nome: '', esercente: '', categoria: '', sottocategoria: '',
    conto: '', verso: '', metodo: '', ricorrenza: '', persona: '', situazione: '', collegato: '', note: '',
    fonte: '', controllare: false, rif: '', righe: [], ...v,
  };
  m.importo = Math.abs(Number(m.importo) || 0);
  m.righe = (m.righe || []).map(r => ({ nome: '', importo: 0, categoria: '', sottocategoria: '', persona: '', situazione: '', note: '', ...r, importo: Math.abs(Number(r.importo) || 0) }));
  m.controllare = Boolean(m.controllare);
  return m;
}

export const nuovoId = (prefisso = 'm') => prefisso + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

// ---------------------------------------------------------------- lettura

export function modelloVuoto() {
  return {
    movimenti: new Map(),
    categorie: PREDEFINITE.map(c => ({ ...c })),
    regole: [], persone: [], ricorrenti: [],
    impostazioni: {},
    versione: 0,
  };
}

// files: Map percorso → testo
export function leggiModello(files) {
  const m = modelloVuoto();
  for (const t of TABELLE) {
    const testo = files.get(`${t}.csv`);
    if (testo != null) m[t] = leggiCsv(testo).righe;
  }
  if (!files.has('categorie.csv')) m.categorie = PREDEFINITE.map(c => ({ ...c }));
  try { m.impostazioni = JSON.parse(files.get('impostazioni.json') || '{}') || {}; } catch { m.impostazioni = {}; }
  for (const [p, testo] of files) {
    if (!MOV.test(p)) continue;
    const righe = leggiCsv(testo).righe;
    const figli = new Map();
    for (const r of righe) {
      if (r.padre) { if (!figli.has(r.padre)) figli.set(r.padre, []); figli.get(r.padre).push(r); continue; }
      if (!r.id) continue;
      m.movimenti.set(r.id, daRiga(r));
    }
    for (const [padre, lista] of figli) {
      const mov = m.movimenti.get(padre);
      if (!mov) continue;
      lista.sort((a, b) => Number(a.id.split('.').pop()) - Number(b.id.split('.').pop()));
      mov.righe = lista.map(r => ({ nome: r.nome, importo: numero(r.importo) ?? 0, categoria: r.categoria, sottocategoria: r.sottocategoria, persona: r.persona, situazione: r.situazione, note: r.note }));
    }
  }
  return m;
}

function daRiga(r) {
  return nuovoMovimento({
    id: r.id, data: r.data, tipo: TIPI.includes(r.tipo) ? r.tipo : 'Uscita', importo: numero(r.importo) ?? 0,
    nome: r.nome, esercente: r.esercente, categoria: r.categoria, sottocategoria: r.sottocategoria,
    conto: r.conto, verso: r.verso, metodo: r.metodo, ricorrenza: r.ricorrenza, persona: r.persona, situazione: r.situazione,
    collegato: r.collegato, note: r.note, fonte: r.fonte, controllare: si(r.controllare), rif: r.rif,
  });
}

// ---------------------------------------------------------------- scrittura

// Il modello → Map percorso → testo (solo i file che il modello gestisce)
export function scriviModello(m, { anniEsistenti = [] } = {}) {
  const out = new Map();
  for (const t of TABELLE) {
    const colonne = [...COLONNE[t]];
    for (const r of m[t]) for (const k of Object.keys(r)) if (!colonne.includes(k)) colonne.push(k);
    out.set(`${t}.csv`, scriviCsv({ colonne, righe: m[t] }));
  }
  out.set('impostazioni.json', JSON.stringify(m.impostazioni || {}, null, 2) + '\n');
  const perAnno = new Map(anniEsistenti.map(a => [String(a), []]));
  for (const mov of m.movimenti.values()) {
    const a = (mov.data || '0000').slice(0, 4);
    if (!perAnno.has(a)) perAnno.set(a, []);
    perAnno.get(a).push(mov);
  }
  for (const [a, lista] of perAnno) {
    lista.sort((x, y) => (x.data < y.data ? -1 : x.data > y.data ? 1 : x.id < y.id ? -1 : 1));
    const righe = [];
    for (const mov of lista) {
      righe.push(aRiga(mov));
      mov.righe.forEach((r, i) => righe.push({
        id: `${mov.id}.${i + 1}`, padre: mov.id, nome: r.nome, importo: testoImporto(r.importo),
        categoria: r.categoria, sottocategoria: r.sottocategoria, persona: r.persona, situazione: r.situazione, note: r.note,
      }));
    }
    out.set(`movimenti/${a}.csv`, scriviCsv({ colonne: COLONNE.movimenti, righe }));
  }
  return out;
}

function aRiga(mov) {
  const r = {};
  for (const c of COLONNE.movimenti) r[c] = mov[c] ?? '';
  r.importo = testoImporto(mov.importo);
  r.controllare = mov.controllare ? 'sì' : '';
  r.padre = '';
  return r;
}

// ---------------------------------------------------------------- operazioni
// { t:'mov', v }                      aggiunge o sostituisce un movimento (v completo, con righe)
// { t:'del', id }                     elimina un movimento
// { t:'tab', tab, v }                 aggiunge o sostituisce una riga di tabella (per id)
// { t:'tabdel', tab, id }             elimina una riga di tabella
// { t:'imp', v }                      cambia alcune impostazioni
// { t:'rinomina', cosa, da, a, categoria? }  cosa: categoria | sottocategoria | esercente | persona

export function applica(m, op) {
  if (op.t === 'mov') m.movimenti.set(op.v.id, nuovoMovimento(structuredClone(op.v)));
  else if (op.t === 'del') m.movimenti.delete(op.id);
  else if (op.t === 'tab') {
    const lista = m[op.tab];
    const i = lista.findIndex(r => r.id === op.v.id);
    if (i >= 0) lista[i] = { ...op.v }; else lista.push({ ...op.v });
  } else if (op.t === 'tabdel') m[op.tab] = m[op.tab].filter(r => r.id !== op.id);
  else if (op.t === 'imp') m.impostazioni = { ...m.impostazioni, ...op.v };
  else if (op.t === 'rinomina') rinomina(m, op);
  m.versione++;
}

function rinomina(m, { cosa, da, a, categoria }) {
  const tutti = function* () {
    for (const mov of m.movimenti.values()) { yield mov; yield* mov.righe; }
    yield* m.regole; yield* m.ricorrenti;
  };
  if (cosa === 'categoria') {
    for (const c of m.categorie) { if (!c.genitore && c.nome === da) c.nome = a; if (c.genitore === da) c.genitore = a; }
    for (const x of tutti()) if (x.categoria === da) x.categoria = a;
  } else if (cosa === 'sottocategoria') {
    for (const c of m.categorie) if (c.genitore === categoria && c.nome === da) c.nome = a;
    for (const x of tutti()) if (x.categoria === categoria && x.sottocategoria === da) x.sottocategoria = a;
  } else if (cosa === 'esercente') {
    for (const x of tutti()) if (x.esercente === da) x.esercente = a;
  } else if (cosa === 'persona') {
    for (const p of m.persone) if (p.nome === da) p.nome = a;
    for (const x of tutti()) if (x.persona === da) x.persona = a;
  }
}
