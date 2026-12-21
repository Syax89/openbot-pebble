# Rubrica vocale · Pebble Time 2

Mockup con nomi, orari e itinerario di esempio. In alto nel confronto appare la tavola v3 originale, sotto la v4. La v4 passa da In attesa direttamente al testo. La dettatura resta affidata al sistema. La vista 02 rappresenta l’invio successivo alla dettatura.

## Misure

Coordinate x,y con origine in alto a sinistra. Le dimensioni indicano larghezza × altezza. I centri del testo si riferiscono ai pixel visibili. Schermo 200×228. Fondo #FFFFFF, testo e barra #000000, azioni, contatori e avanzamento #0055AA. #AAAAAA solo sulla traccia. Ora centrata in 166×20 con barra o 200×20 senza. Barra da x=166, larga 34. Icone della v3 inalterate con centri (183,38), (183,114), (183,190). Frecce 15×9, microfono 15×18, riprova 17×17.

- **Mascotte.** Quattro sagome della v3 Sistema ridisegnate alle dimensioni finali. Le superfici sono opache, con luce e ombra uguali al corpo. La mascotte resta ferma.
- **01.** Mascotte (61,76) 44×44, centro (83,98). Nome Gothic 24 Bold a y=141, Parla Gothic 18 Bold a y=190. Tocco Bot (27,64) 112×99, Parla (0,168) 156×44, menu (0,20) 68×44. UP/DOWN cambiano Bot, SELECT parla, SELECT lungo apre la lista.
- **02 e 03.** Nessuna barra laterale. Nome 18 Bold a y=37, mascotte (84,67) 32×32. Stato 24 Bold a y=130. Tre trattini 8×3 da x=84,96,108 e y=158. Uno blu ogni 300 ms, altri neri. Ciclo di 900 ms, fermare il timer all’uscita. Nessun movimento della mascotte. BACK lascia la vista senza annullare una richiesta già inviata.
- **04 e 04b.** Mascotte (8,31) 24×24, nome da x=40, pagina centrata a x=136. Testo Gothic 24 normale a x=8, larghezza 146, sei righe da 24 a partire da y=66. Sei pixel liberi prima della traccia (160,66) 3×144. Indicatore 3×72. Solo DOWN sulla prima, solo UP sulla seconda. Swipe su/giù avanza/torna. SELECT o tap sulla mascotte (0,21) 44×44 o microfono (156,92) 44×44 avvia la dettatura. Accettare solo tap completato, mai dopo uno scorrimento sul cursore.
- **05.** Titolo Bot e contatore a y=32. Tre righe da 61 a y=45,106,167. Icona da x=10 larga 24, 11 px liberi, titolo da x=45, senza spazi aggiunti. Selezione nera con mascotte con filetto esterno bianco da 1 px. MenuLayer gestisce scorrimento e selezione. Toccare la riga equivale a selezionarla con UP/DOWN e aprirla con SELECT.
- **06 e 07.** Avviso e lucchetto (71,51) 24×24, tratto nero 2. Messaggio centrato, azione 18 Bold a y=196. Tocco (0,174) 156×44 o SELECT. BACK torna indietro.

## Verifiche

H e F indicano pebble.h e pebble_fonts.h in `../../.tools/home/.local/share/pebble-sdk/SDKs/4.44/sdk-core/pebble/emery/include/`. Sì indica verifica nella risorsa locale o nel PNG. La resa sul firmware reale resta da provare.

