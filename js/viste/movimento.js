// Un movimento: la scheda completa (si apre toccandolo ovunque) e il modulo per modificarlo o dividerlo in righe.

import { h, euro, foglio, notifica, conferma, pallino, vai, selettore, segmenti } from '../ui.js';
import { testoData, oggi, valida } from '../calcoli/date.js';
import { TIPI, METODI, SITUAZIONI, nuovoMovimento, nuovoId } from '../calcoli/modello.js';
import { importoEffettivo } from '../calcoli/conti.js';
import { FREQUENZE } from '../calcoli/ricorrenti.js';
import { idDaNome } from '../calcoli/categorie.js';
import { numero, arrotonda } from '../formati/csv.js';
import { indiceStorico } from '../calcoli/esercenti.js';
import * as archivio from '../dati/archivio.js';
import { categorie, iconaMovimento, aspettoImporto, descriviSituazione, registraApriMovimento } from './comuni.js';

const FONTI = { app: 'segnato nell\'app', siri: 'detto a Siri', scontrino: 'da uno scontrino', frase: 'scritto con una frase', intesa: 'dall\'estratto conto Intesa', notion: 'dallo storico di Notion' };
const SPIEGA_SIT = {
  '': 'Nessuna persona coinvolta.',
  Debito: 'Qualcuno ha pagato per te o ti ha prestato dei soldi: glieli devi ridare.',
  Sdebito: 'Ridai dei soldi che dovevi: non è una spesa, cambia solo il saldo con la persona.',
  Prestato: 'Presti dei soldi (o paghi la parte di un altro): non è una spesa, la persona te li deve.',
  Restituito: 'Qualcuno ti ridà soldi che gli avevi prestato: non è un\'entrata.',
  'Pagato da altri': 'Qualcuno paga una cosa tua e non devi ridargli niente: conta solo in «quanto costo».',
  'Regalo ricevuto': 'Un regalo: se è un oggetto conta solo in «quanto costo», se sono soldi è un\'entrata.',
};

// ---------------------------------------------------------------- salvataggio

export function salva(movimento, descrizione, { altreOps = [], silenzioso = false } = {}) {
  const m = archivio.modello();
  const mov = nuovoMovimento(movimento);
  if (!mov.id) mov.id = nuovoId();
  const ops = [{ t: 'mov', v: mov }, ...altreOps];
  for (const nome of new Set([mov.persona, ...mov.righe.map(r => r.persona)].filter(Boolean))) {
    if (!m.persone.some(p => p.nome === nome) && !ops.some(o => o.t === 'tab' && o.tab === 'persone' && o.v.nome === nome)) ops.push({ t: 'tab', tab: 'persone', v: { id: idDaNome(nome), nome, note: '' } });
  }
  const id = archivio.modifica(ops, descrizione || `${mov.nome || 'Movimento'} ${euro(mov.importo)}`);
  if (!silenzioso) notifica(`${descrizione || 'Salvato'}: ${mov.nome || mov.esercente || ''} ${euro(mov.importo)}`, { azione: { testo: 'Annulla', fai: () => { archivio.annulla(id); notifica('Annullato.'); } }, durata: 5000 });
  return mov;
}

export async function elimina(mov) {
  if (!await conferma(`Eliminare «${mov.nome || mov.esercente}» di ${euro(mov.importo)} del ${testoData(mov.data, { anno: true })}?`, { si: 'Elimina', pericoloso: true, dettaglio: 'Puoi ancora annullare subito dopo. Su GitHub resta comunque nello storico.' })) return false;
  const id = archivio.modifica([{ t: 'del', id: mov.id }], `Eliminato ${mov.nome || mov.esercente} ${euro(mov.importo)}`);
  notifica('Movimento eliminato.', { azione: { testo: 'Annulla', fai: () => archivio.annulla(id) }, durata: 6000 });
  return true;
}

// ---------------------------------------------------------------- scheda

export function apriMovimento(id) {
  const f = foglio(h('div'), { titolo: 'Movimento' });
  const disegna = () => {
    const m = archivio.modello().movimenti.get(id);
    if (!m) { f.chiudi(); return; }
    f.riempi(chiudi => schedaMovimento(m, chiudi, () => disegna()));
  };
  disegna();
}
registraApriMovimento(apriMovimento);

