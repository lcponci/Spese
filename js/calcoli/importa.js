// Import dell'estratto conto: per ogni riga della banca decide cosa è (spesa, prelievo, commissione, bonifico…),
// riconosce esercente e categoria, scarta i movimenti già presenti e collega quelli già segnati a mano.

import { nuovoMovimento, nuovoId } from './modello.js';
import { riconosci, indiceStorico, chiaveEsercente, chiaveRegola, indovinaEsercente, senzaAccenti } from './esercenti.js';
import { abbonamentoNoto, trovaAbbonamento, frequenzaDa, nonAbbonamenti } from './ricorrenti.js';
import { giorniTra } from './date.js';
import { arrotonda } from '../formati/csv.js';

const M = s => senzaAccenti(s).toUpperCase();
const SALVADANAIO = /ARROTONDAMENTO OPERAZION|ACCANTONAMENTO SUL SALVADANAIO/;
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

// Impronta di una riga della banca: uguale se la stessa riga compare in due estratti
export function impronta(r, k = 0) {
  const s = `${r.data}|${r.importo.toFixed(2)}|${M(r.testo).replace(/[^A-Z0-9]/g, '').slice(0, 60)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return 'b' + h.toString(36) + (k ? '-' + k : '');
}

// Mappa delle categorie di Intesa sulle mie (solo come ultimo aiuto)
const CATEGORIE_BANCA = [
  [/aliment|supermerc|spesa/i, 'Alimentari'], [/ristor|bar\b/i, 'Svago e giochi'], [/salute|farmac|medic/i, 'Salute'],
  [/abbigl|moda|scarpe/i, 'Abbigliamento'], [/istruz|libri|scuola|universit/i, 'Università e studio'], [/sport|palestr/i, 'Sport'],
  [/tempo libero|svago|spettacol|giochi|cinema/i, 'Svago e giochi'], [/elettron|tecnolog|informat|telefon/i, 'Informatica'],
  [/trasport|carburant|treni|mezzi|taxi|parchegg|auto/i, 'Trasporti'], [/viagg|vacanz|hotel|alberg/i, 'Viaggi'], [/regal/i, 'Regali'],
  [/commission|banca|bancar|canone|imposte e bolli/i, 'Banca e commissioni'],
];

function classifica(r, ctx) {
  const T = M(r.testo), imp = r.importo, val = Math.abs(imp);
  const base = { data: r.data, importo: val, conto: 'Intesa', fonte: 'intesa' };
  const ric = riconosci(r.testo, ctx);
  const daRegola = ric.fonte === 'regola';
  const conRegola = (mov, perche) => {
    if (daRegola) {
      for (const k of ['esercente', 'categoria', 'sottocategoria', 'persona', 'situazione']) if (ric[k]) mov[k] = ric[k];
      if (ric.tipo) mov.tipo = ric.tipo;
      if (['Sdebito', 'Prestato', 'Restituito'].includes(mov.situazione) || (mov.situazione === 'Debito' && !mov.categoria)) { mov.tipo = 'Trasferimento'; mov.categoria = ''; }
      return { mov, certo: true, perche: 'regola che hai già confermato' };
    }
    return { mov, ...perche };
  };

  if (/COMMISSION|COMM\.? ?PRELIEV|CANONE|IMPOSTA DI BOLLO|\bBOLLO\b|SPESE TENUTA|SPESE INVIO|COSTO OPERAZ|COSTO BONIFICO|COSTO CARTA|COMPETENZE|SPESE (?:PER )?BONIFICO|ONERI/.test(T) && imp < 0) {
    const nome = /CANONE/.test(T) ? 'Canone del conto' : /BOLLO/.test(T) ? 'Imposta di bollo' : /PRELIEV/.test(T) ? 'Commissione prelievo' : /BONIFIC/.test(T) ? 'Commissione bonifico' : /COSTO CARTA/.test(T) ? 'Costo della carta' : 'Commissione';
    return conRegola(nuovoMovimento({ ...base, tipo: 'Uscita', nome, esercente: 'Intesa Sanpaolo', categoria: 'Banca e commissioni', metodo: 'Altro' }), { certo: true, perche: 'commissione della banca' });
  }
  if (/PRELIEVO|PREL\.|\bATM\b|CASH WITHDRAWAL|PRELEV/.test(T) && imp < 0) {
    return { mov: nuovoMovimento({ ...base, tipo: 'Trasferimento', nome: 'Prelievo', verso: 'Contanti', metodo: 'Carta' }), certo: true, perche: 'prelievo: passa dal conto ai contanti' };
  }
  if (/VERSAMENTO/.test(T) && imp > 0) {
    return { mov: nuovoMovimento({ ...base, tipo: 'Trasferimento', nome: 'Versamento', conto: 'Contanti', verso: 'Intesa', metodo: 'Contanti' }), certo: true, perche: 'versamento di contanti sul conto' };
  }
  if (/INTERESSI CREDITORI|INTERESSI A CREDITO|COMPETENZE A CREDITO/.test(T) && imp > 0) {
    return { mov: nuovoMovimento({ ...base, tipo: 'Entrata', nome: 'Interessi', esercente: 'Intesa Sanpaolo', categoria: 'Altre entrate', metodo: 'Altro' }), certo: true, perche: 'interessi della banca' };
  }
  const bonifico = /BONIFICO|GIROCONTO|\bSEPA\b|ISTANTANEO|SCT\b|EMOLUMENTI|STIPENDIO|ACCREDITO BEU|ACCREDITO EMOLUMENTI/.test(T);
  const carta = /\bPOS\b|PAGAMENTO|ACQUISTO|\bCARTA\b|APPLE PAY|GOOGLE PAY|CONTACTLESS|E-COMMERCE|ECOMMERCE/.test(T);
  if (imp > 0 && !bonifico && (carta || /STORNO|RIMBORSO|REFUND|\bRESO\b|ANNULL/.test(T))) {
    // soldi indietro da un negozio: rimborso, collegato alla spesa se la trovo
    const es = ric.esercente;
    const k = chiaveEsercente(es);
    const spesa = [...ctx.modello.movimenti.values()]
      .filter(m => m.tipo === 'Uscita' && m.importo >= val - 0.01 && m.data <= r.data && giorniTra(m.data, r.data) <= 120 && (k && chiaveEsercente(m.esercente) === k))
      .sort((a, b) => Math.abs(a.importo - val) - Math.abs(b.importo - val) || (a.data < b.data ? 1 : -1))[0];
    return conRegola(nuovoMovimento({ ...base, tipo: 'Rimborso', nome: 'Rimborso' + (es ? ' ' + es : ''), esercente: es, categoria: spesa?.categoria || ric.categoria, sottocategoria: spesa ? spesa.sottocategoria : ric.sottocategoria, collegato: spesa?.id || '', metodo: 'Carta' }),
      { certo: Boolean(spesa), perche: spesa ? `rimborso della spesa del ${spesa.data}` : 'rimborso: non trovo la spesa da collegare' });
  }
  if (bonifico || (imp > 0)) {
    const controparte = indovinaEsercente(r.testo);
    const mov = nuovoMovimento({ ...base, tipo: imp > 0 ? 'Entrata' : 'Uscita', nome: (imp > 0 ? 'Bonifico da ' : 'Bonifico a ') + (controparte || '?'), esercente: imp < 0 ? controparte : '', metodo: 'Bonifico', categoria: '' });
    if (imp > 0 && /STIPENDIO|EMOLUMENTI/.test(T)) { mov.categoria = 'Lavoro'; mov.nome = 'Stipendio'; }
    const x = conRegola(mov, { certo: false, perche: imp > 0 ? 'soldi in arrivo: entrata, debito, restituzione o regalo?' : 'bonifico in uscita: spesa, sdebito o prestito?' });
    if (daRegola && imp > 0 && x.mov.tipo === 'Uscita') x.mov.tipo = 'Entrata';
    return x;
  }
  // spesa con la carta o addebito diretto
  const sdd = /ADDEBITO DIRETTO|\bSDD\b|\bRID\b|ADDEBITO SEPA/.test(T);
  let categoria = ric.categoria, sotto = ric.sottocategoria, perche = '';
  if (ric.fonte === 'regola') perche = 'regola che hai già confermato';
  else if (ric.fonte === 'storico') perche = `come le altre volte da ${ric.esercente}`;
  else if (ric.fonte === 'dizionario' && categoria) perche = 'esercente conosciuto';
  if (!categoria && r.categoriaBanca) {
    const c = CATEGORIE_BANCA.find(([re]) => re.test(r.categoriaBanca));
    if (c) { categoria = c[1]; sotto = ''; perche = `categoria della banca («${r.categoriaBanca}»)`; }
  }
  const mov = nuovoMovimento({ ...base, tipo: 'Uscita', nome: ric.esercente || 'Spesa', esercente: ric.esercente, categoria, sottocategoria: sotto, metodo: sdd ? 'Altro' : 'Carta' });
  return conRegola(mov, { certo: Boolean(categoria && mov.esercente), perche: categoria ? perche : 'non so in che categoria metterla', sdd });
}

// righe: dall'estratto (leggiFileBanca). → { proposte, riepilogo }
export function analizza(righe, modello) {
  const storico = indiceStorico(modello);
  const ctx = { regole: modello.regole, storico, modello };
  const esistenti = [...modello.movimenti.values()];
  const perRif = new Map();
  for (const m of esistenti) for (const x of (m.rif || '').split(' ').filter(Boolean)) perRif.set(x, m);
  const usati = new Set();
  const visti = new Map();
  const nuoviAbbonamenti = new Map();
  const esclusi = nonAbbonamenti(modello);
  const salvadanaio = new Map();
  const proposte = [];
  for (const r of righe) {
    const base = impronta(r);
    const k = visti.get(base) || 0; visti.set(base, k + 1);
    const rif = impronta(r, k);
    const p = { banca: r, rif, stato: 'nuovo', certo: false, perche: '', avviso: '', includi: true };
    // 1. già importata (stessa impronta)
    const uguale = perRif.get(rif);
    if (uguale) { Object.assign(p, { stato: 'doppione', esistente: uguale, includi: false, perche: 'già importato' }); proposte.push(p); continue; }
    // arrotondamenti messi nel Salvadanaio: uno per pagamento, li raccolgo in un movimento al mese
    if (SALVADANAIO.test(M(r.testo))) {
      const mm = r.data.slice(0, 7);
      if (!salvadanaio.has(mm)) salvadanaio.set(mm, []);
      salvadanaio.get(mm).push({ r, rif });
      continue;
    }
    const { mov, certo, perche, sdd } = classifica(r, ctx);
    mov.id = 'i' + rif.slice(1); mov.rif = rif;
    Object.assign(p, { mov, certo, perche, sdd, originale: { esercente: mov.esercente, categoria: mov.categoria, sottocategoria: mov.sottocategoria, tipo: mov.tipo, persona: mov.persona, situazione: mov.situazione } });
    // 2. stessa riga da un estratto precedente, ma scritta in modo diverso (es. prima "non contabilizzata")
    const quasi = esistenti.find(m => m.rif && !usati.has(m.id) && Math.abs(m.importo - mov.importo) < 0.005 && Math.abs(giorniTra(m.data, r.data)) <= 3
      && m.tipo === mov.tipo && (chiaveEsercente(m.esercente) === chiaveEsercente(mov.esercente) || M(m.nome) === M(mov.nome)));
    if (quasi) { usati.add(quasi.id); Object.assign(p, { stato: 'doppione', esistente: quasi, includi: false, perche: 'probabilmente già importato (stesso importo e giorno vicino)' }); proposte.push(p); continue; }
    // 3. già segnata a mano (o da Notion) con la carta o il bonifico
    const amano = esistenti.filter(m => !m.rif && !usati.has(m.id) && Math.abs(m.importo - mov.importo) < 0.005
      && (m.conto === 'Intesa' || ['Carta', 'Bonifico'].includes(m.metodo)) && segnoCompatibile(m, mov)
      && giorniTra(m.data, r.data) >= -2 && giorniTra(m.data, r.data) <= 6)
      .sort((a, b) => (chiaveEsercente(b.esercente) === chiaveEsercente(mov.esercente)) - (chiaveEsercente(a.esercente) === chiaveEsercente(mov.esercente))
        || Math.abs(giorniTra(a.data, r.data)) - Math.abs(giorniTra(b.data, r.data)))[0];
    if (amano) { usati.add(amano.id); Object.assign(p, { stato: 'gia-segnato', esistente: amano, perche: `già segnato a mano il ${amano.data}: lo collego alla banca` }); proposte.push(p); continue; }
    // 4. forse l'avevo segnata come contanti per sbaglio
    const contanti = esistenti.find(m => m.conto === 'Contanti' && m.tipo === 'Uscita' && Math.abs(m.importo - mov.importo) < 0.005 && Math.abs(giorniTra(m.data, r.data)) <= 3);
    if (contanti && mov.tipo === 'Uscita') { p.avviso = `C'è una spesa uguale segnata in contanti il ${contanti.data} («${contanti.nome}»): se è la stessa, togli la spunta.`; p.certo = false; p.sospetto = contanti; }
    // abbonamenti
    if (mov.tipo === 'Uscita') {
      const ab = trovaAbbonamento(modello, mov);
      if (ab) { mov.ricorrenza = ab.id; p.abbonamento = { id: ab.id, nome: ab.nome }; }
      else if (!esclusi.has(chiaveEsercente(mov.esercente))) {
        const noto = abbonamentoNoto(`${mov.esercente} ${r.testo}`);
        if (noto || sdd || /CANONE/.test(M(r.testo))) {
          const kE = chiaveEsercente(mov.esercente || noto?.nome);
          if (!nuoviAbbonamenti.has(kE)) nuoviAbbonamenti.set(kE, { id: 'r' + kE.replace(/\s+/g, '-').slice(0, 20), nome: noto?.nome || mov.esercente || mov.nome, esercente: mov.esercente || noto?.nome, importo: mov.importo, frequenza: noto?.frequenza || 'mensile', categoria: mov.categoria, sottocategoria: mov.sottocategoria, conto: 'Intesa', metodo: mov.metodo, attivo: 'sì', origine: 'auto', cerca: chiaveRegola(r.testo), note: '', prossimo: '' });
          const nuovo = nuoviAbbonamenti.get(kE);
          if (mov.data > (nuovo.ultimaData || '')) { nuovo.ultimaData = mov.data; nuovo.importo = mov.importo; }
          mov.ricorrenza = nuovo.id; p.abbonamento = { id: nuovo.id, nome: nuovo.nome, nuovo: true };
        }
      }
    }
    proposte.push(p);
  }
  for (const [mm, lista] of salvadanaio) {
    const totale = arrotonda(lista.reduce((t, x) => t + x.r.importo, 0));
    const data = lista.map(x => x.r.data).sort().at(-1);
    const rif = lista.map(x => x.rif).join(' ');
    const id = 'i' + lista[0].rif.slice(1) + 's';
    const nome = `Salvadanaio: arrotondamenti di ${MESI[Number(mm.slice(5)) - 1]}`;
    const verso = totale < 0 ? { conto: 'Intesa', verso: 'Salvadanaio' } : { conto: 'Salvadanaio', verso: 'Intesa' };
    proposte.push({
      banca: { data, importo: totale, testo: `${lista.length} arrotondamenti delle spese messi nel Salvadanaio` }, rif, stato: 'nuovo', certo: true, includi: true, nonImparare: true,
      perche: 'risparmi: passano dal conto al Salvadanaio, non sono spese', avviso: '',
      mov: nuovoMovimento({ id, data, tipo: 'Trasferimento', importo: Math.abs(totale), nome, ...verso, metodo: 'Altro', fonte: 'intesa', rif }),
    });
  }
  // ricorrenze scoperte dalle date (stesso esercente, importo simile, a intervalli regolari)
  const perEsercente = new Map();
  for (const p of proposte) if (p.stato === 'nuovo' && p.mov.tipo === 'Uscita' && !p.mov.ricorrenza && p.mov.esercente) {
    const k = chiaveEsercente(p.mov.esercente);
    if (!perEsercente.has(k)) perEsercente.set(k, []);
    perEsercente.get(k).push(p);
  }
  for (const [k, lista] of perEsercente) {
    if (esclusi.has(k)) continue;
    const vecchi = esistenti.filter(m => m.tipo === 'Uscita' && !m.ricorrenza && chiaveEsercente(m.esercente) === k);
    const ultimo = lista[lista.length - 1].mov;
    if (ultimo.categoria === 'Banca e commissioni' && !/CANONE/.test(M(ultimo.nome))) continue; // le commissioni non sono abbonamenti
    const tutti = [...vecchi, ...lista.map(p => p.mov)];
    const simili = tutti.filter(m => Math.abs(m.importo - ultimo.importo) <= Math.max(0.5, ultimo.importo * 0.03));
    if (simili.length < 3) continue;
    // in un negozio dove compro spesso cose diverse (es. il supermercato) qualche importo uguale capita per caso
    const daPrima = simili.map(m => m.data).sort()[0];
    if (simili.length / tutti.filter(m => m.data >= daPrima).length < 0.6) continue;
    const freq = frequenzaDa(simili.map(m => m.data).sort(), { severo: true });
    if (!freq) continue;
    const ab = { id: 'r' + k.replace(/\s+/g, '-').slice(0, 20), nome: ultimo.esercente, esercente: ultimo.esercente, importo: ultimo.importo, frequenza: freq, categoria: ultimo.categoria, sottocategoria: ultimo.sottocategoria, conto: 'Intesa', metodo: ultimo.metodo, attivo: 'sì', origine: 'auto', cerca: '', note: '', prossimo: '' };
    nuoviAbbonamenti.set(k, ab);
    for (const p of lista) if (simili.includes(p.mov)) { p.mov.ricorrenza = ab.id; p.abbonamento = { id: ab.id, nome: ab.nome, nuovo: true }; }
    ab.vecchiDaCollegare = vecchi.filter(m => simili.includes(m)).map(m => m.id);
  }
  for (const p of proposte) if (p.stato === 'nuovo' && !p.certo && !p.avviso) p.includi = true;
  const conta = f => proposte.filter(f).length;
  return {
    proposte,
    abbonamenti: [...nuoviAbbonamenti.values()].filter(a => !modello.ricorrenti.some(r => r.id === a.id)),
    riepilogo: {
      totale: proposte.length, nuovi: conta(p => p.stato === 'nuovo'), daControllare: conta(p => p.stato === 'nuovo' && !p.certo),
      doppioni: conta(p => p.stato === 'doppione'), giaSegnati: conta(p => p.stato === 'gia-segnato'),
    },
  };
}

