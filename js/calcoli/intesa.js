// Lettura del file dei movimenti di Intesa Sanpaolo (Excel .xlsx, CSV, o il vecchio "Excel" che in realtà è una pagina HTML).
// Non conosco ancora il file vero dell'utente: le colonne si trovano per nome, con molti sinonimi.
// Formato atteso (export "Lista movimenti"): Data | Operazione | Dettagli | Conto o carta | Contabilizzazione | Categoria | Valuta | Importo
// Formato alternativo: Data contabile | Data valuta | Descrizione | Accrediti | Addebiti | Descrizione estesa

import { leggiXlsx } from '../formati/xlsx.js';
import { leggiMatrice, numero } from '../formati/csv.js';
import { leggiData } from './date.js';

export async function leggiFileBanca(nome, byte) {
  if (!(byte instanceof Uint8Array)) byte = new Uint8Array(byte);
  const inizio = String.fromCharCode(...byte.subarray(0, 8));
  let matrici = [];
  if (inizio.startsWith('PK')) {
    const fogli = await leggiXlsx(byte);
    matrici = fogli.map(f => f.righe.map(r => r.map(c => (c && typeof c === 'object' && 'data' in c ? c.data : c))));
  } else if (byte[0] === 0xD0 && byte[1] === 0xCF) {
    throw new Error('È un file Excel nel formato vecchio (.xls), che l\'app non sa leggere. Aprilo con Excel e salvalo come «Cartella di lavoro Excel (.xlsx)» oppure come CSV, poi caricalo di nuovo.');
  } else if (inizio.startsWith('%PDF')) {
    throw new Error('È un PDF. Dall\'app o dal sito di Intesa scarica la lista dei movimenti in formato Excel: si legge molto meglio.');
  } else {
    let testo = new TextDecoder('utf-8').decode(byte);
    if (testo.includes('�')) testo = new TextDecoder('windows-1252').decode(byte);
    matrici = /^\s*</.test(testo) && /<table/i.test(testo) ? tabelleHtml(testo) : [leggiMatrice(testo)];
  }
  let migliore = null;
  for (const m of matrici) {
    const r = estraiMovimenti(m);
    if (r && (!migliore || r.righe.length > migliore.righe.length)) migliore = r;
  }
  if (!migliore) throw new Error('Non trovo la tabella dei movimenti nel file (cerco una riga con «Data» e «Importo», oppure «Accrediti» e «Addebiti»).');
  return { ...migliore, nomeFile: nome };
}

function tabelleHtml(html) {
  const pulisci = s => s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (x, n) => String.fromCharCode(n)).replace(/\s+/g, ' ').trim();
  return [...html.matchAll(/<table[\s\S]*?<\/table>/gi)].map(t => [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/gi)]
    .map(r => [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => pulisci(c[1]))));
}

const N = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const SINONIMI = {
  data: [/^data$/, /^data operazione$/, /^data op/, /^data contabile$/, /^data registrazione$/, /^data movimento$/],
  dataValuta: [/^data valuta$/, /^valuta$/],
  operazione: [/^operazione$/, /^descrizione$/, /^tipo operazione$/, /^causale$/, /^descrizione operazione$/],
  dettagli: [/^dettagli/, /^descrizione estesa$/, /^dettaglio/, /^note$/, /^informazioni/],
  conto: [/^conto o carta$/, /^conto$/, /^carta$/, /^rapporto$/],
  stato: [/^contabilizzazione$/, /^stato$/, /^contabilizzato$/],
  categoria: [/^categoria/, /^sottocategoria$/],
  valuta: [/^valuta$/, /^divisa$/],
  importo: [/^importo/, /^ammontare$/],
  accrediti: [/^accrediti/, /^entrate$/, /^avere$/],
  addebiti: [/^addebiti/, /^uscite$/, /^dare$/],
};

function estraiMovimenti(m) {
  for (let i = 0; i < Math.min(m.length, 60); i++) {
    const intest = (m[i] || []).map(N);
    if (!intest.some(c => /^data/.test(c))) continue;
    const ha = re => intest.findIndex(c => re.some(r => r.test(c)));
    const col = {};
    for (const k of Object.keys(SINONIMI)) col[k] = ha(SINONIMI[k]);
    // "Valuta" può essere la data valuta o la divisa (EUR): decido guardando i valori
    if (col.dataValuta === col.valuta && col.valuta >= 0) {
      const v = m.slice(i + 1, i + 6).map(r => r[col.valuta]).find(x => x !== '' && x != null);
      if (v != null && leggiData(v)) col.valuta = -1; else col.dataValuta = -1;
    }
    if (col.data === col.dataValuta) col.dataValuta = -1;
    if (col.data < 0 || (col.importo < 0 && (col.accrediti < 0 || col.addebiti < 0))) continue;
    if (col.operazione < 0 && col.dettagli < 0) continue;
    const righe = [];
    let info = { intestazione: m.slice(0, i).map(r => r.filter(x => x !== '' && x != null).join(' ')).filter(Boolean) };
    for (let j = i + 1; j < m.length; j++) {
      const r = m[j] || [];
      const dataBanca = leggiData(r[col.data]);
      if (!dataBanca) continue;
      let importo = col.importo >= 0 ? numero(r[col.importo]) : null;
      if (importo == null && col.accrediti >= 0) {
        const piu = numero(r[col.accrediti]), meno = numero(r[col.addebiti]);
        if (piu) importo = Math.abs(piu); else if (meno) importo = -Math.abs(meno);
      }
      if (importo == null || importo === 0) continue;
      const operazione = String(r[col.operazione] ?? '').trim();
      const dettagli = col.dettagli >= 0 && col.dettagli !== col.operazione ? String(r[col.dettagli] ?? '').trim() : '';
      const testo = [operazione, dettagli].filter(Boolean).join(' · ');
      // per le carte la banca scrive il giorno vero dell'acquisto nei dettagli ("effettuato il 12/12/2026")
      const vero = testo.match(/(?:effettuat[oa]|eseguit[oa]|del|il)\s+(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i);
      const dataVera = vero ? leggiData(vero[1]) : null;
      righe.push({
        n: righe.length, dataBanca, data: dataVera && dataVera <= dataBanca && dataVera >= isoMeno(dataBanca, 10) ? dataVera : dataBanca,
        importo, operazione, dettagli, testo,
        conto: col.conto >= 0 ? String(r[col.conto] ?? '') : '',
        contabilizzato: col.stato >= 0 ? !/^no|non/i.test(String(r[col.stato] ?? '')) : true,
        categoriaBanca: col.categoria >= 0 ? String(r[col.categoria] ?? '') : '',
        valuta: col.valuta >= 0 ? String(r[col.valuta] ?? '') : '',
      });
    }
    if (!righe.length) continue;
    const date = righe.map(r => r.data).sort();
    info = { ...info, da: date[0], a: date[date.length - 1], colonne: Object.fromEntries(Object.entries(col).filter(([, v]) => v >= 0).map(([k, v]) => [k, m[i][v]])) };
    return { righe, info };
  }
  return null;
}
const isoMeno = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
