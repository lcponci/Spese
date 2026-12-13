// Importa: l'estratto conto di Intesa (Excel/CSV) e lo storico di Notion (CSV).
// Prima si vede un'anteprima: cosa è stato riconosciuto, cosa c'era già, e solo i movimenti dubbi da controllare.

import { h, euro, notifica, segmenti, selettore, plurale, vai, pallino, sostituisci } from '../ui.js';
import { testoData } from '../calcoli/date.js';
import { METODI, SITUAZIONI, TIPI } from '../calcoli/modello.js';
import { idDaNome } from '../calcoli/categorie.js';
import { leggiFileBanca } from '../calcoli/intesa.js';
import { analizza, operazioni } from '../calcoli/importa.js';
import { analizzaNotion, convertiNotion, CAMPI_NOTION } from '../calcoli/notion.js';
import { arrotonda } from '../formati/csv.js';
import * as archivio from '../dati/archivio.js';
import { categorie, titoloPagina, scheda, rigaMovimento, aspettoImporto, iconaMovimento, descriviSituazione } from './comuni.js';
import { editor } from './movimento.js';

// lo stato resta finché l'app è aperta: si può andare a vedere un'altra pagina e tornare
const st = { scheda: 'intesa', banca: null, analisi: null, errore: '', notion: null, testoNotion: '', risultatoNotion: null, fatto: null };

export function vista(main, [quale]) {
  if (quale === 'notion' || quale === 'intesa') st.scheda = quale;
  main.append(
    titoloPagina('Importa'),
    segmenti(st.scheda, [['intesa', '🏦 Estratto conto Intesa'], ['notion', '🗂️ Storico da Notion']], v => vai('#/importa/' + v), { etichetta: 'Cosa importare' }),
    st.scheda === 'notion' ? notion() : intesa());
}

// ---------------------------------------------------------------- scelta del file

function sceltaFile({ accetta, testo, onfile }) {
  const input = h('input', { type: 'file', accept: accetta, hidden: true, onchange: e => { const f = e.target.files[0]; if (f) onfile(f); e.target.value = ''; } });
  const zona = h('div.zona-file', {
    tabindex: 0, role: 'button', onclick: () => input.click(), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } },
    ondragover: e => { e.preventDefault(); zona.classList.add('sopra'); }, ondragleave: () => zona.classList.remove('sopra'),
    ondrop: e => { e.preventDefault(); zona.classList.remove('sopra'); const f = e.dataTransfer.files[0]; if (f) onfile(f); },
  }, h('span.zona-file-icona', { 'aria-hidden': 'true' }, '📄'), h('strong', {}, testo), h('small.tenue', {}, 'Tocca per scegliere il file (sul PC puoi anche trascinarlo qui)'), input);
  return zona;
}

// ================================================================ INTESA

function intesa() {
  const box = h('div.importa');
  const ridisegna = () => sostituisci(box, contenutoIntesa(ridisegna));
  ridisegna();
  return box;
}

