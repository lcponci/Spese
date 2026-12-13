// Dati INVENTATI per provare l'app (indirizzo con ?prova). Generati sempre uguali (numeri casuali con seme fisso).
// Coprono da ottobre 2025 a oggi: spese, entrate, prelievi, debiti con la mamma, prestiti, abbonamenti, regali, rimborsi…

import { scriviModello, modelloVuoto, nuovoMovimento } from '../calcoli/modello.js';
import { isoDa, dataDa, oggi, piuGiorni } from '../calcoli/date.js';

function casuale(seme) {
  return () => { seme |= 0; seme = seme + 0x6D2B79F5 | 0; let t = Math.imul(seme ^ seme >>> 15, 1 | seme); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export function generaProva({ fino = oggi() } = {}) {
  const rnd = casuale(20261213);
  const tra = (a, b) => a + rnd() * (b - a);
  const euro = (a, b) => Math.round(tra(a, b) * 100) / 100;
  const uno = l => l[Math.floor(rnd() * l.length)];
  const m = modelloVuoto();
  m.persone = ['Mamma', 'Babbo', 'Nonna', 'Luca', 'Giulia'].map(n => ({ id: n.toLowerCase(), nome: n, note: '' }));
  m.ricorrenti = [
    { id: 'spotify', nome: 'Spotify', esercente: 'Spotify', importo: '10.99', frequenza: 'mensile', categoria: 'Svago e giochi', sottocategoria: '', conto: 'Intesa', metodo: 'Carta', attivo: 'sì', origine: 'auto', cerca: 'SPOTIFY', note: '', prossimo: '' },
    { id: 'icloud', nome: 'iCloud 50 GB', esercente: 'iCloud', importo: '0.99', frequenza: 'mensile', categoria: 'Informatica', sottocategoria: '', conto: 'Intesa', metodo: 'Carta', attivo: 'sì', origine: 'auto', cerca: 'APPLE.COM/BILL', note: '', prossimo: '' },
    { id: 'iliad', nome: 'Iliad', esercente: 'Iliad', importo: '9.99', frequenza: 'mensile', categoria: 'Informatica', sottocategoria: '', conto: 'Intesa', metodo: 'Carta', attivo: 'sì', origine: 'auto', cerca: 'ILIAD', note: '', prossimo: '' },
    { id: 'prime', nome: 'Amazon Prime', esercente: 'Amazon', importo: '49.90', frequenza: 'annuale', categoria: 'Svago e giochi', sottocategoria: '', conto: 'Intesa', metodo: 'Carta', attivo: 'sì', origine: 'manuale', cerca: 'AMAZON PRIME', note: '', prossimo: '' },
    { id: 'palestra', nome: 'Palestra', esercente: 'Palestra Centro', importo: '35.00', frequenza: 'mensile', categoria: 'Sport', sottocategoria: '', conto: 'Contanti', metodo: 'Contanti', attivo: 'sì', origine: 'manuale', cerca: '', note: '', prossimo: '' },
    { id: 'bus', nome: 'Abbonamento bus', esercente: 'Autolinee Toscane', importo: '23.00', frequenza: 'mensile', categoria: 'Trasporti', sottocategoria: '', conto: 'Intesa', metodo: 'Carta', attivo: 'sì', origine: 'auto', cerca: 'AUTOLINEE TOSCANE', note: '', prossimo: '' },
    { id: 'netflix', nome: 'Netflix', esercente: 'Netflix', importo: '6.99', frequenza: 'mensile', categoria: 'Svago e giochi', sottocategoria: '', conto: 'Intesa', metodo: 'Carta', attivo: 'no', origine: 'auto', cerca: 'NETFLIX', note: 'Disdetto a giugno', prossimo: '' },
  ];
  m.regole = [
    { id: 'g1', cerca: 'BIANCHI MARIA', esercente: '', categoria: 'Famiglia', sottocategoria: '', tipo: 'Entrata', persona: 'Mamma', situazione: '', note: '' },
    { id: 'g2', cerca: 'BAR INGEGNERIA', esercente: 'Bar Ingegneria', categoria: 'Alimentari', sottocategoria: '', tipo: '', persona: '', situazione: '', note: '' },
  ];
  m.impostazioni = { contanti: { data: '2025-10-01', importo: 40, gia: [] } };
  let n = 0;
  const id = () => 'p' + (++n).toString(36).padStart(4, '0');
  const add = v => { const x = nuovoMovimento({ id: id(), fonte: rnd() < 0.5 ? 'intesa' : 'app', ...v }); m.movimenti.set(x.id, x); return x; };
  const carta = { conto: 'Intesa', metodo: 'Carta' }, cash = { conto: 'Contanti', metodo: 'Contanti' };
  const inizio = '2025-10-01';
  for (let d = inizio; d <= fino; d = piuGiorni(d, 1)) {
    const g = dataDa(d), gs = g.getDay(), gm = g.getDate(), mese = g.getMonth();
    const estate = mese === 7;
    // spesa
    if (rnd() < (estate ? 0.15 : 0.38)) {
      const es = uno(['Coop', 'Coop', 'Esselunga', 'Conad', 'Lidl']);
      add({ data: d, tipo: 'Uscita', importo: euro(4, 32), nome: uno(['Spesa', 'Spesa', 'Pane e latte', 'Frutta', 'Pasta e sugo']), esercente: es, categoria: 'Alimentari', ...(rnd() < 0.6 ? carta : cash) });
    }
    if (gs >= 1 && gs <= 5 && !estate && rnd() < 0.45) add({ data: d, tipo: 'Uscita', importo: uno([1.2, 1.3, 1.5, 2.5, 3.8]), nome: uno(['Caffè', 'Cornetto e cappuccino', 'Panino']), esercente: 'Bar Ingegneria', categoria: 'Alimentari', ...cash, fonte: 'app' });
    if (gs === 6 && rnd() < 0.55) add({ data: d, tipo: 'Uscita', importo: euro(9, 22), nome: uno(['Pizza', 'Aperitivo', 'Kebab', 'Sushi']), esercente: uno(['Pizzeria da Gino', 'Kebab Station', '']), categoria: 'Svago e giochi', ...(rnd() < 0.5 ? carta : cash) });
    if (rnd() < 0.03) add({ data: d, tipo: 'Uscita', importo: euro(6, 9), nome: 'Cinema', esercente: 'The Space Cinema', categoria: 'Svago e giochi', ...carta });
    if (rnd() < 0.025) add({ data: d, tipo: 'Uscita', importo: euro(5, 25), nome: 'Gioco', esercente: 'Steam', categoria: 'Svago e giochi', ...carta });
    if (rnd() < 0.035) add({ data: d, tipo: 'Uscita', importo: euro(4, 22), nome: uno(['Medicine', 'Tachipirina', 'Cerotti']), esercente: 'Farmacia', categoria: 'Salute', ...(rnd() < 0.5 ? carta : cash) });
    if (rnd() < 0.022) add({ data: d, tipo: 'Uscita', importo: euro(15, 60), nome: uno(['Maglietta', 'Jeans', 'Felpa', 'Scarpe']), esercente: uno(['Zara', 'H&M', 'Decathlon', 'OVS']), categoria: 'Abbigliamento', ...carta });
    if (!estate && rnd() < 0.03) add({ data: d, tipo: 'Uscita', importo: euro(1, 8), nome: uno(['Fotocopie', 'Quaderni', 'Penne']), esercente: 'Copisteria Morgagni', categoria: 'Università e studio', ...cash });
    if (rnd() < 0.02) add({ data: d, tipo: 'Uscita', importo: euro(6, 25), nome: 'Biglietto treno', esercente: 'Trenitalia', categoria: 'Trasporti', ...carta });
    if (rnd() < 0.012) add({ data: d, tipo: 'Uscita', importo: euro(25, 90), nome: uno(['Set Lego', 'Lego Technic', 'Minifigure']), esercente: 'Lego Store', categoria: 'Hobby', sottocategoria: 'Lego', ...carta });
    if (rnd() < 0.008) add({ data: d, tipo: 'Uscita', importo: euro(8, 30), nome: uno(['Rullino', 'Sviluppo foto']), esercente: 'Foto Ottica Rossi', categoria: 'Hobby', sottocategoria: 'Foto', ...cash });
    if (rnd() < 0.006) add({ data: d, tipo: 'Uscita', importo: euro(9, 18), nome: 'Corde chitarra', esercente: 'Thomann', categoria: 'Hobby', sottocategoria: 'Musica', ...carta });
    if (rnd() < 0.01) add({ data: d, tipo: 'Uscita', importo: euro(15, 40), nome: 'Regalo compleanno', esercente: uno(['Feltrinelli', 'Amazon', '']), categoria: 'Regali', ...carta });
    // mensili
    if (gm === 5) {
      add({ data: d, tipo: 'Trasferimento', importo: uno([80, 100, 100]), nome: 'Prelievo', conto: 'Intesa', verso: 'Contanti', metodo: 'Carta', fonte: 'intesa' });
      add({ data: d, tipo: 'Uscita', importo: 10.99, nome: 'Spotify', esercente: 'Spotify', categoria: 'Svago e giochi', ricorrenza: 'spotify', ...carta, fonte: 'intesa' });
      add({ data: d, tipo: 'Uscita', importo: 0.99, nome: 'iCloud', esercente: 'iCloud', categoria: 'Informatica', ricorrenza: 'icloud', ...carta, fonte: 'intesa' });
      if (d < '2026-06-01') add({ data: d, tipo: 'Uscita', importo: 6.99, nome: 'Netflix', esercente: 'Netflix', categoria: 'Svago e giochi', ricorrenza: 'netflix', ...carta, fonte: 'intesa' });
    }
    if (gm === 1) {
      add({ data: d, tipo: 'Entrata', importo: 150, nome: 'Paghetta', categoria: 'Famiglia', persona: 'Mamma', conto: 'Intesa', metodo: 'Bonifico', fonte: 'intesa' });
      add({ data: d, tipo: 'Uscita', importo: 35, nome: 'Palestra', esercente: 'Palestra Centro', categoria: 'Sport', ricorrenza: 'palestra', ...cash, fonte: 'app' });
      if (!estate) add({ data: d, tipo: 'Uscita', importo: 23, nome: 'Abbonamento bus', esercente: 'Autolinee Toscane', categoria: 'Trasporti', ricorrenza: 'bus', ...carta, fonte: 'intesa' });
    }
    if (gm === 12) add({ data: d, tipo: 'Uscita', importo: 9.99, nome: 'Iliad', esercente: 'Iliad', categoria: 'Informatica', ricorrenza: 'iliad', ...carta, fonte: 'intesa' });
    if ((gm === 10 || gm === 24) && !estate && rnd() < 0.8) add({ data: d, tipo: 'Entrata', importo: 40, nome: 'Ripetizioni di matematica', categoria: 'Lavoro', ...cash, fonte: 'app' });
    if (gm === 20 && rnd() < 0.5) add({ data: d, tipo: 'Uscita', importo: 2, nome: 'Commissione prelievo', esercente: 'Intesa Sanpaolo', categoria: 'Banca e commissioni', conto: 'Intesa', metodo: 'Altro', fonte: 'intesa' });
    // debiti con la mamma: cena pagata da lei, poi lo sdebito
    if (gm === 15 && rnd() < 0.7) {
      add({ data: d, tipo: 'Uscita', importo: euro(18, 35), nome: 'Cena fuori', categoria: 'Svago e giochi', persona: 'Mamma', situazione: 'Debito', metodo: 'Altro', fonte: 'app' });
    }
    if (gm === 28 && rnd() < 0.6) add({ data: d, tipo: 'Trasferimento', importo: 30, nome: 'Ridati alla mamma', persona: 'Mamma', situazione: 'Sdebito', conto: 'Intesa', metodo: 'Bonifico', fonte: 'app' });
  }
  // spese e fatti particolari
  const speciali = [
    { data: '2025-11-08', tipo: 'Uscita', importo: 49.9, nome: 'Amazon Prime', esercente: 'Amazon', categoria: 'Svago e giochi', ricorrenza: 'prime', ...carta },
    { data: '2025-12-24', tipo: 'Entrata', importo: 50, nome: 'Regalo di Natale', categoria: 'Regali in denaro', persona: 'Nonna', situazione: 'Regalo ricevuto', ...cash },
    { data: '2025-12-24', tipo: 'Uscita', importo: 79.99, nome: 'Set Lego Natale', categoria: 'Hobby', sottocategoria: 'Lego', persona: 'Nonna', situazione: 'Regalo ricevuto', metodo: 'Altro' },
    { data: '2026-01-20', tipo: 'Uscita', importo: 156, nome: 'Tasse universitarie (2ª rata)', esercente: 'Università', categoria: 'Università e studio', conto: 'Intesa', metodo: 'Bonifico' },
    { data: '2026-03-14', tipo: 'Uscita', importo: 64, nome: 'Treno per Roma', esercente: 'Italo', categoria: 'Viaggi', persona: 'Babbo', situazione: 'Pagato da altri', metodo: 'Altro' },
    { data: '2026-04-02', tipo: 'Entrata', importo: 1200, nome: 'Borsa di studio', esercente: 'DSU Toscana', categoria: 'Borse di studio', conto: 'Intesa', metodo: 'Bonifico' },
    { data: '2026-04-18', tipo: 'Uscita', importo: 349.99, nome: 'Lego Millennium Falcon', esercente: 'Lego Store', categoria: 'Hobby', sottocategoria: 'Lego', ...carta },
    { data: '2026-07-10', tipo: 'Uscita', importo: 286, nome: 'Ostello a Lisbona', esercente: 'Booking.com', categoria: 'Viaggi', ...carta },
    { data: '2026-07-02', tipo: 'Uscita', importo: 78.5, nome: 'Volo Lisbona', esercente: 'Ryanair', categoria: 'Viaggi', ...carta },
    { data: '2026-09-15', tipo: 'Uscita', importo: 899, nome: 'Portatile nuovo', esercente: 'MediaWorld', categoria: 'Informatica', ...carta },
    { data: '2026-09-30', tipo: 'Uscita', importo: 156, nome: 'Tasse universitarie (1ª rata)', esercente: 'Università', categoria: 'Università e studio', conto: 'Intesa', metodo: 'Bonifico' },
    { data: '2026-10-11', tipo: 'Trasferimento', importo: 200, nome: 'Prestito per il portatile', persona: 'Babbo', situazione: 'Debito', conto: 'Intesa', metodo: 'Bonifico' },
    { data: '2026-11-08', tipo: 'Uscita', importo: 49.9, nome: 'Amazon Prime', esercente: 'Amazon', categoria: 'Svago e giochi', ricorrenza: 'prime', ...carta },
    { data: '2026-11-22', tipo: 'Trasferimento', importo: 100, nome: 'Restituisco a babbo (1ª parte)', persona: 'Babbo', situazione: 'Sdebito', conto: 'Intesa', metodo: 'Bonifico' },
    { data: '2026-11-29', tipo: 'Uscita', importo: 64, nome: 'Cena di compleanno', esercente: 'Trattoria Mario', ...carta, righe: [
      { nome: 'La mia parte', importo: 32, categoria: 'Svago e giochi' }, { nome: 'Parte di Luca', importo: 32, categoria: 'Svago e giochi', persona: 'Luca', situazione: 'Prestato' }] },
    { data: '2026-12-03', tipo: 'Trasferimento', importo: 20, nome: 'Luca mi ridà una parte', persona: 'Luca', situazione: 'Restituito', ...cash },
    { data: '2026-12-02', tipo: 'Uscita', importo: 97.5, nome: 'Ordine Amazon', esercente: 'Amazon', ...carta, righe: [
      { nome: 'Cuffie', importo: 59.9, categoria: 'Informatica' }, { nome: 'Libro di Analisi', importo: 29.6, categoria: 'Università e studio' }, { nome: 'Penne', importo: 8, categoria: 'Università e studio' }] },
    { data: '2026-12-11', tipo: 'Rimborso', importo: 59.9, nome: 'Reso cuffie', esercente: 'Amazon', categoria: 'Informatica', collegato: '', ...carta },
    { data: '2026-12-06', tipo: 'Trasferimento', importo: 15, nome: 'Prestati a Giulia', persona: 'Giulia', situazione: 'Prestato', ...cash },
    { data: '2026-12-12', tipo: 'Uscita', importo: 4.5, nome: 'Pane', esercente: 'Coop', categoria: 'Alimentari', ...cash, fonte: 'siri' },
    { data: '2026-12-12', tipo: 'Uscita', importo: 18, nome: 'Qualcosa', categoria: 'Altro', ...cash, fonte: 'siri', controllare: true, note: 'Detto a Siri: «18 euro qualcosa»' },
  ].filter(v => v.data <= fino);
  let amazon = null;
  for (const v of speciali) {
    const x = add({ fonte: 'app', ...v });
    if (v.nome === 'Ordine Amazon') amazon = x;
    if (v.nome === 'Reso cuffie' && amazon) x.collegato = amazon.id;
  }
  return { files: scriviModello(m), modello: m };
}
