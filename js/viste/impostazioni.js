// Impostazioni: collegamento ai dati su GitHub, categorie, contanti, esportazioni, aggiornamenti.

import { h, euro, foglio, notifica, conferma, pallino, plurale, vai } from '../ui.js';
import { oggi, testoData } from '../calcoli/date.js';
import { COLORI, NOMI_COLORI, coloreCss, idDaNome } from '../calcoli/categorie.js';
import { contanti } from '../calcoli/conti.js';
import { creaZipBinario, scarica } from '../formati/zip.js';
import * as archivio from '../dati/archivio.js';
import * as sincro from '../dati/sincro.js';
import { VERSIONE_APP } from '../versione.js';
import { cercaAggiornamenti } from '../aggiornamenti.js';
import { categorie, titoloPagina, scheda } from './comuni.js';
import { contaContanti } from './home.js';
import { esportaXlsx } from './tabella.js';

export function vista(main) {
  const m = archivio.modello();
  main.append(
    titoloPagina('Impostazioni'),
    collegamento(),
    schedaCategorie(),
    scheda('Contanti',
      h('p', {}, `Secondo l'app nel portafoglio hai ${euro(contanti(m, oggi()).saldo)}.`),
      m.impostazioni.contanti ? h('p.tenue', {}, `Ultimo conteggio: ${euro(Number(m.impostazioni.contanti.importo))} il ${testoData(m.impostazioni.contanti.data, { anno: true })}.`) : h('p.tenue', {}, 'Non li hai ancora contati: conta i soldi che hai adesso e l\'app riparte da lì.'),
      h('button.tasto', { type: 'button', onclick: () => contaContanti(contanti(archivio.modello(), oggi()).saldo) }, '👛 Conta i contanti')),
    scheda('Persone',
      h('p.tenue', {}, 'Le persone si aggiungono da sole quando segni un debito, un prestito o un regalo. Per rinominarle apri la loro scheda.'),
      h('a.tasto', { href: '#/persone' }, '👥 Vai alle persone')),
    scheda('Esporta',
      h('p.tenue', {}, 'Tutti i movimenti in un file da aprire con Excel, oppure una copia di sicurezza completa (i file CSV come sono su GitHub).'),
      h('div.riga-tasti', {},
        h('button.tasto', { type: 'button', onclick: () => esportaXlsx([...archivio.modello().movimenti.values()], `spiccioli-${oggi()}.xlsx`) }, '⬇︎ Tutto in Excel'),
        h('button.tasto', { type: 'button', onclick: copiaDiSicurezza }, '⬇︎ Copia di sicurezza (.zip)'))),
    scheda('App',
      h('p', {}, `Spiccioli versione ${VERSIONE_APP}.`),
      h('div.riga-tasti', {},
        h('button.tasto', { type: 'button', onclick: cercaAggiornamenti }, '🔄 Cerca aggiornamenti'),
        h('a.tasto', { href: '#/guida' }, '❓ Guida'))));
}

function copiaDiSicurezza() {
  const files = [...archivio.tuttiIFile()].map(([nome, testo]) => ({ nome, testo }));
  if (!files.length) { notifica('Non ci sono ancora dati da salvare.'); return; }
  scarica(creaZipBinario(files), `spiccioli-copia-${oggi()}.zip`);
}

// ---------------------------------------------------------------- GitHub

function collegamento() {
  const box = h('div');
  const disegna = () => box.replaceChildren(contenutoCollegamento(disegna));
  disegna();
  const via = sincro.ascoltaStato(() => { if (!box.isConnected) via(); else disegna(); });
  return box;
}