function contenutoIntesa(ridisegna) {
  if (st.fatto?.tipo === 'intesa') {
    const f = st.fatto;
    return [scheda('Fatto ✓',
      h('p', {}, `Ho importato ${plurale(f.nuovi, 'movimento nuovo', 'movimenti nuovi')}${f.collegati ? ` e collegato alla banca ${plurale(f.collegati, 'movimento già segnato', 'movimenti già segnati')}` : ''}.`),
      f.regole ? h('p.tenue', {}, `Ho imparato ${plurale(f.regole, 'regola', 'regole')}: la prossima volta quei movimenti li riconosco da solo.`) : null,
      f.abbonamenti ? h('p.tenue', {}, `Nuovi abbonamenti trovati: ${f.abbonamenti}.`) : null,
      f.controllare ? h('p', {}, h('a', { href: '#/archivio?controllare' }, `${plurale(f.controllare, 'movimento', 'movimenti')} senza categoria: controllali nell'Archivio ›`)) : null,
      h('div.riga-tasti', {},
        h('button.tasto', { type: 'button', onclick: () => { archivio.annulla(f.idModifica); st.fatto = null; notifica('Importazione annullata.'); ridisegna(); } }, 'Annulla l\'importazione'),
        h('button.tasto.primario', { type: 'button', onclick: () => { st.fatto = null; st.analisi = null; st.banca = null; ridisegna(); } }, 'Importa un altro file')))];
  }
  if (!st.analisi) {
    return [
      h('p', {}, 'Carica il file con la lista dei movimenti scaricato da Intesa Sanpaolo. Puoi caricare anche estratti che si sovrappongono: i movimenti già importati non vengono mai doppiati.'),
      sceltaFile({ accetta: '.xlsx,.xls,.csv,.txt,.html,.htm', testo: 'Scegli il file di Intesa (Excel o CSV)', onfile: f => leggiBanca(f, ridisegna) }),
      st.errore ? h('p.errore', { role: 'alert' }, st.errore) : null,
      h('details.spiegazione', {}, h('summary', {}, 'Come scaricare il file da Intesa'),
        h('ol', {},
          h('li', {}, 'Sul PC: entra nel sito di Intesa Sanpaolo, apri il conto e vai su «Movimenti».'),
          h('li', {}, 'Scegli il periodo (per esempio gli ultimi 3 mesi) e premi l\'icona per esportare in Excel.'),
          h('li', {}, 'Torna qui e carica il file appena scaricato.')),
        h('p.tenue', {}, 'Dall\'app Intesa sull\'iPhone di solito si può solo scaricare il PDF: meglio usare il sito dal PC. Se vuoi, il file si può caricare anche dall\'iPhone (app File).')),
    ];
  }
  const a = st.analisi, cats = categorie();
  const P = a.proposte;
  const dubbi = P.filter(p => p.stato === 'nuovo' && (!p.certo || p.avviso) && !p.controllato);
  const sicuri = P.filter(p => p.stato === 'nuovo' && !dubbi.includes(p));
  const amano = P.filter(p => p.stato === 'gia-segnato');
  const doppioni = P.filter(p => p.stato === 'doppione');
  const daImportare = P.filter(p => p.includi && (p.stato === 'nuovo' || p.stato === 'gia-segnato'));
  const senzaCategoria = daImportare.filter(p => p.stato === 'nuovo' && senzaCat(p.mov)).length;
  const nuoviAbb = a.abbonamenti.filter(ab => P.some(p => p.includi && p.stato === 'nuovo' && p.mov.ricorrenza === ab.id));
  const info = st.banca.info || {};
  return [
    h('div.importa-testa', {},
      h('p', {}, h('strong', {}, st.banca.nomeFile), info.da ? ` · dal ${testoData(info.da, { anno: true })} al ${testoData(info.a, { anno: true })}` : '', ` · ${plurale(P.length, 'movimento', 'movimenti')}`),
      h('ul.conteggi', {},
        h('li', {}, h('strong', {}, sicuri.length), ' riconosciuti'),
        h('li', {}, h('strong', {}, dubbi.length), ' da controllare'),
        h('li', {}, h('strong', {}, amano.length), ' già segnati a mano'),
        h('li', {}, h('strong', {}, doppioni.length), ' già importati')),
      h('button.collegamento', { type: 'button', onclick: () => { st.analisi = null; st.banca = null; ridisegna(); } }, 'Cambia file')),

    dubbi.length ? scheda(`Da controllare (${dubbi.length})`,
      h('p.tenue', {}, 'Questi non sono riuscito a classificarli con sicurezza. Scegli la categoria oppure tocca «Correggi» per cambiare tutto (per esempio se è un debito o un prelievo). Quello che scegli me lo ricordo per le prossime volte.'),
      h('ul.proposte', {}, dubbi.map(p => proposta(p, cats, ridisegna, { aperta: true })))) : null,

    sicuri.length ? scheda(`Riconosciuti (${sicuri.length})`,
      h('details', { open: sicuri.length <= 12 }, h('summary', {}, 'Mostra l\'elenco'),
        h('ul.proposte', {}, sicuri.map(p => proposta(p, cats, ridisegna))))) : null,

    amano.length ? scheda(`Già segnati a mano (${amano.length})`,
      h('p.tenue', {}, 'Li avevi già segnati tu (o venivano da Notion): non li aggiungo di nuovo, li collego solo alla riga della banca. Se invece sono due spese diverse, dimmelo.'),
      h('ul.proposte', {}, amano.map(p => h('li.proposta', {},
        h('div.proposta-banca', {}, testoData(p.banca.data, { anno: true }), ' · ', h('code', {}, p.banca.testo), h('strong.num', {}, (p.banca.importo < 0 ? '−' : '+') + euro(Math.abs(p.banca.importo)))),
        h('div.proposta-esistente', {}, '↔ ', h('strong', {}, p.esistente.nome), ` del ${testoData(p.esistente.data)} (${euro(p.esistente.importo)})`),
        h('button.collegamento', { type: 'button', onclick: () => { p.stato = 'nuovo'; p.certo = false; p.includi = true; p.esistente = null; p.perche = 'hai detto che è una spesa diversa'; ridisegna(); } }, 'Sono due spese diverse'))))) : null,

    doppioni.length ? scheda(`Già importati (${doppioni.length})`,
      h('details', {}, h('summary', {}, 'Mostra l\'elenco'),
        h('p.tenue', {}, 'Erano già nell\'app da un estratto precedente: non li importo.'),
        h('ul.proposte.tenue', {}, doppioni.map(p => h('li', {}, `${testoData(p.banca.data, { anno: true })} · ${p.banca.testo} · ${euro(p.banca.importo)}`))))) : null,

    nuoviAbb.length ? scheda('Abbonamenti trovati',
      h('p.tenue', {}, 'Questi pagamenti sembrano ricorrenti: li aggiungo alla pagina Abbonamenti (poi puoi modificarli o disattivarli).'),
      h('ul', {}, nuoviAbb.map(ab => h('li', {}, h('strong', {}, ab.nome), ` · ${euro(Number(ab.importo))} · ${ab.frequenza}`)))) : null,

    h('div.barra-conferma', {},
      senzaCategoria ? h('p.tenue', {}, senzaCategoria === 1 ? '1 movimento resta senza categoria: lo metto in «Altro» e lo segno «da controllare».' : `${senzaCategoria} movimenti restano senza categoria: li metto in «Altro» e li segno «da controllare».`) : null,
      h('button.tasto.primario.grande', { type: 'button', disabled: !daImportare.length, onclick: () => importaBanca(ridisegna) },
        daImportare.length ? `Importa ${plurale(daImportare.filter(p => p.stato === 'nuovo').length, 'movimento', 'movimenti')}` : 'Niente di nuovo da importare')),
  ];
}