| Elemento | API/risorsa di sistema | Verificato | Fonte |
|---|---|---|---|
| Font | fonts_get_system_font, FONT_KEY_GOTHIC_18_BOLD, FONT_KEY_GOTHIC_24_BOLD, FONT_KEY_GOTHIC_24 | Sì | H 5078, F, glifi bitmap Emery |
| Ora | StatusBarLayer, STATUS_BAR_LAYER_HEIGHT 20 | Sì per altezza, ora simulata | H 8408–8432 |
| Barra | ActionBarLayer, ACTION_BAR_WIDTH 34, action_bar_layer_set_icon | Sì | H 8202–8246, 8320 e icone v3 |
| Menu | MenuLayer, menu_cell_basic_draw, menu_layer_get_selected_index | Sì | H 7590–7604, 7994 |
| Selezione e contatore | menu_layer_set_highlight_colors, indice + 1 sul totale | Sì per API, contatore disegnato dall’app | H 8027–8033 |
| Riga 61 e margine 10 | Tema Large dell’SDK Emery | Sì per il profilo esaminato | Misura documentata in ../../design-v3/sistema/NOTE.md |
| Inizio del titolo x=45 | Icona 24 e menu_cell_basic_draw | Sì nel PNG, da verificare sul firmware | verifica.py. Misurare il margine nativo, senza aggiungere spazi al testo |
| Tocco | app_touch_navigation_enable, tap_recognizer_create, swipe_recognizer_create | Sì per API, da verificare aree da 44 e priorità swipe | H 1045, 5821–5847 |
| Trattini | app_timer_register | Sì per API, 300 ms scelti per il mockup | H AppTimer |

Per rigenerare dalla cartella rubrica eseguire `../../.tools/venv/bin/python -B genera.py` e poi `../../.tools/venv/bin/python -B verifica.py`. Dipendenze locali in sola lettura, SDK 4.44, Pillow e cartella design-v3/sistema. La tavola è a pixel duplicati. Nessun codice dell’app modificato.

## File per l’app

Da `../pastello/` copiare solo i 16 PNG bot e i due simboli warn.png e lock.png. PNG indicizzati, alfa 0 o 255. La tavola pastello.png mostra in ordine i Bot 0–3 a 44, 32, 24 su bianco e nero, ingranditi 3×. La selezione bianca esterna si applica solo nei file -24-sel. Occhi #000000, bordo #555555 da 2 px nei formati 44 e 32, da 1 px nel 24. A 24 ogni occhio misura 3×4 con 4 colonne libere tra gli occhi. La tavola non va inclusa nell’app.

| Bot | Corpo | Visibile 44 | Visibile 32 | Visibile 24 | Visibile 24 selezionato |
|---|---|---|---|---|---|
| 0 Assistente, quadrato | #AAAAFF | 44×44 | 32×32 | 20×20 | 22×22 |
| 1 Knowledge, rombo | #FFFFAA | 44×44 | 32×32 | 20×20 | 22×22 |
| 2 Ricerca web, nuvola | #AAFFAA | 44×36 | 32×27 | 20×16 | 22×18 |
| 3 Notturno, capsula | #AAFFFF | 44×32 | 32×24 | 20×14 | 22×16 |

Le dimensioni visibili escludono il margine trasparente. Tutti i file dei Bot sono quadrati. Nella lista di esempio Knowledge sostituisce Riepilogo per mostrare il rombo crema. Notturno è nella tavola dei Bot. Nessuna prova del caricamento sul dispositivo.


## Note di implementazione nell'app (18/12/2026)

L'app `app/src/c/main.c` + `app/src/c/ui_logic.h` applica Rubrica vocale con la mascotte pastello
fornita da `design-v4/pastello/` (18 PNG: per ogni Bot 44, 32, 24 e 24 con filo bianco, più
`warn.png` e `lock.png`), senza ridisegno runtime: le bitmap sono disegnate a dimensione esatta.
- Home: mascotte 44×44 a (61,76), nome a y=141, «Parla» a y=190; tocco mascotte (27,64,112,99),
  Parla (0,168,156,44), menu (0,20,68,44). SU/GIÙ cambiano Bot, SELECT parla, SELECT lungo apre la lista.
- Invio/Attesa: nessuna barra laterale; nome a y=37, mascotte 32×32 a (84,67), stato «Invio in
  corso»/«In attesa» a y=130, tre trattini 8×3 a (84/96/108,158), uno blu #0055AA ogni 300 ms
  (timer fermato uscendo). NIENTE posa, sorriso, scintille, onde o cambio Bot animato.
