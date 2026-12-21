# OpenBot · Sistema · Emery

La variante chiara usa l’ora separata, menu a contrasto invertito, azioni laterali e testo normale nella risposta. I 32 PNG mantengono nomi e dimensioni della Slick. Il corpo resta fisso con profilo da 2 px, campitura piena, luce in alto a sinistra e ombra in basso. Si muovono occhi e dettagli.
**Cambio proposto rispetto alla prima Sistema** — UP/DOWN cambiano Bot, «☰ Bot» o SELECT lungo aprono la lista. Restano vibrazione singola all’invio, doppia alla risposta e luce ambra facoltativa. Le interazioni sono specifiche per lo sviluppo, non codice già attivo.

## Fonti e limiti

[Sistema](https://developer.repebble.com/guides/design-and-interaction/core-experience/) descrive Music, Golf e il menu app del firmware 3.x. Da Music riprendiamo precedente/azione/successivo, da Golf l’ora e lo spazio centrale, dal menu la selezione con SELECT e il ritorno con BACK. La [guida touch](https://developer.repebble.com/guides/events-and-services/touch/) distingue navigazione automatica e riconoscitori. Nessuna prova del firmware attuale in esecuzione o al polso.

SDK = copia locale 4.44, percorso relativo a questa cartella `../../.tools/home/.local/share/pebble-sdk/SDKs/4.44/sdk-core/pebble/emery/`. H = `include/pebble.h`, F = `include/pebble_fonts.h`, E = `qemu/emery_sdk_debug.elf`. Sì indica una dichiarazione o misura verificata alla fonte. I PNG sono ricostruzioni bitmap, non screenshot del firmware.

| Elemento | API/risorsa di sistema | Verificato sì/no | Fonte |
|---|---|---|---|
| Gothic 14, 18, 24, 28 normali e grassetti | `fonts_get_system_font`, `FONT_KEY_GOTHIC_14`, `FONT_KEY_GOTHIC_18`, `FONT_KEY_GOTHIC_24`, `FONT_KEY_GOTHIC_28` e varianti con suffisso `_BOLD` | Sì | F, H 5078 |
| Misura e puntini | `graphics_text_layout_get_content_size`, `GTextOverflowModeTrailingEllipsis` | Sì | H Graphics Text, 5121 |
| Ora nera su bianco, altezza 20 | `status_bar_layer_create`, `STATUS_BAR_LAYER_HEIGHT`, `layer_set_frame` | Sì | H 8408–8432 |
| Ora esatta, allineamento e font secondo firmware | Lasciare il disegno a StatusBarLayer | No, da verificare | Anteprima centrata Gothic 18 Bold |
| Barra 34, icone max consigliato 28×18 | `ACTION_BAR_WIDTH`, `action_bar_layer_set_icon`, `action_bar_layer_set_click_config_provider` | Sì | H 8194–8210 e 8305–8320 |
| Menu, icona sinistra, titolo 24 Bold centrato senza sottotitolo | `menu_layer_set_callbacks`, `menu_cell_basic_draw`, `menu_layer_set_click_config_onto_window` | Sì | H 7590–7604, 7926–7944 |
| Selezione bianco su nero, separatore predefinito 0, centratura automatica disattivata sul rettangolare | MenuLayer, `get_separator_height`, `menu_layer_set_center_focused` | Sì | H 7862–7872, 8014–8033, 8049–8056 |
| Riga base 61, margine 10 nel profilo Large per app esterna | Tema SDK, nessuna chiamata a simboli interni | Sì, misura statica | E, dettaglio sotto |
| Raggi, distanza icona/testo e posizione esatta delle tre icone sul dispositivo | Layout gestito dai componenti | No, da verificare | Scelte sotto |
| Contatore | `menu_layer_get_selected_index` + 1 e totale dell’app | Sì per indice, contatore grafico scelto | H 7994 |
| Touch menu e barra | `app_touch_navigation_enable(true)`, `touch_service_is_enabled` | Sì | H 1037–1045, guida touch |
| Tap, pan e swipe | `tap_recognizer_create`, `tap_recognizer_get_tap_point`, `pan_recognizer_create`, `swipe_recognizer_create`, `recognizer_set_fail_after` | Sì | H 5821–5902 |
| Esclusione del doppio comando | `window_set_touch_bridge_disabled`, `window_attach_recognizer` | Sì | H 6012–6027 |
| Click e pressione lunga fisica | `window_single_click_subscribe`, `window_long_click_subscribe` | Sì | H Clicks |
| Pressione lunga touch automatica, hitbox nativa 44, swipe universale per BACK | Nessuna equivalenza assunta | No, da verificare | Guida touch, riconoscitori disponibili |
| Posizione, durata, curva, timer | `property_animation_create_layer_frame`, `animation_set_duration`, `animation_set_curve`, `app_timer_register` | Sì | H 6245–6250, 6389, 6701, AppTimer |
| Fluidità, resa della dettatura di sistema, vibrazioni e luce effettive | Prova sul dispositivo | No, da verificare | Nessun test al polso |

**Misura riproducibile.** In E, sezione .text, tema Large all’indice 2. La tabella a 0x15f190 ha passo 100 e stile cella a +60. A 0x15f294 i primi quattro interi little-endian a 16 bit sono 50, 61, 42, 10. I percorsi di menu_cell_basic_cell_height e menu_cell_basic_horizontal_inset leggono rispettivamente +2 per il profilo predefinito di terze parti e +6 per il margine. Il primo campo, 50, è un percorso distinto. Nessuno di questi simboli interni va chiamato. Lasciare nullo get_cell_height e verificare la riga effettiva con le impostazioni del dispositivo. `preferred_content_size()` è pubblico (H 9351–9367). Non confondere l’altezza dell’intestazione base 16 con la barra di stato.

## Quote della proposta

Coordinate in pixel da zero. Tutto ciò che segue oltre alle misure verificate è una scelta grafica. Sfondo #FFFFFF, testo e barra #000000, azioni e contatori #0055AA. #AAAAAA solo traccia decorativa. Niente ombre o arrotondamenti aggiunti. Font dai glifi dell’immagine SDK, senza interpolazione. 18 Bold per azioni, ora simulata, nomi piccoli e contatori, 24 Bold per titoli e stati, 24 normale per la lettura. 14 e 28 disponibili ma inutilizzati. I passi verticali sono quote di impaginazione, non metriche garantite dei font.

- Ora in (0,0,166,20) con barra, altrimenti (0,0,200,20). Nessun titolo sovrapposto. Barra da x=166, centri stimati (183,38), (183,114), (183,190). Usare gli slot nativi. In icone/ frecce 15×9, microfono 15×18, invio 19×17, riprova 17×17, tratto base 2 px con sagome piene.
- 01 comando Bot (0,20,68,44), mascotte visibile sotto y=64, bersaglio (27,64,112,89). 01/02/06/07 azione centrata a y=196, tocco (0,174,156,44). 03 e 08 senza barra. 02 è una proposta se la dettatura consente questa vista, altrimenti prevale la UI nativa.
- 04 nome e contatore sopra il testo. Sei righe (8,66,146,144), passo 24, misurate per avanzamento dei glifi. x=154…159 libero. Cursore x=160…162, traccia 144, pollice blu 48 per tre pagine. Contatore sempre leggibile. Ricalcolare le pagine sul testo reale. Niente freccia verso una pagina inesistente.
- 05 fascia contatore y=20…44, MenuLayer y=45…227. Tre righe intere di 61, miniatura 44 a x=10, testo x=63, raggio aggiunto 0. La quarta voce emerge con DOWN. Le quattro righe da 52 richiederebbero un’altezza personalizzata. Scorrere solo quando serve a mantenere visibile la selezione. Aggiornare indice e totale al cambio. Per nomi lunghi misurare fino a 127 px e accorciare con … senza spezzare caratteri prima di passare il titolo al disegno base se la resa nativa non basta. Nessuna freccia o linea aggiunta.

## Comandi

Attivare il touch di sistema con opt-in all’avvio. Rispettare l’impostazione touch e la sessione attiva. In 05 lasciare MenuLayer nativo. Per finestre con bersagli estesi disattivare solo lì il ponte automatico e collegare i riconoscitori alle stesse azioni dei tasti. Non eseguire entrambi i percorsi. Aree proposte della barra x=156…199, y=16…59, 92…135, 168…211. L’estensione di 10 px non è garantita da ActionBarLayer.

| Vista | UP / SELECT / DOWN | Touch |
|---|---|---|
|01|Bot precedente / Parla / Bot successivo. SELECT lungo 700 ms apre la lista|Frecce / microfono, mascotte o Parla / freccia giù. «☰ Bot» apre la lista|
|02|— / Invia / —|Invia o icona di invio|
|03|Attendere o BACK per uscire dalla vista|Nessuna azione aggiunta|
|04|Pagina precedente / Parla / pagina seguente|Swipe giù / tap microfono o Bot / swipe su. Anche tap sulle frecce|
|05|Riga precedente / apri / riga seguente|Scorrimento verticale e tap sulla riga|
|06 e 07|— / Riprova o Ricontrolla / —|Etichetta o icona centrale|
|08|— / mostra subito la risposta / —|Tap sul Bot, altrimenti automatico|

BACK torna, annulla in ascolto ed esce dalla home. Nessun doppio tap o pressione lunga touch inventata. La pressione lunga fisica in 01 esclude il click breve al rilascio. La lettura vocale opzionale della Slick non è assegnata a un gesto in questa variante. In 04 il microfono si attiva esclusivamente al rilascio di un tap completato. Un trascinamento o swipe, anche partendo dal cursore, annulla il tap. Dare precedenza allo scorrimento. Verificare che un solo gesto cambi una sola pagina e non apra mai la dettatura.

## Movimento

Tempi proposti, non frequenze garantite. Lasciare al sistema scorrimento menu e feedback dei tasti. Per la pagina muovere solo il testo di 24 px verso la posizione finale in 180 ms, AnimationCurveEaseOut, circa 4–5 campioni a 0/45/90/135/180 ms. Per il cambio Bot spostare soltanto la mascotte di 12 px in 160 ms, AnimationCurveEaseInOut, 5 campioni. Se in ritardo saltare al punto corrente. Nessun ridisegno continuo dello schermo, sfocatura o dissolvenza alfa. Retino opzionale limitato alla sola icona, 3 passaggi a 0/80/160 ms, densità 100/50/0%, disattivato di default.

AppTimer per pose discrete. Riposo 1700/400/1800/100 ms, ascolto 3×160, attesa 4×270, fatto 70/80/110/90/90, errore 55/55/55/95 una volta. I punti di attesa sono già blu e neri. Entrata e uscita aprono e chiudono gli occhi senza deformare il corpo. Fermare i timer fuori vista. Se si perdono aggiornamenti, cambio pagina immediato e posa fissa.

Rigenerare in questa cartella con `../../.tools/venv/bin/python -B genera.py`. Usa Pillow e SDK 4.44 locali. Il confronto legge soltanto la tavola Slick. Esempi fittizi.

## Controllo sprite

Eseguire `../../.tools/venv/bin/python -B verifica.py`. Test su 120 immagini incluse le quattro miniature. Ogni fotogramma è isolato prima di contare gli otto vicini. I bordi esterni valgono trasparente. Gli isolati (zero vicini) sono compresi nella colonna con meno di tre. Il test controlla anche alfa binaria, palette, ingombro rispetto alla Slick e copertura del corpo di riferimento.

| PNG | Fotogrammi | Isolati | Meno di 3 vicini |
|---|---:|---:|---:|
| assistente-ascolto.png | 3 | 0 | 0 |
| assistente-ci-penso.png | 4 | 0 | 0 |
| assistente-entrata.png | 5 | 0 | 0 |
| assistente-fatto.png | 5 | 0 | 0 |
| assistente-lista.png | 1 | 0 | 0 |
| assistente-riposo.png | 4 | 0 | 0 |
| assistente-serve-una-mano.png | 4 | 0 | 0 |
| assistente-uscita.png | 4 | 0 | 0 |
| knowledge-ascolto.png | 3 | 0 | 0 |
| knowledge-ci-penso.png | 4 | 0 | 0 |
| knowledge-entrata.png | 5 | 0 | 0 |
| knowledge-fatto.png | 5 | 0 | 0 |
| knowledge-lista.png | 1 | 0 | 0 |
| knowledge-riposo.png | 4 | 0 | 0 |
| knowledge-serve-una-mano.png | 4 | 0 | 0 |
| knowledge-uscita.png | 4 | 0 | 0 |
| notturno-ascolto.png | 3 | 0 | 0 |
| notturno-ci-penso.png | 4 | 0 | 0 |
| notturno-entrata.png | 5 | 0 | 0 |
| notturno-fatto.png | 5 | 0 | 0 |
| notturno-lista.png | 1 | 0 | 0 |
| notturno-riposo.png | 4 | 0 | 0 |
| notturno-serve-una-mano.png | 4 | 0 | 0 |
| notturno-uscita.png | 4 | 0 | 0 |
| ricerca-web-ascolto.png | 3 | 0 | 0 |
| ricerca-web-ci-penso.png | 4 | 0 | 0 |
| ricerca-web-entrata.png | 5 | 0 | 0 |
| ricerca-web-fatto.png | 5 | 0 | 0 |
| ricerca-web-lista.png | 1 | 0 | 0 |
| ricerca-web-riposo.png | 4 | 0 | 0 |
| ricerca-web-serve-una-mano.png | 4 | 0 | 0 |
| ricerca-web-uscita.png | 4 | 0 | 0 |

## Note di implementazione nel codice (18/12/2026)

Il codice `app/src/c/main.c` applica Sistema con StatusBarLayer (166×20 con barra, 200×20 senza),
ActionBarLayer con icone 15×18 / 19×17 / 17×17, MenuLayer nativo con `menu_cell_basic_draw`
(miniatura 44 px, riga nativa 61 px, titolo a x≈63 con 4 spazi iniziali, nessuna freccia aggiunta),
testo risposta Gothic 24 normale in 6 righe da 24 px e tutte le aree tocco da 44 px (microfono in Risposta: 44×44 da x=156, y=92).

Comandi implementati: SU/GIÙ cambiano Bot in Home e girano le pagine in Risposta; la lista si apre
con il tap su «☰ Bot» o con SELECT lungo (700 ms) dalla Home; in Risposta SELECT lungo ripete
l'ultimo messaggio. Il microfono in Risposta agisce solo al rilascio di un tap riconosciuto e viene
annullato da pan/swipe. Aggiunta rispetto alla tabella: la pressione lunga touch (700 ms, annullata
oltre 12 px di movimento) è l'equivalente touch di SELECT lungo; soglie pan 24 px / 350 px/s;
nessun doppio tap. Il tap su Bot in "Risposta pronta" e SELECT mostrano subito il testo; la scritta
"Risposta pronta" non viene disegnata (resta il sorriso di 240 ms e il testo entra in 80 ms).
Il menu Errore/Login usa SU/GIÙ per paginare solo quando il testo è più lungo dell'area.
Dettagli e tabelle: `docs-COMANDI.md` e `docs-API.md`.

### Ritocchi dopo QA Tester e Revisore (18/12/2026, sera)

- **Invio**: finita la dettatura il messaggio parte da solo. La vista «Invio in corso» (stato BUSY
  "Invio") usa il layout pieno senza barra laterale, posa di riposo e la sola scritta «Invio in
  corso» a y=183, allineata a «Ci penso». Rimossi etichetta «Invia», icona di invio e la vista
  «Ti ascolto» con pulsante (la dettatura di sistema resta la sua UI nativa; la schermata 02 della
  tavola non viene disegnata). Risorsa icona invio rimossa: 124 risorse.
- **Errori/login lunghi**: le pagine mostrano contatore blu «1 / 2» in testata e frecce su/giù
  native nella barra quando esiste una pagina precedente/successiva; anche il tap sulle frecce
  pagina (test host aggiornati).
- **Microfono in Risposta**: bersaglio esplicito 44×44 px da x=156, y=92 (`UI_MIC_X/W/Y/H`,
  `ui_mic_hit` in `ui_logic.h`), attivo solo al rilascio di un tap riconosciuto e annullato da
  pan/swipe (`main.c`); verificato dai test host e da provare con coordinate reali al polso.
  Non c'è un feedback grafico o tattile dedicato sul microfono (l'icona nativa ActionBar non ha
  stato premuto): il riscontro è l'apertura immediata della UI di dettatura di sistema. La richiesta
  del Critic riguardava il bersaglio 44 px attivo solo al rilascio e annullato su pan/swipe, non un
  segnale visivo aggiuntivo.
- **Revisore**: corretto l'ordine dei bit di palette (MSB prima) in `pixel_at`, quindi gli sprite
  ingranditi non scambiano più coppie di pixel; il rilascio del dito sopra il menu dopo un long
  press viene chiuso in `raw_touch_handler` e `window_appear` azzera gesto/blocco tap, così i tap
  successivi funzionano (verificato in emulatore con log temporanei).
- **Testi**: nell'app il sorriso non mostra «Risposta pronta» e l'errore permanente di dettatura
  dice «Dettatura assente» con azione «Indietro» (la tavola 2× di design resta un riferimento con
  i testi di esempio «Risposta pronta» e «Dettatura non attiva»).
- **Luce (18/12, sera)**: rimossa su richiesta di Simone la tinta per Bot (`light_set_color`,
  timer 6 s e opzione «Colora la luce come il Bot»). La luce resta neutra: attesa con timeout,
  `light_enable_interaction()` alla risposta, rilascio su errore/uscita/perdita fuoco. Il bit di
  tinta eventualmente salvato da build precedenti viene ignorato.