function schedaMovimento(m, chiudi, ridisegna) {
  const cats = categorie();
  const { icona, colore } = iconaMovimento(m);
  const a = aspettoImporto(m);
  const vs = archivio.vociAttuali();
  const pago = importoEffettivo(vs, m.id, 'pago'), costo = importoEffettivo(vs, m.id, 'costo');
  const modello = archivio.modello();
  const rimborsi = [...modello.movimenti.values()].filter(x => x.collegato === m.id);
  const collegato = m.collegato ? modello.movimenti.get(m.collegato) : null;
  const ric = m.ricorrenza ? modello.ricorrenti.find(r => r.id === m.ricorrenza) : null;
  const link = (testo, hash) => h('a', { href: hash, onclick: () => chiudi() }, testo);
  const righeInfo = [
    ['Tipo', m.tipo + (m.tipo === 'Trasferimento' && m.verso ? ` (${m.conto} → ${m.verso})` : '')],
    m.esercente ? ['Esercente', link(m.esercente, '#/esercente/' + encodeURIComponent(m.esercente))] : null,
    m.categoria && m.tipo !== 'Trasferimento' && !m.righe.length ? ['Categoria', link(`${cats.icona(m.categoria)} ${m.categoria}${m.sottocategoria ? ' › ' + m.sottocategoria : ''}`, `#/categoria/${encodeURIComponent(m.categoria)}${m.sottocategoria ? '/' + encodeURIComponent(m.sottocategoria) : ''}`)] : null,
    ['Conto', m.conto || 'nessuno (non sono soldi miei)'], m.metodo ? ['Metodo', m.metodo] : null,
    m.situazione || m.persona ? ['Persona', link(descriviSituazione(m.situazione, m.persona), '#/persona/' + encodeURIComponent(m.persona || ''))] : null,
    ric ? ['Ricorrente', link(`${ric.nome} (${FREQUENZE[ric.frequenza]?.nome || ric.frequenza})`, '#/abbonamenti')] : null,
    collegato ? ['Rimborsa', h('button.collegamento', { type: 'button', onclick: () => apriMovimento(collegato.id) }, `${collegato.nome} del ${testoData(collegato.data)} (${euro(collegato.importo)})`)] : null,
    rimborsi.length ? ['Rimborsato', rimborsi.map(r => h('button.collegamento', { type: 'button', onclick: () => apriMovimento(r.id) }, `${euro(r.importo)} il ${testoData(r.data)}`))] : null,
    m.note ? ['Note', m.note] : null,
    ['Origine', FONTI[m.fonte] || m.fonte || '—'],
  ].filter(Boolean);
  return h('div.scheda-mov', {},
    h('div.mov-testata', {}, pallino(colore, icona),
      h('div', {}, h('h3', {}, m.nome || m.esercente || '(senza nome)'), h('p.tenue', {}, testoData(m.data, { lungo: true, anno: true }))),
      h('div.mov-grande.' + a.classe, {}, a.segno + euro(m.importo))),
    m.controllare ? h('div.avviso-riga.attenzione', {}, h('span', {}, '⚠️ Da controllare: l\'app non era sicura di qualcosa.'),
      h('button.tasto.piccolo', { type: 'button', onclick: () => { salva({ ...m, controllare: false }, 'Controllato', { silenzioso: true }); ridisegna(); } }, 'È giusto')) : null,
    m.tipo === 'Uscita' && (pago !== m.importo || costo !== m.importo) ? h('p.nota', {}, `Conta ${euro(pago)} in «quanto pago» e ${euro(costo)} in «quanto costo».`) : null,
    h('dl.info', {}, righeInfo.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    m.righe.length ? h('div', {}, h('h4', {}, 'Righe'), h('ul.righe-mov', {}, m.righe.map(r => h('li', {},
      pallino(cats.colore(r.categoria), cats.icona(r.categoria, r.sottocategoria), { piccolo: true }),
      h('span', {}, r.nome || r.categoria, h('small.tenue', {}, ` ${r.categoria}${r.sottocategoria ? ' › ' + r.sottocategoria : ''}${r.situazione ? ' · ' + descriviSituazione(r.situazione, r.persona) : ''}`)),
      h('strong', {}, euro(r.importo)))))) : null,
    h('div.riga-tasti', {},
      h('button.tasto.primario', { type: 'button', onclick: () => { chiudi(); editor(m); } }, 'Modifica'),
      !m.righe.length && m.tipo === 'Uscita' ? h('button.tasto', { type: 'button', onclick: () => { chiudi(); editor(m, { dividi: true }); } }, 'Dividi in righe') : null,
      m.tipo === 'Uscita' ? h('button.tasto', { type: 'button', onclick: () => { chiudi(); editor(nuovoMovimento({ tipo: 'Rimborso', data: oggi(), importo: m.importo, nome: 'Rimborso ' + (m.nome || ''), esercente: m.esercente, categoria: m.categoria, sottocategoria: m.sottocategoria, collegato: m.id, conto: m.conto || 'Intesa', metodo: m.metodo }), { titolo: 'Nuovo rimborso', nuovo: true }); } }, 'Segna un rimborso') : null,
      h('button.tasto', { type: 'button', onclick: () => { chiudi(); editor(nuovoMovimento({ ...structuredClone(m), id: '', data: oggi(), fonte: 'app', rif: '', controllare: false }), { titolo: 'Copia', nuovo: true }); } }, 'Copia'),
      h('button.tasto.pericolo', { type: 'button', onclick: async () => { if (await elimina(m)) chiudi(); } }, 'Elimina')));
}

// ---------------------------------------------------------------- modulo

// opzioni: { titolo, nuovo, dividi, onSalvato(mov) }
// prendi(mov, altreOps): se c'è, il movimento corretto torna a chi ha aperto l'editor invece di essere salvato (anteprima dell'import)
export function editor(movimento, { titolo, nuovo = false, dividi = false, onSalvato = null, descrizione = null, prendi = null } = {}) {
  const m = nuovoMovimento(structuredClone(movimento));
  if (!m.data) m.data = oggi();
  if (dividi && !m.righe.length) m.righe = [{ nome: m.nome, importo: m.importo, categoria: m.categoria, sottocategoria: m.sottocategoria, persona: '', situazione: '', note: '' }, { nome: '', importo: 0, categoria: m.categoria || 'Altro', sottocategoria: '', persona: '', situazione: '', note: '' }];
  const f = foglio(h('div'), { titolo: titolo || (nuovo ? 'Nuovo movimento' : 'Modifica movimento'), largo: true });
  const modello = archivio.modello();
  const cats = categorie();
  const storico = indiceStorico(modello);
  const nomiEsercenti = [...storico.values()].map(x => x.esercente).sort((a, b) => a.localeCompare(b));
  const nomiPersone = [...new Set([...modello.persone.map(p => p.nome), ...[...modello.movimenti.values()].map(x => x.persona)].filter(Boolean))].sort();
  const idLista = 'l' + Math.random().toString(36).slice(2, 7);
  let errore = '';

  const disegna = () => f.riempi(chiudi => {
    const campo = (etichetta, el, aiuto) => h('label.campo', {}, h('span.campo-nome', {}, etichetta), el, aiuto ? h('small.tenue', {}, aiuto) : null);
    const testo = (k, attr = {}) => h('input', { type: 'text', value: m[k] || '', oninput: e => { m[k] = e.target.value; }, ...attr });
    const elencoCat = m.tipo === 'Entrata' ? cats.entrate : cats.uscite;
    const sceltaCategoria = (ogg, ridisegnaDopo = true) => h('div.riga-campi', {},
      selettore(ogg.categoria, [['', '— scegli —'], ...elencoCat.map(c => [c.nome, `${c.icona} ${c.nome}`])], v => { ogg.categoria = v; ogg.sottocategoria = ''; if (ridisegnaDopo) disegna(); }, { 'aria-label': 'Categoria' }),
      cats.sotto(ogg.categoria).length ? selettore(ogg.sottocategoria || '', [['', '— nessuna sottocategoria —'], ...cats.sotto(ogg.categoria).map(c => [c.nome, `${c.icona} ${c.nome}`])], v => { ogg.sottocategoria = v; }, { 'aria-label': 'Sottocategoria' }) : null);
    const soldiMiei = !(m.tipo === 'Uscita' && ['Debito', 'Pagato da altri', 'Regalo ricevuto'].includes(m.situazione));
    const ricorrenti = modello.ricorrenti.filter(r => r.attivo !== 'no' || r.id === m.ricorrenza);
    const candidatiRimborso = [...modello.movimenti.values()].filter(x => x.tipo === 'Uscita' && x.data <= m.data && x.id !== m.id)
      .sort((a, b) => (b.esercente === m.esercente) - (a.esercente === m.esercente) || (a.data < b.data ? 1 : -1)).slice(0, 40);
    const sommaRighe = arrotonda(m.righe.reduce((s, r) => s + (Number(r.importo) || 0), 0));
    return h('form.modulo', { onsubmit: e => { e.preventDefault(); conferma(); } },
      h('datalist', { id: idLista + 'e' }, nomiEsercenti.map(n => h('option', { value: n }))),
      h('datalist', { id: idLista + 'p' }, nomiPersone.map(n => h('option', { value: n }))),
      segmenti(m.tipo, TIPI.map(t => [t, t]), v => { m.tipo = v; if (v === 'Trasferimento') { m.categoria = ''; if (!m.situazione && !m.verso) m.verso = m.conto === 'Contanti' ? 'Intesa' : 'Contanti'; } else m.verso = ''; if (v === 'Entrata' && !cats.entrate.some(c => c.nome === m.categoria)) m.categoria = ''; if (v === 'Uscita' && !cats.uscite.some(c => c.nome === m.categoria)) m.categoria = ''; disegna(); }, { etichetta: 'Tipo' }),
      h('div.riga-campi', {},
        campo('Importo (€)', h('input.importo-campo', { type: 'text', inputmode: 'decimal', value: m.importo ? String(m.importo).replace('.', ',') : '', placeholder: '0,00', oninput: e => { m.importo = numero(e.target.value) ?? 0; } })),
        campo('Data', h('input', { type: 'date', value: m.data, oninput: e => { m.data = e.target.value; } }))),
      campo('Nome', testo('nome', { placeholder: 'es. Pane, Libro di Analisi…' })),
      m.tipo !== 'Trasferimento' ? campo('Esercente', testo('esercente', { list: idLista + 'e', placeholder: 'es. Coop' })) : null,
      m.tipo !== 'Trasferimento' && !m.righe.length ? campo('Categoria', sceltaCategoria(m)) : null,
      h('fieldset.gruppo', {}, h('legend', {}, 'Soldi'),
        h('div.riga-campi', {},
          campo('Metodo', selettore(m.metodo, [['', '—'], ...METODI.map(x => [x, x])], v => { m.metodo = v; if (soldiMiei && v) m.conto = v === 'Contanti' ? 'Contanti' : 'Intesa'; disegna(); })),
          campo('Conto', selettore(m.conto, [['Intesa', 'Intesa'], ['Contanti', 'Contanti'], ['', 'Nessuno (non sono soldi miei)']], v => { m.conto = v; disegna(); })),
          m.tipo === 'Trasferimento' && !m.situazione ? campo('Verso', selettore(m.verso, [['', '—'], ['Contanti', 'Contanti (prelievo)'], ['Intesa', 'Intesa (versamento)'], ['Salvadanaio', 'Salvadanaio (risparmi)']], v => { m.verso = v; })) : null)),
      h('fieldset.gruppo', {}, h('legend', {}, 'Persona'),
        h('div.riga-campi', {},
          campo('Situazione', selettore(m.situazione, [['', 'Nessuna'], ...SITUAZIONI.map(x => [x, x])], v => {
            m.situazione = v;
            if (['Sdebito', 'Prestato', 'Restituito'].includes(v)) { m.tipo = 'Trasferimento'; m.categoria = ''; m.verso = ''; }
            if (['Pagato da altri'].includes(v)) { m.tipo = 'Uscita'; m.conto = ''; m.metodo = 'Altro'; }
            if (v === 'Debito' && m.tipo === 'Uscita') { m.conto = ''; m.metodo = 'Altro'; }
            if (v === 'Regalo ricevuto' && m.tipo === 'Uscita') { m.conto = ''; m.metodo = 'Altro'; }
            if (!v && m.tipo === 'Uscita' && !m.conto) { m.conto = 'Contanti'; m.metodo = 'Contanti'; }
            disegna();
          })),
          m.situazione ? campo('Chi', testo('persona', { list: idLista + 'p', placeholder: 'es. Mamma' })) : null),
        m.situazione === 'Debito' ? segmenti(m.tipo === 'Uscita' ? 'cosa' : 'soldi', [['cosa', 'Ha pagato una cosa mia'], ['soldi', 'Mi ha prestato soldi']], v => { if (v === 'cosa') { m.tipo = 'Uscita'; m.conto = ''; m.metodo = 'Altro'; } else { m.tipo = 'Trasferimento'; m.categoria = ''; m.conto = m.conto || 'Intesa'; m.verso = ''; } disegna(); }) : null,
        m.situazione === 'Regalo ricevuto' ? segmenti(m.tipo === 'Entrata' ? 'soldi' : 'oggetto', [['oggetto', 'Un oggetto'], ['soldi', 'Dei soldi']], v => { if (v === 'oggetto') { m.tipo = 'Uscita'; m.conto = ''; m.metodo = 'Altro'; m.categoria = ''; } else { m.tipo = 'Entrata'; m.conto = 'Contanti'; m.metodo = 'Contanti'; m.categoria = cats.entrate.find(c => /regal/i.test(c.nome))?.nome || ''; } disegna(); }) : null,
        h('small.tenue', {}, SPIEGA_SIT[m.situazione || ''])),
      m.tipo === 'Rimborso' ? campo('Rimborsa la spesa', selettore(m.collegato, [['', '— nessuna —'], ...candidatiRimborso.map(x => [x.id, `${testoData(x.data, { anno: true })} · ${x.nome || x.esercente} · ${euro(x.importo)}`])], v => { m.collegato = v; const o = modello.movimenti.get(v); if (o) { m.categoria = o.categoria; m.sottocategoria = o.sottocategoria; m.esercente = m.esercente || o.esercente; } disegna(); }), 'Il rimborso abbassa quella spesa, nella sua categoria.') : null,
      m.tipo === 'Uscita' ? campo('Ricorrente', selettore(m.ricorrenza, [['', 'No'], ...ricorrenti.map(r => [r.id, `${r.nome} (${FREQUENZE[r.frequenza]?.nome || r.frequenza})`]), ...Object.keys(FREQUENZE).map(fq => ['+' + fq, `Nuovo abbonamento ${FREQUENZE[fq].nome}`])], v => { m.ricorrenza = v; })) : null,
      m.tipo === 'Uscita' ? h('fieldset.gruppo', {}, h('legend', {}, 'Righe'),
        m.righe.length ? [
          h('p.tenue', {}, 'Ogni riga ha la sua categoria: i totali per categoria si fanno sulle righe.'),
          h('div.righe-modulo', {}, m.righe.map((r, i) => h('div.riga-modulo', {},
            h('div.riga-campi', {},
              h('input', { type: 'text', value: r.nome, placeholder: 'Cosa', 'aria-label': 'Nome della riga', oninput: e => { r.nome = e.target.value; } }),
              h('input.importo-campo.stretto', { type: 'text', inputmode: 'decimal', value: r.importo ? String(r.importo).replace('.', ',') : '', placeholder: '0,00', 'aria-label': 'Importo della riga', oninput: e => { r.importo = numero(e.target.value) ?? 0; aggiornaResto(); } }),
              h('button.icona-tasto', { type: 'button', 'aria-label': 'Togli riga', onclick: () => { m.righe.splice(i, 1); disegna(); } }, '✕')),
            sceltaCategoria(r),
            h('details', { open: Boolean(r.situazione) }, h('summary', {}, 'È la parte di qualcun altro?'),
              h('div.riga-campi', {},
                selettore(r.situazione, [['', 'No, è mia'], ['Prestato', 'Sì, me la deve ridare'], ['Pagato da altri', 'L\'ha pagata qualcun altro']], v => { r.situazione = v; disegna(); }),
                r.situazione ? h('input', { type: 'text', value: r.persona, list: idLista + 'p', placeholder: 'Chi', oninput: e => { r.persona = e.target.value; } }) : null))))),
          h('p.resto', { id: idLista + 'r' }),
          h('div.riga-tasti', {}, h('button.tasto.piccolo', { type: 'button', onclick: () => { m.righe.push({ nome: '', importo: Math.max(0, arrotonda(m.importo - sommaRighe)), categoria: m.righe[m.righe.length - 1]?.categoria || '', sottocategoria: '', persona: '', situazione: '', note: '' }); disegna(); } }, '+ Riga'),
            h('button.tasto.piccolo', { type: 'button', onclick: () => { m.categoria = m.righe[0]?.categoria || m.categoria; m.sottocategoria = m.righe[0]?.sottocategoria || ''; m.righe = []; disegna(); } }, 'Non dividere più')),
        ] : h('button.tasto.piccolo', { type: 'button', onclick: () => { m.righe = [{ nome: m.nome, importo: m.importo, categoria: m.categoria, sottocategoria: m.sottocategoria, persona: '', situazione: '', note: '' }, { nome: '', importo: 0, categoria: m.categoria, sottocategoria: '', persona: '', situazione: '', note: '' }]; disegna(); } }, 'Dividi in righe (per categoria o per prodotto)')) : null,
      campo('Note', h('textarea', { rows: 2, value: m.note, oninput: e => { m.note = e.target.value; } })),
      m.controllare ? h('label.spunta', {}, h('input', { type: 'checkbox', checked: true, onchange: e => { m.controllare = e.target.checked; } }), 'Da controllare') : null,
      errore ? h('p.errore', { role: 'alert' }, errore) : null,
      h('div.riga-tasti.fondo', {},
        h('button.tasto', { type: 'button', onclick: () => chiudi() }, 'Annulla'),
        h('button.tasto.primario', { type: 'submit' }, nuovo ? 'Salva' : 'Salva le modifiche')));

    function aggiornaResto() {
      const el = document.getElementById(idLista + 'r');
      if (!el) return;
      const somma = arrotonda(m.righe.reduce((s2, r) => s2 + (Number(r.importo) || 0), 0));
      const diff = arrotonda(m.importo - somma);
      el.textContent = Math.abs(diff) < 0.005 ? `✓ Le righe fanno ${euro(somma)}, come il totale.` : diff > 0 ? `Mancano ${euro(diff)} per arrivare a ${euro(m.importo)}.` : `Le righe superano il totale di ${euro(-diff)}.`;
      el.className = 'resto ' + (Math.abs(diff) < 0.005 ? 'ok' : 'no');
    }
    queueMicrotask(aggiornaResto);

    function conferma() {
      errore = '';
      if (!(m.importo > 0)) errore = 'Scrivi un importo.';
      else if (!valida(m.data)) errore = 'La data non è valida.';
      else if (m.righe.length) {
        const somma = arrotonda(m.righe.reduce((s2, r) => s2 + (Number(r.importo) || 0), 0));
        if (Math.abs(somma - m.importo) > 0.005) errore = `Le righe fanno ${euro(somma)} ma il totale è ${euro(m.importo)}.`;
        else if (m.righe.some(r => !r.categoria)) errore = 'Ogni riga ha bisogno di una categoria.';
        else if (m.righe.some(r => r.situazione && !r.persona)) errore = 'Scrivi chi è la persona di ogni riga.';
      } else if (m.tipo !== 'Trasferimento' && !m.categoria) errore = 'Scegli una categoria.';
      if (!errore && m.situazione && !m.persona && !['Pagato da altri', 'Regalo ricevuto'].includes(m.situazione)) errore = 'Scrivi chi è la persona.';
      if (!errore && m.tipo === 'Trasferimento' && !m.situazione && !m.verso) errore = 'Per un trasferimento scegli «Verso» oppure una situazione con una persona.';
      if (errore) { disegna(); return; }
      const altre = [];
      if (m.ricorrenza?.startsWith('+')) {
        const fq = m.ricorrenza.slice(1);
        const r = { id: nuovoId('r'), nome: m.esercente || m.nome, esercente: m.esercente, importo: m.importo.toFixed(2), frequenza: fq, prossimo: '', categoria: m.categoria, sottocategoria: m.sottocategoria, conto: m.conto, metodo: m.metodo, attivo: 'sì', origine: 'manuale', cerca: '', note: '' };
        altre.push({ t: 'tab', tab: 'ricorrenti', v: r });
        m.ricorrenza = r.id;
      }
      if (m.tipo !== 'Uscita') { m.righe = []; m.ricorrenza = m.tipo === 'Uscita' ? m.ricorrenza : ''; }
      if (m.tipo === 'Trasferimento') { m.categoria = ''; m.sottocategoria = ''; }
      if (!m.nome) m.nome = m.esercente || m.sottocategoria || m.categoria || (m.tipo === 'Trasferimento' ? 'Trasferimento' : '');
      if (!m.fonte) m.fonte = 'app';
      if (!m.controllare) m.controllare = false;
      if (prendi) { chiudi(); prendi(m, altre); return; }
      const salvato = salva(m, descrizione || (nuovo ? 'Aggiunto' : 'Modificato'), { altreOps: altre });
      chiudi();
      onSalvato?.(salvato);
    }
  });
  disegna();
  return f;
}
