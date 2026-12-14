// Piccoli attrezzi per costruire le pagine: elementi, formati, avvisi, fogli che salgono dal basso, conferme.

export function h(tag, attr = {}, ...figli) {
  const [nome, ...classi] = tag.split('.');
  const el = document.createElement(nome || 'div');
  if (classi.length) el.className = classi.join(' ');
  for (const [k, v] of Object.entries(attr || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') { for (const [p, x] of Object.entries(v)) if (x != null) { if (p.startsWith('--')) el.style.setProperty(p, x); else el.style[p] = x; } }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && !k.includes('-') && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  aggiungi(el, figli);
  return el;
}
// Sostituisce il contenuto di un elemento (saltando i pezzi vuoti: null, false, '')
export function sostituisci(el, ...figli) { el.replaceChildren(); aggiungi(el, figli); return el; }
function aggiungi(el, figli) {
  for (const f of figli.flat(Infinity)) {
    if (f == null || f === false || f === '') continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
}
export const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attr = {}, ...figli) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attr || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v);
  }
  for (const f of figli.flat(Infinity)) if (f != null && f !== false) el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return el;
}

// ---------------------------------------------------------------- numeri

const fEuro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const fEuroTondo = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const euro = (n, { segno = false, tondo = false } = {}) => {
  const v = Number(n) || 0;
  const t = (tondo ? fEuroTondo : fEuro).format(Math.abs(v) < 0.005 ? 0 : v);
  return segno && v > 0.004 ? '+' + t : t;
};
// per gli assi: 1.200 → "1,2k"
export const euroBreve = n => (Math.abs(n) >= 1000 ? (n / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + 'k €' : Math.round(n) + ' €');
export const percento = x => (Number.isFinite(x) ? Math.round(x * 100) + '%' : '–');
export const plurale = (n, uno, tanti) => `${n} ${n === 1 ? uno : tanti}`;

// ---------------------------------------------------------------- avvisi

let zonaAvvisi = null;
export function notifica(testo, { azione = null, durata = 3500 } = {}) {
  if (!zonaAvvisi) { zonaAvvisi = h('div.avvisi', { role: 'status', 'aria-live': 'polite' }); document.body.append(zonaAvvisi); }
  const el = h('div.avviso', {}, h('span', {}, testo));
  if (azione) el.append(h('button.avviso-azione', { onclick: () => { azione.fai(); chiudi(); } }, azione.testo));
  const chiudi = () => { el.classList.add('via'); setTimeout(() => el.remove(), 250); };
  zonaAvvisi.append(el);
  setTimeout(chiudi, durata);
  return chiudi;
}

// ---------------------------------------------------------------- fogli (pannelli che salgono dal basso; a destra sul PC)

const pila = [];
export function foglio(contenuto, { titolo = '', largo = false, chiuso = null } = {}) {
  const sfondo = h('div.foglio-sfondo');
  const pannello = h('div.foglio' + (largo ? '.largo' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': titolo || 'Dettaglio' });
  const testa = h('div.foglio-testa', {}, h('div.foglio-maniglia'), h('h2', {}, titolo), h('button.icona-tasto', { 'aria-label': 'Chiudi', onclick: () => chiudi() }, '✕'));
  const corpo = h('div.foglio-corpo');
  pannello.append(testa, corpo);
  sfondo.append(pannello);
  document.body.append(sfondo);
  document.body.classList.add('con-foglio');
  const voce = { chiudi: null };
  const chiudi = (valore) => {
    if (!sfondo.isConnected) return;
    sfondo.classList.add('via');
    setTimeout(() => sfondo.remove(), 200);
    const i = pila.indexOf(voce);
    if (i >= 0) pila.splice(i, 1);
    if (!pila.length) document.body.classList.remove('con-foglio');
    chiuso?.(valore);
  };
  voce.chiudi = chiudi;
  pila.push(voce);
  sfondo.addEventListener('click', e => { if (e.target === sfondo) chiudi(); });
  const riempi = c => { corpo.replaceChildren(); aggiungi(corpo, [typeof c === 'function' ? c(chiudi) : c]); };
  riempi(contenuto);
  requestAnimationFrame(() => sfondo.classList.add('aperto'));
  return { chiudi, corpo, riempi, titolo: t => { testa.querySelector('h2').textContent = t; } };
}
export const chiudiTuttiIFogli = () => { for (const v of [...pila]) v.chiudi(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && pila.length) pila[pila.length - 1].chiudi(); });

export function conferma(testo, { si = 'Sì', no = 'Annulla', pericoloso = false, dettaglio = '' } = {}) {
  return new Promise(ok => {
    let risposta = false;
    foglio(chiudi => h('div.conferma', {},
      h('p', {}, testo), dettaglio ? h('p.tenue', {}, dettaglio) : null,
      h('div.riga-tasti', {},
        h('button.tasto', { onclick: () => chiudi() }, no),
        h('button.tasto.' + (pericoloso ? 'pericolo' : 'primario'), { onclick: () => { risposta = true; chiudi(); } }, si))),
    { titolo: 'Conferma', chiuso: () => ok(risposta) });
  });
}

// ---------------------------------------------------------------- vari

export const vai = hash => { if (location.hash !== hash) location.hash = hash; };
export const vuoto = (testo, ...altro) => h('div.vuoto', {}, h('p', {}, testo), ...altro);
export function selettore(valore, opzioni, onchange, attr = {}) {
  return h('select', { onchange: e => onchange(e.target.value), ...attr },
    opzioni.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: v === valore }, t); }));
}
export function segmenti(valore, opzioni, onchange, { etichetta = '' } = {}) {
  return h('div.segmenti', { role: 'radiogroup', 'aria-label': etichetta },
    opzioni.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === valore), class: v === valore ? 'scelto' : '', onclick: () => onchange(v) }, t)));
}
export const pallino = (colore, icona, { piccolo = false } = {}) => h('span.pallino' + (piccolo ? '.piccolo' : ''), { style: { '--colore': colore }, 'aria-hidden': 'true' }, icona);

// I numeri grandi nei riquadri (es. «14.954,62 €»): se non ci stanno, si rimpiccioliscono invece di essere tagliati
export function adattaCifre(radice = document) {
  for (const el of radice.querySelectorAll('.cifra-valore')) {
    el.style.fontSize = '';
    const base = parseFloat(getComputedStyle(el).fontSize);
    if (!el.clientWidth || el.scrollWidth <= el.clientWidth) continue;
    el.style.fontSize = Math.max(12, Math.floor(base * el.clientWidth / el.scrollWidth * 0.97)) + 'px';
  }
}
