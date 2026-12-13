// Dal testo di uno scontrino (letto dall'iPhone o dal riconoscimento del testo nell'app) a una proposta di movimento:
// totale, data, esercente, metodo di pagamento e, se si riesce, le righe dei prodotti.

import { leggiData, oggi } from './date.js';
import { numero } from '../formati/csv.js';
import { riconosci, indiceStorico, titolo } from './esercenti.js';

const IMPORTO = /(-?\d{1,4}(?:[.,]\d{3})*[.,]\d{2})(?!\d)/g;

export function leggiScontrino(testo, modello, { quando = oggi() } = {}) {
  const righe = String(testo || '').split(/\r?\n/).map(r => r.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const SU = righe.map(r => r.toUpperCase());
  const r = { importo: null, data: quando, esercente: '', categoria: '', sottocategoria: '', metodo: '', conto: '', nome: '', prodotti: [], dubbi: [] };

  // totale: la riga con TOTALE (non "subtotale", non "IVA"), altrimenti "pagamento", altrimenti l'importo più grande
  const importiDi = i => [...SU[i].matchAll(IMPORTO)].map(x => numero(x[1])).filter(n => n != null);
  const cerca = re => {
    for (let i = 0; i < SU.length; i++) {
      if (!re.test(SU[i]) || /SUB ?TOTALE|IVA|IMPONIBILE|SCONTO|RESTO|NON RISCOSSO|DI CUI/.test(SU[i])) continue;
      let v = importiDi(i);
      if (!v.length && i + 1 < SU.length) v = importiDi(i + 1);
      if (v.length) return v[v.length - 1];
    }
    return null;
  };
  r.importo = cerca(/TOTALE COMPLESSIVO|TOTALE EURO|TOTALE EUR|\bTOTALE\b|\bTOTAL\b|IMPORTO PAGATO|DA PAGARE/)
    ?? cerca(/PAGAMENTO (ELETTRONICO|CONTANTE|CARTA)|\bCONTANTE\b|\bBANCOMAT\b|\bCARTA\b/);
  if (r.importo == null) {
    const tutti = SU.flatMap((_, i) => importiDi(i)).filter(n => n > 0 && n < 5000);
    if (tutti.length) { r.importo = Math.max(...tutti); r.dubbi.push('importo'); }
    else r.dubbi.push('importo');
  }
  if (r.importo != null) r.importo = Math.abs(r.importo);

  // data: la prima data sensata (non nel futuro)
  for (const s of SU) {
    for (const m of s.matchAll(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/g)) {
      const d = leggiData(m[0]);
      if (d && d <= quando && d > '2000') { r.data = d; break; }
    }
    if (r.data !== quando) break;
  }

  // metodo
  const tutto = SU.join(' ');
  if (/PAGAMENTO ELETTRONICO|BANCOMAT|CARTA DI|CARTA |POS|CONTACTLESS|VISA|MASTERCARD|MAESTRO|APPLE PAY|AUTORIZZAZIONE/.test(tutto)) { r.metodo = 'Carta'; r.conto = 'Intesa'; }
  else if (/CONTANTE|CONTANTI|RESTO/.test(tutto)) { r.metodo = 'Contanti'; r.conto = 'Contanti'; }

  // esercente: cerco nelle prime righe (intestazione)
  const ctx = { regole: modello.regole, storico: indiceStorico(modello) };
  const testata = righe.slice(0, 6).filter(x => /[a-z]{3,}/i.test(x) && !/^(documento|scontrino|ricevuta|via |viale|piazza|p\.?\s?iva|partita|tel|c\.f\.|cod)/i.test(x));
  let migliore = null;
  for (const x of testata) {
    const ric = riconosci(x, ctx);
    if (ric.fonte !== 'nuovo') { migliore = ric; break; }
  }
  if (!migliore) {
    const tutta = riconosci(righe.slice(0, 8).join(' '), ctx);
    if (tutta.fonte !== 'nuovo') migliore = tutta;
  }
  if (migliore) { r.esercente = migliore.esercente; r.categoria = migliore.categoria; r.sottocategoria = migliore.sottocategoria; }
  else if (testata.length) { r.esercente = titolo(testata[0].replace(/[^\p{L}\p{N}&' .-]/gu, ' ').trim()).slice(0, 40); r.dubbi.push('esercente'); }
  if (!r.categoria) r.dubbi.push('categoria');

  // prodotti: righe "DESCRIZIONE 1,20" prima del totale
  const fine = SU.findIndex(s => /\bTOTALE\b|SUB ?TOTALE/.test(s));
  for (let i = 0; i < (fine < 0 ? SU.length : fine); i++) {
    const m = righe[i].match(/^(.{3,}?)\s+(-?\d{1,4}[.,]\d{2})\s*(?:[A-Z]{1,2}|€|\d{1,2}%)?$/i);
    if (!m || /IVA|TOTALE|RESTO|CONTANTE|PAGAMENTO|DOCUMENTO|SCONTRINO|EURO$/i.test(m[1])) continue;
    const imp = numero(m[2]);
    if (imp == null || imp === 0) continue;
    r.prodotti.push({ nome: titolo(m[1].replace(/^\d+\s*[xX*]\s*/, '').replace(/\s+\d+[.,]?\d*\s*[xX]\s*\d+[.,]\d{2}$/, '')).slice(0, 40), importo: imp });
  }
  r.nome = r.prodotti.length === 1 ? r.prodotti[0].nome : (r.esercente ? 'Spesa' : 'Scontrino');
  if (r.categoria && r.categoria !== 'Alimentari' && r.prodotti.length === 1) r.nome = r.prodotti[0].nome;
  return r;
}
