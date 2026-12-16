// Prove dei calcoli (senza browser): node strumenti/prove.mjs
import { numero, leggiCsv, scriviCsv } from '../js/formati/csv.js';
import { leggiData, piuMesi, impostaOggi, limiti, mesiNelPeriodo } from '../js/calcoli/date.js';
import { leggiModello, scriviModello, modelloVuoto, applica, nuovoMovimento } from '../js/calcoli/modello.js';
import { voci, totali, persone, contanti, speseGrandi, filtra, somma, raggruppa, mediaPrecedente } from '../js/calcoli/conti.js';
import { leggiFrase } from '../js/calcoli/frase.js';
import { leggiScontrino } from '../js/calcoli/scontrino.js';
import { riconosci, indovinaEsercente, indiceStorico } from '../js/calcoli/esercenti.js';
import { abbonamenti, totaleAbbonamenti, suggerimenti, frequenzaDa } from '../js/calcoli/ricorrenti.js';
import { creaXlsx, leggiXlsx } from '../js/formati/xlsx.js';
import { leggiFileBanca } from '../js/calcoli/intesa.js';
import { analizza, operazioni } from '../js/calcoli/importa.js';
import { analizzaNotion, convertiNotion, situazioneDa } from '../js/calcoli/notion.js';
import { generaProva } from '../js/dati/prova.js';

let ok = 0, ko = 0;
const uguale = (a, b, cosa) => {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa === sb) ok++; else { ko++; console.log(`✗ ${cosa}\n   atteso ${sb}\n   trovato ${sa}`); }
};
const vero = (x, cosa) => uguale(Boolean(x), true, cosa);
impostaOggi('2026-12-13');

// ---------------------------------------------------------------- formati
uguale([numero('4,50'), numero('€4.50'), numero('-1.234,56'), numero('1,234.56'), numero('4,50 €'), numero('12'), numero('abc'), numero('0,5')], [4.5, 4.5, -1234.56, 1234.56, 4.5, 12, null, 0.5], 'numeri');
uguale([leggiData('13/12/2026'), leggiData('2026-12-13'), leggiData('13 dicembre 2026'), leggiData('December 13, 2026'), leggiData(46369), leggiData('3/1/26'), leggiData('December 13, 2026 → December 14, 2026')],
  ['2026-12-13', '2026-12-13', '2026-12-13', '2026-12-13', '2026-12-13', '2026-01-03', '2026-12-13'], 'date');
uguale(piuMesi('2026-01-31', 1), '2026-02-28', 'fine mese');
const csv = scriviCsv({ colonne: ['a', 'b'], righe: [{ a: 'x, y', b: 'con "virgolette"' }, { a: 'riga\nnuova', b: '' }] });
uguale(leggiCsv(csv).righe, [{ a: 'x, y', b: 'con "virgolette"' }, { a: 'riga\nnuova', b: '' }], 'csv andata e ritorno');

// ---------------------------------------------------------------- modello e conti
const m = modelloVuoto();
const agg = v => applica(m, { t: 'mov', v: nuovoMovimento(v) });
agg({ id: 'a1', data: '2026-12-01', tipo: 'Uscita', importo: 20, nome: 'Spesa', esercente: 'Coop', categoria: 'Alimentari', conto: 'Contanti', metodo: 'Contanti' });
agg({ id: 'a2', data: '2026-12-02', tipo: 'Uscita', importo: 30, nome: 'Pizza', categoria: 'Svago e giochi', persona: 'Mamma', situazione: 'Debito' });           // pagato dalla mamma, la ridò
agg({ id: 'a3', data: '2026-12-03', tipo: 'Uscita', importo: 15, nome: 'Treno', categoria: 'Trasporti', persona: 'Babbo', situazione: 'Pagato da altri' });
agg({ id: 'a4', data: '2026-12-04', tipo: 'Trasferimento', importo: 30, nome: 'Sdebito', persona: 'Mamma', situazione: 'Sdebito', conto: 'Intesa', metodo: 'Bonifico' });
agg({ id: 'a5', data: '2026-12-05', tipo: 'Trasferimento', importo: 50, nome: 'Prelievo', conto: 'Intesa', verso: 'Contanti', metodo: 'Carta' });
agg({ id: 'a6', data: '2026-12-06', tipo: 'Uscita', importo: 40, nome: 'Cena', conto: 'Intesa', metodo: 'Carta', righe: [
  { nome: 'La mia parte', importo: 20, categoria: 'Svago e giochi' }, { nome: 'Parte di Luca', importo: 20, categoria: 'Svago e giochi', persona: 'Luca', situazione: 'Prestato' }] });
