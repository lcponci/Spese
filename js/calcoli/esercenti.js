// Esercenti: dal testo strano della banca ("POS COOP FIRENZE 1234") al nome pulito ("Coop"),
// con la categoria proposta. Prima le regole imparate dall'utente, poi lo storico, poi un piccolo dizionario.

export const senzaAccenti = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
export const chiaveEsercente = s => senzaAccenti(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const maiuscolo = s => senzaAccenti(s).toUpperCase().replace(/\s+/g, ' ').trim();
export const titolo = s => String(s || '').toLowerCase().replace(/(^|[\s\-'./&(])([a-zà-ù])/g, (x, a, b) => a + b.toUpperCase())
  .replace(/\b(Spa|Srl|Snc|Sas)\b/g, x => x.toUpperCase());

// [testo da cercare (maiuscolo, senza accenti), nome, categoria, sottocategoria]
export const DIZIONARIO = [
  ['UNICOOP', 'Coop', 'Alimentari'], ['COOP', 'Coop', 'Alimentari'], ['ESSELUNGA', 'Esselunga', 'Alimentari'], ['CONAD', 'Conad', 'Alimentari'],
  ['CARREFOUR', 'Carrefour', 'Alimentari'], ['LIDL', 'Lidl', 'Alimentari'], ['EUROSPIN', 'Eurospin', 'Alimentari'], ['PENNY', 'Penny', 'Alimentari'],
  ['ALDI', 'Aldi', 'Alimentari'], ['PAM ', 'Pam', 'Alimentari'], ['PANORAMA', 'Pam', 'Alimentari'], ['DESPAR', 'Despar', 'Alimentari'],
  ['EUROSPAR', 'Despar', 'Alimentari'], ['INTERSPAR', 'Despar', 'Alimentari'], ['SIMPLY', 'Simply', 'Alimentari'], ['CRAI', 'Crai', 'Alimentari'],
  ['TIGRE', 'Tigre', 'Alimentari'], ['TODIS', 'Todis', 'Alimentari'], ['BENNET', 'Bennet', 'Alimentari'], ['NATURASI', 'NaturaSì', 'Alimentari'],
  ['IL GIGANTE', 'Il Gigante', 'Alimentari'], ['FAMILA', 'Famila', 'Alimentari'], ['TUODI', 'Tuodì', 'Alimentari'], ['MD SPA', 'MD', 'Alimentari'],
  ['PANIFICIO', '', 'Alimentari'], ['FORNO', '', 'Alimentari'], ['MACELLERIA', '', 'Alimentari'], ['ORTOFRUTTA', '', 'Alimentari'],
  ['SUPERMERCATO', '', 'Alimentari'], ['MINIMARKET', '', 'Alimentari'], ['DELIVEROO', 'Deliveroo', 'Alimentari'], ['GLOVO', 'Glovo', 'Alimentari'],
  ['JUST EAT', 'Just Eat', 'Alimentari'], ['JUSTEAT', 'Just Eat', 'Alimentari'], ['MCDONALD', "McDonald's", 'Alimentari'], ['BURGER KING', 'Burger King', 'Alimentari'],
  ['STARBUCKS', 'Starbucks', 'Alimentari'], ['CAFFE', '', 'Alimentari'], ['BAR ', '', 'Alimentari'], ['PASTICCERIA', '', 'Alimentari'],
  ['PIZZERIA', '', 'Svago e giochi'], ['RISTORANTE', '', 'Svago e giochi'], ['TRATTORIA', '', 'Svago e giochi'], ['OSTERIA', '', 'Svago e giochi'],
  ['GELATERIA', '', 'Svago e giochi'], ['PUB ', '', 'Svago e giochi'], ['CINEMA', '', 'Svago e giochi'], ['UCI ', 'UCI Cinemas', 'Svago e giochi'],
  ['THE SPACE', 'The Space Cinema', 'Svago e giochi'], ['TICKETONE', 'TicketOne', 'Svago e giochi'], ['STEAM', 'Steam', 'Svago e giochi'],
  ['STEAMGAMES', 'Steam', 'Svago e giochi'], ['PLAYSTATION', 'PlayStation', 'Svago e giochi'], ['SONY INTERACTIVE', 'PlayStation', 'Svago e giochi'],
  ['NINTENDO', 'Nintendo', 'Svago e giochi'], ['XBOX', 'Xbox', 'Svago e giochi'], ['EPIC GAMES', 'Epic Games', 'Svago e giochi'],
  ['GAMESTOP', 'GameStop', 'Svago e giochi'], ['SPOTIFY', 'Spotify', 'Svago e giochi'], ['NETFLIX', 'Netflix', 'Svago e giochi'],
  ['DISNEY', 'Disney+', 'Svago e giochi'], ['DAZN', 'DAZN', 'Svago e giochi'], ['YOUTUBE', 'YouTube', 'Svago e giochi'],
  ['FARMACIA', 'Farmacia', 'Salute'], ['PARAFARMACIA', 'Farmacia', 'Salute'], ['OTTICA', '', 'Salute'], ['DENTIST', '', 'Salute'], ['ASL', 'ASL', 'Salute'],
  ['ZARA', 'Zara', 'Abbigliamento'], ['H&M', 'H&M', 'Abbigliamento'], ['H & M', 'H&M', 'Abbigliamento'], ['PRIMARK', 'Primark', 'Abbigliamento'],
  ['OVS', 'OVS', 'Abbigliamento'], ['BERSHKA', 'Bershka', 'Abbigliamento'], ['PULL&BEAR', 'Pull&Bear', 'Abbigliamento'], ['PULL & BEAR', 'Pull&Bear', 'Abbigliamento'],
  ['STRADIVARIUS', 'Stradivarius', 'Abbigliamento'], ['UNIQLO', 'Uniqlo', 'Abbigliamento'], ['CALZEDONIA', 'Calzedonia', 'Abbigliamento'],
  ['INTIMISSIMI', 'Intimissimi', 'Abbigliamento'], ['TEZENIS', 'Tezenis', 'Abbigliamento'], ['FOOT LOCKER', 'Foot Locker', 'Abbigliamento'],
  ['PIAZZA ITALIA', 'Piazza Italia', 'Abbigliamento'], ['BENETTON', 'Benetton', 'Abbigliamento'], ['TERRANOVA', 'Terranova', 'Abbigliamento'],
  ['FELTRINELLI', 'Feltrinelli', 'Università e studio'], ['MONDADORI', 'Mondadori', 'Università e studio'], ['GIUNTI', 'Giunti', 'Università e studio'],
  ['LIBRERIA', '', 'Università e studio'], ['COPISTERIA', '', 'Università e studio'], ['CARTOLERIA', '', 'Università e studio'],
  ['UNIVERSITA', 'Università', 'Università e studio'], ['UNIFI', 'Università', 'Università e studio'], ['DSU', 'DSU Toscana', 'Università e studio'],
  ['DECATHLON', 'Decathlon', 'Sport'], ['PALESTRA', '', 'Sport'], ['PISCINA', '', 'Sport'], ['MCFIT', 'McFit', 'Sport'],
  ['LEGO', 'Lego', 'Hobby', 'Lego'], ['THOMANN', 'Thomann', 'Hobby', 'Musica'], ['STRUMENTI MUSICALI', '', 'Hobby', 'Musica'],
  ['APPLE STORE', 'Apple', 'Informatica'], ['APPLE.COM', 'Apple', 'Informatica'], ['ICLOUD', 'iCloud', 'Informatica'], ['MEDIAWORLD', 'MediaWorld', 'Informatica'],
  ['UNIEURO', 'Unieuro', 'Informatica'], ['EURONICS', 'Euronics', 'Informatica'], ['TRONY', 'Trony', 'Informatica'], ['GOOGLE ONE', 'Google One', 'Informatica'],
  ['ILIAD', 'Iliad', 'Informatica'], ['HO MOBILE', 'ho. Mobile', 'Informatica'], ['VERY MOBILE', 'Very Mobile', 'Informatica'], ['VODAFONE', 'Vodafone', 'Informatica'],
  ['WINDTRE', 'WindTre', 'Informatica'], ['FASTWEB', 'Fastweb', 'Informatica'], ['KENA', 'Kena Mobile', 'Informatica'],
  ['TRENITALIA', 'Trenitalia', 'Trasporti'], ['ITALO', 'Italo', 'Trasporti'], ['AUTOLINEE TOSCANE', 'Autolinee Toscane', 'Trasporti'], ['ATAF', 'Autolinee Toscane', 'Trasporti'],
  ['GEST ', 'Tramvia', 'Trasporti'], ['TRAMVIA', 'Tramvia', 'Trasporti'], ['BUSITALIA', 'Busitalia', 'Trasporti'], ['UBER', 'Uber', 'Trasporti'],
  ['FREENOW', 'FreeNow', 'Trasporti'], ['FREE NOW', 'FreeNow', 'Trasporti'], ['LIME', 'Lime', 'Trasporti'], ['DOTT ', 'Dott', 'Trasporti'],
  ['PARCHEGG', 'Parcheggio', 'Trasporti'], ['TELEPASS', 'Telepass', 'Trasporti'], ['AUTOSTRAD', 'Autostrade', 'Trasporti'],
  ['ENI ', 'Eni', 'Trasporti'], ['ENILIVE', 'Eni', 'Trasporti'], ['Q8', 'Q8', 'Trasporti'], ['TAMOIL', 'Tamoil', 'Trasporti'], ['ESSO', 'Esso', 'Trasporti'],
  ['RYANAIR', 'Ryanair', 'Viaggi'], ['EASYJET', 'easyJet', 'Viaggi'], ['ITA AIRWAYS', 'ITA Airways', 'Viaggi'], ['VUELING', 'Vueling', 'Viaggi'],
  ['WIZZ', 'Wizz Air', 'Viaggi'], ['BOOKING', 'Booking.com', 'Viaggi'], ['AIRBNB', 'Airbnb', 'Viaggi'], ['HOSTELWORLD', 'Hostelworld', 'Viaggi'],
  ['FLIXBUS', 'FlixBus', 'Viaggi'], ['EXPEDIA', 'Expedia', 'Viaggi'],
  ['AMAZON', 'Amazon', ''], ['AMZN', 'Amazon', ''], ['IKEA', 'Ikea', ''], ['SATISPAY', 'Satispay', ''], ['TEMU', 'Temu', ''], ['SHEIN', 'Shein', 'Abbigliamento'],
].map(([cerca, nome, categoria, sottocategoria = '']) => ({ cerca, nome, categoria, sottocategoria, re: parolaIntera(cerca) }));

// Cerca il testo come parola intera ("LIME" non deve trovarsi dentro "ALIMENTARI")
function parolaIntera(s) {
  const e = s.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^A-Z0-9])${e}($|[^A-Z0-9])`);
}

// Parole che nelle descrizioni della banca non fanno parte del nome dell'esercente
const RUMORE = new Set(('POS PAGAMENTO PAGAMENTI PAG ACQUISTO ACQ EFFETTUATO EFFETTUATA IL ALLE ORE MEDIANTE TRAMITE LA CARTA CARTE DEBITO CREDITO ESTERO OPERAZIONE ' +
  'COD CODICE N NR NUM EUR VS DISP SU CONTACTLESS APPLE GOOGLE PAY PRESSO DEL DELLA DI DA A ADDEBITO ADDEBITI SDD RID ADDEBITO DIRETTO ' +
  'SPA SRL SNC SAS S P A R L DATA OPERAZ MAESTRO VISA MASTERCARD DEBIT XPAY NEXI CIRCUITO TERMINALE TERM').split(' '));

// Dal testo della banca a un nome di esercente probabile ("POS COOP FIRENZE 1234" → "Coop Firenze")
export function indovinaEsercente(testo) {
  let t = maiuscolo(testo);
  let m = t.match(/PRESSO\s+(.+?)(?:\s+(?:CARTA|IL|ALLE|N\.|NUM|COD)\b|$)/);
  if (m) t = m[1];
  m = t.match(/PAYPAL\s*\*\s*([A-Z0-9][A-Z0-9 .&'-]+)/);
  if (m) t = m[1];
  if (/BONIFICO|GIROCONTO|ISTANTANEO/.test(maiuscolo(testo))) {
    // bonifico: il nome di chi manda o riceve (le prime due parole: dopo di solito c'è la causale)
    const u = t.replace(/\bA (?:VOSTRO|VS\.?) (?:FAVORE|CARICO)\b/g, ' ');
    m = u.match(/\b(?:A FAVORE DI|BENEFICIARIO|ORDINANTE|DISPOSTO DA|DISPOSTO A)\s*:?\s+([A-Z][A-Z .'-]+?)(?:\s+(?:IBAN|CAUSALE|NOTE|INFO|COD|BIC|PER|RIF)\b|$)/)
      || u.match(/\b(?:DA|A)\s+([A-Z][A-Z .'-]+?)(?:\s+(?:IBAN|CAUSALE|NOTE|INFO|COD|BIC|PER|RIF)\b|$)/);
    if (m) t = m[1].split(/\s+/).filter(p => !RUMORE.has(p)).slice(0, 2).join(' ');
  }
  t = t.replace(/\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?/g, ' ')       // date
    .replace(/\b\d{1,2}[:.]\d{2}\b/g, ' ')                         // ore
    .replace(/\b[X*]{2,}\S*/g, ' ')                                // numeri di carta nascosti
    .replace(/\b\S*\d{3,}\S*\b/g, ' ')                             // codici
    .replace(/[^A-Z0-9&'. ]/g, ' ');
  const parole = t.split(/\s+/).filter(p => p && !RUMORE.has(p.replace(/\.$/, '')) && !/^\d+$/.test(p) && p.length > 1);
  return titolo(parole.slice(0, 3).join(' '));
}

// Indice dello storico: per ogni esercente la categoria che uso più spesso
export function indiceStorico(modello) {
  const per = new Map();
  for (const m of modello.movimenti.values()) {
    if (!m.esercente || m.tipo === 'Trasferimento') continue;
    const k = chiaveEsercente(m.esercente);
    if (!per.has(k)) per.set(k, { esercente: m.esercente, conteggi: new Map(), n: 0, ultimo: '' });
    const x = per.get(k);
    x.n++;
    if (m.data > x.ultimo) { x.ultimo = m.data; x.esercente = m.esercente; }
    const cat = m.righe.length ? (m.righe.slice().sort((a, b) => b.importo - a.importo)[0].categoria) : m.categoria;
    const sotto = m.righe.length ? '' : m.sottocategoria;
    if (cat) { const c = cat + '|' + (sotto || ''); x.conteggi.set(c, (x.conteggi.get(c) || 0) + 1); }
  }
  for (const x of per.values()) {
    const migliore = [...x.conteggi.entries()].sort((a, b) => b[1] - a[1])[0];
    [x.categoria, x.sottocategoria] = migliore ? migliore[0].split('|') : ['', ''];
  }
  return per;
}

// Riconosce esercente e categoria. contesto = { regole, storico }
// → { esercente, categoria, sottocategoria, tipo?, persona?, situazione?, fonte: 'regola'|'storico'|'dizionario'|'nuovo', regola? }
export function riconosci(testo, { regole = [], storico = new Map() } = {}) {
  const T = ' ' + maiuscolo(testo) + ' ';
  const regola = [...regole].filter(r => r.cerca).sort((a, b) => b.cerca.length - a.cerca.length)
    .find(r => parolaIntera(maiuscolo(r.cerca)).test(T));
  if (regola) {
    const st = storico.get(chiaveEsercente(regola.esercente));
    return {
      esercente: regola.esercente || '', categoria: regola.categoria || st?.categoria || '', sottocategoria: regola.categoria ? regola.sottocategoria || '' : st?.sottocategoria || '',
      tipo: regola.tipo || '', persona: regola.persona || '', situazione: regola.situazione || '', fonte: 'regola', regola,
    };
  }
  const voce = DIZIONARIO.find(d => d.re.test(T));
  const indovinato = indovinaEsercente(testo);
  const nome = voce?.nome || indovinato;
  const st = storico.get(chiaveEsercente(nome)) || storico.get(chiaveEsercente(indovinato));
  if (st) return { esercente: st.esercente, categoria: st.categoria, sottocategoria: st.sottocategoria, fonte: 'storico' };
  if (voce) return { esercente: nome, categoria: voce.categoria, sottocategoria: voce.sottocategoria, fonte: voce.categoria ? 'dizionario' : 'nuovo' };
  return { esercente: indovinato, categoria: '', sottocategoria: '', fonte: 'nuovo' };
}

// Il pezzo di testo da ricordare come regola (stabile tra un estratto e l'altro)
export function chiaveRegola(testo) {
  const g = indovinaEsercente(testo);
  return maiuscolo(g).split(' ').slice(0, 2).join(' ');
}