function contenutoCollegamento(ridisegna) {
  if (archivio.inProva()) {
    return scheda('Dati di prova',
      h('p', {}, 'Stai guardando dati inventati: le modifiche restano solo su questo dispositivo e non vanno su GitHub.'),
      h('div.riga-tasti', {},
        h('button.tasto', { type: 'button', onclick: async () => { if (await conferma('Ricominciare la prova da capo? Le modifiche fatte ai dati inventati si perdono.', { si: 'Ricomincia' })) { await archivio.azzeraProva(); notifica('Prova ricominciata.'); } } }, 'Ricomincia la prova'),
        h('a.tasto.primario', { href: location.pathname }, 'Esci dalla prova')));
  }
  const s = sincro.statoAttuale();
  if (!s.configurata) {
    return scheda('Collegamento ai dati', moduloCollegamento(),
      h('p.tenue', {}, 'Non sai cosa mettere? ', h('a', { href: '#/guida' }, 'Leggi la guida'), '.'));
  }
  const fase = {
    ferma: 'Pronto.', attesa: 'Modifiche in attesa di essere salvate…', 'in-corso': 'Sto salvando su GitHub…', ok: 'Tutto salvato su GitHub ✓',
    offline: 'Sei senza connessione: salvo appena torna la rete.', errore: 'Salvataggio non riuscito.',
  }[s.fase] || s.fase;
  return scheda('Collegamento ai dati',
    h('p', {}, 'Dati salvati nel repository privato ', h('a', { href: sincro.indirizzoRepository(), target: '_blank', rel: 'noopener' }, sincro.repository()), '.'),
    h('p' + (s.fase === 'errore' ? '.errore' : '.tenue'), { role: s.fase === 'errore' ? 'alert' : null }, fase, s.errore ? ` ${s.errore}` : ''),
    s.inCoda ? h('p.tenue', {}, `${plurale(s.inCoda, 'modifica', 'modifiche')} su questo dispositivo non ancora su GitHub.`) : null,
    s.ultima ? h('p.tenue', {}, `Ultimo salvataggio: ${new Date(s.ultima).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' })}.`) : null,
    s.posta?.errore ? h('p.errore', {}, 'Siri e scontrini: ', s.posta.errore) : null,
    h('div.riga-tasti', {},
      h('button.tasto', { type: 'button', onclick: () => sincro.sincronizza() }, '🔄 Sincronizza ora'),
      h('button.tasto', { type: 'button', onclick: copiaCollegamento }, '📋 Copia il collegamento per l\'altra icona'),
      h('button.tasto', { type: 'button', onclick: () => cambiaToken(ridisegna) }, '🔑 Rinnova il token'),
      h('button.tasto.pericolo', { type: 'button', onclick: scollega }, 'Scollega questo dispositivo')));
}

export function moduloCollegamento({ dopo = null } = {}) {
  const repo = h('input', { type: 'text', placeholder: 'utente/Spiccioli-dati', autocapitalize: 'off', autocomplete: 'off', spellcheck: false, 'aria-label': 'Repository dei dati' });
  const token = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off', spellcheck: false, 'aria-label': 'Token' });
  const msg = h('p.errore', { role: 'alert' });
  const tasto = h('button.tasto.primario', { type: 'submit' }, 'Collega');
  // incollando la riga copiata dall'altra icona si riempiono entrambi i campi
  token.addEventListener('input', () => { const d = sincro.leggiDatiCollegamento(token.value); if (d) { repo.value = d.repo; token.value = d.token; } });
  repo.addEventListener('input', () => { const d = sincro.leggiDatiCollegamento(repo.value); if (d) { repo.value = d.repo; token.value = d.token; } });
  return h('form.modulo', {
    onsubmit: async e => {
      e.preventDefault();
      msg.textContent = '';
      tasto.disabled = true; tasto.textContent = 'Collego…';
      try {
        await sincro.collega(repo.value, token.value);
        notifica('Collegato! I dati sono al sicuro su GitHub.');
        if (dopo) dopo(); else vai('#/');
      } catch (err) {
        msg.textContent = err.message || String(err);
      } finally { tasto.disabled = false; tasto.textContent = 'Collega'; }
    },
  },
  h('label.campo', {}, h('span.campo-nome', {}, 'Repository privato dei dati'), repo),
  h('label.campo', {}, h('span.campo-nome', {}, 'Token di accesso'), token,
    h('small.tenue', {}, 'Resta solo su questo dispositivo. Se l\'hai copiato dall\'altra icona («Copia il collegamento»), incollalo qui: riempio io anche il repository.')),
  msg, tasto);
}

async function copiaCollegamento() {
  try {
    await navigator.clipboard.writeText(sincro.datiCollegamento());
    notifica('Copiato. Apri l\'altra icona e incollalo nel campo del token. Poi cancellalo dagli appunti se l\'hai incollato altrove.', { durata: 7000 });
  } catch { notifica('Non riesco a copiare: scrivi repository e token a mano.'); }
}

function cambiaToken(ridisegna) {
  const f = foglio(h('div', {},
    h('p', {}, 'Il token scade dopo il tempo che hai scelto quando l\'hai creato. Creane uno nuovo (vedi la Guida) e incollalo qui: le modifiche non ancora salvate restano.'),
    moduloCollegamento({ dopo: () => { f.chiudi(); ridisegna(); } })), { titolo: 'Rinnova il token' });
  const campoRepo = f.corpo.querySelector('input[type=text]');
  if (campoRepo) campoRepo.value = sincro.repository();
}