- Risposta: mascotte 24×24 a (8,31), nome da x=40, contatore blu centrato a x=136, testo Gothic 24
  normale 6 righe da 24 px da y=66, barra a x=160; passaggio diretto dall'attesa con entrata testo
  80 ms. Tocco mascotte (0,21,44,44) o microfono (156,92,44,44) solo su tap riconosciuto e
  annullato da pan/swipe.
- Lista Bot: MenuLayer nativo, icona 24×24 a x=10, titolo da x=45 senza spazi iniziali, icona con
  filo bianco sulla riga selezionata, tre righe da 61 px.
- Errori/Login: triangolo e lucchetto 24×24 a (71,51), messaggio, azione a y=196; contatore e
  frecce nella barra solo per testi a pagine; il simbolo non è un tasto (agiscono etichetta in
  basso 0,174,156,44 e SELECT).
- Luce neutra (nessuna tinta per Bot); rimossi gli sprite animati di design-v3. Test host C:
  80/80 (`test/ui-test.c`) + 21/21 protocollo JS. La resa fisica di mascotte 24 px, tempi a 300 ms,
  touch e componenti nativi resta da provare al polso.

### Ritocchi funzionali dopo l'analisi UX (18/12/2026)

- Rimossa la ripetizione da SELECT lungo/pressione lunga in Risposta: la pressione lunga touch apre la lista solo dalla Home, cosi un gesto non reinvia richieste.
- Azioni errore contestuali: `Riprova` (nuova dettatura), `Torna al Bot` (riporta alla Home), `Scegli Bot` (apre la lista se il Bot scelto non c'è più), `Ricontrolla` (rilancia HELLO). Dopo un invio incerto il testo mostra subito «Forse non inviato» e «Controlla su OpenBot prima di riprovare» e l'azione è «Torna al Bot».
- Il telefono ricorda l'ultima risposta mostrata per Bot (`openbot.seenReplies`, testo e data di aggiornamento): una risposta nuova arrivata ad app chiusa compare alla riapertura; all'uscita il dato locale viene cancellato. Alla primissima apertura dopo l'accesso lo storico del Bot viene salvato come già visto e non vibra. Riaprire dopo BACK una risposta già vista nella stessa sessione resta un punto aperto.
- Dopo la verifica UX della v4: se la sessione scade durante l'invio si passa alla schermata di accesso con `Ricontrolla`; «Esci» si conferma con un secondo tocco nella pagina (niente `window.confirm`); il watchdog non accorcia un timeout più lungo già attivo (l'invio mantiene 110 s, l'attesa 90 s); le pagine di errore usano 3 righe da 18 Bold.
- Nota mockup: nelle viste 06/07 il mockup non disegna la barra laterale, mentre l'app la mostra per l'azione di riprova e per le frecce/contatore quando il testo è a pagine; è una scelta funzionale, non un difetto.
- Pagine errore a più pagine: una striscia bianca di 6 px sopra il testo (come quella da 8 px della Risposta) nasconde i discendenti delle lettere che finirebbero nella pagina successiva; verificato in emulatore su «Forse non inviato» a 2 pagine.
- Icona azione errore: `Riprova` e `Ricontrolla` usano la freccia circolare; `Torna al Bot` usa una freccia bianca a sinistra 15×15 px (tratto 2 px, `design-v3/sistema/icone/back.png` → `ICON_BACK`); `Scegli Bot` non ha icona centrale. Totale risorse: 23.
- Lista Bot raggiungibile con almeno un Bot («☰ Bot» in Home); selezionare il Bot già attivo chiude solo la lista.
- Dettatura disattivata quando il Bot sta aspettando te (`STATE_ASKING`): niente microfono nella barra e SELECT/tocchi su mascotte o microfono non avviano dettature.
- Flick verticale: oltre alla soglia 24 px, il flick a 350 px/s richiede almeno 12 px di movimento; watchdog allineati ai tempi del telefono (55 s apertura/HELLO, 110 s invio, 90 s attesa) e controllo Bluetooth immediato all'apertura.
- BACK dalla Risposta torna alla Home; BACK da Errore torna alla Home; da Invio/Attesa esce ma la richiesta prosegue e la risposta si recupera riaprendo l'app.
- Test host C: 80/80 + 21/21 protocollo JS.