agg({ id: 'a7', data: '2026-12-07', tipo: 'Uscita', importo: 100, nome: 'Ordine Amazon', esercente: 'Amazon', conto: 'Intesa', metodo: 'Carta', righe: [
  { nome: 'Cuffie', importo: 60, categoria: 'Informatica' }, { nome: 'Libro', importo: 40, categoria: 'Università e studio' }] });
agg({ id: 'a8', data: '2026-12-20', tipo: 'Rimborso', importo: 60, nome: 'Reso cuffie', esercente: 'Amazon', categoria: 'Informatica', collegato: 'a7', conto: 'Intesa' });
agg({ id: 'a9', data: '2026-12-08', tipo: 'Entrata', importo: 200, nome: 'Paghetta', categoria: 'Famiglia', persona: 'Mamma', conto: 'Intesa', metodo: 'Bonifico' });
agg({ id: 'a10', data: '2026-12-09', tipo: 'Uscita', importo: 25, nome: 'Lego', categoria: 'Hobby', sottocategoria: 'Lego', persona: 'Nonna', situazione: 'Regalo ricevuto' });
agg({ id: 'a11', data: '2026-12-10', tipo: 'Trasferimento', importo: 15, nome: 'Luca mi ridà', persona: 'Luca', situazione: 'Restituito', conto: 'Contanti', metodo: 'Contanti' });
agg({ id: 'a12', data: '2026-12-10', tipo: 'Uscita', importo: 1, nome: 'Commissione', categoria: 'Banca e commissioni', conto: 'Intesa' });
const vs = voci(m);
const dic = { tipo: 'mese', mese: '2026-12' };
// pago: 20 coop + 30 pizza (debito) + 20 mia parte cena + 100 amazon - 60 reso + 1 commissione = 111
uguale(totali(vs, dic, 'pago').uscite, 111, 'quanto pago');
// costo: + 15 treno pagato dal babbo + 25 lego regalato = 151
uguale(totali(vs, dic, 'costo').uscite, 151, 'quanto costo');
uguale(totali(vs, dic, 'pago').entrate, 200, 'entrate');
uguale(raggruppa(filtra(vs, { periodo: dic, modo: 'pago' }), 'categoria').map(g => [g.chiave, g.totale]),
  [['Svago e giochi', 50], ['Università e studio', 40], ['Alimentari', 20], ['Banca e commissioni', 1], ['Informatica', 0]], 'per categoria (righe e rimborso)');
const pp = Object.fromEntries(persone(m).map(p => [p.nome, p.saldo]).sort());
uguale(pp, { Babbo: 0, Luca: 5, Mamma: 0, Nonna: 0 }, 'saldi persone');
uguale(contanti(m).saldo, 50 - 20 + 15, 'contanti senza punto di partenza');
applica(m, { t: 'imp', v: { contanti: { data: '2026-12-05', importo: 50, gia: ['a5'] } } });
uguale(contanti(m).saldo, 50 + 15, 'contanti dal punto di partenza');
uguale(speseGrandi(m, vs, 2026, 'pago', 3).map(x => [x.mov.id, x.importo]), [['a7', 40], ['a2', 30], ['a1', 20]], 'spese più grandi');
// andata e ritorno nei file
const files = scriviModello(m);
const m2 = leggiModello(files);
uguale([...m2.movimenti.values()].map(x => [x.id, x.importo, x.righe.length]), [...m.movimenti.values()].sort((a, b) => (a.data < b.data ? -1 : 1)).map(x => [x.id, x.importo, x.righe.length]).sort((a, b) => 0), 'file andata e ritorno');
uguale(totali(voci(m2), dic, 'costo').uscite, 151, 'conti uguali dopo i file');
applica(m, { t: 'rinomina', cosa: 'categoria', da: 'Svago e giochi', a: 'Svago' });
vero([...m.movimenti.values()].some(x => x.righe.some(r => r.categoria === 'Svago')) && m.categorie.some(c => c.nome === 'Svago'), 'rinomina categoria');

