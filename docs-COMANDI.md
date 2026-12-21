# Comandi e gesti (v4 Rubrica vocale, mascotte pastello)

Riferimento di progetto: `design-v4/rubrica/NOTE.md` (Prototype Builder/Design Critic): interfaccia sobria di Rubrica vocale con mascotte pastello opaca e ferma. Qui c'è quello
che il codice applica davvero. I gesti touch usano i riconoscitori ufficiali (`tap`, `pan` verticale,
`swipe` destra) e `TouchService` grezzo solo per la pressione lunga; il ponte touch di sistema è
attivo per la finestra del menu (MenuLayer nativo) e disattivato solo nella finestra principale.

## Tasti fisici

| Schermata | SELECT (click) | SELECT lungo (700 ms) | SU / GIÙ | BACK |
|---|---|---|---|---|
| Home (Bot) | Parla (detta) | apre la lista Bot | Bot precedente / successivo | esce |
| Invio (Invio in corso) | ignorato (vibrazione breve) | — | — | esce |
| Attesa (In attesa) | ignorato (vibrazione breve) | — | — | esce |
| Risposta | parla (nuova domanda) | — (nessun reinvio: evita doppioni) | pagina precedente / successiva | torna al Bot |
| Errore/login | azione indicata: Riprova / Torna al Bot / Scegli Bot / Ricontrolla | — | pagine solo se il testo è lungo (contatore e frecce nella barra) | torna al Bot (errore) / esce (login) |
| Lista Bot (MenuLayer) | apre il Bot selezionato | — | riga precedente / successiva (nativo) | chiude la lista |

Nessun doppio click fisico: il sistema non assegna un doppio click e non è stato inventato.

## Touch (aree in pixel 200×228)

| Schermata | Tap | Trascina verticale / swipe su-giù | Swipe destra | Pressione lunga (700 ms) |
|---|---|---|---|---|
| Home | «☰ Bot» (0,20,68,44, con almeno 1 Bot) apre la lista; mascotte (27,64,112,99) o Parla (0,168,156,44) parla; frecce/barra: su = Bot prec., centro = parla, giù = Bot succ. | swipe su = Bot succ., giù = Bot prec. | esce | apre la lista |
| Invio/Attesa | — | — | esce | — |
| Risposta | microfono (x=156…199, y=92…135) o mascotte in testata (0,21,44,44) parla (tranne quando il Bot aspetta te: SELECT e tocchi su mascotte/microfono sono disattivati); frecce su/giù nella barra: pagina | swipe su = pagina succ., giù = pagina prec. (soglia 24 px oppure ≥12 px con velocità ≥350 px/s) | torna al Bot | — |
| Errore/login | etichetta/azione in basso (0,174,156,44) o icona riprova nella barra: Riprova / Torna al Bot / Scegli Bot / Ricontrolla; frecce su/giù nella barra se il testo è a pagine (il simbolo di avviso/lucchetto non è un tasto) | pagine solo se il testo è lungo | torna al Bot (errore) / esce (login) | — |
| Lista Bot | gesti nativi del MenuLayer (ponte di sistema attivo) | scorrimento nativo | — | — |

### Soglie dichiarate e anti-doppio comando

- **Tap**: agisce solo su `RecognizerEvent_Completed` (al rilascio di un tap riconosciuto). In
  Risposta il bersaglio del microfono è 44×44 px da x=156, y=92 (`UI_MIC_X/W/Y/H` in
  `ui_logic.h`, copre la barra di scorrimento x=160…162), ma un trascinamento o uno swipe annulla
  il tap: scorrere non avvia mai la dettatura (`tap_block_now` su `pan Started`, blocco 120 ms dopo
  pan/swipe, `test/ui-test.c`).
- **Invio automatico**: finita la dettatura il messaggio parte da solo. Le schermate «Invio in
  corso» e «In attesa» non hanno barra laterale: mostrano nome, mascotte pastello 32×32, lo stato
  a y=130 e tre trattini 8×3 a y=158, uno blu #0055AA avanzando ogni 300 ms. La UI nativa di
  dettatura resta quella di sistema.
