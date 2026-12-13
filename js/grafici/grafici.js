// Grafici in SVG, senza librerie. Regole seguite (guida dei grafici):
// segni sottili, 2 px di spazio tra i pezzi, angoli arrotondati solo in cima, griglia leggera, etichette nei colori
// del testo (mai nel colore della serie), legenda sempre presente, suggerimento al passaggio del mouse, tabella.
// Ogni colore è accompagnato dall'icona della categoria, così non si riconosce solo dal colore.

import { h, s, euro, euroBreve } from '../ui.js';
import { nomeMeseBreve, nomeMese } from '../calcoli/date.js';

// ---------------------------------------------------------------- suggerimento (tooltip)

let tip = null;
function suggerimento(e, contenuto) {
  if (!tip) { tip = h('div.suggerimento', { role: 'tooltip' }); document.body.append(tip); }
  tip.replaceChildren(...[contenuto].flat());
  tip.classList.add('visibile');
  const x = e.clientX, y = e.clientY, r = tip.getBoundingClientRect();
  tip.style.left = Math.min(window.innerWidth - r.width - 8, Math.max(8, x + 12)) + 'px';
  tip.style.top = Math.max(8, y - r.height - 12) + 'px';
}
const nascondi = () => tip?.classList.remove('visibile');
window.addEventListener('scroll', nascondi, { passive: true });

// Ridisegna quando cambia la larghezza del contenitore
function adattivo(contenitore, disegna) {
  let ultima = 0;
  const vai = () => {
    const w = Math.round(contenitore.clientWidth);
    if (!w || w === ultima) return;
    ultima = w;
    contenitore.replaceChildren(disegna(w));
  };
  const ro = new ResizeObserver(() => vai());
  ro.observe(contenitore);
  requestAnimationFrame(vai);
  return contenitore;
}

// ---------------------------------------------------------------- torta (ciambella)

