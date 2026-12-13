// Aggiungi una spesa. Tre modi nell'app (il quarto, Siri, passa dai Comandi Rapidi dell'iPhone):
//  1. Tasti: importo, tocco la categoria, fatto. Oggi e Contanti già impostati; categorie ed esercenti più usati in cima.
//  2. Frase: "4,50 coop pane" → anteprima → conferma.
//  3. Scontrino: foto (lettura del testo nel browser) o testo incollato; e gli scontrini arrivati dall'iPhone.

import { h, euro, notifica, vai, segmenti, pallino, sostituisci } from '../ui.js';
import { oggi, piuGiorni, testoData } from '../calcoli/date.js';
import { nuovoMovimento } from '../calcoli/modello.js';
import { leggiFrase } from '../calcoli/frase.js';
import { leggiScontrino } from '../calcoli/scontrino.js';
import * as archivio from '../dati/archivio.js';
import { scontriniInAttesa, togliScontrino, scartaScontrino, idDaIssue } from '../dati/posta.js';
import { categorie, titoloPagina, scheda, descriviSituazione } from './comuni.js';
import { salva, editor } from './movimento.js';

const RAPIDA = location.pathname.endsWith('nuova.html') || new URLSearchParams(location.search).has('nuova');

export function vista(main, [modo = 'tasti']) {
  const schede = [['tasti', '⌨️ Tasti'], ['frase', '💬 Frase'], ['scontrino', '🧾 Scontrino']];
  const n = scontriniInAttesa().length;
  main.append(
    h('div.aggiungi-testa', {},
      h('h1.nascosto-visivo', {}, 'Aggiungi una spesa'),
      segmenti(modo, schede.map(([k, t]) => [k, k === 'scontrino' && n ? `${t} (${n})` : t]), v => vai('#/aggiungi/' + v), { etichetta: 'Come vuoi aggiungerla' }),
      RAPIDA ? h('a.collegamento', { href: 'index.html#/', title: 'Apri Spiccioli' }, '🏠 App ›') : null),
    modo === 'frase' ? frase() : modo === 'scontrino' ? scontrino() : tasti());
}

// ---------------------------------------------------------------- più usati

function piuUsati() {
  const m = archivio.modello();
  const da = piuGiorni(oggi(), -120);
  const contaCat = { uscita: new Map(), entrata: new Map() }, contaEs = new Map();
  for (const x of m.movimenti.values()) {
    if (x.data < da || (x.tipo !== 'Uscita' && x.tipo !== 'Entrata')) continue;
    const peso = ['app', 'siri', 'frase', 'scontrino'].includes(x.fonte) ? 3 : 1; // contano di più quelli segnati a mano
    const cat = x.righe.length ? x.righe[0].categoria : x.categoria;
    const c = contaCat[x.tipo === 'Entrata' ? 'entrata' : 'uscita'];
    if (cat) c.set(cat, (c.get(cat) || 0) + peso);
    if (x.esercente && x.tipo === 'Uscita') {
      const k = x.esercente;
      const e = contaEs.get(k) || { n: 0, cat: new Map() };
      e.n += peso; if (cat) e.cat.set(cat + '|' + (x.sottocategoria || ''), (e.cat.get(cat + '|' + (x.sottocategoria || '')) || 0) + 1);
      contaEs.set(k, e);
    }
  }
  const esercenti = [...contaEs.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 12)
    .map(([nome, e]) => ({ nome, categoria: [...e.cat.entries()].sort((a, b) => b[1] - a[1])[0]?.[0].split('|') || ['', ''] }));
  return { contaCat, esercenti };
}

// ---------------------------------------------------------------- 1. tasti

