// Guida: come si prepara tutto (repository, token, icone, Siri, scontrini) e come ragiona l'app.

import { h, notifica } from '../ui.js';
import * as sincro from '../dati/sincro.js';
import { titoloPagina } from './comuni.js';

const copia = testo => h('button.tasto.piccolo', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(testo); notifica('Copiato.'); } catch { notifica('Non riesco a copiare: selezionalo a mano.'); } } }, '📋 Copia');
const codice = testo => h('span.codice', {}, h('code', {}, testo), copia(testo));
const sezione = (titolo, aperta, ...contenuto) => h('details.guida-sezione', { open: aperta }, h('summary', {}, titolo), h('div.guida-corpo', {}, ...contenuto));

export function vista(main) {
  const repo = sincro.repository() || 'lcponci/Spiccioli-dati';
  const issues = `https://api.github.com/repos/${repo}/issues`;
  const app = new URL('./', location.href).href.replace(/[?#].*$/, '');
  main.append(
    titoloPagina('Guida'),
    h('p', {}, 'Qui trovi come preparare tutto (si fa una volta sola) e come ragiona l\'app sui soldi.'),

    sezione('1. Dove stanno i tuoi dati', false,
      h('p', {}, 'I movimenti sono salvati in file di tabella (CSV) dentro un tuo repository GitHub ', h('strong', {}, 'privato'), ': lo vedi solo tu. Ogni modifica è salvata con la sua data, quindi c\'è sempre lo storico e niente si perde.'),
      h('p', {}, 'L\'app tiene anche una copia sul dispositivo: funziona senza rete e salva su GitHub appena può. Il pallino in alto ti dice se è tutto salvato.'),
      h('p', {}, 'Per entrare serve un «token»: una specie di chiave che apre solo il repository dei dati. Resta solo sui tuoi dispositivi.')),

    sezione('2. Creare il repository dei dati e il token', !sincro.configurata(),
      h('ol', {},
        h('li', {}, 'Su github.com (dal PC è più comodo) premi «+» in alto → «New repository».'),
        h('li', {}, 'Nome: ', h('code', {}, 'Spiccioli-dati'), '. Scegli ', h('strong', {}, 'Private'), '. Premi «Create repository».'),
        h('li', {}, 'Ora il token: apri ', h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'github.com/settings/personal-access-tokens/new'), ' (Settings → Developer settings → Fine-grained tokens → Generate new token).'),
        h('li', {}, 'Token name: «Spiccioli». Expiration: la durata più lunga che ti propone (quando scade, l\'app te lo dice e ne fai uno nuovo).'),
        h('li', {}, 'Repository access: «Only select repositories» → scegli solo ', h('strong', {}, 'Spiccioli-dati'), '.'),
        h('li', {}, 'Permissions → Repository permissions: ', h('strong', {}, 'Contents'), ' → «Read and write» e ', h('strong', {}, 'Issues'), ' → «Read and write». Il resto lascialo com\'è.'),
        h('li', {}, 'Premi «Generate token» e copia il codice che inizia con ', h('code', {}, 'github_pat_'), '. GitHub lo mostra una volta sola.'),
        h('li', {}, 'Nell\'app: Impostazioni → scrivi ', h('code', {}, repo), ', incolla il token, premi «Collega».')),
      h('p.tenue', {}, 'Il token apre solo i dati di Spiccioli, non il resto del tuo GitHub. Non condividerlo con nessuno.')),

    sezione('3. Le due icone sulla Home dell\'iPhone', false,
      h('ol', {},
        h('li', {}, 'Apri Safari su ', codice(app), '.'),
        h('li', {}, 'Tocca il tasto Condividi (il quadrato con la freccia) → «Aggiungi alla schermata Home» → nome «Spiccioli».'),
        h('li', {}, 'Poi apri ', codice(app + 'nuova.html'), ' e aggiungi anche questa alla Home, con il nome «Nuova spesa»: si apre direttamente sui tasti.'),
        h('li', {}, 'Sull\'iPhone ogni icona ha la sua memoria, quindi il token va messo in tutte e due. Il modo più veloce: nella prima vai in Impostazioni → «Copia il collegamento per l\'altra icona», apri la seconda e incollalo nel campo del token.'))),

    sezione('4. Siri: «Ehi Siri, segna spesa»', false,
      h('p', {}, 'Con un Comando Rapido detti la spesa senza aprire niente. La frase arriva nel repository e l\'app la trasforma in movimento la prossima volta che la apri (le frasi dubbie le trovi segnate «da controllare»).'),
      h('ol', {},
        h('li', {}, 'Apri l\'app Comandi → «+» in alto a destra.'),
        h('li', {}, 'Aggiungi l\'azione ', h('strong', {}, '«Chiedi input»'), ': tipo «Testo», domanda «Cosa hai speso?».'),
        h('li', {}, 'Aggiungi l\'azione ', h('strong', {}, '«Ottieni contenuti dell\'URL»'), ' e come indirizzo metti: ', codice(issues)),
        h('li', {}, 'Tocca «Mostra altro»: Metodo ', h('strong', {}, 'POST'), '.'),
        h('li', {}, 'Intestazioni → «Aggiungi nuova intestazione»: chiave ', h('code', {}, 'Authorization'), ', valore ', h('code', {}, 'Bearer '), ' seguito dal tuo token (Bearer, spazio, token). Aggiungi anche: chiave ', h('code', {}, 'Accept'), ', valore ', codice('application/vnd.github+json')),
        h('li', {}, 'Corpo richiesta: «JSON» → «Aggiungi nuovo campo» → Testo: chiave ', h('code', {}, 'title'), ', valore: la variabile «Input fornito» (tienila premuta e scegli dalle variabili).'),
        h('li', {}, 'Facoltativo: aggiungi «Mostra notifica» con il testo «Segnato ✓».'),
        h('li', {}, 'Dai al comando il nome ', h('strong', {}, '«Segna spesa»'), '. Prova: «Ehi Siri, segna spesa» → «4 euro e 50 alla Coop, pane».')),
      h('p.tenue', {}, 'Il token resta scritto dentro il comando sul tuo iPhone: non condividere questo comando con altri.')),

    sezione('5. Scontrino dall\'iPhone', false,
      h('p', {}, 'Un secondo Comando Rapido fotografa lo scontrino, ne legge il testo (lo fa l\'iPhone) e lo manda all\'app, che ti propone la spesa da confermare in Aggiungi → Scontrino.'),
      h('ol', {},
        h('li', {}, 'Nuovo comando: azione ', h('strong', {}, '«Scatta foto»'), ' (oppure «Seleziona foto» per prenderla dalla galleria).'),
        h('li', {}, 'Azione ', h('strong', {}, '«Estrai testo da immagine»'), '.'),
        h('li', {}, 'Azione «Ottieni contenuti dell\'URL», uguale a quella di Siri (stesso indirizzo, POST, stesse intestazioni), ma nel corpo JSON metti due campi: ', h('code', {}, 'title'), ' = ', h('code', {}, 'Scontrino'), ' e ', h('code', {}, 'body'), ' = la variabile «Testo» estratto.'),
        h('li', {}, 'Nome: «Scontrino». Puoi anche aggiungerlo alla Home.')),
      h('p.tenue', {}, 'Dentro l\'app puoi anche fotografare lo scontrino direttamente (Aggiungi → Scontrino), ma la lettura dell\'iPhone è più precisa.')),

    sezione('6. Frasi che l\'app capisce', false,
      h('ul', {},
        h('li', {}, h('code', {}, '4,50 coop pane'), ' → 4,50 € da Coop, Alimentari, oggi, contanti'),
        h('li', {}, h('code', {}, '12 euro pizza con Luca ieri carta'), ' → ieri, con la carta'),
        h('li', {}, h('code', {}, '20 benzina pagato da babbo'), ' → conta solo in «quanto costo»'),
        h('li', {}, h('code', {}, 'mamma mi ha prestato 50 euro'), ' → debito con Mamma'),
        h('li', {}, h('code', {}, 'ridati 30 a Luca'), ' → sdebito'),
        h('li', {}, h('code', {}, 'prelievo 100'), ' → dal conto ai contanti, non è una spesa'),
        h('li', {}, h('code', {}, 'entrata 300 ripetizioni'), ' → entrata')),
      h('p.tenue', {}, 'Data (oggi, ieri, lunedì, il 12, 3/12), metodo (carta, contanti, bonifico) e persona si possono mettere in qualunque punto. Le parole che correggi l\'app le impara.')),

    sezione('7. Importare l\'estratto conto di Intesa', false,
      h('p', {}, 'Una volta al mese (o quando vuoi): scarica dal sito di Intesa la lista dei movimenti in Excel e caricala in Importa. Gli estratti possono sovrapporsi: i movimenti già importati non vengono mai doppiati, e quelli che avevi già segnato a mano vengono solo collegati.'),
      h('p', {}, 'L\'app riconosce l\'esercente anche dai testi strani della banca (es. «POS COOP FIRENZE 1234» → Coop), i prelievi, le commissioni e i pagamenti che si ripetono. Ti chiede solo quelli che non sa classificare, e si ricorda le tue risposte.')),

    sezione('8. Quanto pago e quanto costo', true,
      h('p', {}, h('strong', {}, 'Quanto pago'), ': solo le spese fatte con i tuoi soldi, comprese quelle pagate da qualcuno a cui poi devi ridare i soldi (debito).'),
      h('p', {}, h('strong', {}, 'Quanto costo'), ': tutto quello che consumi, anche le cose pagate da altri e i regali ricevuti.'),
      h('table.tabella', {},
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Situazione'), h('th', { scope: 'col' }, 'Cosa vuol dire'), h('th', { scope: 'col' }, 'Pago'), h('th', { scope: 'col' }, 'Costo'))),
        h('tbody', {}, [
          ['Debito (una cosa)', 'Qualcuno ha pagato una cosa tua, glieli devi', '✓', '✓'],
          ['Debito (soldi)', 'Ti hanno prestato dei soldi', '—', '—'],
          ['Sdebito', 'Ridai i soldi che dovevi', '—', '—'],
          ['Prestato', 'Presti soldi (o paghi la parte di un amico)', '—', '—'],
          ['Restituito', 'Ti ridanno i soldi prestati', '—', '—'],
          ['Pagato da altri', 'Qualcuno paga una cosa tua, senza ridargli niente', '—', '✓'],
          ['Regalo ricevuto (oggetto)', 'Un regalo', '—', '✓'],
          ['Regalo ricevuto (soldi)', 'Soldi regalati', 'entrata', 'entrata'],
        ].map(r => h('tr', {}, r.map(c => h('td', {}, c)))))),
      h('p.tenue', {}, 'Debiti, sdebiti, prestiti e restituzioni non sono né spese né entrate (anche se passano dal conto): cambiano solo il saldo con la persona, che vedi nella pagina Persone.')),

    sezione('9. Le altre regole', false,
      h('ul', {},
        h('li', {}, 'Un prelievo al bancomat è un trasferimento dal conto ai contanti: non è una spesa (lo diventa quando spendi i contanti).'),
        h('li', {}, 'Un rimborso si collega alla spesa che rimborsa: la abbassa nella sua categoria e nel suo mese. Non è un\'entrata.'),
        h('li', {}, 'Commissioni e canone del conto sono spese in «Banca e commissioni».'),
        h('li', {}, 'Una spesa si può dividere in righe (per categoria o per prodotto): i totali per categoria usano le righe. Una riga può essere la parte di un amico («Prestato»).'),
        h('li', {}, 'Abbonamenti: il totale annuale diviso 12 dà il costo al mese di tutto quello che si ripete.'),
        h('li', {}, 'Spese più grandi dell\'anno: sono semplicemente le più alte, in classifica; nel grafico mensile le prime tre hanno un segno.'))),

    sezione('10. Se qualcosa va storto', false,
      h('ul', {},
        h('li', {}, h('strong', {}, 'Il token è scaduto'), ': creane uno nuovo (punto 2) e mettilo in Impostazioni → «Rinnova il token». Ricordati di cambiarlo anche nei Comandi Rapidi.'),
        h('li', {}, h('strong', {}, 'Ho perso il telefono'), ': su github.com → Settings → Developer settings → Fine-grained tokens, elimina il token. I dati restano su GitHub; poi ne crei uno nuovo.'),
        h('li', {}, h('strong', {}, 'Ho sbagliato un\'importazione'), ': subito dopo c\'è «Annulla». Più tardi, su GitHub c\'è lo storico di ogni salvataggio.'),
        h('li', {}, h('strong', {}, 'Voglio vedere i dati senza app'), ': apri il repository su github.com, cartella «movimenti»: un file per anno, si legge come una tabella. Oppure Impostazioni → «Tutto in Excel».'))));
}
