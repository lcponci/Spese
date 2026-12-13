// Capisce una frase come "4,50 coop pane" (scritta o dettata a Siri) e propone il movimento.
//
// Riconosce: importo ("4,50", "4.5", "4 euro e 50", "4 e 50", "50 centesimi"), esercente (tra quelli già usati o
// nel dizionario), categoria e sottocategoria (per nome, per parola chiave o dall'esercente), data ("ieri",
// "lunedì", "il 12", "12/12"), metodo ("carta", "bancomat", "contanti", "bonifico"), persona e situazione
// ("debito mamma", "pagato da babbo", "prestato a luca", "regalo nonna"), entrate ("entrata", "+50", "ricevuto").

import { oggi, piuGiorni, dataDa, isoDa, leggiData, GIORNI } from './date.js';
import { chiaveEsercente, senzaAccenti, DIZIONARIO, indiceStorico, titolo } from './esercenti.js';
import { indiceCategorie } from './categorie.js';

// Parole che portano a una categoria (se non c'è un esercente che lo dica già)
const PAROLE = {
  'Alimentari': 'spesa pane latte frutta verdura pasta carne pesce uova acqua biscotti supermercato alimentari colazione cornetto brioche caffe cappuccino panino piadina focaccia schiacciata merenda pranzo cibo',
  'Salute': 'farmacia medicine medicina farmaco farmaci visita dottore medico dentista ticket analisi occhiali lenti tachipirina',
  'Abbigliamento': 'maglia maglietta felpa pantaloni jeans scarpe giacca giubbotto calzini vestiti camicia cappello sciarpa guanti',
  'Università e studio': 'libro libri fotocopie fotocopia quaderno quaderni penna penne cancelleria tasse universita dispense stampa stampe evidenziatore calcolatrice',
  'Sport': 'palestra piscina calcetto corsa tennis padel abbonamento-palestra',
  'Hobby': 'hobby',
  'Svago e giochi': 'cinema pizza pizzeria ristorante aperitivo spritz birra pub discoteca serata concerto gioco giochi videogioco gelato kebab sushi',
  'Informatica': 'cavo caricatore mouse tastiera cuffie computer pc telefono cellulare ricarica-telefono app software chiavetta',
  'Trasporti': 'treno bus autobus tram biglietto benzina carburante parcheggio taxi metro abbonamento-bus monopattino',
  'Viaggi': 'volo aereo albergo hotel ostello vacanza viaggio',
  'Regali': 'regalo regali compleanno',
  'Banca e commissioni': 'commissione commissioni canone bollo',
};
const SOTTO_PAROLE = { 'Hobby|Lego': 'lego', 'Hobby|Foto': 'foto pellicola rullino fotocamera obiettivo', 'Hobby|Musica': 'musica corde plettro spartito strumento' };

const SIT = [
  // prima le frasi "al contrario": qualcuno presta o ridà a me
  [/\b(mi ha prestato|mi hanno prestato|mi presta|mi ha anticipato|mi ha dato in prestito|prestito da|prestati da|prestato da)\b\s*(?:da|dal|dalla)?\s*/, 'Debito'],
  [/\b(mi ha ridato|mi ha ridati|mi ha restituito|mi ha reso|mi ha ridato i soldi|ridati da|ridato da|restituiti da|restituito da|resi da)\b\s*(?:da|dal|dalla)?\s*/, 'Restituito'],
  [/\b(sdebito|ridato|ridata|ridati|ridate|ho reso|reso|resi|restituisco|ho restituito|restituiti)\b\s*(?:a|ad|al|alla)?\s*/, 'Sdebito'],
  [/\b(debito|devo)\b\s*(?:a|ad|al|alla|con|verso)?\s*/, 'Debito'],
  [/\b(prestato|presto|prestito)\b\s*(?:a|ad|al|alla)?\s*/, 'Prestato'],
  [/\b(restituito|mi ha ridato|mi ha restituito|ridati da)\b\s*(?:da|dal|dalla)?\s*/, 'Restituito'],
  [/\b(pagato da|offerto da|me l'ha pagato|me l'ha offerto|offerto|pagato)\b\s*(?:da|dal|dalla)?\s*/, 'Pagato da altri'],
  [/\b(regalo da|regalato da|regalo di|regalo ricevuto da|mi ha regalato|regalato)\b\s*(?:da|dal|dalla)?\s*/, 'Regalo ricevuto'],
];
// Entrate: parole che portano a una categoria di entrata (solo se la categoria esiste)
export const PAROLE_ENTRATE = {
  'Lavoro': 'ripetizioni ripetizione stipendio lavoro lavoretto paga babysitter tirocinio',
  'Famiglia': 'paghetta genitori famiglia mamma babbo',
  'Borse di studio': 'borsa dsu',
  'Regali in denaro': 'regalo regalati compleanno natale',
};
const PERSONE_COMUNI = { mamma: 'Mamma', mami: 'Mamma', babbo: 'Babbo', papa: 'Babbo', papà: 'Babbo', nonna: 'Nonna', nonno: 'Nonno', zia: 'Zia', zio: 'Zio' };
const NUMERI = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, cento: 100 };