const senzaCat = m => (m.tipo === 'Uscita' || m.tipo === 'Entrata') && !m.categoria && !m.righe.length;

async function leggiBanca(file, ridisegna) {
  st.errore = '';
  try {
    const byte = new Uint8Array(await file.arrayBuffer());
    st.banca = await leggiFileBanca(file.name, byte);
    if (!st.banca.righe.length) throw new Error('Nel file non ci sono movimenti.');
    st.analisi = analizza(st.banca.righe, archivio.modello());
  } catch (e) {
    console.error(e);
    st.errore = e.message || String(e);
    st.analisi = null; st.banca = null;
  }
  ridisegna();
}

function proposta(p, cats, ridisegna, { aperta = false } = {}) {
  const m = p.mov;
  const a = aspettoImporto(m);
  const { icona, colore } = iconaMovimento(m);
  const elenco = m.tipo === 'Entrata' ? cats.entrate : cats.uscite;
  const cambia = () => { p.controllato = true; p.certo = true; ridisegna(); };
  const descr = m.tipo === 'Trasferimento'
    ? (m.verso ? `${m.conto} → ${m.verso}` : descriviSituazione(m.situazione, m.persona) || 'Trasferimento')
    : [m.esercente, m.righe.length ? `diviso in ${m.righe.length}` : m.categoria ? (m.sottocategoria ? `${m.categoria} › ${m.sottocategoria}` : m.categoria) : 'senza categoria', descriviSituazione(m.situazione, m.persona)].filter(Boolean).join(' · ');
  return h('li.proposta' + (p.includi ? '' : '.esclusa'), {},
    h('label.proposta-spunta', { title: 'Importa questo movimento' }, h('input', { type: 'checkbox', checked: p.includi, 'aria-label': 'Importa questo movimento', onchange: e => { p.includi = e.target.checked; ridisegna(); } })),
    h('div.proposta-corpo', {},
      h('div.proposta-riga', {},
        pallino(colore, icona, { piccolo: true }),
        h('span.proposta-nome', {}, m.nome || m.esercente || '(senza nome)'),
        h('span.num.' + a.classe, {}, a.segno + euro(m.importo))),
      h('div.proposta-sotto', {}, `${testoData(m.data, { anno: true })} · ${m.tipo} · ${descr}`),
      h('div.proposta-banca', {}, h('code', {}, p.banca.testo)),
      p.perche && (aperta || !p.certo) ? h('div.tenue.piccolo', {}, 'Perché: ', p.perche) : null,
      p.avviso ? h('div.avviso-riga', { role: 'note' }, '⚠️ ', p.avviso) : null,
      p.abbonamento ? h('div.tenue.piccolo', {}, '↻ abbonamento: ', p.abbonamento.nome, p.abbonamento.nuovo ? ' (nuovo)' : '') : null,
      h('div.proposta-azioni', {},
        aperta && (m.tipo === 'Uscita' || m.tipo === 'Entrata') && !m.righe.length
          ? selettore(m.categoria, [['', '— categoria —'], ...elenco.flatMap(c => [[c.nome, `${c.icona} ${c.nome}`], ...cats.sotto(c.nome).map(s => [c.nome + '›' + s.nome, `   ${s.icona} ${c.nome} › ${s.nome}`])])],
            v => { const [c, s = ''] = v.split('›'); m.categoria = c; m.sottocategoria = s; cambia(); }, { 'aria-label': 'Categoria' })
          : null,
        aperta && m.tipo === 'Uscita' ? h('button.tasto.piccolo', { type: 'button', onclick: () => { Object.assign(m, { tipo: 'Trasferimento', categoria: '', sottocategoria: '', verso: 'Contanti', metodo: 'Carta' }); cambia(); } }, '🏧 È un prelievo') : null,
        h('button.tasto.piccolo', { type: 'button', onclick: () => editor(m, { titolo: 'Correggi prima di importare', prendi: nuovo => { p.mov = nuovo; nuovo.id = m.id; nuovo.rif = m.rif; nuovo.fonte = 'intesa'; cambia(); } }) }, '✏️ Correggi'))));
}