async function scollega() {
  const n = archivio.codaAttuale().length;
  const ok = await conferma('Scollegare questo dispositivo dai dati?', {
    si: 'Scollega', pericoloso: true,
    dettaglio: (n ? `ATTENZIONE: ${plurale(n, 'modifica non è ancora salvata', 'modifiche non sono ancora salvate')} su GitHub e andrebbe persa. ` : '')
      + 'Dal dispositivo tolgo il token e la copia dei dati; su GitHub resta tutto com\'è.',
  });
  if (!ok) return;
  await sincro.scollega();
  notifica('Dispositivo scollegato.');
  vai('#/');
  location.reload();
}

// ---------------------------------------------------------------- categorie

function schedaCategorie() {
  const cats = categorie();
  const riga = c => h('li', {}, h('button.mov', { type: 'button', onclick: () => modificaCategoria(c) },
    pallino(coloreCss(c.colore), c.icona),
    h('span.mov-testo', {}, h('span.mov-nome', {}, c.nome), h('span.mov-sotto', {}, [NOMI_COLORI[c.colore] || c.colore, ...cats.sotto(c.nome).map(s => `${s.icona} ${s.nome}`)].join(' · '))),
    h('span.tenue', { 'aria-hidden': 'true' }, '›')));
  const archiviate = archivio.modello().categorie.filter(c => !c.genitore && c.archiviata === 'sì');
  return scheda('Categorie',
    h('p.tenue', {}, 'Tocca una categoria per cambiarne nome, icona, colore e sottocategorie.'),
    h('h4', {}, 'Spese'), h('ul.movimenti', {}, cats.uscite.map(riga)),
    h('button.tasto.piccolo', { type: 'button', onclick: () => modificaCategoria(null, 'uscita') }, '+ Nuova categoria di spesa'),
    h('h4', {}, 'Entrate'), h('ul.movimenti', {}, cats.entrate.map(riga)),
    h('button.tasto.piccolo', { type: 'button', onclick: () => modificaCategoria(null, 'entrata') }, '+ Nuova categoria di entrata'),
    archiviate.length ? h('details', {}, h('summary', {}, `Nascoste (${archiviate.length})`),
      h('ul.movimenti', {}, archiviate.map(c => h('li', {}, h('button.mov', { type: 'button', onclick: () => modificaCategoria(c) }, pallino(coloreCss(c.colore), c.icona), h('span.mov-testo', {}, h('span.mov-nome', {}, c.nome))))))) : null);
}

const ICONE = ['🛒', '🍕', '☕', '💊', '👕', '🎓', '📚', '⚽', '🎨', '🧱', '📷', '🎵', '🎮', '💻', '📱', '🚌', '🚗', '⛽', '✈️', '🏨', '🎁', '🏦', '🏠', '💡', '🐶', '💇', '🎬', '🍺', '💼', '💶', '📦', '🏷️'];