// ---------------------------------------------------------------- frasi
const p = generaProva();
const mp = leggiModello(p.files);
const f = (t, cosa, atteso) => { const r = leggiFrase(t, mp); uguale(Object.fromEntries(Object.keys(atteso).map(k => [k, r[k]])), atteso, `frase «${t}» ${cosa}`); };
f('4,50 coop pane', '', { importo: 4.5, esercente: 'Coop', categoria: 'Alimentari', nome: 'Pane', tipo: 'Uscita' });
f('12 lego ieri', '', { importo: 12, categoria: 'Hobby', sottocategoria: 'Lego', data: '2026-12-12' });
f('4 euro e 50 caffè', '', { importo: 4.5, categoria: 'Alimentari' });
f('debito mamma 30 pizza', '', { importo: 30, persona: 'Mamma', situazione: 'Debito', categoria: 'Svago e giochi', conto: '' });
f('prestato 20 a luca', '', { importo: 20, persona: 'Luca', situazione: 'Prestato', tipo: 'Trasferimento' });
f('+200 paghetta', '', { importo: 200, tipo: 'Entrata' });
f('prelievo 50', '', { importo: 50, tipo: 'Trasferimento', verso: 'Contanti' });
f('8,90 farmacia carta', '', { importo: 8.9, categoria: 'Salute', metodo: 'Carta', conto: 'Intesa' });
f('15 libro feltrinelli lunedì', '', { importo: 15, esercente: 'Feltrinelli', categoria: 'Università e studio', data: '2026-12-07' });
f('mamma mi ha prestato 50 euro', '(qualcuno presta a me = debito)', { importo: 50, persona: 'Mamma', situazione: 'Debito', tipo: 'Trasferimento', nome: 'Prestito da Mamma' });
f('ridati 30 a Luca', '', { importo: 30, persona: 'Luca', situazione: 'Sdebito', tipo: 'Trasferimento' });
f('Luca mi ha ridato 15 euro', '', { importo: 15, persona: 'Luca', situazione: 'Restituito', tipo: 'Trasferimento' });
f('entrata 300 ripetizioni', '', { importo: 300, tipo: 'Entrata', categoria: 'Lavoro' });
f('4 euro e 50 alla Coop, pane', '(punteggiatura)', { importo: 4.5, esercente: 'Coop', nome: 'Pane' });
f('12 euro pizza con Luca ieri carta', '(con = solo nota)', { importo: 12, situazione: '', persona: '', note: 'con Luca', nome: 'Pizza', metodo: 'Carta' });
f('20 benzina pagato da babbo', '', { categoria: 'Trasporti', situazione: 'Pagato da altri', persona: 'Babbo', conto: '' });

// ---------------------------------------------------------------- scontrino
const sc = leggiScontrino(`COOP.FI
UNICOOP FIRENZE SC
Via Gioberti 12 Firenze
DOCUMENTO COMMERCIALE
PANE COMUNE 1,80
LATTE INTERO 1,29
PENNA BIC 0,90
TOTALE COMPLESSIVO 3,99
PAGAMENTO ELETTRONICO 3,99
12/12/2026 18:31`, mp);
uguale([sc.importo, sc.data, sc.esercente, sc.categoria, sc.metodo, sc.prodotti.length], [3.99, '2026-12-12', 'Coop', 'Alimentari', 'Carta', 3], 'scontrino');

