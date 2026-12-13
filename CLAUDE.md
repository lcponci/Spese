# Spiccioli – app (repository pubblico `Spese`, pubblicato su lcponci.github.io/Spese/)

Web app per i soldi dell'utente. Qui c'è **solo codice**: i dati veri stanno nel repository privato `Spese-dati`
(cartella `../dati`). Non mettere mai qui dati veri, token o nomi reali presi dai dati.
Rispondi in italiano, in modo semplice (l'utente è alle prime armi).

## Regole
- Niente compilazione e niente librerie: HTML + CSS + moduli JavaScript (`import`/`export`). Unica eccezione:
  Tesseract.js caricato al volo da jsDelivr per leggere la foto di uno scontrino.
- Stesso indirizzo di UniOne (lcponci.github.io): chiavi di localStorage con prefisso `spiccioli.`, IndexedDB `spiccioli`,
  copie offline `spiccioli-…`. Non toccare mai cose di UniOne.
- **Dopo ogni modifica all'app**: aumentare la versione in `sw.js` (`VERSIONE`) e in `js/versione.js` (devono coincidere),
  aggiungere a `FILE_APP` in `sw.js` ogni file nuovo, poi:
  - `node strumenti/controlla.mjs` → sintassi, import/export, elenco della copia offline, versione;
  - `node strumenti/prove.mjs` → prove dei calcoli (frasi, import Intesa e Notion, conti, abbonamenti…).
- Provare nel browser: configurazione `spiccioli` di `.claude/launch.json` (server `strumenti/servi.py`, porta 8770,
  senza copie in cache). `?prova` = dati inventati (es. `http://localhost:8770/?prova#/`), salvati solo nel browser.
- Icone: sorgenti in `strumenti/icone/*.svg`, si rifanno con `node strumenti/icone/rendi.mjs` (usa Edge e PowerShell).
- Git: commit con `-c user.name="leona" -c user.email="leona@unione.local"`. Pubblicare (push) solo col permesso dell'utente.

## Come è fatta
- `index.html` (icona «Spiccioli») e `nuova.html` (icona «Nuova spesa»: apre i tasti; `body.rapida`). Indirizzi a `#/pagina/…`.
- `js/app.js` cornice, menu, indirizzi → `js/viste/*.js` (una pagina per file, `vista(main, parti, query)`).
- `js/dati/`: `archivio.js` (dati = file di base + coda di modifiche, annulla), `db.js` (IndexedDB), `sincro.js`
  (GitHub Contents API, token nel dispositivo), `posta.js` (issue del repository dati = frasi di Siri e scontrini), `prova.js`.
- `js/calcoli/`: modello e conti («quanto pago» / «quanto costo», saldi persone, contanti), frasi, scontrini,
  estratto Intesa, import, Notion, abbonamenti, esercenti (dizionario + regole imparate).
- `js/formati/`: CSV, XLSX (lettura e scrittura), ZIP. `js/grafici/grafici.js`: torta, barre, tabelle (SVG).
- `css/app.css`: colori chiaro/scuro, colori delle categorie (`--c-…`, validati per daltonismo), telefono e PC (≥900px).

## File dei dati (nel repository privato)
`movimenti/AAAA.csv` (un file per anno; le righe di un movimento diviso hanno id `<id>.1`, `<id>.2` e `padre`),
`categorie.csv`, `regole.csv`, `persone.csv`, `ricorrenti.csv`, `impostazioni.json`. Separatore virgola, decimali col punto,
date AAAA-MM-GG. Descrizione colonne: `../dati/README.md`.