function modificaCategoria(cat, tipo = 'uscita') {
  const m = archivio.modello();
  const nuova = !cat;
  const c = nuova ? { id: '', nome: '', genitore: '', tipo, colore: 'grigio', icona: '🏷️', ordine: String(m.categorie.length + 1), archiviata: '' } : { ...cat };
  const sotto = m.categorie.filter(x => cat && x.genitore === cat.nome).map(x => ({ ...x, vecchio: x.nome }));
  const usata = cat ? [...m.movimenti.values()].some(x => x.categoria === cat.nome || x.righe.some(r => r.categoria === cat.nome)) : false;
  let errore = '';
  const f = foglio(h('div'), { titolo: nuova ? 'Nuova categoria' : c.nome });
  const disegna = () => f.riempi(chiudi => h('form.modulo', { onsubmit: e => { e.preventDefault(); salvaCategoria(); } },
    h('label.campo', {}, h('span.campo-nome', {}, 'Nome'), h('input', { type: 'text', value: c.nome, required: true, oninput: e => { c.nome = e.target.value; } })),
    h('div.campo', {}, h('span.campo-nome', {}, 'Icona'),
      h('div.riga-campi', {}, pallino(coloreCss(c.colore), c.icona), h('input.corto', { type: 'text', value: c.icona, maxlength: 4, 'aria-label': 'Icona (un emoji)', oninput: e => { c.icona = e.target.value.trim(); } })),
      h('div.scelta-icone', {}, ICONE.map(i => h('button', { type: 'button', class: i === c.icona ? 'scelto' : '', 'aria-label': `Icona ${i}`, onclick: () => { c.icona = i; disegna(); } }, i)))),
    h('div.campo', {}, h('span.campo-nome', {}, 'Colore'),
      h('div.scelta-colori', { role: 'radiogroup', 'aria-label': 'Colore' }, COLORI.map(k => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === c.colore), class: k === c.colore ? 'scelto' : '', title: NOMI_COLORI[k], onclick: () => { c.colore = k; disegna(); } },
        h('span.campione', { style: { background: coloreCss(k) } }), NOMI_COLORI[k]))),
      h('small.tenue', {}, 'I colori sono scelti per distinguersi bene anche per chi vede male i colori. Due categorie con lo stesso colore si distinguono dall\'icona.')),
    c.genitore ? null : h('div.campo', {}, h('span.campo-nome', {}, 'Sottocategorie'),
      sotto.filter(s => s.archiviata !== 'sì').map(s => h('div.riga-campi', {},
        h('input.corto', { type: 'text', value: s.icona, maxlength: 4, 'aria-label': 'Icona della sottocategoria', oninput: e => { s.icona = e.target.value.trim(); } }),
        h('input', { type: 'text', value: s.nome, 'aria-label': 'Nome della sottocategoria', oninput: e => { s.nome = e.target.value; } }),
        h('button.icona-tasto', { type: 'button', 'aria-label': `Togli ${s.nome}`, onclick: () => { if (s.id) s.archiviata = 'sì'; else sotto.splice(sotto.indexOf(s), 1); disegna(); } }, '✕'))),
      h('button.tasto.piccolo', { type: 'button', onclick: () => { sotto.push({ id: '', nome: '', genitore: c.nome, tipo: c.tipo, colore: c.colore, icona: c.icona, ordine: String(sotto.length + 1), archiviata: '' }); disegna(); } }, '+ Sottocategoria')),
    errore ? h('p.errore', { role: 'alert' }, errore) : null,
    h('div.riga-tasti', {},
      !nuova && c.archiviata === 'sì' ? h('button.tasto', { type: 'button', onclick: () => { c.archiviata = ''; salvaCategoria(); } }, 'Mostra di nuovo') : null,
      !nuova && c.archiviata !== 'sì' && !['Altro', 'Altre entrate'].includes(cat.nome) ? h('button.tasto', { type: 'button', onclick: () => { c.archiviata = 'sì'; salvaCategoria(); } }, usata ? 'Nascondi' : 'Togli') : null,
      h('button.tasto', { type: 'button', onclick: () => chiudi() }, 'Annulla'),
      h('button.tasto.primario', { type: 'submit' }, 'Salva'))));

  function salvaCategoria() {
    c.nome = c.nome.trim();
    errore = '';
    const altre = m.categorie.filter(x => !x.genitore && x.id !== c.id);
    if (!c.nome) errore = 'Scrivi il nome.';
    else if (c.nome.includes('›') || /^trasferiment/i.test(c.nome)) errore = 'Questo nome non si può usare.';
    else if (altre.some(x => x.nome.toLowerCase() === c.nome.toLowerCase())) errore = 'C\'è già una categoria con questo nome.';
    const vive = sotto.filter(s => s.archiviata !== 'sì');
    for (const s of vive) s.nome = s.nome.trim();
    if (!errore && vive.some(s => !s.nome)) errore = 'Ogni sottocategoria ha bisogno di un nome.';
    if (!errore && new Set(vive.map(s => s.nome.toLowerCase())).size !== vive.length) errore = 'Due sottocategorie hanno lo stesso nome.';
    if (errore) { disegna(); return; }
    const ops = [];
    if (!nuova && cat.nome !== c.nome) ops.push({ t: 'rinomina', cosa: 'categoria', da: cat.nome, a: c.nome });
    if (nuova) {
      let id = (c.tipo === 'entrata' ? 'e-' : '') + idDaNome(c.nome);
      while (m.categorie.some(x => x.id === id)) id += '-1';
      c.id = id;
    }
    const usati = new Set(m.categorie.map(x => x.id));
    for (const s of sotto) {
      if (s.id && s.vecchio && s.vecchio !== s.nome && s.archiviata !== 'sì') ops.push({ t: 'rinomina', cosa: 'sottocategoria', categoria: c.nome, da: s.vecchio, a: s.nome });
      if (!s.id) { let id = c.id + '-' + idDaNome(s.nome); while (usati.has(id)) id += '-1'; usati.add(id); s.id = id; }
    }
    const { ...riga } = c;
    ops.push({ t: 'tab', tab: 'categorie', v: riga });
    for (const s of sotto) { const { vecchio, ...v } = s; void vecchio; ops.push({ t: 'tab', tab: 'categorie', v: { ...v, genitore: c.nome, tipo: c.tipo } }); }
    archivio.modifica(ops, nuova ? `Nuova categoria ${c.nome}` : `Categoria ${c.nome} modificata`);
    f.chiudi();
    notifica(nuova ? `Categoria «${c.nome}» aggiunta.` : 'Categoria salvata.');
  }
  disegna();
}
