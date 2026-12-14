// Avvio dell'app: cornice (menu in basso sul telefono, a sinistra sul PC), indirizzi delle pagine, indicatore di salvataggio.

import { h, foglio, chiudiTuttiIFogli, adattaCifre } from './ui.js';
import * as archivio from './dati/archivio.js';
import * as sincro from './dati/sincro.js';
import * as stato from './stato.js';
import { avviaAggiornamenti } from './aggiornamenti.js';
import { registraApriMovimento } from './viste/comuni.js';
import { apriMovimento } from './viste/movimento.js';
import * as home from './viste/home.js';
import * as categoria from './viste/categoria.js';
import * as abbonamenti from './viste/abbonamenti.js';
import * as esercenti from './viste/esercenti.js';
import * as persone from './viste/persone.js';
import * as aggiungi from './viste/aggiungi.js';
import * as tabella from './viste/tabella.js';
import * as importa from './viste/importa.js';
import * as impostazioni from './viste/impostazioni.js';
import * as guida from './viste/guida.js';
import * as benvenuto from './viste/benvenuto.js';

const RAPIDA = location.pathname.endsWith('nuova.html');

const PAGINE = {
  '': { vista: home.vista, titolo: 'Home', icona: '🏠' },
  categoria: { vista: categoria.vista, titolo: 'Categoria', sotto: '' },
  abbonamenti: { vista: abbonamenti.vista, titolo: 'Abbonamenti', icona: '↻' },
  esercenti: { vista: esercenti.vista, titolo: 'Esercenti', icona: '🏪' },
  esercente: { vista: esercenti.vistaEsercente, titolo: 'Esercente', sotto: 'esercenti' },
  persone: { vista: persone.vista, titolo: 'Persone', icona: '👥' },
  persona: { vista: persone.vistaPersona, titolo: 'Persona', sotto: 'persone' },
  aggiungi: { vista: aggiungi.vista, titolo: 'Aggiungi', icona: '＋', ferma: true },
  archivio: { vista: tabella.vista, titolo: 'Archivio', icona: '📋' },
  importa: { vista: importa.vista, titolo: 'Importa', icona: '📥', ferma: true },
  impostazioni: { vista: impostazioni.vista, titolo: 'Impostazioni', icona: '⚙️' },
  guida: { vista: guida.vista, titolo: 'Guida', icona: '❓' },
};
// menu: sul PC tutte; sul telefono le prime quattro in basso (con il + al centro) e le altre in «Altro»
const MENU = ['', 'archivio', 'aggiungi', 'abbonamenti', 'esercenti', 'persone', 'importa', 'impostazioni', 'guida'];
const IN_BASSO = ['', 'archivio', 'aggiungi', 'abbonamenti'];

let main, menuLato, menuBasso, indicatore;
let paginaAttuale = null;

function leggiIndirizzo() {
  const [percorso, q = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const parti = percorso.split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch { return p; } });
  const nome = parti.shift() || (RAPIDA ? 'aggiungi' : '');
  return { nome: PAGINE[nome] ? nome : '', parti, query: new URLSearchParams(q) };
}

function mostra({ tieniScroll = false } = {}) {
  if (!archivio.haDati() && !sincro.configurata() && !archivio.inProva()) {
    const { nome } = leggiIndirizzo();
    if (nome !== 'guida') {
      document.body.classList.add('senza-menu');
      main.replaceChildren();
      benvenuto.vista(main);
      return;
    }
  }
  document.body.classList.remove('senza-menu');
  const ind = leggiIndirizzo();
  const p = PAGINE[ind.nome];
  const y = scrollY;
  const chiave = ind.nome + '/' + ind.parti.join('/');
  const nuovo = h('div.pagina' + (paginaAttuale === chiave ? '' : '.entra'));   // l'effetto di entrata solo cambiando pagina
  // le pagine fanno main.append(…, condizione ? x : null): i pezzi vuoti si saltano (altrimenti comparirebbe «null»)
  nuovo.append = (...figli) => Element.prototype.append.call(nuovo, ...figli.flat(Infinity).filter(x => x != null && x !== false && x !== ''));
  try {
    p.vista(nuovo, ind.parti, ind.query);
  } catch (e) {
    console.error(e);
    nuovo.replaceChildren(h('div.vuoto', {}, h('p', {}, 'Qualcosa è andato storto in questa pagina.'), h('p.tenue', {}, String(e.message || e)), h('a.tasto', { href: '#/' }, 'Torna alla Home')));
  }
  main.replaceChildren(nuovo);
  adattaCifre(nuovo);
  if (tieniScroll && paginaAttuale === chiave) scrollTo({ top: y });
  else if (paginaAttuale !== chiave) scrollTo({ top: 0 });
  paginaAttuale = chiave;
  document.title = ind.nome ? `${ind.parti[0] || p.titolo} · Spiccioli` : 'Spiccioli';
  const attiva = p.sotto ?? ind.nome;
  for (const a of document.querySelectorAll('[data-pagina]')) a.toggleAttribute('aria-current', a.dataset.pagina === attiva);
  document.querySelector('.tasto-altro')?.toggleAttribute('aria-current', !IN_BASSO.includes(attiva) && attiva !== 'categoria');
}

