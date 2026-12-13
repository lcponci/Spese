// Esercenti: quanto ho speso presso ognuno e come si divide tra le categorie.

import { h, euro, vai, plurale, foglio, notifica } from '../ui.js';
import { mesiTra, piuMesi, inizioMese, oggi, limiti, nomePeriodo } from '../calcoli/date.js';
import { filtra, somma, raggruppa, perMese, esercenti as perEsercente } from '../calcoli/conti.js';
import { barreMensili, elencoBarre } from '../grafici/grafici.js';
import { barraPeriodo, periodoAttuale, modoAttuale, impostaPeriodo } from '../stato.js';
import * as archivio from '../dati/archivio.js';
import { categorie, scheda, titoloPagina, elencoPerGiorno, indietro } from './comuni.js';

export function vista(main) {
  const p = periodoAttuale(), modo = modoAttuale(), cats = categorie();
  const lista = perEsercente(archivio.vociAttuali(), p, modo);
  const cerca = h('input.cerca', { type: 'search', placeholder: 'Cerca un esercente…', 'aria-label': 'Cerca un esercente' });
  const zona = h('div');
  const totale = lista.reduce((s, g) => s + g.totale, 0);
  const disegna = () => {
    const q = cerca.value.trim().toLowerCase();
    const filtrati = lista.filter(g => !q || g.nome.toLowerCase().includes(q));
    zona.replaceChildren(filtrati.length ? h('ul.esercenti', {}, filtrati.map(g => h('li', {}, h('button.es-riga', { type: 'button', onclick: () => vai('#/esercente/' + encodeURIComponent(g.nome)) },
      h('span.es-nome', {}, g.nome, h('small.tenue', {}, ` · ${plurale(g.n, 'volta', 'volte')}`)),
      h('span.es-cat', { 'aria-label': 'Categorie' }, g.categorie.slice(0, 3).map(c => h('span.es-chip', { style: { '--colore': cats.colore(c.chiave) }, title: c.chiave }, cats.icona(c.chiave)))),
      h('strong', {}, euro(g.totale)),
      h('span.eb-traccia', { 'aria-hidden': 'true' }, h('span.eb-barra', { style: { width: `${(g.totale / (lista[0]?.totale || 1)) * 100}%`, background: cats.colore(g.categorie[0]?.chiave) } })))))) : h('p.tenue', {}, q ? 'Nessun esercente con questo nome.' : 'Nessuna spesa con un esercente in questo periodo.'));
  };
  cerca.addEventListener('input', disegna);
  disegna();
  main.append(
    titoloPagina('Esercenti'),
    barraPeriodo(),
    h('p.tenue', {}, `${plurale(lista.length, 'esercente', 'esercenti')} · ${euro(totale)} in tutto. Per vedere «da sempre» scegli Date › Da sempre.`),
    cerca, zona);
}

export function vistaEsercente(main, [nome]) {
  nome = decodeURIComponent(nome || '');
  const p = periodoAttuale(), modo = modoAttuale(), cats = categorie();
  const vs = archivio.vociAttuali();
  const qui = filtra(vs, { periodo: p, modo, esercente: nome });
  const sempre = filtra(vs, { modo, esercente: nome });
  const tot = somma(qui), totSempre = somma(sempre);
  const nMov = new Set(qui.map(v => v.mov.id)).size, nSempre = new Set(sempre.map(v => v.mov.id)).size;
  const perCat = raggruppa(qui, 'categoria');
  const fine = limiti(p).a > oggi() || p.tipo === 'tutto' ? oggi() : limiti(p).a;
  const mesi = mesiTra(piuMesi(inizioMese(fine), -11), fine);
  const andamento = perMese(vs, mesi, { modo, esercente: nome });
  const serie = [...new Set(andamento.flatMap(x => [...x.perCategoria.keys()]))].sort((a, b) => cats.ordineGrafico(a) - cats.ordineGrafico(b))
    .map(k => ({ chiave: k, nome: k, colore: cats.colore(k), icona: cats.icona(k) }));
  const movs = [...new Set(qui.map(v => v.mov))];
  main.append(
    indietro(),
    titoloPagina(nome, h('button.tasto.piccolo', { type: 'button', onclick: () => rinomina(nome) }, 'Rinomina')),
    barraPeriodo(),
    h('section.riepilogo', {},
      h('div.cifra', {}, h('span.cifra-nome', {}, nomePeriodo(p)), h('span.cifra-valore', {}, euro(tot)), h('span.tenue', {}, plurale(nMov, 'volta', 'volte'))),
      h('div.cifra', {}, h('span.cifra-nome', {}, 'Da sempre'), h('span.cifra-valore', {}, euro(totSempre)), h('span.tenue', {}, plurale(nSempre, 'volta', 'volte'))),
      h('div.cifra', {}, h('span.cifra-nome', {}, 'In media ogni volta'), h('span.cifra-valore', {}, euro(nSempre ? totSempre / nSempre : 0)))),
    h('div.colonne', {},
      scheda('Come si divide tra le categorie', elencoBarre(perCat.map(g => ({ nome: g.chiave, valore: g.totale, colore: cats.colore(g.chiave), icona: cats.icona(g.chiave), onclick: () => vai('#/categoria/' + encodeURIComponent(g.chiave)) })), { totale: tot })),
      scheda('Mese per mese (ultimi 12)', barreMensili(andamento, serie, { scelto: p.tipo === 'mese' ? p.mese : null, onMese: mm => impostaPeriodo({ tipo: 'mese', mese: mm }), altezza: 170 })),
      scheda(`Movimenti (${movs.length})`, movs.length ? elencoPerGiorno(movs) : h('p.tenue', {}, 'Niente in questo periodo.'))));
}

function rinomina(nome) {
  const campo = h('input', { type: 'text', value: nome });
  foglio(chiudi => h('form.modulo', { onsubmit: e => { e.preventDefault(); const nuovo = campo.value.trim(); if (!nuovo || nuovo === nome) { chiudi(); return; } archivio.modifica([{ t: 'rinomina', cosa: 'esercente', da: nome, a: nuovo }], `Esercente rinominato: ${nome} → ${nuovo}`); chiudi(); notifica('Rinominato in tutti i movimenti.'); vai('#/esercente/' + encodeURIComponent(nuovo)); } },
    h('label.campo', {}, h('span.campo-nome', {}, 'Nuovo nome'), campo),
    h('p.tenue', {}, 'Cambia il nome in tutti i movimenti. Se scrivi il nome di un altro esercente, i due si uniscono.'),
    h('div.riga-tasti', {}, h('button.tasto', { type: 'button', onclick: () => chiudi() }, 'Annulla'), h('button.tasto.primario', { type: 'submit' }, 'Rinomina'))), { titolo: 'Rinomina esercente' });
}