- **Pan verticale**: cambio pagina/Bot se |Δy| ≥ 24 px oppure se |Δy| ≥ 12 px con |velocità y|
  ≥ 350 px/s; un gesto cambia una sola pagina/Bot. Il contenuto non segue il dito in tempo reale:
  al rilascio parte l'animazione di 24 px in 180 ms, `AnimationCurveEaseOut` (nativa).
- **Swipe destra**: `swipe_recognizer` con `SwipeDirection_Right`; equivale a BACK.
- **Pressione lunga touch**: timer di 700 ms dal `Touchdown` grezzo; si annulla se il dito si sposta
  oltre 12 px; equivale a SELECT lungo e apre la lista solo dalla Home (in Risposta non c'è alcun
  reinvio). Dopo un long press il tap di rilascio viene soppresso 120 ms. Se il long press apre la lista, il rilascio del dito
  arriva sopra la finestra menu e viene comunque chiuso lì (`raw_touch_handler`); tornando alla
  finestra principale `window_appear` azzera gesto e blocco tap.
- **Barra laterale**: le zone toccabili sono x=156…199, y=16…59 (su), 92…135 (centro/azione),
  168…211 (giù). L'estensione di 10 px rispetto ai 34 px della barra non è garantita da
  ActionBarLayer: da verificare al polso.
- **Menu**: il ponte touch di sistema è attivo (opt-in `app_touch_navigation_enable(true)`), il
  MenuLayer gestisce tap e scorrimento; nella finestra principale il ponte è disattivato e si usano
  i riconoscitori.

### Errori e recupero

- Le azioni della schermata errore seguono il contesto: `Riprova` ripete la dettatura (errori di
  dettatura o invio non partito), `Torna al Bot` riporta alla Home, `Scegli Bot` apre la lista
  quando il Bot scelto non esiste più, `Ricontrolla` rilancia `HELLO` (errore di rete o in attesa).
  Dopo un invio incerto il messaggio dice «Forse non inviato» e «Controlla su OpenBot prima di
  riprovare», senza reinviare da solo, e l'azione è `Torna al Bot`. Se la sessione scade durante
  l'invio si passa alla schermata di accesso con `Ricontrolla`.
- L'ultima risposta mostrata per ogni Bot è ricordata sul telefono (`openbot.seenReplies`, con
  testo e data di aggiornamento): se ne arriva una nuova mentre l'app è chiusa, alla riapertura
  viene mostrata. Alla primissima apertura dopo l'accesso lo storico del Bot non viene mostrato
  come nuovo. BACK dalla Risposta torna alla Home; da Invio/Attesa BACK esce ma la richiesta già
  partita prosegue e la risposta si recupera riaprendo l'app. Riaprire nella stessa sessione una
  risposta già vista dopo BACK non è ancora previsto.
- Se il Bot sta aspettando te (domanda o approvazione), dettatura e microfono sono disattivati
  finché non torni alla Home.

### Animazioni

| Cosa | API | Durata / curva |
|---|---|---|
| Entrata testo risposta (24 px) | `PropertyAnimation` su frame del TextLayer | 80 ms, `AnimationCurveEaseOut` |
| Cambio pagina (24 px) | `Animation` su offset ScrollLayer | 180 ms, `AnimationCurveEaseOut` |
| Trattini di Invio/Attesa | `AppTimer`: uno dei tre trattini diventa blu e avanza | 300 ms per passo, ciclo 900 ms; fermo uscendo |
| Passaggio alla risposta | diretto: nessun sorriso, scintille o posa animata | — |
| Mascotte | statica, pastello opaca (quadrato lilla, rombo crema, nuvola menta, capsula celeste), 44/32/24 px | ferma |
| Fermare tutto | `stop_timers()` su `window_unload`/uscita: timer, animazioni, luce | — |

Nessun ridisegno continuo a schermo intero: solo il layer della schermata ridisegna i tre trattini
ogni 300 ms durante Invio/Attesa; le animazioni durano 80/180 ms e poi si fermano.
