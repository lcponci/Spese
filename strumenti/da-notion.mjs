// Traduce l'export CSV di Notion nei file dei dati, con lo stesso traduttore dell'app,
// ma lasciando controllare e correggere tutto prima di scrivere.
//
//   node strumenti/da-notion.mjs <export.csv> [correzioni.json] [--scrivi <cartella>]
//
// Senza --scrivi stampa solo il resoconto. I dati esistenti si leggono da ../dati (se ci sono).
// correzioni.json (facoltativo):
//   { "colonne":   { "categoria": "Nome colonna", ... },
//     "categoria": { "Valore Notion": { "categoria": "...", "sottocategoria": "..." } | { "speciale": "banca" } },
//     "circuito":  { "Valore Notion": "Carta" | "Contanti" | "Bonifico" | "Altro" | "" },
//     "status":    { "Valore Notion": { "situazione": "Debito", "persona": "Mamma" } },
//     "tipo":      { "Valore Notion": { "tipo": "Uscita", "ricorrente": true } },
//     "movimenti": { "<id>": { campo: valore, ... } },        // ritocchi a singoli movimenti
//     "salta":     ["<id>", ...] }                             // movimenti da non importare
// Oppure correzioni.mjs, che può esportare anche:
//   categorie: [ { id, nome, genitore, tipo, colore, icona, ordine } ]   categorie da aggiungere prima della traduzione
//   prima(righe)  → righe        ritocca o toglie le righe del CSV di Notion prima della traduzione
//   dopo(movimenti, aiuti) → movimenti   ritocca, aggiunge o toglie movimenti dopo la traduzione
// I dati personali restano in laboratorio/ (fuori da Git) e nel repository privato.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { leggiCsv, scriviCsv } from '../js/formati/csv.js';
import { analizzaNotion, convertiNotion } from '../js/calcoli/notion.js';
import { leggiModello, scriviModello, applica, nuovoMovimento } from '../js/calcoli/modello.js';
import { idDaNome } from '../js/calcoli/categorie.js';
import { persone, contanti } from '../js/calcoli/conti.js';

const qui = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const iScrivi = args.indexOf('--scrivi');
const cartellaUscita = iScrivi >= 0 ? args.splice(iScrivi, 2)[1] : null;
const [fileCsv, fileCorr] = args;
if (!fileCsv) { console.log('Uso: node strumenti/da-notion.mjs <export.csv> [correzioni.json] [--scrivi <cartella>]'); process.exit(1); }

// dati esistenti
const dirDati = join(qui, '..', '..', 'dati');
const files = new Map();
const leggiDir = (dir, pref = '') => {
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) leggiDir(join(dir, e.name), pref + e.name + '/');
    else if (/\.(csv|json)$/.test(e.name)) files.set(pref + e.name, readFileSync(join(dir, e.name), 'utf8'));
  }
};
leggiDir(dirDati);
const mod = leggiModello(files);

const corr = !fileCorr ? {} : fileCorr.endsWith('.mjs') ? await import(pathToFileURL(resolve(fileCorr)).href) : JSON.parse(readFileSync(fileCorr, 'utf8'));
for (const c of corr.categorie || []) if (!mod.categorie.some(x => x.nome === c.nome && x.genitore === (c.genitore || ''))) mod.categorie.push({ genitore: '', archiviata: '', ...c });
let testo = readFileSync(fileCsv, 'utf8').replace(/^\uFEFF/, '');
if (corr.prima) { const t = leggiCsv(testo); testo = scriviCsv({ colonne: t.colonne, righe: corr.prima(t.righe) }); }
const an = analizzaNotion(testo, mod, { colonneScelte: corr.colonne || null });
for (const campo of ['categoria', 'circuito', 'status', 'tipo']) {
  for (const [v, a] of Object.entries(corr[campo] || {})) {
    if (!an.valori[campo].has(v)) { console.log(`! correzione per ${campo} «${v}»: valore non presente nel file`); continue; }
    an.valori[campo].get(v).a = a;
  }
}