function tasti() {
  const cats = categorie();
  const { contaCat, esercenti } = piuUsati();
  const st = { cifre: '', tipo: 'Uscita', data: oggi(), metodo: 'Contanti', esercente: '', sotto: null };
  const box = h('div.tasti-box');
  const importo = () => {
    if (!st.cifre) return 0;
    return Number(st.cifre.replace(',', '.')) || 0;
  };
  const premi = t => {
    if (t === '⌫') st.cifre = st.cifre.slice(0, -1);
    else if (t === ',') { if (!st.cifre.includes(',')) st.cifre = (st.cifre || '0') + ','; }
    else {
      const [int, dec] = st.cifre.split(',');
      if (dec != null && dec.length >= 2) return;
      if (dec == null && int.length >= 6) return;
      st.cifre = st.cifre === '0' ? t : st.cifre + t;
    }
    disegnaDisplay();
  };
  const display = h('div.display', { 'aria-live': 'polite' });
  const disegnaDisplay = () => {
    const [int, dec] = (st.cifre || '0').split(',');
    display.replaceChildren(h('span.display-segno', {}, st.tipo === 'Entrata' ? '+' : ''), h('span.display-int', {}, Number(int || 0).toLocaleString('it-IT')),
      h('span.display-dec', { class: dec == null ? 'fantasma' : '' }, ',' + (dec ?? '').padEnd(2, '0')), h('span.display-euro', {}, ' €'));
    box.classList.toggle('pronto', importo() > 0);
  };
  const salvaCon = (categoria, sottocategoria = '') => {
    const imp = importo();
    if (!(imp > 0)) { notifica('Prima scrivi l\'importo.'); display.classList.add('scuoti'); setTimeout(() => display.classList.remove('scuoti'), 400); return; }
    const conto = st.metodo === 'Contanti' ? 'Contanti' : 'Intesa';
    salva(nuovoMovimento({ tipo: st.tipo, data: st.data, importo: imp, categoria, sottocategoria, esercente: st.esercente, nome: st.esercente || sottocategoria || categoria, conto, metodo: st.metodo, fonte: 'app' }), st.tipo === 'Entrata' ? 'Entrata segnata' : 'Spesa segnata');
    st.cifre = ''; st.esercente = ''; st.sotto = null; st.data = oggi();
    if (RAPIDA) box.classList.add('fatto'), setTimeout(() => box.classList.remove('fatto'), 1200);
    disegna();
  };
  const dettagli = () => editor(nuovoMovimento({ tipo: st.tipo, data: st.data, importo: importo(), esercente: st.esercente, conto: st.metodo === 'Contanti' ? 'Contanti' : 'Intesa', metodo: st.metodo, fonte: 'app' }), { nuovo: true, titolo: 'Nuovo movimento', onSalvato: () => { st.cifre = ''; st.esercente = ''; disegna(); } });

  const disegna = () => {
    const elenco = (st.tipo === 'Entrata' ? cats.entrate : cats.uscite);
    const cont = contaCat[st.tipo === 'Entrata' ? 'entrata' : 'uscita'];
    const ordinate = [...elenco].sort((a, b) => (cont.get(b.nome) || 0) - (cont.get(a.nome) || 0) || (Number(a.ordine) - Number(b.ordine)));
    const suggerita = st.esercente ? esercenti.find(e => e.nome === st.esercente)?.categoria : null;
    const dataTesto = st.data === oggi() ? 'Oggi' : st.data === piuGiorni(oggi(), -1) ? 'Ieri' : testoData(st.data, { giorno: true });
    const inputData = h('input.nascosto-visivo', { type: 'date', value: st.data, max: oggi(), 'aria-label': 'Scegli il giorno', onchange: e => { if (e.target.value) { st.data = e.target.value; disegna(); } } });
    box.replaceChildren(
      h('div.tasti-alto', {},
        segmenti(st.tipo, [['Uscita', 'Uscita'], ['Entrata', 'Entrata']], v => { st.tipo = v; st.esercente = ''; disegna(); }, { etichetta: 'Uscita o entrata' }),
        display,
        h('div.chips', {},
          h('button.chip', { type: 'button', onclick: () => { st.data = st.data === oggi() ? piuGiorni(oggi(), -1) : oggi(); disegna(); }, title: 'Tocca per passare da oggi a ieri' }, '📅 ' + dataTesto),
          h('label.chip', { title: 'Scegli un altro giorno dal calendario' }, 'Altro giorno', inputData),
          h('button.chip', { type: 'button', onclick: () => { st.metodo = st.metodo === 'Contanti' ? 'Carta' : 'Contanti'; disegna(); }, title: 'Tocca per cambiare' }, st.metodo === 'Contanti' ? '💶 Contanti' : '💳 Carta'),
          h('button.chip', { type: 'button', onclick: dettagli }, 'Dettagli…')),
        st.tipo === 'Uscita' && esercenti.length ? h('div.esercenti-rapidi', { role: 'group', 'aria-label': 'Esercenti più usati' },
          esercenti.map(e => h('button.chip' + (st.esercente === e.nome ? '.scelto' : ''), { type: 'button', 'aria-pressed': String(st.esercente === e.nome), onclick: () => { st.esercente = st.esercente === e.nome ? '' : e.nome; st.sotto = null; disegna(); } }, e.nome))) : null),
      st.sotto ? h('div.sotto-scelta', {},
        h('p', {}, `${cats.icona(st.sotto)} ${st.sotto}: quale?`),
        h('div.griglia-cat', {}, [...cats.sotto(st.sotto).map(sc => h('button.cat', { type: 'button', style: { '--colore': cats.colore(st.sotto) }, onclick: () => salvaCon(st.sotto, sc.nome) }, h('span.cat-icona', {}, sc.icona), h('span.cat-nome', {}, sc.nome))),
          h('button.cat', { type: 'button', style: { '--colore': cats.colore(st.sotto) }, onclick: () => salvaCon(st.sotto, '') }, h('span.cat-icona', {}, cats.icona(st.sotto)), h('span.cat-nome', {}, 'Altro ' + st.sotto)),
          h('button.cat.indietro-cat', { type: 'button', onclick: () => { st.sotto = null; disegna(); } }, h('span.cat-icona', {}, '‹'), h('span.cat-nome', {}, 'Indietro'))]))
        : h('div.griglia-cat', { role: 'group', 'aria-label': 'Tocca la categoria per salvare' }, ordinate.map(c => h('button.cat' + (suggerita?.[0] === c.nome ? '.suggerita' : ''), {
          type: 'button', style: { '--colore': cats.colore(c.nome) }, 'aria-label': `Salva in ${c.nome}`,
          onclick: () => { if (cats.sotto(c.nome).length) { if (suggerita?.[0] === c.nome && suggerita[1]) { salvaCon(c.nome, suggerita[1]); return; } if (!(importo() > 0)) { salvaCon(c.nome); return; } st.sotto = c.nome; disegna(); } else salvaCon(c.nome); },
        }, h('span.cat-icona', {}, c.icona), h('span.cat-nome', {}, c.nome)))),
      h('div.tastierino', { role: 'group', 'aria-label': 'Tastierino' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'].map(t => h('button.tasto-num', { type: 'button', onclick: () => premi(t), 'aria-label': t === '⌫' ? 'Cancella' : t }, t))),
      h('div.fatto-segno', { 'aria-hidden': 'true' }, '✓'));
    disegnaDisplay();
  };
  disegna();
  // tastiera del PC
  const tastiera = e => {
    if (!box.isConnected) { document.removeEventListener('keydown', tastiera); return; }
    if (e.target.closest('input, textarea, select') || document.body.classList.contains('con-foglio')) return;
    if (/^[0-9]$/.test(e.key)) premi(e.key);
    else if (e.key === ',' || e.key === '.') premi(',');
    else if (e.key === 'Backspace') premi('⌫');
    else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', tastiera);
  return box;
}

// ---------------------------------------------------------------- 2. frase

function frase() {
  const campo = h('input.frase-campo', { type: 'text', placeholder: 'es. 4,50 coop pane', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': 'Scrivi la spesa in una frase' });
  const anteprima = h('div.anteprima');
  let r = null;
  const aggiorna = () => {
    const t = campo.value.trim();
    if (!t) { r = null; anteprima.replaceChildren(esempi()); return; }
    r = leggiFrase(t, archivio.modello());
    anteprima.replaceChildren(schedaAnteprima(r, daFrase()));
  };
  const daFrase = () => nuovoMovimento({
    ...r, importo: r.importo || 0, fonte: 'frase',
    conto: r.conto || (r.tipo === 'Uscita' && ['Debito', 'Pagato da altri', 'Regalo ricevuto'].includes(r.situazione) ? '' : r.tipo === 'Trasferimento' && r.verso ? 'Intesa' : 'Contanti'),
    metodo: r.metodo || (r.tipo === 'Uscita' && ['Debito', 'Pagato da altri', 'Regalo ricevuto'].includes(r.situazione) ? 'Altro' : 'Contanti'),
  });
  const conferma = () => {
    if (!r) return;
    const mov = daFrase();
    if (!(mov.importo > 0) || (mov.tipo !== 'Trasferimento' && !mov.categoria) || (mov.situazione && !mov.persona && !['Pagato da altri', 'Regalo ricevuto'].includes(mov.situazione))) {
      editor(mov, { nuovo: true, titolo: 'Completa il movimento', onSalvato: () => { campo.value = ''; aggiorna(); } });
      return;
    }
    salva(mov, 'Segnato');
    campo.value = ''; aggiorna(); campo.focus();
  };
  campo.addEventListener('input', aggiorna);
  campo.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); conferma(); } });
  aggiorna();
  setTimeout(() => campo.focus(), 50);
  return h('div.frase-box', {},
    h('form', { onsubmit: e => { e.preventDefault(); conferma(); } }, campo),
    anteprima,
    h('div.riga-tasti', {},
      h('button.tasto', { type: 'button', onclick: () => r && editor(daFrase(), { nuovo: true, titolo: 'Modifica prima di salvare', onSalvato: () => { campo.value = ''; aggiorna(); } }) }, 'Modifica i dettagli'),
      h('button.tasto.primario', { type: 'button', onclick: conferma }, 'Conferma')));
}

function esempi() {
  return h('div.esempi', {}, h('p.tenue', {}, 'Scrivi come parli. Esempi:'),
    h('ul', {}, ['4,50 coop pane', '12 lego ieri', '30 pizza debito mamma', 'prestato 20 a luca', '8,90 farmacia carta', '+40 ripetizioni', 'prelievo 50', '15 libro feltrinelli lunedì'].map(t => h('li', {}, h('code', {}, t)))));
}

// r = cosa ho capito dalla frase, m = il movimento che verrà salvato (con conto e metodo già decisi)
function schedaAnteprima(r, m) {
  const cats = categorie();
  const dubbio = k => r.dubbi.includes(k);
  const voce = (k, v, d = false) => h('div.ant-voce' + (d ? '.dubbio' : ''), {}, h('span.ant-nome', {}, k), h('span.ant-valore', {}, v || '—'));
  return h('div.ant-scheda', {},
    h('div.ant-testa', {},
      r.categoria ? pallino(cats.colore(r.categoria), cats.icona(r.categoria, r.sottocategoria)) : pallino('var(--c-grigio)', r.tipo === 'Trasferimento' ? '🔁' : '?'),
      h('strong', {}, r.nome || '—'),
      h('span.ant-importo', {}, r.importo != null ? (r.tipo === 'Entrata' ? '+' : '') + euro(r.importo) : '? €')),
    h('div.ant-griglia', {},
      voce('Tipo', r.tipo), voce('Data', testoData(r.data, { giorno: true })),
      r.tipo !== 'Trasferimento' ? voce('Categoria', r.categoria ? `${r.categoria}${r.sottocategoria ? ' › ' + r.sottocategoria : ''}` : 'non capita', dubbio('categoria'))
        : m.verso ? voce('Soldi', `da ${m.conto} a ${m.verso}`) : voce('Soldi', m.conto === 'Contanti' ? 'in contanti' + (r.conto ? '' : ' (predefinito)') : 'sul conto Intesa'),
      r.tipo !== 'Trasferimento' ? voce('Esercente', r.esercente) : null,
      r.tipo !== 'Trasferimento' ? voce('Pagato con', m.conto === '' ? 'non con soldi miei' : m.metodo + (r.metodo ? '' : ' (predefinito)')) : null,
      r.situazione || r.persona ? voce('Persona', descriviSituazione(r.situazione, r.persona)) : null),
    r.dubbi.length ? h('p.tenue', {}, `Non ho capito: ${r.dubbi.join(', ')}. Premendo Conferma potrai completarlo.`) : null);
}

// ---------------------------------------------------------------- 3. scontrino

function scontrino() {
  const box = h('div.scontrino-box');
  const disegna = () => {
    const attesa = scontriniInAttesa();
    const stato = h('p.tenue', { 'aria-live': 'polite' });
    const foto = h('input.nascosto-visivo', { type: 'file', accept: 'image/*', capture: 'environment', onchange: async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        stato.textContent = 'Leggo lo scontrino… (la prima volta scarica il lettore, ~10 MB)';
        const testo = await leggiTestoImmagine(file, p => { stato.textContent = p; });
        stato.textContent = '';
        proponi(testo);
      } catch (err) { stato.textContent = 'Non sono riuscito a leggerlo: ' + err.message + '. Prova a incollare il testo.'; }
      e.target.value = '';
    } });
    const incolla = h('textarea', { rows: 5, placeholder: 'Incolla qui il testo dello scontrino (sull\'iPhone: apri la foto, tieni premuto sul testo, «Seleziona tutto», «Copia»).' });
    sostituisci(box,
      attesa.length ? scheda(`Arrivati dall'iPhone (${attesa.length})`, h('ul.scontrini', {}, attesa.map(sc => h('li', {}, h('div.sc-riga', {},
        h('div', {}, h('strong', {}, sc.proposta.esercente || 'Scontrino'), h('p.tenue', {}, `${sc.proposta.importo != null ? euro(sc.proposta.importo) : '? €'} · ${testoData(sc.proposta.data)} · mandato il ${testoData(sc.quando)}`)),
        h('div.riga-tasti', {},
          h('button.tasto.piccolo', { type: 'button', onclick: async () => { await scartaScontrino(sc.numero); notifica('Scontrino scartato.'); disegna(); } }, 'Scarta'),
          h('button.tasto.primario.piccolo', { type: 'button', onclick: () => proponi(sc.testo, { id: idDaIssue(sc.numero), numero: sc.numero, quando: sc.quando }) }, 'Controlla e salva'))))))) : null,
      scheda('Dalla foto',
        h('label.tasto.primario.grande', {}, '📷 Fotografa o scegli lo scontrino', foto),
        stato,
        h('p.tenue.piccolo', {}, 'Il testo viene letto qui sul dispositivo: la foto non viene mandata da nessuna parte. Sull\'iPhone funziona meglio il comando rapido «Scontrino» (vedi la Guida), che usa il lettore di Apple.')),
      scheda('Dal testo', incolla, h('button.tasto', { type: 'button', onclick: () => incolla.value.trim() && proponi(incolla.value) }, 'Leggi il testo')));
  };
  const proponi = (testo, { id = '', numero = null, quando } = {}) => {
    const r = leggiScontrino(testo, archivio.modello(), quando ? { quando } : {});
    const mov = nuovoMovimento({
      id, tipo: 'Uscita', data: r.data, importo: r.importo || 0, esercente: r.esercente, categoria: r.categoria, sottocategoria: r.sottocategoria,
      nome: r.nome, metodo: r.metodo || 'Contanti', conto: r.conto || 'Contanti', fonte: 'scontrino',
      note: r.prodotti.length ? 'Scontrino: ' + r.prodotti.map(p => `${p.nome} ${euro(p.importo)}`).join(', ') : '',
    });
    editor(mov, {
      nuovo: true, titolo: 'Scontrino letto: controlla',
      onSalvato: () => { if (numero != null) togliScontrino(numero); disegna(); },
    });
    if (r.prodotti.length > 1) notifica(`Ho trovato ${r.prodotti.length} prodotti: se vuoi dividerlo, usa «Dividi in righe».`, { durata: 6000 });
  };
  disegna();
  return box;
}

// Lettura del testo dalla foto con Tesseract.js (libreria libera), caricata solo quando serve.
let tesseract = null;
async function leggiTestoImmagine(file, avanzamento) {
  if (!tesseract) {
    await new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = ok; s.onerror = () => ko(new Error('non riesco a scaricare il lettore (serve la connessione)'));
      document.head.append(s);
    });
    tesseract = window.Tesseract;
  }
  const r = await tesseract.recognize(file, 'ita', { logger: x => { if (x.status && x.progress != null) avanzamento?.(`${x.status === 'recognizing text' ? 'Leggo' : 'Preparo il lettore'}… ${Math.round(x.progress * 100)}%`); } });
  return r.data.text;
}