function segnoCompatibile(m, mov) {
  const esce = x => x.tipo === 'Uscita' || (x.tipo === 'Trasferimento' && (x.verso || ['Sdebito', 'Prestato'].includes(x.situazione)));
  return esce(m) === esce(mov);
}

// Dalle proposte confermate alle operazioni da salvare.
// impara: crea le regole per i movimenti che l'utente ha controllato o corretto.
export function operazioni(analisi, modello, { impara = true } = {}) {
  const ops = [];
  const regole = new Map(modello.regole.map(r => [r.cerca, r]));
  const usati = new Set();
  for (const p of analisi.proposte) {
    if (!p.includi || p.stato === 'doppione') continue;
    if (p.stato === 'gia-segnato') {
      const m = structuredClone(p.esistente);
      m.rif = [m.rif, p.rif].filter(Boolean).join(' ');
      m.conto = m.conto || 'Intesa';
      if (!m.esercente && p.mov.esercente) m.esercente = p.mov.esercente;
      if (!m.ricorrenza && p.mov.ricorrenza) m.ricorrenza = p.mov.ricorrenza;
      ops.push({ t: 'mov', v: m });
      if (m.ricorrenza) usati.add(m.ricorrenza);
      continue;
    }
    const mov = structuredClone(p.mov);
    mov.controllare = false;
    if (mov.tipo === 'Trasferimento') mov.categoria = '';
    ops.push({ t: 'mov', v: mov });
    if (mov.ricorrenza) usati.add(mov.ricorrenza);
    if (!impara || p.banca == null || p.nonImparare) continue;
    const cambiato = ['esercente', 'categoria', 'sottocategoria', 'tipo', 'persona', 'situazione'].some(k => (p.originale?.[k] || '') !== (mov[k] || ''));
    if (!(cambiato || !p.certo) || ['Trasferimento'].includes(mov.tipo) && !mov.persona) continue;
    const bon = /BONIFIC|GIROCONTO|ISTANTANEO|SEPA/.test(M(p.banca.testo));
    const cerca = bon ? M(indovinaEsercente(p.banca.testo)) : chiaveRegola(p.banca.testo);
    if (!cerca || cerca.length < 3) continue;
    const regola = {
      id: regole.get(cerca)?.id || nuovoId('g'), cerca, esercente: bon && mov.tipo !== 'Uscita' ? '' : mov.esercente, categoria: mov.categoria, sottocategoria: mov.sottocategoria,
      tipo: bon ? mov.tipo : '', persona: mov.persona || '', situazione: mov.situazione || '', note: '',
    };
    regole.set(cerca, regola);
    ops.push({ t: 'tab', tab: 'regole', v: regola });
  }
  for (const a of analisi.abbonamenti) {
    if (!usati.has(a.id)) continue;
    const { vecchiDaCollegare = [], ultimaData, ...riga } = a;
    riga.importo = arrotonda(Number(riga.importo)).toFixed(2);
    ops.push({ t: 'tab', tab: 'ricorrenti', v: riga });
    for (const id of vecchiDaCollegare) {
      const m = modello.movimenti.get(id);
      if (m) ops.push({ t: 'mov', v: { ...structuredClone(m), ricorrenza: a.id } });
    }
  }
  return ops;
}
