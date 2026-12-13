// Dettaglio di una categoria (o di una sottocategoria): totale e confronto con la media, andamento, sottocategorie,
// esercenti, movimenti. Si arriva toccando la categoria in un grafico o in un elenco.

import { h, euro, vai, percento } from '../ui.js';
import { limiti, mesiTra, piuMesi, oggi, inizioMese, nomePeriodo, mese as meseDi } from '../calcoli/date.js';
import { filtra, somma, raggruppa, perMese, mediaPrecedente } from '../calcoli/conti.js';
import { barreMensili, elencoBarre } from '../grafici/grafici.js';
import { barraPeriodo, periodoAttuale, modoAttuale, impostaPeriodo } from '../stato.js';
import * as archivio from '../dati/archivio.js';
import { categorie, scheda, elencoPerGiorno, indietro, titoloPagina } from './comuni.js';
import { pallino } from '../ui.js';
import { arrotonda } from '../formati/csv.js';

export function vista(main, [nome, sotto]) {
  nome = decodeURIComponent(nome || ''); sotto = sotto != null ? decodeURIComponent(sotto) : null;
  const p = periodoAttuale(), modo = modoAttuale();
  const vs = archivio.vociAttuali(), cats = categorie();
  const info = cats.info(nome);
  const natura = info.tipo === 'entrata' ? 'entrata' : 'uscita';
  const filtro = { modo, natura, categoria: nome, ...(sotto != null ? { sottocategoria: sotto } : {}) };
  const qui = filtra(vs, { ...filtro, periodo: p });
  const totale = somma(qui);
  const colore = cats.colore(nome);
  const icona = sotto ? cats.icona(nome, sotto) : info.icona;

  // confronto con la media dei 6 mesi prima (mese) o con la media mensile (periodi più lunghi)
  const media = mediaPrecedente(vs, p, 6, filtro);
  const mesiPeriodo = p.tipo === 'tutto' ? null : mesiTra(limiti(p).da, limiti(p).a < oggi() ? limiti(p).a : oggi()).length;
  let confronto = null;
  if (media && mesiPeriodo) {
    const alMese = arrotonda(totale / mesiPeriodo);
    const diff = media.media ? (alMese - media.media) / media.media : null;
    const testo = p.tipo === 'mese'
      ? `Media dei ${media.mesi} mesi prima: ${euro(media.media)}`
      : `Qui in media ${euro(alMese)} al mese · prima ${euro(media.media)}`;
    // mese in corso: non lo confronto con mesi interi (sembrerebbe sempre «molto meno»), dico a che punto siamo
    const inCorso = p.tipo === 'mese' && limiti(p).da <= oggi() && limiti(p).a >= oggi();
    const giorno = Number(oggi().slice(8, 10)), giorniMese = Number(limiti(p).a.slice(8, 10));
    confronto = h('p.confronto', {}, testo,
      inCorso ? h('span', {}, ` · il mese è a ${giorno} giorni su ${giorniMese}`, media.media ? ` (finora ${percento(totale / media.media)} della media)` : '')
        : diff != null && Number.isFinite(diff) ? h('span.variazione.' + (diff > 0.05 ? 'su' : diff < -0.05 ? 'giu' : 'pari'), {}, diff > 0.05 ? ` ▲ ${percento(diff)} in più` : diff < -0.05 ? ` ▼ ${percento(-diff)} in meno` : ' ≈ come al solito') : null);
  }

  // andamento: 12 mesi fino alla fine del periodo
  const fine = limiti(p).a > oggi() || p.tipo === 'tutto' ? oggi() : limiti(p).a;
  const mesi = mesiTra(piuMesi(inizioMese(fine), -11), fine);
  const andamento = perMese(vs, mesi, filtro);
  const mediaAnd = arrotonda(andamento.reduce((s, x) => s + x.totale, 0) / mesi.length);

  const blocchi = [];
  blocchi.push(scheda(null,
    h('div.cat-testata', {}, pallino(colore, icona),
      h('div', {}, h('p.tenue', {}, nomePeriodo(p)), h('p.cifra-grande', {}, euro(totale)), confronto))));
  blocchi.push(scheda('Mese per mese (ultimi 12)', barreMensili(andamento, [], {
    singolo: { chiave: nome, nome: sotto ?? nome, colore, icona }, scelto: p.tipo === 'mese' ? p.mese : null, media: mediaAnd,
    onMese: mm => impostaPeriodo({ tipo: 'mese', mese: mm }), altezza: 180,
  })));
  if (sotto == null) {
    const perSotto = raggruppa(qui, v => v.sottocategoria || '');
    if (cats.sotto(nome).length || perSotto.some(g => g.chiave)) {
      blocchi.push(scheda('Sottocategorie', elencoBarre(perSotto.map(g => ({
        nome: g.chiave || 'Senza sottocategoria', valore: g.totale, colore, icona: g.chiave ? cats.icona(nome, g.chiave) : '·',
        onclick: () => vai(`#/categoria/${encodeURIComponent(nome)}/${encodeURIComponent(g.chiave)}`),
      })), { totale })));
    }
  }
  const perEs = raggruppa(qui.filter(v => v.esercente), 'esercente').slice(0, 6);
  if (perEs.length) blocchi.push(scheda('Dove spendi di più', elencoBarre(perEs.map(g => ({ nome: g.chiave, nota: `${g.n} ${g.n === 1 ? 'volta' : 'volte'}`, valore: g.totale, colore, onclick: () => vai('#/esercente/' + encodeURIComponent(g.chiave)) })), { totale })));

  // movimenti: per quelli divisi conta solo la parte di questa categoria
  const perMov = new Map();
  for (const v of qui) { const k = v.orig || v.mov.id; perMov.set(v.mov.id, (perMov.get(v.mov.id) || 0) + v.importo); void k; }
  const movs = [...perMov.keys()].map(id => archivio.modello().movimenti.get(id)).filter(Boolean);
  blocchi.push(scheda(`Movimenti (${movs.length})`, movs.length ? elencoPerGiorno(movs, { importoDi: x => Math.abs(perMov.get(x.id)) }) : h('p.tenue', {}, 'Nessun movimento in questo periodo.')));

  main.append(
    indietro(),
    titoloPagina(sotto != null ? `${info.nome} › ${sotto || 'senza sottocategoria'}` : info.nome),
    barraPeriodo(),
    h('div.colonne', {}, ...blocchi));
}
void meseDi;