function importaBanca(ridisegna) {
  const a = st.analisi, mod = archivio.modello();
  // i movimenti lasciati senza categoria entrano in «Altro», da controllare
  for (const p of a.proposte) if (p.includi && p.stato === 'nuovo' && senzaCat(p.mov)) {
    p.mov.categoria = p.mov.tipo === 'Entrata' ? 'Altre entrate' : 'Altro';
    p.mov.daControllare = true; p.nonImparare = true;
  }
  const ops = operazioni(a, mod);
  for (const o of ops) if (o.t === 'mov' && o.v.daControllare) { o.v.controllare = true; delete o.v.daControllare; }
  // persone nuove (dai bonifici corretti a mano)
  for (const nome of new Set(ops.filter(o => o.t === 'mov').map(o => o.v.persona).filter(Boolean))) {
    if (!mod.persone.some(x => x.nome === nome)) ops.push({ t: 'tab', tab: 'persone', v: { id: idDaNome(nome), nome, note: '' } });
  }
  const nuovi = a.proposte.filter(p => p.includi && p.stato === 'nuovo').length;
  const collegati = a.proposte.filter(p => p.includi && p.stato === 'gia-segnato').length;
  const idModifica = archivio.modifica(ops, `Importato ${st.banca.nomeFile}`);
  st.fatto = {
    tipo: 'intesa', idModifica, nuovi, collegati,
    regole: ops.filter(o => o.t === 'tab' && o.tab === 'regole').length,
    abbonamenti: ops.filter(o => o.t === 'tab' && o.tab === 'ricorrenti').map(o => o.v.nome).join(', '),
    controllare: ops.filter(o => o.t === 'mov' && o.v.controllare).length,
  };
  st.analisi = null; st.banca = null;
  ridisegna();
  scrollTo({ top: 0 });
}

