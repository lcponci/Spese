// Persone: una scheda per ognuna, con il saldo (quanto le devo o quanto mi deve) e lo storico dei movimenti.

import { h, euro, vai, foglio, notifica } from '../ui.js';
import { testoData, oggi } from '../calcoli/date.js';
import { persone } from '../calcoli/conti.js';
import { nuovoMovimento } from '../calcoli/modello.js';
import { idDaNome } from '../calcoli/categorie.js';
import * as archivio from '../dati/archivio.js';
import { scheda, titoloPagina, indietro, apriMovimento, descriviSituazione, iconaMovimento } from './comuni.js';
import { editor } from './movimento.js';
import { pallino } from '../ui.js';

const testoSaldo = x => (Math.abs(x.saldo) < 0.01 ? 'In pari' : x.saldo < 0 ? `Devi ${euro(-x.saldo)}` : `Ti deve ${euro(x.saldo)}`);
const classeSaldo = x => (Math.abs(x.saldo) < 0.01 ? 'pari' : x.saldo < 0 ? 'devo' : 'mi-deve');
const iniziale = nome => (nome || '?').trim()[0]?.toUpperCase() || '?';

export function vista(main) {
  const lista = persone(archivio.modello());
  const devo = lista.filter(x => x.saldo < -0.004).reduce((s, x) => s - x.saldo, 0);
  const mi = lista.filter(x => x.saldo > 0.004).reduce((s, x) => s + x.saldo, 0);
  main.append(
    titoloPagina('Persone', h('button.tasto.primario', { type: 'button', onclick: nuovaPersona }, '+ Persona')),
    h('section.riepilogo.due', {},
      h('div.cifra.uscite', {}, h('span.cifra-nome', {}, 'Devi in tutto'), h('span.cifra-valore', {}, euro(devo))),
      h('div.cifra.entrate', {}, h('span.cifra-nome', {}, 'Ti devono in tutto'), h('span.cifra-valore', {}, euro(mi)))),
    lista.length ? h('ul.persone', {}, lista.map(x => h('li', {}, h('button.persona-riga', { type: 'button', onclick: () => vai('#/persona/' + encodeURIComponent(x.nome)) },
      h('span.avatar', { 'aria-hidden': 'true' }, iniziale(x.nome)),
      h('span.persona-testo', {}, h('span', {}, x.nome), h('small.tenue', {}, `${x.storia.length} movimenti${x.storia[0] ? ' · ultimo il ' + testoData(x.storia[0].mov.data) : ''}`)),
      h('span.saldo.' + classeSaldo(x), {}, testoSaldo(x)))))) : h('p.tenue', {}, 'Nessuna persona ancora. Compaiono da sole quando segni un debito, un prestito o un regalo.'));
}

function nuovaPersona() {
  const campo = h('input', { type: 'text', placeholder: 'es. Mamma, Luca…' });
  foglio(chiudi => h('form.modulo', { onsubmit: e => { e.preventDefault(); const n = campo.value.trim(); if (!n) return; archivio.modifica([{ t: 'tab', tab: 'persone', v: { id: idDaNome(n), nome: n, note: '' } }], `Nuova persona: ${n}`); chiudi(); } },
    h('label.campo', {}, h('span.campo-nome', {}, 'Nome'), campo),
    h('div.riga-tasti', {}, h('button.tasto', { type: 'button', onclick: () => chiudi() }, 'Annulla'), h('button.tasto.primario', { type: 'submit' }, 'Aggiungi'))), { titolo: 'Nuova persona' });
  setTimeout(() => campo.focus(), 250);
}