// ---------------------------------------------------------------- esercenti
uguale(indovinaEsercente('PAGAMENTO POS 12,50 EUR DEL 10/12/2026 ORE 18:31 PRESSO COOP FIRENZE 1234 CARTA N. XXXX1234'), 'Coop Firenze', 'esercente dalla banca');
uguale(riconosci('POS ALIMENTARI DA MARIO', {}).esercente !== 'Lime', true, 'parola intera');
uguale(frequenzaDa(['2026-09-05', '2026-10-05', '2026-11-04', '2026-12-05']), 'mensile', 'frequenza');

// ---------------------------------------------------------------- xlsx e banca
const xl = creaXlsx([{ nome: 'Movimenti', colonne: [{ titolo: 'Data', tipo: 'data' }, { titolo: 'Importo', tipo: 'euro' }, { titolo: 'Nota' }], righe: [['2026-12-13', -4.5, 'Pane & latte <bio>']] }]);
const letti = await leggiXlsx(new Uint8Array(await xl.arrayBuffer()));
uguale(letti[0].righe, [['Data', 'Importo', 'Nota'], [{ data: 46369 }, -4.5, 'Pane & latte <bio>']], 'xlsx andata e ritorno');
const estratto = creaXlsx([{ nome: 'Lista movimenti', colonne: ['Data', 'Operazione', 'Dettagli', 'Conto o carta', 'Contabilizzazione', 'Categoria ', 'Valuta', 'Importo'].map(t => ({ titolo: t, tipo: t === 'Data' ? 'data' : t === 'Importo' ? 'euro' : 'testo' })), righe: [
  ['2026-12-10', 'Pagamento Su POS', 'Effettuato Il 09/12/2026 Alle Ore 1831 Mediante La Carta 4351 XXXX XXXX X123 Presso COOP FIRENZE 1234', 'Carta X123', 'SI', 'Generi alimentari e supermercato', 'EUR', -12.5],
  ['2026-12-10', 'Prelievo Bancomat Altre Banche', 'Effettuato Il 10/12/2026 Carta X123', 'Carta X123', 'SI', 'Prelievi', 'EUR', -50],
  ['2026-12-10', 'Commissione Prelievo Bancomat', 'Altre Banche', 'Conto', 'SI', 'Tasse e servizi bancari', 'EUR', -2],
  ['2026-12-11', 'Bonifico Istantaneo Da Voi Disposto', 'A Favore Di ROSSI LUCA Causale cena', 'Conto', 'SI', 'Bonifici', 'EUR', -20],
  ['2026-12-11', 'Accredito Bonifico', 'Bonifico Da BIANCHI MARIA Causale paghetta', 'Conto', 'SI', 'Bonifici ricevuti', 'EUR', 200],
  ['2026-12-12', 'Addebito Diretto SDD', 'SPOTIFY AB', 'Conto', 'SI', 'Tempo libero', 'EUR', -10.99],
  ['2026-12-12', 'Pagamento Su POS', 'Presso CARTOLERIA BELLI', 'Carta X123', 'NO', '', 'EUR', -3.2],
] }]);
const banca = await leggiFileBanca('estratto.xlsx', new Uint8Array(await estratto.arrayBuffer()));
uguale([banca.righe.length, banca.righe[0].data, banca.righe[0].importo], [7, '2026-12-09', -12.5], 'lettura estratto');
const mi = leggiModello(new Map(p.files));
applica(mi, { t: 'mov', v: nuovoMovimento({ id: 'manuale', data: '2026-12-12', tipo: 'Uscita', importo: 3.2, nome: 'Penne', categoria: 'Università e studio', conto: 'Intesa', metodo: 'Carta' }) });
const an = analizza(banca.righe, mi);
const tipi = an.proposte.map(x => [x.stato, x.mov?.tipo, x.mov?.categoria || '', x.certo]);
uguale(tipi, [
  ['nuovo', 'Uscita', 'Alimentari', true], ['nuovo', 'Trasferimento', '', true], ['nuovo', 'Uscita', 'Banca e commissioni', true],
  ['nuovo', 'Uscita', '', false], ['nuovo', 'Entrata', 'Famiglia', true], ['nuovo', 'Uscita', 'Svago e giochi', true], ['gia-segnato', 'Uscita', 'Università e studio', true]], 'classificazione estratto');
