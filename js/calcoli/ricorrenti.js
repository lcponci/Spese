// Abbonamenti e spese ricorrenti: elenco, prossimo addebito, totale al mese e all'anno, riconoscimento automatico.

import { oggi, piuGiorni, piuMesi, giorniTra } from './date.js';
import { arrotonda } from '../formati/csv.js';
import { chiaveEsercente } from './esercenti.js';

export const FREQUENZE = {
  settimanale: { giorni: 7, alMese: 52 / 12, nome: 'ogni settimana' },
  mensile: { mesi: 1, alMese: 1, nome: 'ogni mese' },
  bimestrale: { mesi: 2, alMese: 1 / 2, nome: 'ogni 2 mesi' },
  trimestrale: { mesi: 3, alMese: 1 / 3, nome: 'ogni 3 mesi' },
  semestrale: { mesi: 6, alMese: 1 / 6, nome: 'ogni 6 mesi' },
  annuale: { mesi: 12, alMese: 1 / 12, nome: 'ogni anno' },
};
export const avanza = (data, freq, volte = 1) => {
  const f = FREQUENZE[freq] || FREQUENZE.mensile;
  return f.giorni ? piuGiorni(data, f.giorni * volte) : piuMesi(data, f.mesi * volte);
};
export const alMese = (importo, freq) => arrotonda((Number(importo) || 0) * (FREQUENZE[freq] || FREQUENZE.mensile).alMese);

// Servizi che quasi sempre sono abbonamenti (riconosciuti anche alla prima volta)
export const ABBONAMENTI_NOTI = [
  ['spotify', 'Spotify', 'mensile'], ['netflix', 'Netflix', 'mensile'], ['disney', 'Disney+', 'mensile'], ['dazn', 'DAZN', 'mensile'],
  ['now tv', 'NOW', 'mensile'], ['nowtv', 'NOW', 'mensile'], ['prime video', 'Prime Video', 'mensile'], ['amazon prime', 'Amazon Prime', 'annuale'],
  ['primevideo', 'Prime Video', 'mensile'], ['youtube', 'YouTube Premium', 'mensile'], ['icloud', 'iCloud', 'mensile'], ['apple.com/bill', 'Apple', 'mensile'],
  ['google one', 'Google One', 'mensile'], ['google storage', 'Google One', 'mensile'], ['chatgpt', 'ChatGPT', 'mensile'], ['openai', 'ChatGPT', 'mensile'],
  ['claude.ai', 'Claude', 'mensile'], ['anthropic', 'Claude', 'mensile'], ['adobe', 'Adobe', 'mensile'], ['microsoft 365', 'Microsoft 365', 'annuale'],
  ['playstation plus', 'PlayStation Plus', 'annuale'], ['xbox game pass', 'Xbox Game Pass', 'mensile'], ['nintendo', 'Nintendo Online', 'annuale'],
  ['iliad', 'Iliad', 'mensile'], ['ho mobile', 'ho. Mobile', 'mensile'], ['ho.mobile', 'ho. Mobile', 'mensile'], ['very mobile', 'Very Mobile', 'mensile'],
  ['kena', 'Kena Mobile', 'mensile'], ['vodafone', 'Vodafone', 'mensile'], ['windtre', 'WindTre', 'mensile'], ['tim ', 'TIM', 'mensile'], ['fastweb', 'Fastweb', 'mensile'],
  ['audible', 'Audible', 'mensile'], ['kindle unlimited', 'Kindle Unlimited', 'mensile'], ['duolingo', 'Duolingo', 'annuale'], ['patreon', 'Patreon', 'mensile'],
  ['canone', 'Canone del conto', 'mensile'],
];
export function abbonamentoNoto(testo) {
  const t = ' ' + String(testo || '').toLowerCase() + ' ';
  const x = ABBONAMENTI_NOTI.find(([k]) => t.includes(k));
  return x ? { nome: x[1], frequenza: x[2] } : null;
}

// Stato di ogni abbonamento: ultimo addebito, prossimo, quanto al mese
export function abbonamenti(modello, quando = oggi()) {
  const collegati = new Map();
  for (const m of modello.movimenti.values()) if (m.ricorrenza) {
    if (!collegati.has(m.ricorrenza)) collegati.set(m.ricorrenza, []);
    collegati.get(m.ricorrenza).push(m);
  }
  return modello.ricorrenti.map(r => {
    const movs = (collegati.get(r.id) || []).sort((a, b) => (a.data < b.data ? 1 : -1));
    const ultimo = movs[0] || null;
    const importo = Number(r.importo) || ultimo?.importo || 0;
    let prossimo = r.prossimo || '';
    if (ultimo) {
      const dopoUltimo = avanza(ultimo.data, r.frequenza);
      if (!prossimo || prossimo <= ultimo.data) prossimo = dopoUltimo;
    }
    // fermo: nessun addebito da più di 2 volte e mezza il periodo (forse disdetto)
    const periodo = FREQUENZE[r.frequenza] ? (FREQUENZE[r.frequenza].giorni || FREQUENZE[r.frequenza].mesi * 30.5) : 30.5;
    const fermo = Boolean(ultimo && r.attivo !== 'no' && giorniTra(ultimo.data, quando) > 2.5 * periodo);
    let ritardo = false;
    if (prossimo && prossimo < quando) {
      // addebito atteso ma non ancora visto: se è passato da poco lo segnalo, poi passo al successivo
      if (giorniTra(prossimo, quando) <= 10) ritardo = true;
      else { let n = 0; while (prossimo < quando && n++ < 500) prossimo = avanza(prossimo, r.frequenza); }
    }
    const attivo = r.attivo !== 'no';
    return {
      r, movimenti: movs, ultimo, importo, prossimo, ritardo, attivo, fermo,
      alMese: attivo ? alMese(importo, r.frequenza) : 0,
      allAnno: attivo ? arrotonda(alMese(importo, r.frequenza) * 12) : 0,
      giorni: prossimo ? giorniTra(quando, prossimo) : null,
    };
  }).sort((a, b) => (b.attivo - a.attivo) || ((a.prossimo || '9') < (b.prossimo || '9') ? -1 : 1));
}

