// Abbonamenti e spese ricorrenti: elenco con importo, frequenza e prossimo addebito; totale al mese e all'anno;
// suggerimenti dalle spese che si ripetono; aggiungere, modificare, disattivare.

import { h, euro, foglio, notifica, conferma, pallino, selettore, plurale } from '../ui.js';
import { testoData, testoRelativo, oggi } from '../calcoli/date.js';
import { abbonamenti, totaleAbbonamenti, suggerimenti, FREQUENZE, alMese } from '../calcoli/ricorrenti.js';
import { nuovoId } from '../calcoli/modello.js';
import { numero } from '../formati/csv.js';
import * as archivio from '../dati/archivio.js';
import { categorie, scheda, titoloPagina, elencoPerGiorno } from './comuni.js';

export function vista(main) {
  const m = archivio.modello(), cats = categorie();
  const lista = abbonamenti(m), tot = totaleAbbonamenti(lista);
  const attivi = lista.filter(a => a.attivo), spenti = lista.filter(a => !a.attivo);
  const sugg = suggerimenti(m);

  const riga = a => h('li', {}, h('button.abb', { type: 'button', onclick: () => modifica(a.r) },
    pallino(cats.colore(a.r.categoria), cats.icona(a.r.categoria, a.r.sottocategoria)),
    h('span.abb-testo', {}, h('span.abb-nome', {}, a.r.nome, a.r.origine === 'auto' ? h('span.etichetta', { title: 'Riconosciuto in automatico' }, 'auto') : null),
      h('span.abb-sotto', {}, `${euro(a.importo)} ${FREQUENZE[a.r.frequenza]?.nome || a.r.frequenza}`,
        a.attivo && a.fermo ? h('span.ritardo', {}, ` · nessun addebito dal ${testoData(a.ultimo.data, { anno: true })}: l'hai disdetto? Toccalo per disattivarlo`)
          : a.attivo && a.prossimo ? h('span' + (a.ritardo ? '.ritardo' : ''), {}, ` · ${a.ritardo ? 'atteso' : 'prossimo'} ${testoRelativo(a.prossimo)}${a.ritardo ? ', non ancora visto' : ''}`) : null,
        !a.attivo ? ' · disattivato' : '')),
    h('span.abb-mese', {}, a.attivo ? [euro(a.alMese), h('small', {}, '/mese')] : '—')));

  main.append(
    titoloPagina('Abbonamenti', h('button.tasto.primario', { type: 'button', onclick: () => modifica(null) }, '+ Aggiungi')),
    h('section.riepilogo.due', {},
      h('div.cifra', {}, h('span.cifra-nome', {}, 'Al mese'), h('span.cifra-valore', {}, euro(tot.alMese))),
      h('div.cifra', {}, h('span.cifra-nome', {}, 'All\'anno'), h('span.cifra-valore', {}, euro(tot.allAnno))),
      h('p.cifra-nota', {}, `${plurale(tot.n, 'spesa ricorrente attiva', 'spese ricorrenti attive')}. Quelle annuali (o ogni 3-6 mesi) sono divise per i mesi, così il totale mensile è quello che spendi davvero.`)),
    h('div.colonne', {},
      scheda('Attivi', attivi.length ? h('ul.abbonamenti', {}, attivi.map(riga)) : h('p.tenue', {}, 'Nessun abbonamento. Si riconoscono da soli importando l\'estratto conto, oppure aggiungili a mano.')),
      sugg.length ? scheda('Sembrano ricorrenti', h('p.tenue', {}, 'Spese che si ripetono a intervalli regolari ma non sono ancora tra gli abbonamenti.'),
        h('ul.abbonamenti', {}, sugg.map(sg => h('li', {}, h('div.abb', {},
          pallino(cats.colore(sg.categoria), cats.icona(sg.categoria, sg.sottocategoria)),
          h('span.abb-testo', {}, h('span.abb-nome', {}, sg.nome), h('span.abb-sotto', {}, `${euro(sg.importo)} ${FREQUENZE[sg.frequenza].nome} · ${plurale(sg.movimenti.length, 'volta', 'volte')}, l'ultima il ${testoData(sg.movimenti[sg.movimenti.length - 1].data)}`)),
          h('button.tasto.piccolo', { type: 'button', onclick: () => aggiungiSuggerito(sg) }, 'Aggiungi'),
          h('button.tasto.piccolo', { type: 'button', title: 'Non proporlo più (per esempio se sono rate)', onclick: () => escludi(sg) }, 'Non lo è')))))) : null,
      spenti.length ? scheda('Disattivati', h('ul.abbonamenti.spenti', {}, spenti.map(riga))) : null));
}

function escludi(sg) {
  const gia = archivio.modello().impostazioni.nonAbbonamenti || [];
  archivio.modifica([{ t: 'imp', v: { nonAbbonamenti: [...gia, sg.esercente] } }], `Non è un abbonamento: ${sg.nome}`);
  notifica(`${sg.nome} non verrà più proposto.`);
}

function aggiungiSuggerito(sg) {
  const r = { id: nuovoId('r'), nome: sg.nome, esercente: sg.esercente, importo: sg.importo.toFixed(2), frequenza: sg.frequenza, prossimo: '', categoria: sg.categoria, sottocategoria: sg.sottocategoria || '', conto: sg.movimenti[0].conto, metodo: sg.movimenti[0].metodo, attivo: 'sì', origine: 'auto', cerca: '', note: '' };
  const ops = [{ t: 'tab', tab: 'ricorrenti', v: r }, ...sg.movimenti.map(x => ({ t: 'mov', v: { ...structuredClone(x), ricorrenza: r.id } }))];
  archivio.modifica(ops, `Nuovo abbonamento: ${r.nome}`);
  notifica(`${r.nome} aggiunto agli abbonamenti.`);
}

