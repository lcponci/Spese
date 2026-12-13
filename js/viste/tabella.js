// Archivio: tutti i movimenti, con ricerca e filtri, ed esportazione in Excel o CSV.

import { h, euro, selettore, plurale, sostituisci } from '../ui.js';
import { testoData } from '../calcoli/date.js';
import { TIPI } from '../calcoli/modello.js';
import { senzaAccenti } from '../calcoli/esercenti.js';
import { creaXlsx } from '../formati/xlsx.js';
import { scriviCsv, arrotonda } from '../formati/csv.js';
import { scarica } from '../formati/zip.js';
import * as archivio from '../dati/archivio.js';
import { categorie, titoloPagina, rigaMovimento, apriMovimento, aspettoImporto, descriviSituazione } from './comuni.js';

const filtri = { testo: '', anno: '', tipo: '', categoria: '', conto: '', persona: '', controllare: false, ordine: 'data' };
const norm = s => senzaAccenti(String(s || '')).toLowerCase();

export function vista(main, _p, query) {
  if (query?.has('controllare')) { Object.assign(filtri, { testo: '', anno: '', tipo: '', categoria: '', conto: '', persona: '', controllare: true }); }
  const m = archivio.modello(), cats = categorie();
  const tutti = [...m.movimenti.values()];
  const anni = [...new Set(tutti.map(x => x.data.slice(0, 4)))].sort().reverse();
  const persone = [...new Set(tutti.map(x => x.persona).filter(Boolean))].sort();
  const risultati = h('div');
  let quanti = 100;

  const filtrati = () => {
    const parole = norm(filtri.testo).split(/\s+/).filter(Boolean);
    const out = tutti.filter(x => {
      if (filtri.anno && !x.data.startsWith(filtri.anno)) return false;
      if (filtri.tipo && x.tipo !== filtri.tipo) return false;
      if (filtri.categoria && x.categoria !== filtri.categoria && !x.righe.some(r => r.categoria === filtri.categoria)) return false;
      if (filtri.conto && x.conto !== filtri.conto && x.verso !== filtri.conto) return false;
      if (filtri.persona && x.persona !== filtri.persona && !x.righe.some(r => r.persona === filtri.persona)) return false;
      if (filtri.controllare && !x.controllare) return false;
      if (parole.length) {
        const t = norm([x.nome, x.esercente, x.categoria, x.sottocategoria, x.note, x.persona, x.situazione, x.tipo, x.data, testoData(x.data, { anno: true }), String(x.importo).replace('.', ','), x.importo.toFixed(2).replace('.', ','), ...x.righe.flatMap(r => [r.nome, r.categoria, r.sottocategoria])].join(' '));
        if (!parole.every(p => t.includes(p))) return false;
      }
      return true;
    });
    out.sort(filtri.ordine === 'importo' ? (a, b) => b.importo - a.importo : (a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : a.id < b.id ? 1 : -1));
    return out;
  };

  const disegna = () => {
    const lista = filtrati();
    const uscite = arrotonda(lista.filter(x => x.tipo === 'Uscita').reduce((s, x) => s + x.importo, 0));
    const entrate = arrotonda(lista.filter(x => x.tipo === 'Entrata').reduce((s, x) => s + x.importo, 0));
    const largo = matchMedia('(min-width: 900px)').matches;
    const visibili = lista.slice(0, quanti);
    sostituisci(risultati, 
      h('p.tenue', {}, `${plurale(lista.length, 'movimento', 'movimenti')} · uscite ${euro(uscite)} · entrate ${euro(entrate)}`),
      lista.length ? (largo ? tabella(visibili, cats) : h('ul.movimenti', {}, visibili.map(x => rigaMovimento(x, { mostraData: true })))) : h('p.tenue', {}, 'Nessun movimento con questi filtri.'),
      lista.length > quanti ? h('button.tasto', { type: 'button', onclick: () => { quanti += 200; disegna(); } }, `Mostra altri (${lista.length - quanti})`) : null,
      h('div.riga-tasti', {},
        h('button.tasto', { type: 'button', onclick: () => esportaXlsx(lista, 'spiccioli-movimenti.xlsx') }, '⬇︎ Excel (.xlsx)'),
        h('button.tasto', { type: 'button', onclick: () => esportaCsv(lista, 'spiccioli-movimenti.csv') }, '⬇︎ CSV')));
  };

  const campoTesto = h('input.cerca', { type: 'search', value: filtri.testo, placeholder: 'Cerca: nome, esercente, nota, importo, data…', 'aria-label': 'Cerca nei movimenti', oninput: e => { filtri.testo = e.target.value; quanti = 100; disegna(); } });
  const f = (k, opzioni, etichetta) => selettore(filtri[k], opzioni, v => { filtri[k] = v; quanti = 100; disegna(); }, { 'aria-label': etichetta });
  main.append(
    titoloPagina('Archivio'),
    campoTesto,
    h('div.filtri', {},
      f('anno', [['', 'Tutti gli anni'], ...anni.map(a => [a, a])], 'Anno'),
      f('tipo', [['', 'Tutti i tipi'], ...TIPI.map(t => [t, t])], 'Tipo'),
      f('categoria', [['', 'Tutte le categorie'], ...[...cats.uscite, ...cats.entrate].map(c => [c.nome, `${c.icona} ${c.nome}`])], 'Categoria'),
      f('conto', [['', 'Tutti i conti'], ['Intesa', 'Intesa'], ['Contanti', 'Contanti']], 'Conto'),
      persone.length ? f('persona', [['', 'Tutte le persone'], ...persone.map(p => [p, p])], 'Persona') : null,
      f('ordine', [['data', 'Dal più recente'], ['importo', 'Dal più grande']], 'Ordine'),
      h('label.spunta', {}, h('input', { type: 'checkbox', checked: filtri.controllare, onchange: e => { filtri.controllare = e.target.checked; disegna(); } }), 'Solo da controllare')),
    risultati);
  disegna();
}

