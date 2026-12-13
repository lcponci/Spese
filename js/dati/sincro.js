// Salvataggio nel repository GitHub PRIVATO dei dati (es. lcponci/Spiccioli-dati).
//
// 1. Scarico l'elenco dei file e, solo per quelli cambiati, il contenuto.
// 2. Riapplico le modifiche fatte su questo dispositivo e non ancora salvate.
// 3. Carico i file cambiati (ogni salvataggio è un commit: c'è lo storico completo).
//    Se un altro dispositivo ha salvato nel frattempo, GitHub rifiuta: ricomincio dal punto 1.
// 4. Leggo la «posta»: le frasi dette a Siri e gli scontrini mandati dall'iPhone (vedi posta.js).
// Il token resta solo su questo dispositivo.

import * as archivio from './archivio.js';
import { controllaPosta } from './posta.js';

const API = 'https://api.github.com';
const K_CONFIG = 'spiccioli.github';
const TESTO = /\.(csv|json|md|txt)$/i;

const leggiConfig = () => { try { return JSON.parse(localStorage.getItem(K_CONFIG) || 'null'); } catch { return null; } };
let config = leggiConfig(); // { proprietario, repository, token, ramo }

export const configurata = () => Boolean(config?.token && config?.proprietario && config?.repository);
export const repository = () => (configurata() ? `${config.proprietario}/${config.repository}` : null);
export const indirizzoRepository = () => (configurata() ? `https://github.com/${config.proprietario}/${config.repository}` : null);
// Per collegare la seconda icona della Home (sull'iPhone ogni icona ha la sua memoria): repository e token in un'unica riga da copiare e incollare
export const datiCollegamento = () => (configurata() ? `spiccioli|${config.proprietario}/${config.repository}|${config.token}` : '');
export const leggiDatiCollegamento = testo => { const m = String(testo || '').trim().match(/^spiccioli\|([^|\s]+)\|(\S+)$/); return m ? { repo: m[1], token: m[2] } : null; };

export class ErroreGithub extends Error {
  constructor(m, { conflitto = false, stato = 0 } = {}) { super(m); this.conflitto = conflitto; this.stato = stato; }
}

let stato = { fase: 'ferma', errore: null, ultima: localStorage.getItem('spiccioli.sincro.ultima'), posta: null };
const ascoltatori = new Set();
export const statoAttuale = () => ({ ...stato, configurata: configurata(), inCoda: archivio.codaAttuale().length });
export const ascoltaStato = f => { ascoltatori.add(f); return () => ascoltatori.delete(f); };
function aggiorna(c) {
  stato = { ...stato, ...c };
  if (c.ultima) localStorage.setItem('spiccioli.sincro.ultima', c.ultima);
  for (const f of ascoltatori) f(statoAttuale());
}

