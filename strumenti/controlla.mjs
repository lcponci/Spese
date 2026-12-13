// Controlli prima di pubblicare: node strumenti/controlla.mjs
//  1. ogni file .js si legge senza errori di sintassi
//  2. ogni import punta a un file esistente e a nomi che quel file esporta davvero
//  3. l'elenco dei file del service worker (sw.js) è completo e la sua versione è uguale a js/versione.js

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errori = [];
const tutti = dir => readdirSync(dir).flatMap(f => { const p = path.join(dir, f); return statSync(p).isDirectory() ? tutti(p) : [p]; });
const rel = p => path.relative(radice, p).replace(/\\/g, '/');

const js = tutti(path.join(radice, 'js')).filter(f => f.endsWith('.js'));

// 1. sintassi
for (const f of js) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { errori.push(`${rel(f)}: errore di sintassi\n${e.stderr.toString().split('\n').slice(0, 5).join('\n')}`); }
}

// 2. import ed export
const esporta = new Map();
for (const f of js) {
  const t = readFileSync(f, 'utf8');
  const nomi = new Set();
  for (const m of t.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/g)) nomi.add(m[1]);
  for (const m of t.matchAll(/export\s*\{([^}]+)\}/g)) for (const x of m[1].split(',')) { const n = x.trim().split(/\s+as\s+/).pop(); if (n) nomi.add(n); }
  esporta.set(path.resolve(f), nomi);
}
for (const f of js) {
  const t = readFileSync(f, 'utf8');
  for (const m of t.matchAll(/import\s+([\s\S]*?)\s+from\s+'([^']+)'/g)) {
    const [, cosa, dove] = m;
    if (!dove.startsWith('.')) continue;
    const bersaglio = path.resolve(path.dirname(f), dove);
    if (!existsSync(bersaglio)) { errori.push(`${rel(f)}: importa ${dove}, che non esiste`); continue; }
    const graffe = cosa.match(/\{([^}]*)\}/);
    if (!graffe) continue;
    const disponibili = esporta.get(bersaglio) || new Set();
    for (const x of graffe[1].split(',')) {
      const n = x.trim().split(/\s+as\s+/)[0];
      if (n && !disponibili.has(n)) errori.push(`${rel(f)}: importa «${n}» da ${dove}, che non lo esporta`);
    }
  }
}

// 3. service worker
const sw = readFileSync(path.join(radice, 'sw.js'), 'utf8');
const elenco = new Set([...sw.match(/const FILE_APP = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]));
const veri = [...js, ...tutti(path.join(radice, 'css')), ...tutti(path.join(radice, 'icone'))].map(rel)
  .concat(['index.html', 'nuova.html', 'manifest.webmanifest', 'manifest-nuova.webmanifest']);
for (const f of veri) if (!elenco.has(f)) errori.push(`sw.js: manca ${f} nell'elenco FILE_APP`);
for (const f of elenco) if (f !== './' && !existsSync(path.join(radice, f))) errori.push(`sw.js: ${f} è nell'elenco ma non esiste`);
const vSw = sw.match(/const VERSIONE = 'spiccioli-([^']+)'/)?.[1];
const vApp = readFileSync(path.join(radice, 'js/versione.js'), 'utf8').match(/VERSIONE_APP = '([^']+)'/)?.[1];
if (vSw !== vApp) errori.push(`versioni diverse: sw.js ${vSw}, js/versione.js ${vApp}`);

if (errori.length) {
  console.log(`✗ ${errori.length} problemi:\n` + errori.map(e => ' - ' + e).join('\n'));
  process.exit(1);
}
console.log(`✓ Tutto a posto: ${js.length} file JavaScript, ${elenco.size} file nella copia offline, versione ${vApp}.`);