vero(an.proposte[5].abbonamento, 'Spotify riconosciuto come abbonamento');
const ops = operazioni(an, mi);
for (const o of ops) applica(mi, o);
const an2 = analizza(banca.righe, mi);
uguale(an2.riepilogo.nuovi, 0, 'reimport: nessun doppione');
// estratto sovrapposto: stessa riga ma scritta diversamente (prima non contabilizzata)
const r2 = [{ ...banca.righe[0], testo: banca.righe[0].testo + ' ' }];
uguale(analizza(r2, mi).riepilogo.doppioni, 1, 'doppione con testo diverso');
{ // arrotondamenti nel Salvadanaio: uno al mese, non spese, e niente doppioni reimportando
  const arr = (data, imp) => ({ data, dataBanca: data, importo: imp, operazione: 'Arrotondamento operazioni', dettagli: `Accantonamento sul Salvadanaio per arrotondamento dell'addebito del ${data}`, testo: `Arrotondamento operazioni · Accantonamento sul Salvadanaio per arrotondamento dell'addebito del ${data}` });
  const righeS = [arr('2026-11-03', -0.5), arr('2026-11-20', -0.25), arr('2026-12-01', -0.1)];
  const aS = analizza(righeS, mi);
  uguale(aS.proposte.map(x => [x.mov.tipo, x.mov.importo, x.mov.conto, x.mov.verso, x.mov.data]), [['Trasferimento', 0.75, 'Intesa', 'Salvadanaio', '2026-11-20'], ['Trasferimento', 0.1, 'Intesa', 'Salvadanaio', '2026-12-01']], 'salvadanaio per mese');
  for (const o of operazioni(aS, mi)) applica(mi, o);
  uguale(analizza(righeS, mi).riepilogo.nuovi, 0, 'salvadanaio: reimport senza doppioni');
}

// ---------------------------------------------------------------- Notion
uguale(situazioneDa('Debito mamma'), { situazione: 'Debito', persona: 'Mamma' }, 'status Notion');
uguale(situazioneDa('Sdebito babbo'), { situazione: 'Sdebito', persona: 'Babbo' }, 'status Notion 2');
const notionCsv = `Nome,Data,Importo,Categoria,Circuito,Status,Tipo
Spesa Coop,"December 3, 2026",€12.40,Cibo,Bancomat,,Uscita
Quaderni,"December 4, 2026",€5.00,Scuola o cancelleria,Contanti,,Uscita
Set Lego,"December 5, 2026",€49.99,Lego,Carta,Debito mamma,Uscita
Prelievo,"December 6, 2026",€50.00,Movimenti bancari,Bancomat,,Uscita
Canone,"December 6, 2026",€1.00,Movimenti bancari,,,Uscita
Ridati a babbo,"December 7, 2026",€20.00,Movimenti bancari,Contanti,Sdebito babbo,Uscita
Spotify,"November 7, 2026",€10.99,Svago,Carta,,Abbonamento
Spotify,"December 7, 2026",€10.99,Svago,Carta,,Abbonamento`;
const mn = leggiModello(new Map());
const anN = analizzaNotion(notionCsv, mn);
const conv = convertiNotion(anN, mn);
uguale(conv.movimenti.map(x => [x.tipo, x.categoria, x.sottocategoria, x.metodo, x.situazione, x.persona, x.verso, x.ricorrenza ? 'ric' : '']), [
  ['Uscita', 'Alimentari', '', 'Carta', '', '', '', ''], ['Uscita', 'Università e studio', '', 'Contanti', '', '', '', ''],
  ['Uscita', 'Hobby', 'Lego', 'Carta', 'Debito', 'Mamma', '', ''], ['Trasferimento', '', '', 'Carta', '', '', 'Contanti', ''],
  ['Uscita', 'Banca e commissioni', '', '', '', '', '', ''], ['Trasferimento', '', '', 'Contanti', 'Sdebito', 'Babbo', '', ''],
  ['Uscita', 'Svago e giochi', '', 'Carta', '', '', '', 'ric'], ['Uscita', 'Svago e giochi', '', 'Carta', '', '', '', 'ric']], 'conversione Notion');