export async function github(percorso, { metodo = 'GET', corpo, token = config?.token, quieto404 = true } = {}) {
  let r;
  try {
    r = await fetch(API + percorso, {
      method: metodo, cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch { throw new ErroreGithub('Non riesco a contattare GitHub. Controlla la connessione.'); }
  if (r.ok) return r.status === 204 ? {} : r.json();
  if (r.status === 404 && quieto404) return null;
  if (r.status === 401) throw new ErroreGithub('GitHub non accetta il token: forse è scaduto o è stato cancellato.', { stato: 401 });
  if (r.status === 409 || r.status === 422) throw new ErroreGithub('Un altro dispositivo ha appena salvato.', { conflitto: true, stato: r.status });
  if (r.status === 403 || r.status === 429) {
    const limite = r.headers.get('x-ratelimit-remaining') === '0' || r.status === 429;
    throw new ErroreGithub(limite ? 'GitHub chiede di rallentare: riprovo tra poco.' : 'Il token non ha il permesso per questa operazione.', { stato: 403 });
  }
  throw new ErroreGithub(`GitHub ha risposto con un errore (${r.status}).`, { stato: r.status });
}

export function inBase64(testo) {
  const b = new TextEncoder().encode(testo);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
function daBase64(b64) {
  const s = atob(String(b64).replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0)));
}
export const repo = () => `/repos/${encodeURIComponent(config.proprietario)}/${encodeURIComponent(config.repository)}`;
const percorsoUrl = p => p.split('/').map(encodeURIComponent).join('/');

export function dispositivo() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'PC';
  if (/Macintosh/.test(ua)) return 'Mac';
  return 'browser';
}

// Scarica i file cambiati e li rende la nuova base
async function scarica() {
  const albero = await github(`${repo()}/git/trees/${encodeURIComponent(config.ramo || 'main')}?recursive=1`);
  if (!albero) { await archivio.impostaBase(new Map(), new Map()); return; }
  const nuovi = new Map(), sha = new Map(), daScaricare = [];
  for (const voce of albero.tree) {
    if (voce.type !== 'blob' || !TESTO.test(voce.path) || voce.path.startsWith('.')) continue;
    sha.set(voce.path, voce.sha);
    const vecchio = archivio.testoBase(voce.path);
    if (archivio.shaDi(voce.path) === voce.sha && vecchio != null) nuovi.set(voce.path, vecchio);
    else daScaricare.push(voce);
  }
  for (let i = 0; i < daScaricare.length; i += 6) {
    await Promise.all(daScaricare.slice(i, i + 6).map(async v => {
      const blob = await github(`${repo()}/git/blobs/${v.sha}`);
      if (blob) nuovi.set(v.path, daBase64(blob.content));
    }));
  }
  await archivio.impostaBase(nuovi, sha);
}

let inCorso = null, ancora = false, timer = null;

export function sincronizza() {
  if (!configurata() || archivio.inProva()) return Promise.resolve();
  if (inCorso) { ancora = true; return inCorso; }
  inCorso = esegui().finally(() => { inCorso = null; if (ancora) { ancora = false; programma(800); } });
  return inCorso;
}

async function esegui() {
  clearTimeout(timer); timer = null;
  if (navigator.onLine === false) { aggiorna({ fase: 'offline', errore: null }); return; }
  aggiorna({ fase: 'in-corso', errore: null });
  try {
    await archivio.attendiSalvataggio();
    for (let tentativo = 0; ; tentativo++) {
      if (tentativo >= 4) throw new ErroreGithub('Troppi salvataggi contemporanei: riprovo tra poco.');
      await scarica();
      const coda = archivio.codaAttuale();
      if (!coda.length) break;
      const ids = coda.map(v => v.id);
      const cambiati = archivio.fileCambiati();
      const descr = coda.length === 1 ? coda[0].descrizione : `${coda.length} modifiche: ` + coda.map(v => v.descrizione).join('; ');
      const nuoviSha = new Map();
      try {
        for (const [p, testo] of cambiati) {
          const s = archivio.shaDi(p);
          const r = await github(`${repo()}/contents/${percorsoUrl(p)}`, {
            metodo: 'PUT',
            corpo: { message: `${descr.slice(0, 300)} (da ${dispositivo()})`, content: inBase64(testo), branch: config.ramo || 'main', ...(s ? { sha: s } : {}) },
          });
          if (!r) throw new ErroreGithub('Repository non trovato: forse è stato rinominato o il token non vi ha più accesso.');
          nuoviSha.set(p, r.content.sha);
        }
        await archivio.caricati(cambiati, nuoviSha, ids);
        break;
      } catch (e) {
        if (!e.conflitto) throw e;
      }
    }
    aggiorna({ fase: 'ok', ultima: new Date().toISOString() });
    // posta da Siri e dagli scontrini
    try {
      const p = await controllaPosta();
      aggiorna({ posta: p });
      if (p.nuoveOperazioni) programma(300);
    } catch (e) { aggiorna({ posta: { errore: e.message } }); }
  } catch (e) {
    console.warn('Sincronizzazione non riuscita', e);
    aggiorna({ fase: 'errore', errore: e.message });
  }
}

export function programma(ms = 2000) {
  if (!configurata() || archivio.inProva()) return;
  clearTimeout(timer);
  timer = setTimeout(sincronizza, ms);
}

export function avviaSincronizzazione() {
  archivio.ascolta(motivo => {
    if (motivo !== 'modifica' || archivio.inProva()) return;
    aggiorna({ fase: 'attesa' });
    programma();
  });
  document.addEventListener('visibilitychange', () => {
    if (!configurata() || archivio.inProva()) return;
    if (document.hidden) { if (timer) sincronizza(); } else programma(400);
  });
  window.addEventListener('online', () => programma(500));
  programma(200);
}

export function leggiNomeRepository(testo) {
  const p = (testo || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
  const m = p.match(/^([\w.-]+)\/([\w.-]+)$/);
  return m ? { proprietario: m[1], repository: m[2] } : null;
}

export async function collega(testoRepo, token) {
  if (archivio.inProva()) throw new ErroreGithub('Sei nei dati di prova: esci dalla prova prima di collegare i dati veri.');
  const nome = leggiNomeRepository(testoRepo);
  if (!nome) throw new ErroreGithub('Scrivi il repository nella forma «utente/nome», per esempio lcponci/Spiccioli-dati.');
  const t = (token || '').trim();
  if (!t) throw new ErroreGithub('Incolla il token.');
  const r = await github(`/repos/${encodeURIComponent(nome.proprietario)}/${encodeURIComponent(nome.repository)}`, { token: t });
  if (!r) throw new ErroreGithub('Non trovo il repository: controlla il nome e che il token possa accedervi.');
  if (!r.private) throw new ErroreGithub('Questo repository è PUBBLICO: i tuoi soldi sarebbero visibili a tutti. Rendilo privato e riprova.');
  if (r.permissions && r.permissions.push === false) throw new ErroreGithub('Il token può leggere ma non scrivere: serve «Contents: Read and write».');
  const stesso = config && config.proprietario === nome.proprietario && config.repository === nome.repository;
  config = { ...nome, token: t, ramo: r.default_branch || 'main' };
  localStorage.setItem(K_CONFIG, JSON.stringify(config));
  if (!stesso) await archivio.dimentica(); // stesso repository (token rinnovato): tengo le modifiche non ancora salvate
  await sincronizza();
  if (stato.fase === 'errore') throw new ErroreGithub(stato.errore);
  // repository nuovo: creo i file di partenza (categorie, impostazioni…)
  if (!archivio.testoBase('categorie.csv')) {
    archivio.modifica([{ t: 'imp', v: { creato: new Date().toISOString().slice(0, 10) } }], 'Archivio creato');
    await sincronizza();
  }
}

export async function scollega() {
  clearTimeout(timer);
  await archivio.dimentica(); // tolgo anche la copia dei dati da questo dispositivo
  config = null;
  localStorage.removeItem(K_CONFIG);
  aggiorna({ fase: 'ferma', errore: null, posta: null });
}
