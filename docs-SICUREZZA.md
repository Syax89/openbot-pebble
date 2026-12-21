# Sicurezza e limiti: app OpenBot per Pebble Time 2

Stato: **da verificare** (finché il Revisore non conferma).

## Cosa parla con cosa
```
Orologio --Bluetooth--> app Pebble (iPhone) [PKJS] --HTTPS--> api.openbot.run   (login, ticket)
                                              \--HTTPS--> signal.openbot.run (richiesta cifrata) --> tuo server OpenBot
```
Stesso protocollo del client ufficiale per Apple Watch / Wear OS (`docs/architecture/watch-relay.md`
in github.com/openbot-hub/openbot). Qui è riscritto in JavaScript (non copiato).

## Accesso
- Email + codice (`/v1/auth/email/start`, `/v1/mobile-auth/email/verify`), con un identificativo di
  dispositivo proprio ("Pebble Time 2"): non tocca la sessione dell'app OpenBot sull'iPhone.
- Il token dell'account serve **una volta** per creare la "sessione orologio" e poi viene buttato
  (non salvato). Se qualcosa va storto dopo l'accesso, la sessione appena aperta viene chiusa.
- Sul telefono restano: token della sessione orologio (30 giorni), chiave di firma ECDSA P-256 e un
  seme casuale. Stanno nello spazio privato dell'app Pebble (localStorage), non cifrati: come ogni
  app Pebble. Chi ha il telefono sbloccato con accesso ai file dell'app potrebbe mandare messaggi
  ai tuoi agenti. **Rimedio:** in OpenBot, dispositivi collegati, togli «Pebble Time 2».
- Dopo 30 giorni la sessione scade: si rientra con email + codice.

## Cifratura
- Richieste: ECDH P-256 con la chiave pubblica del server + HKDF-SHA256 + AES-256-GCM; firme ECDSA
  P-256 (nonce deterministico, RFC 6979). Risposte: AES-256-GCM con chiave nuova a ogni richiesta.
- Il testo detto passa cifrato da capo a capo fino al tuo server. Signal vede solo i metadati.
- La chiave pubblica del server si scrive nelle impostazioni (dalla 5.3.0) e resta sul telefono. Si controlla che sia un punto valido della curva. Se viene incollato tutto il file, la pagina estrae solo la chiave pubblica.
- Numeri casuali: JavaScriptCore (iOS) non ha un generatore sicuro. Il seme (48 byte) arriva dalla
  pagina delle impostazioni (WKWebView, generatore del sistema) e viene rimescolato con HMAC-SHA256
  a ogni uso; il nuovo stato è salvato prima di usare i byte.
- Librerie: elliptic 6.6.1 (ECDSA/ECDH), @stablelib (AES, GCM, SHA-256, HMAC, HKDF).

## Limiti
- Non è un'app prevista da OpenBot: un loro aggiornamento del protocollo può farla smettere di funzionare.
- Il server deve tenere aperto il "canale orologio" (vedi `enable-watch-relay.sh`): oggi su questo
  server è spento e si accende con un riavvio di OpenBot, da fare solo col sì dell'utente.
- Approvazioni e domande che richiedono segreti restano sul telefono: dall'orologio si legge solo.
- L'app funziona solo mentre è aperta sull'orologio (il codice sul telefono gira in quel momento).

## Aggiornamento 17/12 (dopo la revisione)
- "Esci" cancella le credenziali locali; il server non permette di revocare con il solo token dell'orologio. L'accesso resta valido fino a un nuovo accesso da questa app (stesso id dispositivo: sostituisce e chiude il precedente, anche la sessione orologio figlia) oppure fino a quando si toglie «Pebble Time 2» dai dispositivi collegati in OpenBot.
- Se l'agente scelto sparisce, l'app si ferma e lo dice: non passa ad altri agenti in silenzio.
- La scelta agente dall'orologio avviene per id, non per posizione. Lista limitata a 20 agenti (l'agente in uso c'è sempre).
- La pagina impostazioni accetta come ritorno solo indirizzi pebblejs://.
- Dettatura ignorata mentre l'agente sta già lavorando (evita un secondo messaggio).

## v2 (17/12): grafica Bot
- Sprite bloub da design-v2 (tools/make-sprites.py). L'aspetto di ogni Bot e' scelto dal telefono: Angelina quadrato lilla, gli altri da un hash dell'id (stabile).
- (La v2 diceva che Pebble Time 2 non ha touch: era sbagliato, emery ha il touchscreen; corretto in v3.)