export function totaleAbbonamenti(lista) {
  const attivi = lista.filter(x => x.attivo);
  return { alMese: arrotonda(attivi.reduce((s, x) => s + x.alMese, 0)), allAnno: arrotonda(attivi.reduce((s, x) => s + x.allAnno, 0)), n: attivi.length };
}

// Indovina la frequenza da una serie di date (dalla più vecchia)
// severo: quasi tutti gli intervalli devono essere regolari (per proporre un abbonamento da solo)
const INTERVALLI = [['settimanale', 6, 8], ['mensile', 26, 35], ['bimestrale', 55, 66], ['trimestrale', 85, 97], ['semestrale', 175, 190], ['annuale', 350, 380]];
export function frequenzaDa(date, { severo = false } = {}) {
  if (date.length < 2) return null;
  const salti = [];
  for (let i = 1; i < date.length; i++) salti.push(giorniTra(date[i - 1], date[i]));
  const ordinati = [...salti].sort((a, b) => a - b);
  const mediano = ordinati[Math.floor(ordinati.length / 2)];
  const f = INTERVALLI.find(([, da, a]) => mediano >= da && mediano <= a);
  if (!f) return null;
  if (severo && salti.filter(g => g >= f[1] && g <= f[2]).length / salti.length < 0.75) return null;
  return f[0];
}

// Negozi che l'utente ha detto di non trattare come abbonamenti (es. le rate di un corso): impostazioni.nonAbbonamenti
export const nonAbbonamenti = modello => new Set((modello.impostazioni?.nonAbbonamenti || []).map(chiaveEsercente));

// Spese che sembrano ricorrenti ma non sono ancora tra gli abbonamenti (suggerimenti)
export function suggerimenti(modello, quando = oggi()) {
  const gruppi = new Map();
  for (const m of modello.movimenti.values()) {
    if (m.tipo !== 'Uscita' || m.ricorrenza || !m.esercente) continue;
    const k = chiaveEsercente(m.esercente);
    if (!gruppi.has(k)) gruppi.set(k, []);
    gruppi.get(k).push(m);
  }
  const giaEsercenti = new Set(modello.ricorrenti.map(r => chiaveEsercente(r.esercente || r.nome)));
  const esclusi = nonAbbonamenti(modello);
  const out = [];
  for (const [k, movs] of gruppi) {
    if (giaEsercenti.has(k) || esclusi.has(k)) continue;
    movs.sort((a, b) => (a.data < b.data ? -1 : 1));
    const noto = abbonamentoNoto(movs[0].esercente + ' ' + movs[0].nome);
    // prendo le spese con importo simile all'ultima
    const ultimo = movs[movs.length - 1];
    const simili = movs.filter(m => Math.abs(m.importo - ultimo.importo) <= Math.max(0.5, ultimo.importo * 0.05));
    if (!noto && ultimo.categoria === 'Banca e commissioni' && !/canone/i.test(ultimo.nome)) continue;
    // nei negozi dove compro spesso cose diverse, qualche importo uguale capita per caso
    if (!noto && simili.length / movs.filter(m => m.data >= simili[0].data).length < 0.6) continue;
    const freq = frequenzaDa(simili.map(m => m.data), { severo: !noto });
    if (!(freq && simili.length >= 3) && !(noto && simili.length >= 1)) continue;
    const f = freq || noto.frequenza;
    if (giorniTra(ultimo.data, quando) > 2.2 * (FREQUENZE[f].giorni || FREQUENZE[f].mesi * 30.5)) continue; // non più attivo
    out.push({ esercente: ultimo.esercente, nome: noto?.nome || ultimo.esercente, frequenza: f, importo: ultimo.importo, movimenti: simili, categoria: ultimo.categoria, sottocategoria: ultimo.sottocategoria });
  }
  return out.sort((a, b) => alMese(b.importo, b.frequenza) - alMese(a.importo, a.frequenza));
}

// Per l'import: a quale abbonamento appartiene questo movimento? (stesso esercente, importo simile)
export function trovaAbbonamento(modello, mov) {
  const k = chiaveEsercente(mov.esercente);
  if (!k) return null;
  return modello.ricorrenti.find(r => r.attivo !== 'no' && chiaveEsercente(r.esercente || r.nome) === k
    && (!Number(r.importo) || Math.abs(Number(r.importo) - mov.importo) <= Math.max(1.5, Number(r.importo) * 0.3))) || null;
}
