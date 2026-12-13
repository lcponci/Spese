// File Excel (.xlsx) senza librerie: un .xlsx è uno zip di file XML.
//  - leggiXlsx(byte)  → [{ nome, righe: [[cella, …], …] }]  (numeri come numeri, testi come testi)
//  - creaXlsx(fogli)  → Blob, con fogli [{ nome, colonne: [{ titolo, tipo: 'testo'|'numero'|'euro'|'data', larghezza }], righe: [[…]] }]
// Per decomprimere usa DecompressionStream (Safari 16.4+, Chrome, Edge, Node 18+).

import { creaZipBinario } from './zip.js';

// ---------------------------------------------------------------- lettura

async function voci(byte) {
  const dv = new DataView(byte.buffer, byte.byteOffset, byte.byteLength);
  let fine = -1;
  for (let i = byte.length - 22; i >= Math.max(0, byte.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fine = i; break; }
  if (fine < 0) throw new Error('Il file non è un .xlsx valido (non è uno zip).');
  const n = dv.getUint16(fine + 10, true);
  let p = dv.getUint32(fine + 16, true);
  const out = new Map();
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const metodo = dv.getUint16(p + 10, true);
    const compresso = dv.getUint32(p + 20, true);
    const lnome = dv.getUint16(p + 28, true), lextra = dv.getUint16(p + 30, true), lcomm = dv.getUint16(p + 32, true);
    const locale = dv.getUint32(p + 42, true);
    const nome = dec.decode(byte.subarray(p + 46, p + 46 + lnome));
    out.set(nome, { metodo, compresso, locale });
    p += 46 + lnome + lextra + lcomm;
  }
  return { out, dv };
}

async function estrai(byte, dv, voce) {
  const lnome = dv.getUint16(voce.locale + 26, true), lextra = dv.getUint16(voce.locale + 28, true);
  const inizio = voce.locale + 30 + lnome + lextra;
  const dati = byte.subarray(inizio, inizio + voce.compresso);
  if (voce.metodo === 0) return new TextDecoder().decode(dati);
  if (voce.metodo !== 8) throw new Error('Compressione del file non supportata.');
  const flusso = new Blob([dati]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(flusso).text();
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const testoXml = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (x, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? x));
const attr = (tag, nome) => { const m = tag.match(new RegExp(`\\b${nome}="([^"]*)"`)); return m ? m[1] : null; };
const colonna = rif => { let n = 0; for (const c of rif.replace(/\d+$/, '')) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; };

export async function leggiXlsx(byte) {
  if (!(byte instanceof Uint8Array)) byte = new Uint8Array(byte);
  const { out, dv } = await voci(byte);
  const leggi = async nome => (out.has(nome) ? estrai(byte, dv, out.get(nome)) : null);
  const condivise = [];
  const ss = await leggi('xl/sharedStrings.xml');
  if (ss) for (const m of ss.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    condivise.push(testoXml([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  }
  // stili che sono date (per riconoscere le celle data)
  const stiliData = new Set();
  const st = await leggi('xl/styles.xml');
  if (st) {
    const formatiData = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57]);
    for (const m of st.matchAll(/<numFmt\b[^>]*>/g)) {
      const id = Number(attr(m[0], 'numFmtId')), codice = (attr(m[0], 'formatCode') || '').toLowerCase().replace(/"[^"]*"|\[[^\]]*\]/g, '');
      if (/[dy]/.test(codice) && !/0\.0/.test(codice)) formatiData.add(id);
    }
    const xfs = st.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/);
    if (xfs) [...xfs[1].matchAll(/<xf\b[^>]*\/?>/g)].forEach((m, i) => { if (formatiData.has(Number(attr(m[0], 'numFmtId')))) stiliData.add(i); });
  }
  // fogli, nell'ordine della cartella
  const wb = (await leggi('xl/workbook.xml')) || '';
  const rels = (await leggi('xl/_rels/workbook.xml.rels')) || '';
  const fogli = [];
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const rid = attr(m[0], 'r:id');
    const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(x => x[0]).find(x => attr(x, 'Id') === rid);
    let target = rel ? attr(rel, 'Target') : null;
    if (!target) continue;
    target = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
    const xml = await leggi(target);
    if (xml) fogli.push({ nome: testoXml(attr(m[0], 'name') || ''), righe: leggiFoglio(xml, condivise, stiliData) });
  }
  if (!fogli.length) {
    for (const nome of out.keys()) if (/^xl\/worksheets\/sheet\d+\.xml$/.test(nome)) fogli.push({ nome, righe: leggiFoglio(await leggi(nome), condivise, stiliData) });
  }
  return fogli;
}