export function vistaPersona(main, [nome]) {
  nome = decodeURIComponent(nome || '');
  const x = persone(archivio.modello()).find(p => p.nome === nome) || { nome, saldo: 0, storia: [] };
  const nuovo = (situazione, tipo, extra = {}) => editor(nuovoMovimento({ tipo, situazione, persona: nome, data: oggi(), importo: Math.abs(x.saldo) || 0, nome: `${situazione} ${nome}`, conto: tipo === 'Uscita' ? '' : 'Contanti', metodo: tipo === 'Uscita' ? 'Altro' : 'Contanti', ...extra }), { nuovo: true, titolo: `${situazione} – ${nome}` });
  let progressivo = 0;
  const righe = [...x.storia].reverse().map(s => { progressivo += s.effetto; return { ...s, dopo: progressivo }; }).reverse();
  main.append(
    indietro(),
    titoloPagina(nome, h('button.tasto.piccolo', { type: 'button', onclick: () => rinomina(nome) }, 'Rinomina')),
    h('section.saldo-grande.' + classeSaldo(x), {},
      h('span.avatar.grande', { 'aria-hidden': 'true' }, iniziale(nome)),
      h('div', {}, h('p.cifra-grande', {}, testoSaldo(x)),
        h('p.tenue', {}, Math.abs(x.saldo) < 0.01 ? 'Non ci sono soldi da ridare.' : x.saldo < 0 ? `Sono soldi che ${nome} ha messo per te.` : `Sono soldi che hai messo tu per ${nome}.`))),
    h('div.riga-tasti.azioni-persona', {},
      x.saldo < -0.004 ? h('button.tasto.primario', { type: 'button', onclick: () => nuovo('Sdebito', 'Trasferimento', { nome: `Ridati a ${nome}` }) }, `Ridai i soldi a ${nome}`) : null,
      x.saldo > 0.004 ? h('button.tasto.primario', { type: 'button', onclick: () => nuovo('Restituito', 'Trasferimento', { nome: `${nome} mi ridà i soldi` }) }, `${nome} ti ha ridato i soldi`) : null,
      h('button.tasto', { type: 'button', onclick: () => nuovo('Debito', 'Uscita', { importo: 0, nome: '' }) }, `${nome} ha pagato per te`),
      h('button.tasto', { type: 'button', onclick: () => nuovo('Prestato', 'Trasferimento', { importo: 0, nome: `Prestati a ${nome}` }) }, `Presti a ${nome}`)),
    scheda('Storico', righe.length ? h('ul.movimenti.storico', {}, righe.map(s => {
      const { icona, colore } = iconaMovimento(s.mov);
      return h('li', {}, h('button.mov', { type: 'button', onclick: () => apriMovimento(s.mov.id) },
        pallino(colore, icona),
        h('span.mov-testo', {}, h('span.mov-nome', {}, s.riga >= 0 ? s.mov.righe[s.riga].nome || s.mov.nome : s.mov.nome), h('span.mov-sotto', {}, `${testoData(s.mov.data, { anno: true })} · ${descriviSituazione(s.situazione, nome) || 'senza debiti'}`)),
        h('span.mov-importo', {}, h('span', {}, euro(s.importo)), s.effetto ? h('small.tenue', {}, `saldo ${s.dopo < 0 ? '−' : s.dopo > 0 ? '+' : ''}${euro(Math.abs(s.dopo))}`) : h('small.tenue', {}, 'non cambia il saldo'))));
    })) : h('p.tenue', {}, 'Nessun movimento con questa persona.')));
}

function rinomina(nome) {
  const campo = h('input', { type: 'text', value: nome });
  foglio(chiudi => h('form.modulo', { onsubmit: e => { e.preventDefault(); const n = campo.value.trim(); if (!n || n === nome) { chiudi(); return; } archivio.modifica([{ t: 'rinomina', cosa: 'persona', da: nome, a: n }], `Persona rinominata: ${nome} → ${n}`); chiudi(); notifica('Rinominata in tutti i movimenti.'); vai('#/persona/' + encodeURIComponent(n)); } },
    h('label.campo', {}, h('span.campo-nome', {}, 'Nuovo nome'), campo),
    h('div.riga-tasti', {}, h('button.tasto', { type: 'button', onclick: () => chiudi() }, 'Annulla'), h('button.tasto.primario', { type: 'submit' }, 'Rinomina'))), { titolo: 'Rinomina persona' });
}
