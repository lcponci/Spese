// L'archivio dei dati nell'app.
//
// base  = i file come sono su GitHub (con una copia sul dispositivo, per aprire l'app anche senza rete)
// coda  = le modifiche fatte qui e non ancora salvate su GitHub (restano anche chiudendo l'app)
// modello = base + coda: è quello che l'app mostra
//
// Modalità prova (?prova nell'indirizzo): la base sono dati inventati, le modifiche restano su questo dispositivo.

import * as db from './db.js';
import { leggiModello, scriviModello, applica } from '../calcoli/modello.js';
import { voci } from '../calcoli/conti.js';
import { generaProva } from './prova.js';

const PROVA = new URLSearchParams(location.search).has('prova');
const K = PROVA ? { base: 'prova.base', coda: 'prova.coda' } : { base: 'reale.base', coda: 'reale.coda' };

let base = new Map();   // percorso → testo
let sha = new Map();    // percorso → sha di GitHub
let coda = [];          // [{ id, quando, descrizione, ops }]
let mod = null, cacheVoci = null, versioneVoci = -1;
const inverse = new Map(); // id della modifica → operazioni per annullarla (solo in questa sessione)
const ascoltatori = new Set();

export const inProva = () => PROVA;
export const ascolta = f => { ascoltatori.add(f); return () => ascoltatori.delete(f); };
const avvisa = motivo => { for (const f of ascoltatori) try { f(motivo); } catch (e) { console.error(e); } };

export async function avvia() {
  if (PROVA) {
    base = generaProva().files;
  } else {
    const copia = await db.leggi(K.base, { files: {} });
    base = new Map(Object.entries(copia.files || {}).map(([p, f]) => [p, f.testo]));
    sha = new Map(Object.entries(copia.files || {}).map(([p, f]) => [p, f.sha]));
  }
  coda = await db.leggi(K.coda, []);
  ricostruisci();
}

export const haDati = () => base.size > 0 || coda.length > 0;

function ricostruisci() {
  mod = leggiModello(base);
  for (const v of coda) for (const op of v.ops) applica(mod, op);
  avvisa('dati');
}

export const modello = () => mod;
export function vociAttuali() {
  if (!cacheVoci || versioneVoci !== mod.versione || cacheVoci.modello !== mod) {
    cacheVoci = { modello: mod, voci: voci(mod) };
    versioneVoci = mod.versione;
  }
  return cacheVoci.voci;
}

// ---------------------------------------------------------------- modifiche

function inversa(op) {
  if (op.t === 'mov' || op.t === 'del') {
    const id = op.t === 'mov' ? op.v.id : op.id;
    const prima = mod.movimenti.get(id);
    return prima ? { t: 'mov', v: structuredClone(prima) } : { t: 'del', id };
  }
  if (op.t === 'tab' || op.t === 'tabdel') {
    const id = op.t === 'tab' ? op.v.id : op.id;
    const prima = mod[op.tab].find(r => r.id === id);
    return prima ? { t: 'tab', tab: op.tab, v: { ...prima } } : { t: 'tabdel', tab: op.tab, id };
  }
  if (op.t === 'imp') return { t: 'imp', v: Object.fromEntries(Object.keys(op.v).map(k => [k, mod.impostazioni[k] ?? null])) };
  if (op.t === 'rinomina') return { ...op, da: op.a, a: op.da };
  return null;
}

// ops: vedi calcoli/modello.js. Restituisce l'id della modifica (per annullarla).
export function modifica(ops, descrizione) {
  if (!ops.length) return null;
  const voce = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), quando: new Date().toISOString(), descrizione, ops };
  const inv = [];
  for (const op of ops) { inv.unshift(inversa(op)); applica(mod, op); }
  inverse.set(voce.id, inv.filter(Boolean));
  coda.push(voce);
  salvaCoda();
  avvisa('modifica');
  return voce.id;
}

export function annulla(idVoce) {
  const i = coda.findIndex(v => v.id === idVoce);
  if (i >= 0 && i === coda.length - 1) { // non ancora salvata e ultima: la tolgo
    coda.splice(i, 1);
    salvaCoda();
    ricostruisci();
    avvisa('modifica');
    return true;
  }
  const inv = inverse.get(idVoce);
  if (!inv) return false;
  inverse.delete(idVoce);
  modifica(inv, 'Annullata una modifica');
  return true;
}

let salvataggio = Promise.resolve();
function salvaCoda() { const copia = structuredClone(coda); salvataggio = salvataggio.then(() => db.scrivi(K.coda, copia)); }
export const attendiSalvataggio = () => salvataggio;

// ---------------------------------------------------------------- per la sincronizzazione

export const codaAttuale = () => coda;
export const testoBase = p => base.get(p);
export const shaDi = p => sha.get(p);
export const percorsiBase = () => [...base.keys()];

// Nuova base da GitHub: files = Map percorso → testo, shaMappa = Map percorso → sha
export async function impostaBase(files, shaMappa) {
  base = new Map(files); sha = new Map(shaMappa);
  ricostruisci();
  await salvaBase();
}
async function salvaBase() {
  if (PROVA) return;
  const out = {};
  for (const [p, testo] of base) out[p] = { testo, sha: sha.get(p) ?? null };
  await db.scrivi(K.base, { files: out, quando: new Date().toISOString() });
}

// I file da caricare su GitHub: quelli che con la coda risultano diversi dalla base
export function fileCambiati() {
  const anni = [...base.keys()].map(p => p.match(/^movimenti\/(\d{4})\.csv$/)?.[1]).filter(Boolean);
  const prima = scriviModello(leggiModello(base), { anniEsistenti: anni });
  const dopo = scriviModello(mod, { anniEsistenti: anni });
  const out = new Map();
  for (const [p, t] of dopo) if (!base.has(p) || t !== prima.get(p)) out.set(p, t);
  return out;
}

export function rimuoviDallaCoda(ids) { coda = coda.filter(v => !ids.includes(v.id)); salvaCoda(); }

// Una volta caricati i file, diventano la nuova base (senza riscaricarli)
export async function caricati(files, nuoviSha, idsCoda) {
  for (const [p, t] of files) { base.set(p, t); sha.set(p, nuoviSha.get(p)); }
  coda = coda.filter(v => !idsCoda.includes(v.id));
  salvaCoda();
  ricostruisci();
  await salvaBase();
}

export async function dimentica() { base = new Map(); sha = new Map(); coda = []; await db.scrivi(K.base, null); await db.scrivi(K.coda, null); ricostruisci(); }
export async function azzeraProva() { coda = []; await db.scrivi(K.coda, null); ricostruisci(); }

// Tutti i file (base + modifiche) per l'esportazione
export function tuttiIFile() {
  const out = new Map(base);
  for (const [p, t] of fileCambiati()) out.set(p, t);
  return out;
}