function leggiFoglio(xml, condivise, stiliData) {
  const righe = [];
  for (const r of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const indice = Number(attr(r[1], 'r')) - 1;
    const riga = [];
    for (const c of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const rif = attr(c[1], 'r'), t = attr(c[1], 't'), s = Number(attr(c[1], 's'));
      const corpo = c[2] || '';
      const v = corpo.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let valore = '';
      if (t === 's') valore = condivise[Number(v)] ?? '';
      else if (t === 'inlineStr') valore = testoXml([...corpo.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
      else if (t === 'str' || t === 'e') valore = testoXml(v ?? '');
      else if (t === 'b') valore = v === '1';
      else if (v != null) {
        valore = Number(v);
        if (stiliData.has(s)) valore = { data: valore };
      }
      riga[rif ? colonna(rif) : riga.length] = valore;
    }
    for (let i = 0; i < riga.length; i++) if (riga[i] === undefined) riga[i] = '';
    righe[Number.isFinite(indice) && indice >= 0 ? indice : righe.length] = riga;
  }
  for (let i = 0; i < righe.length; i++) if (!righe[i]) righe[i] = [];
  return righe;
}

// ---------------------------------------------------------------- scrittura

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const lettere = n => { let s = ''; n++; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const serie = iso => { const [a, m, g] = iso.split('-').map(Number); return (Date.UTC(a, m - 1, g) - Date.UTC(1899, 11, 30)) / 86400000; };

export function creaXlsx(fogli) {
  const files = [];
  const nomiFogli = fogli.map((f, i) => (f.nome || `Foglio${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  files.push({ nome: '[Content_Types].xml', testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${fogli.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` });
  files.push({ nome: '_rels/.rels', testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` });
  files.push({ nome: 'xl/workbook.xml', testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomiFogli.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` });
  files.push({ nome: 'xl/_rels/workbook.xml.rels', testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${fogli.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${fogli.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` });
  // stili: 0 normale, 1 data, 2 euro, 3 intestazione in grassetto
  files.push({ nome: 'xl/styles.xml', testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>` });
  fogli.forEach((f, i) => {
    const cols = f.colonne.map((c, j) => `<col min="${j + 1}" max="${j + 1}" width="${c.larghezza || 14}" customWidth="1"/>`).join('');
    const righe = [`<row r="1">${f.colonne.map((c, j) => `<c r="${lettere(j)}1" t="inlineStr" s="3"><is><t>${esc(c.titolo)}</t></is></c>`).join('')}</row>`];
    f.righe.forEach((r, k) => {
      const n = k + 2;
      const celle = r.map((v, j) => {
        const ref = lettere(j) + n, tipo = f.colonne[j]?.tipo || 'testo';
        if (v == null || v === '') return '';
        if (tipo === 'data' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return `<c r="${ref}" s="1"><v>${serie(v)}</v></c>`;
        if ((tipo === 'euro' || tipo === 'numero') && Number.isFinite(Number(v))) return `<c r="${ref}"${tipo === 'euro' ? ' s="2"' : ''}><v>${Number(v)}</v></c>`;
        return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
      }).join('');
      righe.push(`<row r="${n}">${celle}</row>`);
    });
    files.push({ nome: `xl/worksheets/sheet${i + 1}.xml`, testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${righe.join('')}</sheetData>${f.righe.length ? `<autoFilter ref="A1:${lettere(f.colonne.length - 1)}${f.righe.length + 1}"/>` : ''}</worksheet>` });
  });
  return creaZipBinario(files, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
