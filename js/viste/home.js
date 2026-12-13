// Home: come sto messo nel periodo scelto, a colpo d'occhio.

import { h, euro, vai, foglio, notifica, plurale } from '../ui.js';
import { limiti, mesiTra, nomeMese, testoData, testoRelativo, oggi, mese as meseDi } from '../calcoli/date.js';
import { filtra, totali, raggruppa, perMese, speseGrandi, contanti, persone } from '../calcoli/conti.js';
import { abbonamenti, totaleAbbonamenti } from '../calcoli/ricorrenti.js';
import { numero } from '../formati/csv.js';
import { torta, barreMensili, elencoBarre, tabellaMensile } from '../grafici/grafici.js';
import { barraPeriodo, periodoAttuale, modoAttuale, impostaPeriodo, annoDelPeriodo, NOMI_MODO, SPIEGA_MODO } from '../stato.js';
import * as archivio from '../dati/archivio.js';
import { scontriniInAttesa } from '../dati/posta.js';
import { categorie, scheda, elencoPerGiorno, apriMovimento } from './comuni.js';

export function vista(main) {
  const p = periodoAttuale(), modo = modoAttuale();
  const m = archivio.modello(), vs = archivio.vociAttuali(), cats = categorie();
  const tot = totali(vs, p, modo);
  const uscite = filtra(vs, { periodo: p, modo });
  const perCat = raggruppa(uscite, 'categoria');
  const daControllare = [...m.movimenti.values()].filter(x => x.controllare);
  const scontrini = scontriniInAttesa();

  // --- totali
  const riepilogo = h('section.riepilogo', { 'aria-label': 'Totali del periodo' },
    h('div.cifra.uscite', {}, h('span.cifra-nome', {}, 'Uscite'), h('span.cifra-valore', {}, euro(tot.uscite))),
    h('div.cifra.entrate', {}, h('span.cifra-nome', {}, 'Entrate'), h('span.cifra-valore', {}, euro(tot.entrate))),
    h('div.cifra.differenza', {}, h('span.cifra-nome', {}, 'Differenza'), h('span.cifra-valore.' + (tot.differenza >= 0 ? 'positivo' : 'negativo'), {}, euro(tot.differenza, { segno: true }))),
    h('p.cifra-nota', {}, h('strong', {}, NOMI_MODO[modo] + ': '), SPIEGA_MODO[modo],
      tot.daAltri > 0 ? (modo === 'pago' ? ` Altri ${euro(tot.daAltri)} li hanno pagati altri (li vedi in «Costo»).` : ` Di cui ${euro(tot.daAltri)} pagati da altri.`) : ''));

  // --- avvisi
  const avvisi = h('div.avvisi-home', {},
    daControllare.length ? h('a.avviso-riga.attenzione', { href: '#/archivio?controllare' }, `⚠️ ${plurale(daControllare.length, 'movimento da controllare', 'movimenti da controllare')}`, h('span', {}, '›')) : null,
    scontrini.length ? h('a.avviso-riga', { href: '#/aggiungi/scontrino' }, `🧾 ${plurale(scontrini.length, 'scontrino arrivato dall\'iPhone', 'scontrini arrivati dall\'iPhone')}: da confermare`, h('span', {}, '›')) : null);

  // --- abbonamenti, contanti, persone
  const ab = abbonamenti(m), tab = totaleAbbonamenti(ab);
  const prossimo = ab.filter(a => a.attivo && a.prossimo).sort((a, b) => (a.prossimo < b.prossimo ? -1 : 1))[0];
  const cassa = contanti(m, oggi());
  const saldi = persone(m).filter(x => Math.abs(x.saldo) >= 0.01);
  const mini = h('div.mini-schede', {},
    h('a.mini.abbonamenti', { href: '#/abbonamenti' },
      h('span.mini-nome', {}, '↻ Abbonamenti'),
      h('span.mini-valore', {}, euro(tab.alMese), h('small', {}, ' al mese')),
      h('span.mini-sotto', {}, tab.n ? `${plurale(tab.n, 'attivo', 'attivi')} · ${euro(tab.allAnno, { tondo: true })} l'anno` : 'nessuno segnato'),
      prossimo ? h('span.mini-sotto', {}, `Prossimo: ${prossimo.r.nome} ${testoRelativo(prossimo.prossimo)}`) : null),
    h('div.mini.contanti', {},
      h('span.mini-nome', {}, '👛 Contanti'),
      h('span.mini-valore', {}, euro(cassa.saldo)),
      h('span.mini-sotto', {}, cassa.punto ? `dovresti avere nel portafoglio (contati il ${testoData(cassa.punto.data)})` : 'dovresti avere (non li hai mai contati)'),
      h('button.tasto.piccolo', { type: 'button', onclick: () => contaContanti(cassa.saldo) }, 'Contali ora')),
    h('a.mini.persone', { href: '#/persone' },
      h('span.mini-nome', {}, '🤝 Persone'),
      saldi.length ? saldi.slice(0, 3).map(x => h('span.mini-sotto', {}, x.saldo < 0 ? `Devi ${euro(-x.saldo)} a ${x.nome}` : `${x.nome} ti deve ${euro(x.saldo)}`)) : h('span.mini-sotto', {}, 'Nessun debito o credito aperto 👍'),
      saldi.length > 3 ? h('span.mini-sotto', {}, saldi.length === 4 ? 'e un\'altra persona…' : `e altre ${saldi.length - 3} persone…`) : null));

  // --- torta per categoria
  const fette = perCat.filter(g => g.totale > 0).map(g => ({ chiave: g.chiave, valore: g.totale, colore: cats.colore(g.chiave), icona: cats.icona(g.chiave), nome: g.chiave }));
  const vaiCategoria = (k, f) => {
    if (k === '__altre') { foglio(elencoBarre(f.gruppo.map(x => ({ ...x, onclick: () => vai('#/categoria/' + encodeURIComponent(x.chiave)) }))), { titolo: 'Altre categorie' }); return; }
    vai('#/categoria/' + encodeURIComponent(k));
  };
  const blocchoTorta = scheda('Spese per categoria',
    h('div.contenitore', {}, h('div.torta-e-legenda', {},
      h('div.torta-box', {}, torta(fette, { totale: tot.uscite, sottotitolo: 'di spese', onclick: vaiCategoria })),
      elencoBarre(perCat.map(g => ({ chiave: g.chiave, nome: g.chiave, valore: g.totale, colore: cats.colore(g.chiave), icona: cats.icona(g.chiave), onclick: () => vai('#/categoria/' + encodeURIComponent(g.chiave)) })), { totale: tot.uscite, vuoto: 'Nessuna spesa in questo periodo.' }))));

  // --- mese per mese (anno del periodo) con le spese più grandi
  const anno = annoDelPeriodo();
  const l = limiti(p);
  const mesi = p.tipo === 'intervallo' && mesiTra(l.da, l.a).length >= 3 ? mesiTra(l.da, l.a > oggi() ? oggi() : l.a) : mesiTra(`${anno}-01-01`, `${anno}-12-31`);
  const datiMesi = perMese(vs, mesi, { modo });
  const serie = [...new Set(datiMesi.flatMap(x => [...x.perCategoria.keys()]))]
    .sort((a, b) => cats.ordineGrafico(a) - cats.ordineGrafico(b))
    .map(k => ({ chiave: k, nome: k, colore: cats.colore(k), icona: cats.icona(k) }));
  const grandi = speseGrandi(m, vs, anno, modo, 10);
  const segni = grandi.slice(0, 3).map((g, i) => ({ mese: meseDi(g.mov.data), numero: i + 1, testo: `${g.mov.nome} · ${euro(g.importo)} · ${testoData(g.mov.data)}`, onclick: () => apriMovimento(g.mov.id) }));
  let vistaTabella = false;
  const zonaMesi = h('div');
  const disegnaMesi = () => zonaMesi.replaceChildren(vistaTabella ? tabellaMensile(datiMesi, serie) : barreMensili(datiMesi, serie, {
    scelto: p.tipo === 'mese' ? p.mese : null, segni,
    onMese: mm => impostaPeriodo({ tipo: 'mese', mese: mm }),
    onSegmento: (mm, k) => { impostaPeriodo({ tipo: 'mese', mese: mm }); vai('#/categoria/' + encodeURIComponent(k)); },
  }));
  disegnaMesi();
  const bloccoMesi = scheda(mesi.length === 12 && mesi[0].endsWith('-01') ? `Mese per mese · ${anno}` : 'Mese per mese',
    zonaMesi,
    h('div.legenda', {}, serie.map(se => h('span.legenda-voce', {}, h('span.legenda-colore', { style: { background: se.colore } }), `${se.icona} ${se.nome}`)),
      segni.length ? h('span.legenda-voce', {}, h('span.legenda-segno', {}, '1'), 'spese più grandi') : null),
    h('button.collegamento', { type: 'button', onclick: e => { vistaTabella = !vistaTabella; e.target.textContent = vistaTabella ? 'Mostra il grafico' : 'Mostra la tabella'; disegnaMesi(); } }, 'Mostra la tabella'));

  const bloccoGrandi = scheda(`Le spese più grandi del ${anno}`,
    grandi.length ? h('ol.classifica', {}, grandi.slice(0, 5).map((g, i) => h('li', {}, h('button.classifica-riga', { type: 'button', onclick: () => apriMovimento(g.mov.id) },
      h('span.posto' + (i < 3 ? '.segnato' : ''), {}, i + 1),
      h('span.classifica-testo', {}, h('span', {}, g.mov.nome || g.mov.esercente), h('small.tenue', {}, `${testoData(g.mov.data)} · ${cats.icona(g.mov.categoria)} ${g.mov.righe.length ? 'diviso' : g.mov.categoria}`)),
      h('strong', {}, euro(g.importo)))))) : h('p.tenue', {}, 'Ancora nessuna spesa quest\'anno.'),
    grandi.length > 1 ? h('p.tenue.piccolo', {}, `La più grande vale ${Math.round(grandi[0].importo / Math.max(1, grandi[1].importo) * 10) / 10} volte la seconda.`) : null);

  const recenti = [...m.movimenti.values()].filter(x => x.data <= oggi());
  const bloccoRecenti = scheda('Ultimi movimenti', recenti.length ? elencoPerGiorno(recenti, { limite: 8 }) : h('p.tenue', {}, 'Ancora niente. Tocca + per segnare la prima spesa.'),
    h('a.collegamento', { href: '#/archivio' }, 'Tutti i movimenti ›'));

  main.append(
    barraPeriodo(),
    avvisi,
    h('div.home-griglia', {},
      h('div.home-a', {}, riepilogo, mini, blocchoTorta),
      h('div.home-b', {}, bloccoMesi, bloccoGrandi, bloccoRecenti)));
}