uguale(conv.abbonamenti.map(a => [a.nome, a.frequenza]), [['Spotify', 'mensile']], 'abbonamento da Notion');
{ // con uno Spotify già nell'app: nessun abbonamento nuovo, i movimenti si collegano a quello
  const mp2 = leggiModello(generaProva().files);
  const c3 = convertiNotion(analizzaNotion(notionCsv.replace(/December/g, 'March'), mp2), mp2);
  uguale([c3.abbonamenti.length, [...new Set(c3.movimenti.filter(x => x.ricorrenza).map(x => x.ricorrenza))]], [0, [mp2.ricorrenti.find(r => r.nome === 'Spotify').id]], 'Notion non doppia gli abbonamenti');
}
vero(conv.movimenti.find(x => x.nome === 'Spesa Coop').esercente === 'Coop', 'esercente dal nome');
const conv2 = convertiNotion(analizzaNotion(`Nome,Data,Importo,Categoria,Tipo
Paghetta,"December 1, 2026",€100,,Entrata
Vinted,"December 2, 2026",€15,,Entrata
Boh,"December 3, 2026",€5,,Uscita`, mn), mn);
uguale(conv2.movimenti.map(x => [x.nome, x.categoria, Boolean(x.controllare)]), [['Paghetta', 'Famiglia', false], ['Vinted', 'Altre entrate', true], ['Boh', 'Altro', true]], 'Notion senza categoria');

// ---------------------------------------------------------------- dati di prova
const vp = voci(mp);
vero(mp.movimenti.size > 300, `dati di prova: ${mp.movimenti.size} movimenti`);
const ab = abbonamenti(mp);
vero(totaleAbbonamenti(ab).alMese > 10 && ab.every(a => !a.attivo || a.prossimo >= '2026-12-03'), 'abbonamenti di prova');
vero(somma(filtra(vp, { periodo: dic, modo: 'pago' })) > 100, 'spese di dicembre nei dati di prova');
vero(mediaPrecedente(vp, dic, 6, { modo: 'pago', categoria: 'Alimentari' })?.media > 0, 'media precedente');
vero(Array.isArray(suggerimenti(mp)), 'suggerimenti');
{
  const mr = modelloVuoto();
  for (const [i, data] of ['2026-10-10', '2026-11-10', '2026-12-10'].entries()) applica(mr, { t: 'mov', v: { id: 'rata' + i, data, tipo: 'Uscita', importo: 300, nome: 'Scuola', esercente: 'Scuola Prova', categoria: 'Altro', conto: 'Intesa', metodo: 'Carta' } });
  uguale(suggerimenti(mr, '2026-12-16').length, 1, 'rate mensili: proposte come abbonamento');
  applica(mr, { t: 'imp', v: { nonAbbonamenti: ['Scuola Prova'] } });
  uguale(suggerimenti(mr, '2026-12-16').length, 0, 'rate escluse: non più proposte');
}
uguale(mesiNelPeriodo({ tipo: 'anno', anno: 2026 }), 12, 'mesi nel periodo');

console.log(`\n${ok} prove superate, ${ko} fallite`);
process.exit(ko ? 1 : 0);