function tabella(lista, cats) {
  return h('div.tabella-scorre', {}, h('table.tabella.archivio', {},
    h('thead', {}, h('tr', {}, ['Data', 'Nome', 'Esercente', 'Categoria', 'Conto', 'Persona', 'Importo'].map(t => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, lista.map(x => {
      const a = aspettoImporto(x);
      return h('tr', { tabindex: 0, onclick: () => apriMovimento(x.id), onkeydown: e => { if (e.key === 'Enter') apriMovimento(x.id); } },
        h('td', {}, testoData(x.data, { anno: true })),
        h('td', {}, x.nome, x.controllare ? h('span.etichetta.attenzione', {}, '!') : null),
        h('td', {}, x.esercente),
        h('td', {}, x.tipo === 'Trasferimento' ? (x.verso ? `${x.conto} → ${x.verso}` : 'Trasferimento') : x.righe.length ? `diviso in ${x.righe.length}` : `${cats.icona(x.categoria)} ${x.categoria}${x.sottocategoria ? ' › ' + x.sottocategoria : ''}`),
        h('td', {}, x.conto || '—'),
        h('td', {}, descriviSituazione(x.situazione, x.persona)),
        h('td.num.' + a.classe, {}, a.segno + euro(x.importo)));
    }))));
}

// ---------------------------------------------------------------- esportazioni

const COLONNE = [
  ['Data', 'data', 'data', 12], ['Tipo', 'tipo', 'testo', 12], ['Nome', 'nome', 'testo', 28], ['Importo', 'importo', 'euro', 11],
  ['Esercente', 'esercente', 'testo', 20], ['Categoria', 'categoria', 'testo', 20], ['Sottocategoria', 'sottocategoria', 'testo', 14],
  ['Conto', 'conto', 'testo', 10], ['Verso', 'verso', 'testo', 10], ['Metodo', 'metodo', 'testo', 10], ['Persona', 'persona', 'testo', 12],
  ['Situazione', 'situazione', 'testo', 14], ['Ricorrente', 'ricorrenza', 'testo', 12], ['Collegato a', 'collegato', 'testo', 12], ['Note', 'note', 'testo', 30],
  ['Origine', 'fonte', 'testo', 10], ['Id', 'id', 'testo', 14],
];
const ordina = l => [...l].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));

export function esportaXlsx(lista, nome) {
  const m = archivio.modello();
  const righe = ordina(lista).flatMap(x => x.righe.map((r, i) => [x.data, x.tipo, r.nome, r.importo, x.esercente, r.categoria, r.sottocategoria, '', '', '', r.persona, r.situazione, '', '', r.note, '', `${x.id}.${i + 1}`]));
  const fogli = [
    { nome: 'Movimenti', colonne: COLONNE.map(([titolo, , tipo, larghezza]) => ({ titolo, tipo, larghezza })), righe: ordina(lista).map(x => COLONNE.map(([, k]) => (k === 'importo' ? x.importo : x[k] ?? ''))) },
  ];
  if (righe.length) fogli.push({ nome: 'Righe dei divisi', colonne: COLONNE.map(([titolo, , tipo, larghezza]) => ({ titolo: titolo === 'Id' ? 'Riga di' : titolo, tipo, larghezza })), righe });
  fogli.push({ nome: 'Abbonamenti', colonne: ['Nome', 'Importo', 'Frequenza', 'Categoria', 'Attivo', 'Note'].map(t => ({ titolo: t, tipo: t === 'Importo' ? 'euro' : 'testo', larghezza: t === 'Nome' ? 24 : 14 })), righe: m.ricorrenti.map(r => [r.nome, Number(r.importo) || 0, r.frequenza, r.categoria, r.attivo, r.note]) });
  scarica(creaXlsx(fogli), nome);
}

export function esportaCsv(lista, nome) {
  const righe = ordina(lista).map(x => Object.fromEntries(COLONNE.map(([t, k]) => [t, k === 'importo' ? (x.tipo === 'Uscita' ? -x.importo : x.importo).toFixed(2).replace('.', ',') : k === 'data' ? x.data.split('-').reverse().join('/') : x[k] ?? ''])));
  const testo = scriviCsv({ colonne: COLONNE.map(([t]) => t), righe }, { sep: ';', bom: true, crlf: true });
  scarica(new Blob([testo], { type: 'text/csv;charset=utf-8' }), nome);
}