// ================================================================ NOTION

const NOMI_CAMPI = { nome: 'Nome', data: 'Data', importo: 'Importo', categoria: 'Categoria', circuito: 'Circuito → Metodo', status: 'Status → Persona e situazione', tipo: 'Tipo', esercente: 'Esercente', note: 'Note', persona: 'Persona' };

function notion() {
  const box = h('div.importa');
  const ridisegna = () => sostituisci(box, contenutoNotion(ridisegna));
  ridisegna();
  return box;
}

function contenutoNotion(ridisegna) {
  if (st.fatto?.tipo === 'notion') {
    const f = st.fatto;
    return [scheda('Fatto ✓',
      h('p', {}, `Ho importato ${plurale(f.nuovi, 'movimento', 'movimenti')} dallo storico di Notion.`),
      f.controllare ? h('p', {}, h('a', { href: '#/archivio?controllare' }, `${plurale(f.controllare, 'movimento è segnato', 'movimenti sono segnati')} «da controllare» ›`)) : null,
      h('div.riga-tasti', {},
        h('button.tasto', { type: 'button', onclick: () => { archivio.annulla(f.idModifica); st.fatto = null; notifica('Importazione annullata.'); ridisegna(); } }, 'Annulla l\'importazione'),
        h('a.tasto.primario', { href: '#/' }, 'Vai alla Home')))];
  }
  if (!st.notion) {
    return [
      h('p', {}, 'Porta nell\'app tutto lo storico della tabella di Notion. Prima di importare vedi come verrà convertito ogni valore e puoi correggerlo.'),
      sceltaFile({ accetta: '.csv,.txt', testo: 'Scegli il file CSV esportato da Notion', onfile: f => leggiNotion(f, ridisegna) }),
      st.errore ? h('p.errore', { role: 'alert' }, st.errore) : null,
      h('details.spiegazione', {}, h('summary', {}, 'Come esportare da Notion'),
        h('ol', {},
          h('li', {}, 'Su Notion apri la pagina con la tabella delle spese.'),
          h('li', {}, 'In alto a destra tocca «⋯» → «Esporta» → formato «Markdown e CSV» → «Esporta».'),
          h('li', {}, 'Arriva un file .zip: aprilo (doppio clic su Windows) e prendi il file .csv. Se ce ne sono due, scegli quello che finisce con «_all».'),
          h('li', {}, 'Caricalo qui.'))),
    ];
  }
  const a = st.notion, cats = categorie();
  const r = st.risultatoNotion;
  const opzioniColonna = [['', '— nessuna —'], ...a.colonne.map(c => [c, c])];
  const opzCategoria = [['', '— nessuna —'], ['#banca', '🏦 Movimenti bancari (prelievo o commissione)'],
    ...[...cats.uscite, ...cats.entrate].flatMap(c => [[c.nome, `${c.icona} ${c.nome}${c.tipo === 'entrata' ? ' (entrata)' : ''}`], ...cats.sotto(c.nome).map(s => [c.nome + '›' + s.nome, `   ${s.icona} ${c.nome} › ${s.nome}`])])];
  const valCategoria = x => (x?.speciale === 'banca' ? '#banca' : x?.sottocategoria ? `${x.categoria}›${x.sottocategoria}` : x?.categoria || '');
  const cambiato = () => { st.risultatoNotion = null; ridisegna(); };
  const tabellaValori = (campo, titolo, cella) => {
    const val = [...a.valori[campo].entries()].sort((x, y) => y[1].n - x[1].n);
    if (!a.col[campo] || !val.length) return null;
    return scheda(titolo, h('table.tabella.mappa', {},
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Su Notion'), h('th', { scope: 'col' }, 'Righe'), h('th', { scope: 'col' }, 'Nell\'app'))),
      h('tbody', {}, val.map(([v, x]) => h('tr' + (x.a?.sconosciuta ? '.da-vedere' : ''), {}, h('td', {}, v || h('em.tenue', {}, '(vuoto)')), h('td.num', {}, x.n), h('td', {}, cella(v, x)))))));
  };
  return [
    h('div.importa-testa', {},
      h('p', {}, h('strong', {}, a.nomeFile), ` · ${plurale(a.righe.length, 'riga', 'righe')}`),
      h('button.collegamento', { type: 'button', onclick: () => { st.notion = null; st.risultatoNotion = null; ridisegna(); } }, 'Cambia file')),
    scheda('Colonne',
      h('p.tenue', {}, 'Ho cercato le colonne per nome. Se una è sbagliata, sceglila qui.'),
      h('div.griglia-campi', {}, CAMPI_NOTION.map(campo => h('label.campo', {}, h('span.campo-nome', {}, NOMI_CAMPI[campo]),
        selettore(a.col[campo] || '', opzioniColonna, v => {
          const scelte = { ...a.col, [campo]: v };
          st.notion = { ...analizzaNotion(st.testoNotion, archivio.modello(), { colonneScelte: scelte }), nomeFile: a.nomeFile };
          cambiato();
        }, { 'aria-label': NOMI_CAMPI[campo] }))))),
    tabellaValori('categoria', 'Categorie', (v, x) => selettore(valCategoria(x.a), opzCategoria, s => {
      x.a = s === '#banca' ? { speciale: 'banca' } : (([c, sub = '']) => ({ categoria: c, sottocategoria: sub }))(s.split('›'));
      cambiato();
    }, { 'aria-label': `Categoria per ${v}` })),
    tabellaValori('circuito', 'Circuito → Metodo', (v, x) => selettore(x.a || '', [['', '— nessuno —'], ...METODI.map(m => [m, m])], s => { x.a = s; cambiato(); }, { 'aria-label': `Metodo per ${v}` })),
    tabellaValori('status', 'Status → Persona e situazione', (v, x) => h('div.riga-campi', {},
      selettore(x.a?.situazione || '', [['', '— nessuna —'], ...SITUAZIONI.map(s => [s, s])], s => { x.a = { ...x.a, situazione: s, sconosciuta: false }; cambiato(); }, { 'aria-label': `Situazione per ${v}` }),
      h('input', { type: 'text', value: x.a?.persona || '', placeholder: 'Persona', 'aria-label': `Persona per ${v}`, onchange: e => { x.a = { ...x.a, persona: e.target.value.trim(), sconosciuta: false }; cambiato(); } }))),
    tabellaValori('tipo', 'Tipo', (v, x) => h('div.riga-campi', {},
      selettore(x.a?.tipo || '', [['', '— dal segno dell\'importo —'], ...TIPI.map(t => [t, t])], s => { x.a = { ...x.a, tipo: s }; cambiato(); }, { 'aria-label': `Tipo per ${v}` }),
      h('label.spunta', {}, h('input', { type: 'checkbox', checked: Boolean(x.a?.ricorrente), onchange: e => { x.a = { ...x.a, ricorrente: e.target.checked }; cambiato(); } }), 'ricorrente'))),
    r ? anteprimaNotion(r, ridisegna) : h('div.barra-conferma', {}, h('button.tasto.primario.grande', { type: 'button', onclick: () => { st.risultatoNotion = convertiNotion(st.notion, archivio.modello()); ridisegna(); } }, 'Vedi l\'anteprima')),
  ];
}

