// Import dello storico da Notion (export CSV del database delle spese).
// Le colonne si riconoscono per nome; per ogni valore diverso di Categoria, Circuito, Status e Tipo l'app propone
// la conversione (che l'utente può correggere prima di importare). Regole chieste dall'utente:
//   Circuito → Metodo · Status → Persona e situazione ("Debito mamma" → Debito con Mamma)
//   «Movimenti bancari» → Trasferimento o Banca e commissioni, a seconda del movimento
//   «Scuola»/«Cancelleria» → Università e studio · «Lego» → Hobby › Lego · Tipo «Abbonamento» → uscita ricorrente

import { leggiCsv, numero } from '../formati/csv.js';
import { leggiData, oggi, giorniTra } from './date.js';
import { nuovoMovimento } from './modello.js';
import { indiceCategorie } from './categorie.js';
import { senzaAccenti, titolo, DIZIONARIO, chiaveEsercente } from './esercenti.js';
import { frequenzaDa, FREQUENZE } from './ricorrenti.js';
import { PAROLE_ENTRATE } from './frase.js';

const n = s => senzaAccenti(s).toLowerCase().replace(/\s+/g, ' ').trim();
const COLONNE = {
  nome: [/^(nome|name|descrizione|spesa|titolo|cosa|voce|oggetto)$/],
  data: [/^data$/, /^date$/, /data/, /giorno|quando|date/],
  importo: [/^importo/, /^prezzo|^costo|^euro|^amount|^cifra|^totale|^valore|^spesa ?€|^€/],
  categoria: [/^categori/, /^category/, /^tag/],
  circuito: [/^circuito/, /^metodo/, /pagamento|payment/],
  status: [/^status/, /^stato/, /^situazione/],
  tipo: [/^tipo/, /^type/, /entrata.?uscita/],
  esercente: [/^esercente/, /^negozio|^luogo|^dove|^shop|^venditore|^store/],
  note: [/^note|^commento|^dettagli/],
  persona: [/^persona|^chi$/],
};
export const CAMPI_NOTION = Object.keys(COLONNE);

const PERSONE = { mamma: 'Mamma', mami: 'Mamma', madre: 'Mamma', babbo: 'Babbo', papa: 'Babbo', padre: 'Babbo', nonna: 'Nonna', nonno: 'Nonno' };
export const personaDa = s => { const k = n(s); return PERSONE[k] || (k ? titolo(s.trim()) : ''); };

// colonneScelte: { campo: nome della colonna } per correggere quelle trovate da sola
export function analizzaNotion(testo, modello, { colonneScelte = null } = {}) {
  const { colonne, righe } = leggiCsv(testo.replace(/^\uFEFF/, ''));
  if (!colonne.length) throw new Error('Il file è vuoto o non è un CSV.');
  const col = {};
  const libere = new Set(colonne);
  if (colonneScelte) for (const [campo, c] of Object.entries(colonneScelte)) if (c && colonne.includes(c)) { col[campo] = c; libere.delete(c); }
  for (const campo of CAMPI_NOTION) {
    if (colonneScelte && campo in colonneScelte) continue;
    for (const re of COLONNE[campo]) {
      const c = colonne.find(x => libere.has(x) && re.test(n(x)));
      if (c) { col[campo] = c; libere.delete(c); break; }
    }
  }
  if (!col.nome) col.nome = colonne[0];
  if (!col.data || !col.importo) throw new Error(`Non trovo le colonne della data e dell'importo. Colonne nel file: ${colonne.join(', ')}.`);
  const valori = {};
  for (const campo of ['categoria', 'circuito', 'status', 'tipo']) {
    valori[campo] = new Map();
    if (!col[campo]) continue;
    for (const r of righe) {
      // Notion separa con la virgola i valori multipli: tengo il primo
      const v = (r[col[campo]] || '').split(/,\s*/)[0].trim();
      if (!valori[campo].has(v)) valori[campo].set(v, { n: 0, a: proponi(campo, v, modello) });
      valori[campo].get(v).n++;
    }
  }
  return { colonne, col, righe, valori };
}