// fette: [{ chiave, valore, colore, icona, nome }] · opzioni: { totale, sottotitolo, onclick(chiave), max: 8 }
export function torta(fette, { totale, sottotitolo = '', onclick, max = 8, dimensione = 220 } = {}) {
  let dati = fette.filter(f => f.valore > 0.004);
  if (dati.length > max) {
    const tenute = dati.slice(0, max - 1), resto = dati.slice(max - 1);
    dati = [...tenute, { chiave: '__altre', valore: resto.reduce((a, f) => a + f.valore, 0), colore: 'var(--c-grigio)', icona: '…', nome: `Altre ${resto.length} categorie`, gruppo: resto }];
  }
  const somma = dati.reduce((a, f) => a + f.valore, 0);
  const R = dimensione / 2, r = R * 0.62, cx = R, cy = R;
  const svg = s('svg', { viewBox: `0 0 ${dimensione} ${dimensione}`, class: 'torta', role: 'img', 'aria-label': `Grafico a torta: ${dati.map(f => `${f.nome} ${euro(f.valore)}`).join(', ')}` });
  if (!somma) {
    svg.append(s('circle', { cx, cy, r: (R + r) / 2, fill: 'none', stroke: 'var(--griglia)', 'stroke-width': R - r }));
  } else {
    let a0 = -Math.PI / 2;
    for (const f of dati) {
      const ang = (f.valore / somma) * Math.PI * 2;
      const a1 = a0 + ang;
      const p = dati.length === 1 ? cerchioPieno(cx, cy, R, r) : settore(cx, cy, R, r, a0, a1);
      const fetta = s('path', { d: p, fill: f.colore, stroke: 'var(--superficie)', 'stroke-width': 2, 'stroke-linejoin': 'round', class: 'fetta', tabindex: onclick ? 0 : -1, role: onclick ? 'button' : null, 'aria-label': `${f.nome}: ${euro(f.valore)}` });
      fetta.addEventListener('pointermove', e => suggerimento(e, [h('strong', {}, `${f.icona} ${f.nome}`), h('div', {}, `${euro(f.valore)} · ${Math.round((f.valore / somma) * 100)}%`)]));
      fetta.addEventListener('pointerleave', nascondi);
      if (onclick) {
        fetta.addEventListener('click', () => { nascondi(); onclick(f.chiave, f); });
        fetta.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onclick(f.chiave, f); } });
      }
      svg.append(fetta);
      // icona sulla fetta, se c'è spazio
      if (ang > 0.32) {
        const am = (a0 + a1) / 2, rm = (R + r) / 2;
        svg.append(s('text', { x: cx + Math.cos(am) * rm, y: cy + Math.sin(am) * rm, class: 'fetta-icona', 'text-anchor': 'middle', 'dominant-baseline': 'central', 'aria-hidden': 'true' }, f.icona));
      }
      a0 = a1;
    }
  }
  svg.append(
    s('text', { x: cx, y: cy - 6, class: 'torta-totale', 'text-anchor': 'middle' }, euro(totale ?? somma, { tondo: (totale ?? somma) >= 1000 })),
    s('text', { x: cx, y: cy + 16, class: 'torta-sotto', 'text-anchor': 'middle' }, sottotitolo),
  );
  return svg;
}
function settore(cx, cy, R, r, a0, a1) {
  const p = (rad, a) => `${(cx + Math.cos(a) * rad).toFixed(2)} ${(cy + Math.sin(a) * rad).toFixed(2)}`;
  const grande = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${p(R, a0)} A ${R} ${R} 0 ${grande} 1 ${p(R, a1)} L ${p(r, a1)} A ${r} ${r} 0 ${grande} 0 ${p(r, a0)} Z`;
}
function cerchioPieno(cx, cy, R, r) {
  return `M ${cx - R} ${cy} a ${R} ${R} 0 1 0 ${2 * R} 0 a ${R} ${R} 0 1 0 ${-2 * R} 0 Z M ${cx - r} ${cy} a ${r} ${r} 0 1 1 ${2 * r} 0 a ${r} ${r} 0 1 1 ${-2 * r} 0 Z`;
}

// ---------------------------------------------------------------- barre mese per mese, impilate per categoria

// mesi: [{ mese, totale, perCategoria: Map(chiave → valore) }]
// serie: [{ chiave, nome, colore, icona }] nell'ordine di impilamento (dal basso)
// opzioni: { scelto: 'AAAA-MM', segni: [{ mese, numero, testo }], onSegmento(mese, chiave), onMese(mese), altezza }
export function barreMensili(mesi, serie, opzioni = {}) {
  const box = h('div.grafico-barre');
  return adattivo(box, w => disegnaBarre(w, mesi, serie, opzioni));
}
function disegnaBarre(W, mesi, serie, { scelto, segni = [], onSegmento, onMese, altezza = 210, media = null, singolo = null } = {}) {
  const sinistra = 44, destra = 6, sopra = segni.length ? 26 : 10, sotto = 24;
  const H = altezza, ph = H - sopra - sotto, pw = W - sinistra - destra;
  const massimo = Math.max(1, ...mesi.map(m => m.totale), media || 0);
  const passo = scalaComoda(massimo);
  const top = Math.ceil(massimo / passo) * passo;
  const y = v => sopra + ph - (v / top) * ph;
  const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'barre', role: 'img', 'aria-label': 'Spese mese per mese' });
  for (let v = 0; v <= top + 0.001; v += passo) {
    svg.append(s('line', { x1: sinistra, x2: W - destra, y1: y(v), y2: y(v), class: v === 0 ? 'asse' : 'griglia' }));
    svg.append(s('text', { x: sinistra - 6, y: y(v), class: 'etichetta-asse', 'text-anchor': 'end', 'dominant-baseline': 'central' }, euroBreve(v)));
  }
  const n = mesi.length, banda = pw / n, larg = Math.max(4, Math.min(36, banda * 0.62));
  mesi.forEach((m, i) => {
    const x = sinistra + banda * i + (banda - larg) / 2;
    const g = s('g', { class: 'barra' + (m.mese === scelto ? ' scelta' : '') });
    if (m.mese === scelto) g.append(s('rect', { x: sinistra + banda * i + 1, y: sopra - 4, width: banda - 2, height: ph + 4, rx: 6, class: 'banda-scelta' }));
    let base = 0;
    const pezzi = singolo ? [[singolo.chiave, m.totale, singolo]] : serie.map(se => [se.chiave, m.perCategoria.get(se.chiave) || 0, se]).filter(([, v]) => v > 0.004);
    const altezzaTot = y(0) - y(m.totale);
    pezzi.forEach(([k, v, se], j) => {
      const y1 = y(base + v), y0 = y(base);
      const ultimo = j === pezzi.length - 1;
      const alt = Math.max(0, y0 - y1 - (ultimo ? 0 : 2)); // 2 px di spazio tra i pezzi
      if (alt <= 0.3) { base += v; return; }
      const d = ultimo ? rettangoloArrotondato(x, y1, larg, alt, Math.min(4, larg / 2, alt)) : `M ${x} ${y1 + (y0 - y1 - alt)} h ${larg} v ${alt} h ${-larg} Z`;
      const pezzo = s('path', { d, fill: se.colore, class: 'pezzo' });
      pezzo.addEventListener('pointermove', e => suggerimento(e, [h('strong', {}, nomeMese(m.mese)), h('div', {}, `${se.icona || ''} ${se.nome}: ${euro(v)}`), h('div.tenue', {}, `Totale del mese: ${euro(m.totale)}`)]));
      pezzo.addEventListener('pointerleave', nascondi);
      if (onSegmento) pezzo.addEventListener('click', ev => { ev.stopPropagation(); nascondi(); onSegmento(m.mese, k); });
      g.append(pezzo);
      base += v;
    });
    // zona toccabile più grande della barra (tutta la colonna)
    const zona = s('rect', { x: sinistra + banda * i, y: sopra, width: banda, height: ph + sotto, fill: 'transparent', class: 'zona' });
    zona.addEventListener('pointermove', e => suggerimento(e, [h('strong', {}, nomeMese(m.mese)), h('div', {}, euro(m.totale))]));
    zona.addEventListener('pointerleave', nascondi);
    if (onMese) zona.addEventListener('click', () => { nascondi(); onMese(m.mese); });
    g.prepend(zona);
    const lettera = nomeMeseBreve(m.mese);
    g.append(s('text', { x: x + larg / 2, y: H - 7, class: 'etichetta-asse' + (m.mese === scelto ? ' forte' : ''), 'text-anchor': 'middle' }, n > 14 ? lettera[0].toUpperCase() : lettera));
    // segni delle spese più grandi
    const qui = segni.filter(sg => sg.mese === m.mese);
    qui.forEach((sg, j) => {
      const cy = y(m.totale) - 11 - j * 19, cx = x + larg / 2;
      if (cy < 6) return;
      const seg = s('g', { class: 'segno' }, s('circle', { cx, cy, r: 8.5 }), s('text', { x: cx, y: cy, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, sg.numero));
      seg.addEventListener('pointermove', e => suggerimento(e, [h('strong', {}, `${sg.numero}ª spesa più grande`), h('div', {}, sg.testo)]));
      seg.addEventListener('pointerleave', nascondi);
      if (sg.onclick) seg.addEventListener('click', ev => { ev.stopPropagation(); nascondi(); sg.onclick(); });
      g.append(seg);
    });
    void altezzaTot;
    svg.append(g);
  });
  if (media != null && media > 0) {
    svg.append(s('line', { x1: sinistra, x2: W - destra, y1: y(media), y2: y(media), class: 'linea-media' }));
    svg.append(s('text', { x: W - destra, y: y(media) - 5, class: 'etichetta-asse', 'text-anchor': 'end' }, `media ${euroBreve(media)}`));
  }
  return svg;
}
function rettangoloArrotondato(x, y, w, h, r) {
  return `M ${x} ${y + h} V ${y + r} Q ${x} ${y} ${x + r} ${y} H ${x + w - r} Q ${x + w} ${y} ${x + w} ${y + r} V ${y + h} Z`;
}
function scalaComoda(max) {
  const grezzo = max / 3, pot = 10 ** Math.floor(Math.log10(grezzo));
  for (const k of [1, 2, 2.5, 5, 10]) if (grezzo <= k * pot) return k * pot;
  return 10 * pot;
}

// ---------------------------------------------------------------- elenco a barre (legenda + tabella in uno)

// righe: [{ chiave, nome, valore, colore, icona, nota, onclick }]
export function elencoBarre(righe, { totale = null, vuoto = 'Niente in questo periodo.' } = {}) {
  if (!righe.length) return h('p.tenue', {}, vuoto);
  const max = Math.max(...righe.map(r => r.valore), 0.01);
  const tot = totale ?? righe.reduce((a, r) => a + r.valore, 0);
  return h('ul.elenco-barre', {}, righe.map(r => {
    const contenuto = [
      h('span.eb-nome', {}, r.icona ? h('span.eb-icona', { style: { '--colore': r.colore }, 'aria-hidden': 'true' }, r.icona) : null, h('span', {}, r.nome), r.nota ? h('small.tenue', {}, ' ' + r.nota) : null),
      h('span.eb-valore', {}, euro(r.valore), h('small.tenue', {}, tot > 0 ? ` ${Math.round((r.valore / tot) * 100)}%` : '')),
      h('span.eb-traccia', { 'aria-hidden': 'true' }, h('span.eb-barra', { style: { width: `${Math.max(0, (r.valore / max) * 100)}%`, background: r.colore || 'var(--c-blu)' } })),
    ];
    return h('li', {}, r.onclick ? h('button.eb-riga', { type: 'button', onclick: r.onclick }, contenuto) : h('div.eb-riga', {}, contenuto));
  }));
}

// Tabella mesi × categorie (la «vista tabella» del grafico mensile)
export function tabellaMensile(mesi, serie) {
  const usate = serie.filter(se => mesi.some(m => (m.perCategoria.get(se.chiave) || 0) > 0));
  return h('div.tabella-scorre', {}, h('table.tabella', {},
    h('thead', {}, h('tr', {}, h('th', {}, 'Mese'), usate.map(se => h('th', {}, `${se.icona || ''} ${se.nome}`)), h('th', {}, 'Totale'))),
    h('tbody', {}, mesi.map(m => h('tr', {}, h('th', {}, nomeMese(m.mese)), usate.map(se => h('td', {}, m.perCategoria.get(se.chiave) ? euro(m.perCategoria.get(se.chiave)) : '')), h('td', {}, h('strong', {}, euro(m.totale))))))));
}