export function leggiFrase(testo, modello, { quando = oggi() } = {}) {
  const originale = String(testo || '').trim();
  let s = ' ' + senzaAccenti(originale).toLowerCase().replace(/€/g, ' euro ')
    .replace(/[;:!?"()]|,(?!\d)|(?<!\d),|\.(?!\d)/g, ' ') // punteggiatura (ma non la virgola dei decimali)
    .replace(/\s+/g, ' ') + ' ';
  const r = { importo: null, tipo: 'Uscita', data: quando, esercente: '', categoria: '', sottocategoria: '', nome: '', metodo: '', conto: '', persona: '', situazione: '', note: '', dubbi: [] };
  const togli = re => { s = s.replace(re, ' '); };

  // entrata?
  if (/(^|\s)\+\s*\d/.test(s) || /\b(entrata|ricevuto|ricevuti|incasso|stipendio|paghetta)\b/.test(s)) {
    r.tipo = 'Entrata'; togli(/\b(entrata|ricevuto|ricevuti|incasso)\b/g); s = s.replace(/(^|\s)\+\s*(?=\d)/, ' ');
  }
  if (/\brimborso\b/.test(s)) { r.tipo = 'Rimborso'; togli(/\brimborso\b/g); }
  if (/\bprelievo|prelevato|bancomat\s+\d/.test(s) && !/\bcarta\b/.test(s)) { r.tipo = 'Trasferimento'; togli(/\b(prelievo|prelevato)\b/g); }

  // importo
  let m = s.match(/(\d+)\s*(?:euro|eur)?\s*e\s*(\d{1,2})\s*(?:centesimi|cent)?\b/);
  if (m && !/\d[.,]\d/.test(s.slice(0, m.index + 1))) { r.importo = Number(m[1]) + Number(m[2].padEnd(2, '0')) / 100; togli(m[0]); }
  if (r.importo == null) {
    m = s.match(/(\d+(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+:\d{2})\s*(euro|eur|centesimi|cent)?/);
    if (m && !/^\d{1,2}[/.-]\d{1,2}/.test(s.slice(m.index).trim())) {
      let n = m[1].replace(':', ',');
      if (/[.,]\d{3}([.,]|$)/.test(n) && !/[.,]\d{1,2}$/.test(n)) n = n.replace(/[.,]/g, '');
      n = Number(n.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
      if (/cent/.test(m[2] || '')) n /= 100;
      r.importo = n; togli(m[0]);
    }
  }
  if (r.importo == null) {
    m = s.match(/\b(un|uno|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|venti|trenta|quaranta|cinquanta|cento)\s+euro\b/);
    if (m) { r.importo = NUMERI[m[1]]; togli(m[0]); }
  }
  togli(/\b(euro|eur|centesimi)\b/g);
  if (r.importo == null) r.dubbi.push('importo');

  // data
  if (/\bl ?altro ?ieri\b|\bl'altro ieri\b/.test(s)) { r.data = piuGiorni(quando, -2); togli(/\bl ?'?altro ?ieri\b/g); }
  else if (/\bieri\b/.test(s)) { r.data = piuGiorni(quando, -1); togli(/\bieri\b/g); }
  else if (/\boggi\b/.test(s)) togli(/\boggi\b/g);
  else {
    const g = GIORNI.map(x => senzaAccenti(x)).findIndex(x => new RegExp(`\\b${x}\\b`).test(s));
    if (g >= 0) {
      const d = dataDa(quando); let diff = (d.getDay() - g + 7) % 7; if (diff === 0) diff = 7;
      r.data = piuGiorni(quando, -diff); togli(new RegExp(`\\b(scorso|scorsa)?\\s*${senzaAccenti(GIORNI[g])}\\s*(scorso|scorsa)?\\b`));
    } else {
      m = s.match(/\b(?:il|del)?\s*(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/);
      if (m) {
        const d = leggiData(m[0].replace(/^\s*(il|del)\s*/, '').trim(), { annoPredefinito: Number(quando.slice(0, 4)) });
        if (d) { r.data = d > quando ? leggiData(m[0].replace(/^\s*(il|del)\s*/, '').trim(), { annoPredefinito: Number(quando.slice(0, 4)) - 1 }) || d : d; togli(m[0]); }
      } else if ((m = s.match(/\b(?:il|del)\s+(\d{1,2})\b(?!\s*(?:euro|[.,]))/))) {
        const d = dataDa(quando); const g2 = Number(m[1]);
        if (g2 >= 1 && g2 <= 31) {
          let x = new Date(d.getFullYear(), d.getMonth(), g2, 12);
          if (isoDa(x) > quando) x = new Date(d.getFullYear(), d.getMonth() - 1, g2, 12);
          r.data = isoDa(x); togli(m[0]);
        }
      }
    }
  }

  // metodo
  if (/\b(carta|bancomat|pos|apple pay|contactless)\b/.test(s)) { r.metodo = 'Carta'; r.conto = 'Intesa'; togli(/\b(con (la )?)?(carta|bancomat|pos|apple pay|contactless)\b/g); }
  else if (/\b(contanti|cash)\b/.test(s)) { r.metodo = 'Contanti'; r.conto = 'Contanti'; togli(/\b(in |con )?(contanti|cash)\b/g); }
  else if (/\bbonifico\b/.test(s)) { r.metodo = 'Bonifico'; r.conto = 'Intesa'; togli(/\b(con |col |un )?bonifico\b/g); }

  // persona e situazione
  const nomiPersone = new Map();
  for (const p of modello.persone) if (p.nome) nomiPersone.set(senzaAccenti(p.nome).toLowerCase(), p.nome);
  for (const mv of modello.movimenti.values()) if (mv.persona) nomiPersone.set(senzaAccenti(mv.persona).toLowerCase(), mv.persona);
  for (const [k, v] of Object.entries(PERSONE_COMUNI)) if (!nomiPersone.has(k)) nomiPersone.set(k, v);
  for (const [re, sit] of SIT) {
    const mm = s.match(new RegExp(re.source + '([a-z]+)?'));
    if (!mm) continue;
    const parola = mm[mm.length - 1];
    r.situazione = sit;
    if (parola && nomiPersone.has(parola)) { r.persona = nomiPersone.get(parola); togli(mm[0]); }
    else if (parola && !['il', 'la', 'lo', 'le', 'per', 'un', 'una'].includes(parola) && parola.length > 2) { r.persona = titolo(parola); togli(mm[0]); }
    else togli(new RegExp(re.source));
    break;
  }
  if (!r.persona) {
    for (const [k, v] of nomiPersone) if (new RegExp(`\\b${k}\\b`).test(s) && r.situazione) { r.persona = v; togli(new RegExp(`\\b(a |da |con )?${k}\\b`)); break; }
  }
  // "con Luca" senza situazione: solo una nota (era con me), non un debito
  if (!r.situazione) {
    const mc = s.match(/\bcon ([a-z]+)\b/);
    if (mc && nomiPersone.has(mc[1])) { r.note = `con ${nomiPersone.get(mc[1])}`; togli(mc[0]); }
  }
  if (['Sdebito', 'Prestato', 'Restituito'].includes(r.situazione)) r.tipo = 'Trasferimento';
  if (r.situazione === 'Debito' && !r.categoria && /\b(prestato|prestito|soldi)\b/.test(originale.toLowerCase())) r.tipo = 'Trasferimento';
  if (['Debito', 'Pagato da altri', 'Regalo ricevuto'].includes(r.situazione) && r.tipo === 'Uscita') { r.conto = ''; r.metodo = r.metodo || 'Altro'; }

  // esercente: tra quelli usati (anche con più parole) e il dizionario
  const storico = indiceStorico(modello);
  const parole = s.split(/\s+/).filter(Boolean);
  const candidati = [...storico.values()].map(x => ({ nome: x.esercente, k: chiaveEsercente(x.esercente), cat: x.categoria, sotto: x.sottocategoria, n: x.n }))
    .concat(DIZIONARIO.filter(d => d.nome).map(d => ({ nome: d.nome, k: chiaveEsercente(d.nome), cat: d.categoria, sotto: d.sottocategoria, n: 0 })));
  candidati.sort((a, b) => b.k.length - a.k.length || b.n - a.n);
  const testoK = ' ' + parole.join(' ') + ' ';
  const trovato = candidati.find(c => c.k.length >= 2 && testoK.includes(' ' + c.k + ' '))
    || candidati.find(c => c.k.length >= 4 && parole.some(p => p.length >= 4 && c.k.split(' ')[0].startsWith(p)));
  if (trovato) {
    r.esercente = trovato.nome;
    if (testoK.includes(' ' + trovato.k + ' ')) s = (' ' + parole.join(' ') + ' ').replace(' ' + trovato.k + ' ', ' ');
    else s = ' ' + parole.filter(p => !(p.length >= 4 && trovato.k.split(' ')[0].startsWith(p))).join(' ') + ' ';
  }

  // categoria: per nome di categoria o sottocategoria, poi parole chiave, poi dall'esercente
  const cats = indiceCategorie(modello.categorie);
  const elenco = r.tipo === 'Entrata' ? cats.entrate : cats.uscite;
  const rest = () => s.split(/\s+/).filter(Boolean);
  for (const c of elenco) {
    for (const sc of cats.sotto(c.nome)) {
      const k = chiaveEsercente(sc.nome);
      if (new RegExp(`\\b${k}\\b`).test(s)) { r.categoria = c.nome; r.sottocategoria = sc.nome; break; }
    }
    if (r.categoria) break;
  }
  if (!r.categoria) for (const c of elenco) {
    const k = chiaveEsercente(c.nome), primo = k.split(' ')[0];
    if (new RegExp(`\\b${k}\\b`).test(s) || (primo.length >= 5 && new RegExp(`\\b${primo}\\b`).test(s))) { r.categoria = c.nome; s = s.replace(new RegExp(`\\b${k}\\b`), ' '); break; }
  }
  if (!r.categoria && r.tipo === 'Entrata') {
    const imparate = paroleImparate(modello, 'Entrata');
    for (const p of rest()) { const x = imparate.get(p); if (x) { [r.categoria, r.sottocategoria] = x.split('|'); break; } }
    if (!r.categoria) for (const [c, v] of Object.entries(PAROLE_ENTRATE)) if (elenco.some(e => e.nome === c) && rest().some(p => v.split(' ').includes(p))) { r.categoria = c; break; }
  }
  if (!r.categoria && r.tipo !== 'Entrata') {
    // parole dello storico (nomi dei movimenti già segnati), poi il dizionario delle parole
    const imparate = paroleImparate(modello);
    for (const p of rest()) {
      const x = imparate.get(p);
      if (x) { [r.categoria, r.sottocategoria] = x.split('|'); break; }
    }
    if (!r.categoria) {
      for (const [k, v] of Object.entries(SOTTO_PAROLE)) if (rest().some(p => v.split(' ').includes(p))) { [r.categoria, r.sottocategoria] = k.split('|'); break; }
    }
    if (!r.categoria) {
      for (const [c, v] of Object.entries(PAROLE)) if (rest().some(p => v.split(' ').includes(p))) { r.categoria = c; break; }
    }
  }
  if (!r.categoria && trovato?.cat) { r.categoria = trovato.cat; r.sottocategoria = trovato.sotto || ''; }
  if (r.categoria && trovato?.cat === r.categoria && !r.sottocategoria) r.sottocategoria = trovato.sotto || '';
  if (r.tipo === 'Trasferimento') r.categoria = '';
  else if (!r.categoria) r.dubbi.push('categoria');
  if (r.categoria && !elenco.some(c => c.nome === r.categoria) && r.tipo !== 'Entrata') {
    if (!cats.uscite.some(c => c.nome === r.categoria)) { r.categoria = ''; r.dubbi.push('categoria'); }
  }

  // il resto è il nome
  const restoParole = rest().filter(p => !['a', 'al', 'alla', 'da', 'dal', 'dalla', 'di', 'per', 'il', 'la', 'lo', 'le', 'i', 'con', 'e', 'ho', 'speso', 'pagato', 'comprato', 'preso'].includes(p));
  const nome = restoParole.filter(p => !['mi', 'ha', 'hanno', 'soldi'].includes(p) || r.tipo !== 'Trasferimento').join(' ').trim();
  const p = r.persona || 'qualcuno';
  const nomeSit = r.tipo === 'Trasferimento' ? { Debito: `Prestito da ${p}`, Sdebito: `Ridati a ${p}`, Prestato: `Prestati a ${p}`, Restituito: `Ridati da ${p}` }[r.situazione] : '';
  r.nome = nome ? nome[0].toUpperCase() + nome.slice(1) : (r.tipo === 'Trasferimento' && /prel/.test(originale.toLowerCase()) ? 'Prelievo' : nomeSit || r.esercente || r.sottocategoria || r.categoria || '');
  if (r.tipo === 'Trasferimento' && /prel/.test(originale.toLowerCase())) { r.conto = 'Intesa'; r.verso = 'Contanti'; r.metodo = 'Carta'; r.nome = r.nome || 'Prelievo'; }
  return r;
}

// Parole usate nei nomi dei movimenti → categoria più frequente ("pane" → Alimentari)
const cacheParole = new Map(); // tipo → { versione, mappa, modello }
export function paroleImparate(modello, tipo = 'Uscita') {
  const c0 = cacheParole.get(tipo);
  if (c0 && c0.modello === modello && c0.versione === modello.versione) return c0.mappa;
  const conti = new Map();
  for (const m of modello.movimenti.values()) {
    const parti = m.righe.length ? m.righe : [m];
    for (const p of parti) {
      const cat = p.categoria || m.categoria;
      if (!cat || m.tipo !== tipo) continue;
      for (const w of chiaveEsercente(p.nome).split(' ')) {
        if (w.length < 3) continue;
        const k = cat + '|' + (p.categoria ? p.sottocategoria || '' : p.sottocategoria || m.sottocategoria || '');
        if (!conti.has(w)) conti.set(w, new Map());
        conti.get(w).set(k, (conti.get(w).get(k) || 0) + 1);
      }
    }
  }
  const mappa = new Map();
  for (const [w, c] of conti) {
    const tot = [...c.values()].reduce((a, b) => a + b, 0);
    const [k, n] = [...c.entries()].sort((a, b) => b[1] - a[1])[0];
    if (n >= 2 && n / tot >= 0.6) mappa.set(w, k);
  }
  cacheParole.set(tipo, { versione: modello.versione, mappa, modello });
  return mappa;
}