function proponi(campo, v, modello) {
  const k = n(v);
  if (campo === 'circuito') {
    if (!k) return '';
    if (/contant|cash|monete/.test(k)) return 'Contanti';
    if (/bonific/.test(k)) return 'Bonifico';
    if (/carta|bancomat|visa|master|debit|pos|apple|google pay|intesa|maestro/.test(k)) return 'Carta';
    return 'Altro';
  }
  if (campo === 'status') return situazioneDa(v);
  if (campo === 'tipo') {
    if (/abbonament|ricorrent/.test(k)) return { tipo: 'Uscita', ricorrente: true };
    if (/entrat|guadagn|ricevut|incass/.test(k)) return { tipo: 'Entrata' };
    if (/rimbors/.test(k)) return { tipo: 'Rimborso' };
    if (/trasfer|preliev|giroconto/.test(k)) return { tipo: 'Trasferimento' };
    return { tipo: k ? 'Uscita' : '' };
  }
  // categoria
  const cats = indiceCategorie(modello.categorie);
  if (!k) return { categoria: '' };
  if (/movimenti bancari|movimento bancario|banca/.test(k) && !/commission/.test(k)) return { speciale: 'banca' };
  if (/scuola|cancelleria|universit|studio/.test(k)) return { categoria: 'Università e studio' };
  for (const c of [...cats.uscite, ...cats.entrate]) {
    if (n(c.nome) === k) return { categoria: c.nome };
    for (const s of cats.sotto(c.nome)) if (n(s.nome) === k) return { categoria: c.nome, sottocategoria: s.nome };
  }
  const SIN = [
    [/cibo|spesa|supermerc|aliment|mangiare|pranzo|cena|colazione|bar\b/, 'Alimentari'], [/vestit|abbigl|scarpe/, 'Abbigliamento'],
    [/trasport|treno|bus|benzin|mezzi/, 'Trasporti'], [/tecnolog|elettron|informat|computer|telefon/, 'Informatica'],
    [/gioc|svago|divertiment|uscit|cinema|ristorant|pizz/, 'Svago e giochi'], [/viagg|vacanz/, 'Viaggi'], [/regal/, 'Regali'],
    [/salute|farmac|medic|dottor/, 'Salute'], [/sport|palestr/, 'Sport'], [/hobby/, 'Hobby'], [/commission|canone/, 'Banca e commissioni'],
    [/paghett|famiglia/, 'Famiglia'], [/lavor|stipend|ripetizion/, 'Lavoro'], [/borsa/, 'Borse di studio'], [/altr/, 'Altro'],
  ];
  const s = SIN.find(([re]) => re.test(k));
  if (s) return { categoria: s[1] };
  return { categoria: 'Altro', sconosciuta: true };
}

export function situazioneDa(v) {
  const k = n(v);
  if (!k) return { situazione: '', persona: '' };
  const SIT = [
    [/^sdebit[oi]\s*(con|a|al|alla|verso)?\s*/, 'Sdebito'], [/^debit[oi]\s*(con|a|al|alla|verso)?\s*/, 'Debito'],
    [/^prest(ato|ito|iti)\s*(a|al|alla)?\s*/, 'Prestato'], [/^restitu(ito|zione|iti)\s*(da|dal|dalla)?\s*/, 'Restituito'],
    [/^pagato da\s*/, 'Pagato da altri'], [/^offert[oa] da\s*/, 'Pagato da altri'], [/^pagato\s+/, 'Pagato da altri'],
    [/^regal[oi]\s*(ricevut[oi])?\s*(da|dal|dalla|di)?\s*/, 'Regalo ricevuto'],
  ];
  for (const [re, sit] of SIT) {
    const m = k.match(re);
    if (m) {
      const resto = v.trim().slice(m[0].length).trim();
      return { situazione: sit, persona: personaDa(resto) || (sit === 'Pagato da altri' || sit === 'Regalo ricevuto' ? '' : '') };
    }
  }
  return { situazione: '', persona: '', sconosciuta: true };
}

const hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };

// analisi (con eventuali correzioni dell'utente in analisi.valori[campo].get(v).a) → { movimenti, abbonamenti, problemi }
export function convertiNotion(analisi, modello) {
  const { col, righe, valori } = analisi;
  const movimenti = [], problemi = [], ricorrenti = new Map();
  const visti = new Map();
  righe.forEach((r, i) => {
    const prendi = campo => (col[campo] ? (r[col[campo]] || '').trim() : '');
    const primo = campo => prendi(campo).split(/,\s*/)[0].trim();
    const nome = prendi('nome');
    const data = leggiData(prendi('data'));
    const grezzo = numero(prendi('importo'));
    if (!data || grezzo == null) { problemi.push({ riga: i + 2, nome, motivo: !data ? `data non leggibile («${prendi('data')}»)` : `importo non leggibile («${prendi('importo')}»)` }); return; }
    if (grezzo === 0) { problemi.push({ riga: i + 2, nome, motivo: 'importo zero: saltato' }); return; }
    const cat = valori.categoria.get(primo('categoria'))?.a || { categoria: '' };
    const metodo = valori.circuito.get(primo('circuito'))?.a ?? '';
    const st = valori.status.get(primo('status'))?.a || { situazione: '', persona: '' };
    const tp = valori.tipo.get(primo('tipo'))?.a || { tipo: '' };
    let tipo = tp.tipo || (grezzo < 0 ? 'Uscita' : 'Uscita');
    if (!tp.tipo && col.tipo == null && grezzo > 0 && cat.categoria && indiceCategorie(modello.categorie).info(cat.categoria).tipo === 'entrata') tipo = 'Entrata';
    const m = nuovoMovimento({
      data, tipo, importo: Math.abs(grezzo), nome: nome || 'Movimento', esercente: prendi('esercente'), categoria: cat.categoria || '', sottocategoria: cat.sottocategoria || '',
      metodo, conto: metodo === 'Contanti' ? 'Contanti' : metodo ? 'Intesa' : '', persona: st.persona || personaDa(prendi('persona')), situazione: st.situazione || '',
      note: prendi('note'), fonte: 'notion',
    });
    const testo = n(`${nome} ${prendi('note')}`);
    if (cat.speciale === 'banca' && !m.situazione) {
      if (/preliev|prelevat|bancomat|atm/.test(testo)) Object.assign(m, { tipo: 'Trasferimento', categoria: '', conto: 'Intesa', verso: 'Contanti', metodo: 'Carta' });
      else if (/versament/.test(testo)) Object.assign(m, { tipo: 'Trasferimento', categoria: '', conto: 'Contanti', verso: 'Intesa', metodo: 'Contanti' });
      else if (/commission|canone|bollo|spese|interess|costo|imposta/.test(testo)) Object.assign(m, { tipo: 'Uscita', categoria: 'Banca e commissioni', esercente: m.esercente || 'Intesa Sanpaolo', conto: m.conto || 'Intesa' });
      else if (Math.abs(grezzo) >= 10 && Math.abs(grezzo) % 5 === 0) Object.assign(m, { tipo: 'Trasferimento', categoria: '', conto: 'Intesa', verso: 'Contanti', metodo: 'Carta', controllare: true, note: [m.note, 'Da Notion: «Movimenti bancari», trattato come prelievo'].filter(Boolean).join(' · ') });
      else Object.assign(m, { tipo: 'Uscita', categoria: 'Banca e commissioni', conto: m.conto || 'Intesa', controllare: true, note: [m.note, 'Da Notion: «Movimenti bancari», trattato come commissione'].filter(Boolean).join(' · ') });
    }
    if (cat.sconosciuta) { m.controllare = true; m.note = [m.note, `Categoria su Notion: «${primo('categoria')}»`].filter(Boolean).join(' · '); }
    // situazioni
    if (['Sdebito', 'Prestato', 'Restituito'].includes(m.situazione)) { m.tipo = 'Trasferimento'; m.categoria = ''; m.sottocategoria = ''; }
    else if (m.situazione === 'Debito') {
      if (m.categoria && m.tipo !== 'Trasferimento' && cat.speciale !== 'banca') { m.tipo = 'Uscita'; m.conto = ''; } // qualcuno ha pagato per me
      else { m.tipo = 'Trasferimento'; m.categoria = ''; }                                                          // mi ha prestato dei soldi
    } else if (['Pagato da altri'].includes(m.situazione)) { m.tipo = 'Uscita'; m.conto = ''; }
    else if (m.situazione === 'Regalo ricevuto') {
      if (m.tipo === 'Entrata' || !m.categoria || indiceCategorie(modello.categorie).info(m.categoria).tipo === 'entrata') { m.tipo = 'Entrata'; m.categoria = m.categoria && indiceCategorie(modello.categorie).info(m.categoria).tipo === 'entrata' ? m.categoria : 'Regali in denaro'; }
      else { m.tipo = 'Uscita'; m.conto = ''; }
    }
    // senza categoria: le entrate dalle parole del nome (paghetta → Famiglia), il resto in «Altro» da controllare
    if (!m.categoria && m.tipo === 'Entrata') {
      const parole = testo.split(/[^a-z0-9]+/);
      const c = Object.entries(PAROLE_ENTRATE).find(([nomeCat, v]) => modello.categorie.some(x => x.nome === nomeCat) && parole.some(w => v.split(' ').includes(w)));
      if (c) m.categoria = c[0]; else { m.categoria = 'Altre entrate'; m.controllare = true; }
    } else if (!m.categoria && ['Uscita', 'Rimborso'].includes(m.tipo)) { m.categoria = 'Altro'; m.controllare = true; }
    if (m.tipo === 'Trasferimento' && !m.verso && !m.situazione) m.controllare = true;
    if (m.situazione && !m.persona && !['Pagato da altri', 'Regalo ricevuto'].includes(m.situazione)) m.controllare = true;
    // esercente dal nome, se è uno conosciuto ("Spesa Coop" → Coop)
    if (!m.esercente) {
      const T = ' ' + senzaAccenti(nome).toUpperCase() + ' ';
      const d = DIZIONARIO.find(x => x.nome && x.re.test(T));
      if (d) m.esercente = d.nome;
    }
    // id stabile: reimportando lo stesso file non si creano doppioni
    const base = `${data}|${m.importo}|${nome}`;
    const k = visti.get(base) || 0; visti.set(base, k + 1);
    m.id = 'n' + hash(base) + (k ? '-' + k : '');
    if (tp.ricorrente && m.tipo === 'Uscita') {
      const chiave = chiaveEsercente(m.esercente || nome);
      if (!ricorrenti.has(chiave)) ricorrenti.set(chiave, []);
      ricorrenti.get(chiave).push(m);
    }
    movimenti.push(m);
  });
  const abbonamenti = [];
  for (const [chiave, lista] of ricorrenti) {
    lista.sort((a, b) => (a.data < b.data ? -1 : 1));
    const ultimo = lista[lista.length - 1];
    // se nell'app c'è già un abbonamento dello stesso esercente, collego i movimenti a quello (niente doppioni)
    const esistente = modello.ricorrenti.find(r => chiaveEsercente(r.esercente || r.nome) === chiave);
    if (esistente) { for (const m of lista) m.ricorrenza = esistente.id; continue; }
    const id = 'r' + chiave.replace(/\s+/g, '-').slice(0, 20);
    const frequenza = frequenzaDa(lista.map(m => m.data)) || 'mensile';
    const periodo = FREQUENZE[frequenza].giorni || FREQUENZE[frequenza].mesi * 30.5;
    const finito = giorniTra(ultimo.data, oggi()) > 2.5 * periodo;   // nessun addebito da tempo: lo importo già disattivato
    abbonamenti.push({
      id, nome: ultimo.esercente || ultimo.nome, esercente: ultimo.esercente || ultimo.nome, importo: ultimo.importo.toFixed(2),
      frequenza, prossimo: '', categoria: ultimo.categoria,
      sottocategoria: ultimo.sottocategoria, conto: ultimo.conto, metodo: ultimo.metodo, attivo: finito ? 'no' : 'sì', origine: 'notion', cerca: '',
      note: finito ? `Ultimo addebito su Notion: ${ultimo.data}` : '',
    });
    for (const m of lista) m.ricorrenza = id;
  }
  const gia = new Set(modello.movimenti.keys());
  return { movimenti: movimenti.filter(m => !gia.has(m.id)), giaPresenti: movimenti.filter(m => gia.has(m.id)).length, abbonamenti: abbonamenti.filter(a => !modello.ricorrenti.some(r => r.id === a.id)), problemi };
}
