// Prima apertura su un dispositivo: spiegazione breve, collegamento ai dati oppure prova con dati inventati.

import { h } from '../ui.js';
import { moduloCollegamento } from './impostazioni.js';

export function vista(main) {
  const prova = location.pathname + '?prova' + (location.pathname.endsWith('nuova.html') ? '' : '#/');
  main.append(h('div.benvenuto', {},
    h('img.benvenuto-logo', { src: 'icone/icona-192.png', alt: '', width: 96, height: 96 }),
    h('h1', {}, 'Spiccioli'),
    h('p.grande', {}, 'Dove vanno i tuoi soldi, a colpo d\'occhio.'),
    h('ul.benvenuto-punti', {},
      h('li', {}, '⚡ Una spesa si segna in pochi secondi: tasti, frase, Siri o scontrino.'),
      h('li', {}, '🏦 L\'estratto conto di Intesa si importa da solo, senza doppioni.'),
      h('li', {}, '🔒 I dati stanno in un tuo repository GitHub privato: li vedi solo tu.')),
    h('section.scheda', {},
      h('h2.scheda-titolo', {}, 'Collega i tuoi dati'),
      moduloCollegamento({ dopo: () => location.reload() }),
      h('p.tenue', {}, 'Non hai ancora repository e token? ', h('a', { href: '#/guida' }, 'Ecco come si fanno'), ' (5 minuti, una volta sola).')),
    h('p.centro', {}, h('a.tasto', { href: prova }, '🧪 Prova con dati inventati'))));
}
