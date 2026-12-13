// Categorie predefinite, colori e icone.
//
// I 12 colori sono in un ordine preciso: è quello che ha superato il controllo per il daltonismo
// (coppie vicine nei grafici a barre impilate), sia in chiaro sia in scuro. Nei grafici le categorie
// si impilano in quest'ordine. Il grigio è solo per «Altro». I valori esadecimali stanno in css/app.css
// (variabili --c-<colore>), così il tema scuro cambia da solo.

export const COLORI = ['cremisi', 'blu', 'marrone', 'petrolio', 'rosso', 'viola', 'arancio', 'acqua', 'giallo', 'magenta', 'indaco', 'verde', 'grigio'];
export const NOMI_COLORI = {
  cremisi: 'Cremisi', blu: 'Blu', marrone: 'Marrone', petrolio: 'Petrolio', rosso: 'Rosso', viola: 'Viola', arancio: 'Arancio',
  acqua: 'Acqua', giallo: 'Giallo', magenta: 'Rosa', indaco: 'Indaco', verde: 'Verde', grigio: 'Grigio',
};
export const coloreCss = c => `var(--c-${COLORI.includes(c) ? c : 'grigio'})`;
export const ordineColore = c => { const i = COLORI.indexOf(c); return i < 0 ? 99 : i; };

// id, nome, genitore, tipo (uscita/entrata), colore, icona, ordine
export const PREDEFINITE = [
  ['alimentari', 'Alimentari', '', 'uscita', 'verde', '🛒'],
  ['salute', 'Salute', '', 'uscita', 'rosso', '💊'],
  ['abbigliamento', 'Abbigliamento', '', 'uscita', 'magenta', '👕'],
  ['universita', 'Università e studio', '', 'uscita', 'blu', '🎓'],
  ['sport', 'Sport', '', 'uscita', 'arancio', '⚽'],
  ['hobby', 'Hobby', '', 'uscita', 'viola', '🎨'],
  ['hobby-lego', 'Lego', 'Hobby', 'uscita', 'viola', '🧱'],
  ['hobby-foto', 'Foto', 'Hobby', 'uscita', 'viola', '📷'],
  ['hobby-musica', 'Musica', 'Hobby', 'uscita', 'viola', '🎵'],
  ['svago', 'Svago e giochi', '', 'uscita', 'giallo', '🎮'],
  ['informatica', 'Informatica', '', 'uscita', 'acqua', '💻'],
  ['trasporti', 'Trasporti', '', 'uscita', 'marrone', '🚌'],
  ['viaggi', 'Viaggi', '', 'uscita', 'petrolio', '✈️'],
  ['regali', 'Regali', '', 'uscita', 'cremisi', '🎁'],
  ['banca', 'Banca e commissioni', '', 'uscita', 'indaco', '🏦'],
  ['altro', 'Altro', '', 'uscita', 'grigio', '📦'],
  // entrate: una proposta, l'utente le cambia come vuole
  ['e-famiglia', 'Famiglia', '', 'entrata', 'verde', '🏠'],
  ['e-lavoro', 'Lavoro', '', 'entrata', 'blu', '💼'],
  ['e-borse', 'Borse di studio', '', 'entrata', 'viola', '🎓'],
  ['e-regali', 'Regali in denaro', '', 'entrata', 'cremisi', '🎁'],
  ['e-altro', 'Altre entrate', '', 'entrata', 'grigio', '💶'],
].map(([id, nome, genitore, tipo, colore, icona], i) => ({ id, nome, genitore, tipo, colore, icona, ordine: String(i + 1), archiviata: '' }));

export const CATEGORIA_ALTRO = 'Altro';
export const CATEGORIA_BANCA = 'Banca e commissioni';
export const CATEGORIA_TRASFERIMENTO = 'Trasferimento'; // etichetta per i movimenti senza categoria di spesa

// Indice veloce delle categorie di un modello
export function indiceCategorie(categorie) {
  const principali = categorie.filter(c => !c.genitore && c.archiviata !== 'sì');
  const perNome = new Map(categorie.filter(c => !c.genitore).map(c => [c.nome, c]));
  const sotto = new Map();
  for (const c of categorie) if (c.genitore) {
    if (!sotto.has(c.genitore)) sotto.set(c.genitore, []);
    sotto.get(c.genitore).push(c);
  }
  const ord = (a, b) => (Number(a.ordine) || 0) - (Number(b.ordine) || 0);
  for (const l of sotto.values()) l.sort(ord);
  const info = nome => perNome.get(nome) || { nome: nome || CATEGORIA_ALTRO, colore: 'grigio', icona: nome ? '🏷️' : '📦', tipo: 'uscita', genitore: '' };
  return {
    uscite: principali.filter(c => c.tipo !== 'entrata').sort(ord),
    entrate: principali.filter(c => c.tipo === 'entrata').sort(ord),
    info,
    sotto: nome => (sotto.get(nome) || []).filter(c => c.archiviata !== 'sì'),
    infoSotto: (padre, nome) => (sotto.get(padre) || []).find(c => c.nome === nome) || null,
    colore: nome => coloreCss(info(nome).colore),
    icona: (nome, sottoNome) => (sottoNome && (sotto.get(nome) || []).find(c => c.nome === sottoNome)?.icona) || info(nome).icona,
    // ordine di impilamento nei grafici: quello dei colori validati
    ordineGrafico: nome => ordineColore(info(nome).colore) * 100 + (Number(info(nome).ordine) || 0),
  };
}

export const idDaNome = nome => nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