let attesaCifre = 0;
addEventListener('resize', () => { clearTimeout(attesaCifre); attesaCifre = setTimeout(() => adattaCifre(), 150); });

function cornice() {
  const voce = k => h('a.voce-menu', { href: '#/' + k, 'data-pagina': k }, h('span.voce-icona', { 'aria-hidden': 'true' }, PAGINE[k].icona), h('span', {}, PAGINE[k].titolo));
  indicatore = h('button.sincro', { type: 'button', onclick: () => { location.hash = '#/impostazioni'; } });
  menuLato = h('nav.menu-lato', { 'aria-label': 'Menu' },
    h('a.marchio', { href: '#/' }, h('img', { src: 'icone/icona-32.png', alt: '', width: 28, height: 28 }), 'Spiccioli'),
    h('a.tasto.primario.aggiungi-lato', { href: '#/aggiungi', 'data-pagina': 'aggiungi' }, '＋ Aggiungi'),
    MENU.filter(k => k !== 'aggiungi').map(voce));
  menuBasso = h('nav.menu-basso', { 'aria-label': 'Menu' },
    IN_BASSO.map(k => (k === 'aggiungi'
      ? h('a.voce-menu.voce-piu', { href: '#/aggiungi', 'data-pagina': 'aggiungi', 'aria-label': 'Aggiungi una spesa' }, h('span.piu', { 'aria-hidden': 'true' }, '+'))
      : voce(k))),
    h('button.voce-menu.tasto-altro', { type: 'button', onclick: altro }, h('span.voce-icona', { 'aria-hidden': 'true' }, '☰'), h('span', {}, 'Altro')));
  const testa = h('header.testa', {},
    h('a.marchio', { href: RAPIDA ? 'index.html#/' : '#/' }, h('img', { src: 'icone/icona-32.png', alt: '', width: 24, height: 24 }), 'Spiccioli'),
    archivio.inProva() ? h('a.etichetta-prova', { href: '#/impostazioni', title: 'Stai guardando dati inventati' }, 'PROVA') : null,
    indicatore);
  main = h('main', { id: 'contenuto', tabindex: -1 });
  document.body.replaceChildren(h('a.salta', { href: '#contenuto', onclick: e => { e.preventDefault(); main.focus(); } }, 'Vai al contenuto'), testa, menuLato, main, menuBasso);
}

function altro() {
  const f = foglio(h('ul.menu-altro', {}, MENU.filter(k => !IN_BASSO.includes(k)).map(k => h('li', {},
    h('a.voce-altro', { href: '#/' + k, onclick: () => f.chiudi() }, h('span.voce-icona', { 'aria-hidden': 'true' }, PAGINE[k].icona), PAGINE[k].titolo)))), { titolo: 'Altro' });
}

function aggiornaIndicatore(s = sincro.statoAttuale()) {
  if (!indicatore) return;
  let classe, testo;
  if (archivio.inProva()) { classe = 'prova'; testo = 'Dati di prova'; }
  else if (!s.configurata) { classe = 'spento'; testo = 'Non collegato'; }
  else if (s.fase === 'errore') { classe = 'errore'; testo = 'Non salvato'; }
  else if (s.fase === 'offline') { classe = 'attesa'; testo = s.inCoda ? 'Offline' : 'Offline'; }
  else if (s.fase === 'in-corso') { classe = 'lavoro'; testo = 'Salvo…'; }
  else if (s.inCoda) { classe = 'attesa'; testo = 'Da salvare'; }
  else { classe = 'ok'; testo = 'Salvato'; }
  indicatore.className = 'sincro ' + classe;
  indicatore.replaceChildren(h('span.sincro-pallino', { 'aria-hidden': 'true' }), h('span.sincro-testo', {}, testo));
  indicatore.setAttribute('aria-label', `Stato del salvataggio: ${testo}. Apri le impostazioni`);
  indicatore.hidden = archivio.inProva();
}

async function avvia() {
  if (RAPIDA) document.body.classList.add('rapida');
  cornice();
  registraApriMovimento(apriMovimento);
  try {
    await archivio.avvia();
  } catch (e) {
    console.error(e);
    main.replaceChildren(h('div.vuoto', {}, h('p', {}, 'Non riesco ad aprire la memoria del dispositivo.'), h('p.tenue', {}, String(e.message || e))));
    return;
  }
  mostra();
  aggiornaIndicatore();
  window.addEventListener('hashchange', () => { chiudiTuttiIFogli(); mostra(); });
  // dati cambiati (salvataggio, sincronizzazione, annulla): ridisegno la pagina, tranne quelle dove si sta scrivendo
  let attesa = null;
  archivio.ascolta(motivo => {
    aggiornaIndicatore();
    const p = PAGINE[leggiIndirizzo().nome];
    if (p?.ferma && motivo !== 'modifica') return;
    if (p?.ferma && main.querySelector('input:focus, textarea:focus')) return;
    clearTimeout(attesa);
    attesa = setTimeout(() => mostra({ tieniScroll: true }), 30);
  });
  stato.ascolta(() => { clearTimeout(attesa); attesa = setTimeout(() => mostra({ tieniScroll: true }), 0); });
  sincro.ascoltaStato(aggiornaIndicatore);
  sincro.avviaSincronizzazione();
  avviaAggiornamenti();
}

avvia();