const mostra = a => (typeof a === 'string' ? a || '—' : Object.entries(a).filter(([, x]) => x !== '' && x != null).map(([k, x]) => `${k}=${x}`).join(' ') || '—');
console.log(`\n== Colonne (${an.righe.length} righe) ==`);
for (const c of an.colonne) console.log(`  ${c.padEnd(28)} → ${Object.entries(an.col).find(([, x]) => x === c)?.[0] || '(ignorata)'}`);
for (const campo of ['categoria', 'circuito', 'status', 'tipo']) {
  if (!an.col[campo]) continue;
  console.log(`\n== ${campo} ==`);
  for (const [v, { n, a }] of [...an.valori[campo]].sort((x, y) => y[1].n - x[1].n)) console.log(`  ${String(n).padStart(4)}  «${v}» → ${mostra(a)}`);
}

const conv = convertiNotion(an, mod);
const salta = new Set(corr.salta || []);
conv.movimenti = conv.movimenti.filter(m => !salta.has(m.id));
for (const m of conv.movimenti) if (corr.movimenti?.[m.id]) Object.assign(m, corr.movimenti[m.id]);
if (corr.dopo) conv.movimenti = corr.dopo(conv.movimenti, { nuovoMovimento, abbonamenti: conv.abbonamenti });

console.log(`\n== Risultato ==\n  movimenti nuovi: ${conv.movimenti.length} (già presenti: ${conv.giaPresenti}, saltati: ${salta.size})`);
const perAnno = {}, perTipo = {};
for (const m of conv.movimenti) { perAnno[m.data.slice(0, 4)] = (perAnno[m.data.slice(0, 4)] || 0) + 1; perTipo[m.tipo] = (perTipo[m.tipo] || 0) + 1; }
console.log('  per anno:', perAnno, '\n  per tipo:', perTipo);
if (conv.problemi.length) { console.log(`\n== Righe saltate (${conv.problemi.length}) ==`); for (const p of conv.problemi) console.log(`  riga ${p.riga} «${p.nome}»: ${p.motivo}`); }
const contr = conv.movimenti.filter(m => m.controllare);
if (contr.length) {
  console.log(`\n== Da controllare (${contr.length}) ==`);
  for (const m of contr) console.log(`  ${m.id}  ${m.data}  ${m.tipo.padEnd(13)} ${m.importo.toFixed(2).padStart(8)}  «${m.nome}» cat=${m.categoria || '—'} verso=${m.verso || '—'} ${m.note ? '· ' + m.note : ''}`);
}
if (conv.abbonamenti.length) { console.log('\n== Abbonamenti =='); for (const a of conv.abbonamenti) console.log(`  ${a.nome} ${a.importo} € ${a.frequenza} attivo=${a.attivo} ${a.note}`); }

// applico al modello come fa l'app
const ops = conv.movimenti.map(v => ({ t: 'mov', v }));
for (const a of conv.abbonamenti) ops.push({ t: 'tab', tab: 'ricorrenti', v: a });
for (const nome of new Set(conv.movimenti.map(m => m.persona).filter(Boolean))) {
  if (!mod.persone.some(x => x.nome === nome)) ops.push({ t: 'tab', tab: 'persone', v: { id: idDaNome(nome), nome, note: '' } });
}
for (const op of ops) applica(mod, op);

console.log('\n== Persone (saldo: + mi devono, − devo io) ==');
for (const p of persone(mod)) console.log(`  ${p.nome.padEnd(16)} ${p.saldo.toFixed(2)}`);
try { const c = contanti(mod); console.log(`\n== Contanti calcolati: ${c.saldo.toFixed(2)} € (${c.punto ? 'da un conteggio' : 'senza conteggio iniziale'}) ==`); } catch {}

if (cartellaUscita) {
  const anni = [...new Set([...files.keys()].map(p => p.match(/^movimenti\/(\d{4})\.csv$/)?.[1]).filter(Boolean))];
  const out = scriviModello(mod, { anniEsistenti: anni });
  for (const [p, t] of out) { const f = join(cartellaUscita, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t); }
  console.log(`\nScritti ${out.size} file in ${cartellaUscita}`);
}