// «Conta i contanti»: scrivi quanti ne hai davvero e l'app ripartirà da lì
export function contaContanti(atteso) {
  const campo = h('input.importo-campo', { type: 'text', inputmode: 'decimal', placeholder: '0,00', 'aria-label': 'Contanti che hai nel portafoglio' });
  foglio(chiudi => h('div.modulo', {},
    h('p', {}, `L'app calcola che dovresti avere ${euro(atteso)}. Quanti ne hai davvero nel portafoglio?`),
    campo,
    h('p.tenue', {}, 'Se c\'è una differenza, di solito è una spesa che ti sei scordato di segnare.'),
    h('div.riga-tasti', {},
      h('button.tasto', { type: 'button', onclick: () => chiudi() }, 'Annulla'),
      h('button.tasto.primario', { type: 'button', onclick: () => {
        const v = numero(campo.value);
        if (v == null || v < 0) { campo.focus(); return; }
        const diff = Math.round((atteso - v) * 100) / 100;
        const m = archivio.modello();
        const gia = [...m.movimenti.values()].filter(x => x.data === oggi() && (x.conto === 'Contanti' || x.verso === 'Contanti')).map(x => x.id);
        archivio.modifica([{ t: 'imp', v: { contanti: { data: oggi(), importo: v, gia } } }], `Contati i contanti: ${euro(v)}`);
        chiudi();
        if (Math.abs(diff) < 0.01) notifica('Perfetto, i conti tornano! 👌');
        else notifica(diff > 0 ? `Mancano ${euro(diff)}: forse una spesa non segnata. Da ora l'app riparte da ${euro(v)}.` : `Hai ${euro(-diff)} in più del previsto. Da ora l'app riparte da ${euro(v)}.`, { durata: 7000 });
      } }, 'Salva'))), { titolo: 'Conta i contanti' });
  setTimeout(() => campo.focus(), 250);
}