export function modifica(r) {
  const nuovo = !r;
  const v = r ? { ...r } : { id: nuovoId('r'), nome: '', esercente: '', importo: '', frequenza: 'mensile', prossimo: '', categoria: '', sottocategoria: '', conto: 'Intesa', metodo: 'Carta', attivo: 'sì', origine: 'manuale', cerca: '', note: '' };
  const cats = categorie();
  const m = archivio.modello();
  const collegati = [...m.movimenti.values()].filter(x => x.ricorrenza === v.id);
  const f = foglio(h('div'), { titolo: nuovo ? 'Nuovo abbonamento' : v.nome, largo: true });
  let errore = '';
  const disegna = () => f.riempi(chiudi => h('form.modulo', { onsubmit: e => { e.preventDefault(); salva(chiudi); } },
    h('label.campo', {}, h('span.campo-nome', {}, 'Nome'), h('input', { type: 'text', value: v.nome, placeholder: 'es. Spotify', oninput: e => { v.nome = e.target.value; } })),
    h('div.riga-campi', {},
      h('label.campo', {}, h('span.campo-nome', {}, 'Importo (€)'), h('input.importo-campo', { type: 'text', inputmode: 'decimal', value: String(v.importo || '').replace('.', ','), oninput: e => { v.importo = e.target.value; } })),
      h('label.campo', {}, h('span.campo-nome', {}, 'Ogni quanto'), selettore(v.frequenza, Object.entries(FREQUENZE).map(([k, x]) => [k, x.nome]), x => { v.frequenza = x; }))),
    h('div.riga-campi', {},
      h('label.campo', {}, h('span.campo-nome', {}, 'Categoria'), selettore(v.categoria, [['', '—'], ...cats.uscite.map(c => [c.nome, `${c.icona} ${c.nome}`])], x => { v.categoria = x; v.sottocategoria = ''; disegna(); })),
      cats.sotto(v.categoria).length ? h('label.campo', {}, h('span.campo-nome', {}, 'Sottocategoria'), selettore(v.sottocategoria, [['', '—'], ...cats.sotto(v.categoria).map(c => [c.nome, c.nome])], x => { v.sottocategoria = x; })) : null),
    h('div.riga-campi', {},
      h('label.campo', {}, h('span.campo-nome', {}, 'Esercente (come lo scrivi nei movimenti)'), h('input', { type: 'text', value: v.esercente, oninput: e => { v.esercente = e.target.value; } })),
      h('label.campo', {}, h('span.campo-nome', {}, 'Prossimo addebito'), h('input', { type: 'date', value: v.prossimo, oninput: e => { v.prossimo = e.target.value; } }), h('small.tenue', {}, 'Facoltativo: se lo lasci vuoto si calcola dall\'ultimo addebito.'))),
    h('label.spunta', {}, h('input', { type: 'checkbox', checked: v.attivo !== 'no', onchange: e => { v.attivo = e.target.checked ? 'sì' : 'no'; } }), 'Attivo (toglilo quando lo disdici: resta nello storico ma non conta più nel totale)'),
    h('label.campo', {}, h('span.campo-nome', {}, 'Note'), h('input', { type: 'text', value: v.note, oninput: e => { v.note = e.target.value; } })),
    errore ? h('p.errore', { role: 'alert' }, errore) : null,
    collegati.length ? h('details', {}, h('summary', {}, `Addebiti collegati (${collegati.length})`), elencoPerGiorno(collegati, { limite: 24 })) : null,
    h('div.riga-tasti.fondo', {},
      !nuovo ? h('button.tasto.pericolo', { type: 'button', onclick: async () => {
        if (!await conferma(`Togliere «${v.nome}» dagli abbonamenti?`, { si: 'Togli', pericoloso: true, dettaglio: 'I movimenti restano, ma non saranno più segnati come ricorrenti. Se l\'hai solo disdetto, meglio togliere la spunta «Attivo».' })) return;
        archivio.modifica([{ t: 'tabdel', tab: 'ricorrenti', id: v.id }, ...collegati.map(x => ({ t: 'mov', v: { ...structuredClone(x), ricorrenza: '' } }))], `Tolto l'abbonamento ${v.nome}`);
        chiudi();
      } }, 'Togli') : null,
      h('button.tasto', { type: 'button', onclick: () => chiudi() }, 'Annulla'),
      h('button.tasto.primario', { type: 'submit' }, 'Salva'))));
  function salva(chiudi) {
    const imp = numero(v.importo);
    errore = !v.nome.trim() ? 'Scrivi il nome.' : !(imp > 0) ? 'Scrivi l\'importo.' : '';
    if (errore) { disegna(); return; }
    const riga = { ...v, nome: v.nome.trim(), importo: imp.toFixed(2), esercente: v.esercente.trim() || v.nome.trim() };
    archivio.modifica([{ t: 'tab', tab: 'ricorrenti', v: riga }], `${nuovo ? 'Nuovo abbonamento' : 'Abbonamento modificato'}: ${riga.nome} (${euro(alMese(imp, riga.frequenza))} al mese)`);
    chiudi();
  }
  disegna();
}
void oggi;