async function leggiNotion(file, ridisegna) {
  st.errore = '';
  try {
    const byte = new Uint8Array(await file.arrayBuffer());
    let testo = new TextDecoder('utf-8').decode(byte);
    if (testo.includes('�')) testo = new TextDecoder('windows-1252').decode(byte);
    st.testoNotion = testo;
    st.notion = { ...analizzaNotion(testo, archivio.modello()), nomeFile: file.name };
    st.risultatoNotion = null;
  } catch (e) {
    console.error(e);
    st.errore = e.message || String(e);
    st.notion = null;
  }
  ridisegna();
}

function anteprimaNotion(r, ridisegna) {
  const movs = r.movimenti;
  const perAnno = new Map();
  for (const m of movs) perAnno.set(m.data.slice(0, 4), (perAnno.get(m.data.slice(0, 4)) || 0) + 1);
  const controllare = movs.filter(m => m.controllare);
  const uscite = arrotonda(movs.filter(m => m.tipo === 'Uscita').reduce((s, m) => s + m.importo, 0));
  return h('div', {},
    scheda('Anteprima',
      h('ul.conteggi', {},
        h('li', {}, h('strong', {}, movs.length), ' da importare'),
        h('li', {}, h('strong', {}, controllare.length), ' da controllare dopo'),
        h('li', {}, h('strong', {}, r.giaPresenti), ' già importati'),
        h('li', {}, h('strong', {}, r.problemi.length), ' saltati')),
      h('p.tenue', {}, [...perAnno.entries()].sort().map(([a, n]) => `${a}: ${n}`).join(' · '), movs.length ? ` · uscite in tutto ${euro(uscite)}` : ''),
      r.abbonamenti.length ? h('p', {}, '↻ Abbonamenti: ', r.abbonamenti.map(a => `${a.nome} (${euro(Number(a.importo))}, ${a.frequenza})`).join(', ')) : null,
      r.problemi.length ? h('details', {}, h('summary', {}, `Righe saltate (${r.problemi.length})`),
        h('ul', {}, r.problemi.map(p => h('li', {}, `Riga ${p.riga}${p.nome ? ` «${p.nome}»` : ''}: ${p.motivo}`)))) : null),
    controllare.length ? scheda(`Da controllare dopo (${controllare.length})`,
      h('p.tenue', {}, 'Li importo lo stesso, segnati «da controllare»: li ritrovi nell\'Archivio. Se sono tanti, conviene prima correggere le tabelle qui sopra.'),
      h('ul.movimenti', {}, controllare.slice(0, 15).map(m => rigaMovimento(m, { mostraData: true, onclick: () => {} }))),
      controllare.length > 15 ? h('p.tenue', {}, `… e altri ${controllare.length - 15}`) : null) : null,
    movs.length ? scheda('Primi movimenti',
      h('ul.movimenti', {}, [...movs].sort((a, b) => (a.data < b.data ? 1 : -1)).slice(0, 10).map(m => rigaMovimento(m, { mostraData: true, onclick: () => {} })))) : null,
    h('div.barra-conferma', {},
      h('button.tasto', { type: 'button', onclick: () => { st.risultatoNotion = null; ridisegna(); } }, 'Torna a correggere'),
      h('button.tasto.primario.grande', { type: 'button', disabled: !movs.length, onclick: () => importaNotion(ridisegna) }, movs.length ? `Importa ${plurale(movs.length, 'movimento', 'movimenti')}` : 'Niente di nuovo')));
}

function importaNotion(ridisegna) {
  const r = st.risultatoNotion, mod = archivio.modello();
  const ops = r.movimenti.map(v => ({ t: 'mov', v }));
  for (const a of r.abbonamenti) ops.push({ t: 'tab', tab: 'ricorrenti', v: a });
  for (const nome of new Set(r.movimenti.map(m => m.persona).filter(Boolean))) {
    if (!mod.persone.some(x => x.nome === nome)) ops.push({ t: 'tab', tab: 'persone', v: { id: idDaNome(nome), nome, note: '' } });
  }
  const idModifica = archivio.modifica(ops, `Importato lo storico di Notion (${r.movimenti.length})`);
  st.fatto = { tipo: 'notion', idModifica, nuovi: r.movimenti.length, controllare: r.movimenti.filter(m => m.controllare).length };
  st.notion = null; st.risultatoNotion = null; st.testoNotion = '';
  ridisegna();
  scrollTo({ top: 0 });
}
