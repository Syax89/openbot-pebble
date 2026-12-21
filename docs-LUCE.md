# Luce dell'orologio mentre si aspetta la risposta

## Perché si spegneva

Il Pebble spegne la retroilluminazione pochi secondi dopo l'ultimo tocco o tasto, con il tempo impostato dall'utente nelle impostazioni del sistema. Mentre l'app aspetta che l'agente risponda, sull'orologio non arriva nessun tocco e la schermata resta ferma sulla stessa posa: la luce si spegneva quindi dopo pochi secondi, proprio durante l'attesa più lunga.

## Cosa fa l'app ora

- **In attesa (`STATE_BUSY`)**: quando la risposta non è ancora pronta, l'app chiede `light_enable(true)` e tiene la luce accesa. Non è una luce fissa a vuoto: c'è un timer (`s_light_timer`) che dopo il tempo scelto la spegne da solo (`light_enable(false)`), restituendo il controllo all'orologio. Se durante l'attesa la batteria è sotto il 20% e non è in carica, la luce non viene forzata.
- **Alla risposta (`STATE_REPLY` / `STATE_ASKING`)**: il timer dell'attesa viene annullato e si usa `light_enable_interaction()` (accende la luce neutra per il tempo di interazione impostato dall'utente). Nessuna tinta legata al Bot.
- **Fine di ogni altra attesa**: la luce forzata viene rilasciata e riparte il tempo di interazione normale, altrimenti lo schermo si spegnerebbe di colpo anche subito dopo un tasto. Cambiare Bot non è un'attesa: rinnova solo il tempo di interazione.
- **Uscita e perdita del fuoco** (una notifica o la dettatura di sistema prende lo schermo): la luce viene rilasciata subito. Riprendendo il fuoco durante un'attesa, l'app riapplica l'attesa solo se lo stato è ancora in attesa.
- **Nessun timer orfano**: `stop_timers()` e `light_release()` cancellano il timer della luce e spengono la luce forzata.

## Impostazioni

Pagina Impostazioni dell'app Pebble (le stesse scelte sono anche della pagina di configurazione classica):

| Impostazione | Valori | Predefinito |
|---|---|---|
| Luce in attesa | Automatica (0, lascia fare all'orologio), 20 s, 60 s, 180 s | 60 s |

- La scelta è salvata sul telefono (`openbot.settings` in `localStorage`) e sull'orologio (`persist_write_int(PERSIST_SETTINGS)`), inviata con il messaggio `LIGHT`. Il vecchio bit di tinta eventualmente salvato viene ignorato.
- Il timeout resta quello scelto; se una notifica toglie il fuoco durante l'attesa, al ritorno il timer riparte per il tempo pieno (comportamento noto, da valutare al polso).
- Per disattivare la luce forzata: scegliere **Automatica** (valore 0).
- Il tempo vale al massimo per l'attesa in corso; scaduto, la luce torna all'orologio anche se l'agente sta ancora lavorando. Per attese molto lunghe si può scegliere 3 minuti.

## Dove sta nel codice

- `app/src/c/main.c`: `light_hold`, `light_done`, `light_release`, `settings_apply`, `focus_changed`, `set_state`, `inbox_received` (messaggio `LIGHT`), `window_unload`.
- `js/src/index.js`: `LIGHT_CHOICES`, `loadSettings`, `sendSettings`, `configAction` (`action: "settings"`).
- `js/src/config-page.js`: menu a tendina Luce (senza opzione colore).

## Verifica (v3 Sistema, 18/12/2026; tinta per Bot rimossa il 18/12 su richiesta di Simone)

- `./test/run.sh`: 21/21 test di protocollo verdi + 80/80 test host dei comandi (`test/ui-test.c`).
  La luce non è coperta dai test automatici; è nella tabella dell'audit `docs-API.md`.
- Build per l'emulatore emery: compila senza errori (footprint RAM 24 KB / 128 KB).
- In emulatore si sono provati avvio, login, Home, dettatura nativa, attesa, risposta lunga a pagine,
  lista Bot e schermata di errore; l'emulatore non mostra la luce reale né il suo colore. Da provare
  sull'orologio vero: luce accesa durante l'attesa, spegnimento al timeout scelto, luce neutra
  alla risposta e nessuna luce fissa a vuoto dopo l'uscita.