## v3 (18/12): stile Sistema, touch, luce, sprite puliti
- Grafica di sistema da design-v3/sistema: fondo bianco, StatusBarLayer per l'ora, ActionBarLayer con tre icone, MenuLayer nativo per la lista Bot, font Gothic di sistema, testo risposta Gothic 24 normale su 6 righe. Sprite rigenerati da design-v3/sistema senza pixel isolati sul bordo; restano 4 Bot (Angelina lilla, gli altri da hash dell'id).
- Comandi: UP/DOWN cambiano Bot in Home e girano le pagine in Risposta; la lista Bot si apre con il tap su «☰ Bot» o tenendo premuto SELECT (700 ms) in Home; SELECT parla; il reinvio con SELECT lungo in Risposta è stato rimosso nella v4; BACK dalla Risposta torna al Bot. Touch: tap, swipe verticale, swipe destra e pressione lunga (700 ms, annullata oltre 12 px) con gli stessi equivalenti dei tasti; soglie in docs-COMANDI.md. Il microfono in Risposta è 44×44 px da x=156, y=92 e agisce solo su tap riconosciuto al rilascio, annullato da pan/swipe. Finita la dettatura il messaggio parte da solo: la schermata «Invio in corso» non ha pulsanti né icona di invio. Errori/login lunghi hanno contatore e frecce su/giù nella barra.
- Robustezza gesti: il rilascio del dito dopo un long press che apre la lista viene chiuso anche sulla finestra menu; tornando alla finestra principale il blocco tap viene azzerato (`window_appear`), così un long press non lascia i tap muti. Gli sprite ingranditi leggono la palette Pebble dal bit più significativo (niente pixel scambiati).
- Luce: resta accesa durante l'attesa con timeout scelto (Automatica/20/60/180 s, predefinito 60 s), si spegne all'uscita e alla risposta usa `light_enable_interaction` in luce neutra (nessuna tinta per Bot). Sotto il 20% di batteria non forza la luce. Dettagli e come disattivarla in docs-LUCE.md.
- Rimandati: lettura vocale e Timeline (non verificate sulle guide/API in modo semplice); touch con coordinate reali, vibrazioni e luce reale vanno provati al polso.
- Nessuna modifica a server, rete, account o permessi Internet: restano solo api.openbot.run e signal.openbot.run.

## v4 (18/12): Rubrica vocale, mascotte pastello, luce neutra
- Interfaccia sobria di Rubrica vocale: fondo bianco, nero, blu #0055AA, StatusBar/ActionBar/MenuLayer nativi, testo Gothic 24 normale su 6 righe. La mascotte pastello opaca (lilla, crema, menta, celesta, contorno grigio scuro, occhi neri) resta ferma in Home (44 px), Invio/Attesa (32 px) e testata/lista (24 px, con filo bianco sulla selezione nera); niente sorriso, scintille, pose o cambio Bot animato.
- Invio e Attesa: schermate piene senza barra laterale, con stato «Invio in corso» o «In attesa» e tre trattini 8×3 (uno blu ogni 300 ms). Errori e login usano triangolo di avviso e lucchetto neri 24×24, con contatore e frecce solo se il testo è a pagine. Il passaggio alla risposta è diretto, con entrata testo di 80 ms.
- Comandi: Home con mascotte (27,64,112,99) o Parla (0,168,156,44); risposta con mascotte (0,21,44,44) o microfono (156,92,44,44) solo su tap riconosciuto e annullato da pan/swipe; errori/login con etichetta in basso (0,174,156,44) o SELECT (il simbolo non è un tasto). Tutte le soglie in docs-COMANDI.md.
- Luce: resta accesa solo in attesa con timeout scelto (Automatica/20/60/180 s, predefinito 60 s), luce neutra di interazione alla risposta, nessuna tinta per Bot; sotto il 20% di batteria non forza la luce.
- Risorse: 23 bitmap (18 mascotte + 5 icone di sistema, inclusa la freccia indietro bianca per «Torna al Bot»), 80 test host dei comandi. Nessuna modifica a server, rete, account o permessi Internet.
- Dopo l'analisi UX Funzionale: il reinvio da SELECT lungo in Risposta è stato rimosso (nessun doppione), le azioni di errore dipendono dal contesto (Scegli Bot / Torna al Bot / Ricontrolla / Riprova), la dettatura è bloccata mentre il Bot aspetta te, il flick verticale richiede almeno 12 px, la lista è raggiungibile con almeno un Bot e i watchdog sono allineati ai tempi del telefono. L'ultima risposta mostrata per Bot è ricordata solo in `localStorage` sul telefono (`openbot.seenReplies`, testo e data di aggiornamento) e cancellata all'uscita; nessun nuovo dato verso server o rete.
- Dopo la verifica UX della v4: l'uscita dalla pagina impostazioni si conferma con un secondo tocco nella pagina (nessun dialogo nativo `window.confirm`); la sessione scaduta durante l'invio porta alla schermata di accesso.
