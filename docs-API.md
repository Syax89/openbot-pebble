# Audit delle API Pebble usate dall'app (v4 Rubrica vocale)

Controllo fatto il 18/12/2026 sul codice `app/src/c/main.c` + `app/src/c/ui_logic.h` e sugli header
locali dell'SDK 4.44 per emery:
`.tools/home/.local/share/pebble-sdk/SDKs/4.44/sdk-core/pebble/emery/include/pebble.h` e
`pebble_fonts.h`. Tutte le chiamate usate esistono negli header con la firma indicata; nessun simbolo
è stato inventato. Le guide `developer.repebble.com` sono citate dove servono (touch, luce, ActionBar,
MenuLayer). "Emulatore" = emery 4.44 + SDK; "polso" = non ancora provato su Pebble Time 2 vero.

## Correzioni fatte rispetto al codice precedente

- `graphics_text_layout_get_content_size` era chiamata con 6 argomenti (una versione modificata):
  la firma ufficiale ne vuole 5 (`text, font, box, overflow_mode, alignment`). Corretta.
- Callback `selection_changed` di `MenuLayer` aveva 3 argomenti: la firma ufficiale è
  `(MenuLayer*, MenuIndex new_index, MenuIndex old_index, void*)`. Corretta.
- `menu_cell_basic_draw` riserva una colonna icona da 24 px: ora l'icona è la mascotte pastello
  24×24 a x=10 e il titolo parte a x=45 senza spazi iniziali (misura fino a 140 px), come in
  Rubrica vocale. Sulla riga selezionata si passa l'asset 24×24 con filo bianco esterno.
- Nessuna API di touch/audio/Timeline è stata usata "a naso": touch e riconoscitori sono quelli
  dichiarati nel header 4.44 (`tap_recognizer_*`, `pan_recognizer_*`, `swipe_recognizer_*`,
  `touch_service_*`, `window_set_touch_bridge_disabled`, `app_touch_navigation_enable`).
- Il rilascio del dito dopo un long press che ha aperto il menu viene gestito anche quando la
  finestra in cima è il menu, e `window_appear` azzera gesto e blocco tap.
- v4 Rubrica vocale (18/12): rimossi gli sprite animati e l'ingrandimento runtime (niente più
  `pixel_at`/`draw_bitmap_scaled`); si disegnano direttamente 18 bitmap pastello 44/32/24 px più
  5 icone ActionBar (23 risorse, PNG indicizzati, alfa binaria). Rimossi sorriso, scintille, pose e
  cambio Bot animato; Errori/Login usano triangolo e lucchetto 24×24; Invio/Attesa mostrano tre
  trattini con `AppTimer` ogni 300 ms; rimossa la tinta luce per Bot (luce neutra).
- Dopo l'analisi UX Funzionale: `Riprova` non è più uguale ovunque (Scegli Bot/Torna al Bot/Ricontrolla/
  Riprova secondo il contesto), rimosso il reinvio da SELECT lungo in Risposta, minima distanza di
  12 px per il flick verticale, dettatura bloccata quando il Bot aspetta te, lista raggiungibile
  anche con un solo Bot, watchog allineati ai tempi del telefono e controllo Bluetooth immediato
  all'apertura; lato telefono l'ultima risposta per Bot è salvata in `localStorage` (`openbot.seenReplies`)
  per mostrarla alla riapertura, e gli errori dopo l'invio non offrono più «Riprova».
- Dopo la verifica UX della v4: se la sessione scade durante l'invio si va alla schermata di
  accesso; «Esci» nella pagina impostazioni chiede conferma con un secondo tocco nella pagina
  (niente `window.confirm`); il watchdog non accorcia un timeout più lungo già attivo; le pagine
  di errore usano 3 righe da 18 Bold; `openbot.seenReplies` distingue le risposte anche per data
  di aggiornamento e non mostra lo storico come nuovo alla prima apertura.

## Tabella API (C)

| Area | API usata / firma | Ufficiale | Fonte | Verificata |
|---|---|---|---|---|
| Finestra | `window_create(void)`, `window_destroy`, `window_set_window_handlers`, `window_get_root_layer`, `window_set_background_color`, `window_stack_push/pop/get_top_window` | Sì | `pebble.h` Window | Header + build + emulatore |
| Livelli | `layer_create(GRect)`, `layer_destroy`, `layer_get_bounds/get_frame`, `layer_set_frame`, `layer_set_hidden`, `layer_mark_dirty`, `layer_set_update_proc`, `layer_add_child` | Sì | `pebble.h` Layer | Header + build + emulatore |
| Stato/ora | `status_bar_layer_create()`, `status_bar_layer_set_colors(white, black)`, `status_bar_layer_set_separator_mode(None)`, `status_bar_layer_get_layer`, `status_bar_layer_destroy`; frame 166×20 con barra, 200×20 senza | Sì | `pebble.h` StatusBarLayer (H 8408-8465) + guida core experience | Header + emulatore (ora nera su bianco); resa esatta del firmware da provare al polso |
| Barra azioni | `action_bar_layer_create()`, `action_bar_layer_add_to_window`, `action_bar_layer_remove_from_window`, `action_bar_layer_set_background_color(black)`, `action_bar_layer_set_click_config_provider`, `action_bar_layer_set_icon(UP/SELECT/DOWN, GBitmap*)`, `action_bar_layer_get_layer`, `action_bar_layer_destroy` | Sì | `pebble.h` ActionBarLayer (H 8171-8390); icone 15×9, 15×18, 17×17 dentro il massimo 28×18 | Header + emulatore (up/down/mic/retry visibili e cliccabili; invio rimosso) |
| Menu | `menu_layer_create`, `menu_layer_set_callbacks` (`get_num_rows`, `draw_row`, `select_click`, `selection_changed` 4 args), `menu_cell_basic_draw`, `menu_layer_set_normal_colors(white,black)`, `menu_layer_set_highlight_colors(black,white)`, `menu_layer_set_center_focused(false)`, `menu_layer_pad_bottom_enable(false)`, `menu_layer_set_click_config_onto_window`, `menu_layer_get_selected_index`, `menu_layer_reload_data`, `menu_layer_set_selected_index(MenuRowAlignNone)`, `menu_layer_get_layer`, `menu_layer_destroy` | Sì | `pebble.h` MenuLayer (H 7559-8056) + guida core experience (menu app del firmware 3.x) | Header + emulatore: riga nativa 61 px, selezione invertita, 3 righe intere, quarta da scorrere; separatori del sistema non disegnati a mano |
| Testo e font | `fonts_get_system_font`, `FONT_KEY_GOTHIC_18/18_BOLD/24/24_BOLD`, `text_layer_create`, `text_layer_set_text/font/size/overflow_mode/alignment/background_color/text_color`, `text_layer_get_content_size`, `text_layer_get_layer`, `text_layer_destroy`, `graphics_draw_text`, `graphics_text_layout_get_content_size` (5 argomenti), `scroll_layer_*` per la lettura a pagine | Sì | `pebble.h` TextDrawing/TextLayer/ScrollLayer, `pebble_fonts.h` | Header + emulatore: Gothic 24 normale per le 6 righe, passo 24 px reale, pagine e barra; nomi lunghi troncati con …; entrata testo 80 ms |
| Grafica | `graphics_context_set_fill_color`, `graphics_context_set_text_color`, `graphics_context_set_compositing_mode(GCompOpSet)`, `graphics_fill_rect`, `graphics_draw_bitmap_in_rect`, `graphics_draw_text`, `GBitmap` (`gbitmap_create_with_resource`, `gbitmap_destroy`); 18 bitmap della mascotte pastello + 5 icone | Sì | `pebble.h` Graphics/Bitmap | Header + emulatore (mascotte 44/32/24 disegnate a dimensione esatta, tre trattini, triangolo e lucchetto) |
| Timer | `app_timer_register(ms, cb, NULL)`, `app_timer_cancel` per i tre trattini (300 ms), watchdog, luce, soppressione tap e pressione lunga; tutti cancellati in `stop_timers`/`window_unload` | Sì | `pebble.h` AppTimer | Header + emulatore; i 300 ms e i lampi non misurati al polso |
| Animazioni | `animation_create`, `animation_set_implementation`, `animation_set_duration`, `animation_set_curve(AnimationCurveEaseOut)`, `animation_set_handlers`, `animation_schedule`, `animation_unschedule`, `animation_destroy` per il cambio pagina (180 ms, 24 px); `property_animation_create_layer_frame`, `property_animation_get_animation`, `property_animation_destroy` per l'entrata testo (80 ms EaseOut, 24 px) | Sì | `pebble.h` Animation/PropertyAnimation (H 6226-6737, 6928) | Header + build + emulatore (pagine e risposta); durata fluida esatta da provare al polso |
| Tasti | `window_single_click_subscribe` (SELECT/UP/DOWN/BACK), `window_long_click_subscribe(SELECT, 700 ms, ...)`, `click_recognizer_get_button_id` dentro il `ClickConfigProvider` della ActionBar | Sì | `pebble.h` Clicks (H 6074-6128); guida core experience | Header + emulatore (tap, long SELECT, UP/DOWN, BACK); nessun multi-click: il sistema non assegna un doppio click e non è stato inventato |
| Touch riconoscitori | `tap_recognizer_create`, `tap_recognizer_get_tap_point`, `pan_recognizer_create(PanAxis_Vertical)`, `pan_recognizer_get_total_delta/get_velocity`, `swipe_recognizer_create(SwipeDirection_Right)`, `window_attach_recognizer`, `window_set_touch_bridge_disabled(main window, true)`, `app_touch_navigation_enable(true)`; nella finestra menu il ponte di sistema resta attivo per il MenuLayer nativo | Sì | `pebble.h` Recognizer/TouchService (H 5713-5902, 6015-6045, 1020-1046); guida developer.repebble.com/guides/events-and-services/touch | Header + build + emulatore: gli eventi tap e raw arrivano e il long press a 700 ms apre la lista; il QEMU emery riporta coordinate (0,0) dal touch, quindi le aree x/y sono verificate dai test host `test/ui-test.c` e vanno provate al polso |
| Touch grezzo / pressione lunga | `touch_service_subscribe(TouchServiceHandler, NULL)`, `touch_service_unsubscribe`, struct `TouchEvent` (`type`, `non_navigational`, `x`, `y`); timer 700 ms annullato oltre 12 px di movimento | Sì | `pebble.h` TouchService (H 991-1031) | Header + emulatore (eventi Touchdown/PositionUpdate/Liftoff ricevuti, long press 700 ms verificato); soglia movimento 12 px e coordinate da provare al polso |
| Vibrazione | `vibes_short_pulse()` all'invio/rifiuto, `vibes_double_pulse()` alla risposta, `vibes_long_pulse()` all'errore | Sì | `pebble.h` Vibes (H 8822-8829) | Header + build; l'emulatore non fa sentire le vibrazioni, da provare al polso |
| Luce | `light_enable(true/false)`, `light_enable_interaction()`, `battery_state_service_peek()`; `light_enable(false)` rimette in controllo automatico, timer di rilascio; nessuna tinta colorata | Sì | `pebble.h` Light (H 9290-9335), Battery (H 690); guida developer.repebble.com (Backlight/Light) | Header + build; l'emulatore non mostra la luce reale: accensione durante attesa, timeout e spegnimento da provare al polso |
| Persistenza | `persist_exists(PERSIST_SETTINGS)`, `persist_read_int`, `persist_write_int(key 1, secondi)` | Sì | `pebble.h` Preferences (H 3288-3421) | Header + build; valore salvato/riletto all'avvio (da provare al polso) |
| Collegamento telefono | `app_message_open(2560, 1280)`, `app_message_register_inbox_received`, `app_message_register_outbox_failed`, `app_message_outbox_begin`, `dict_write_int32`, `dict_write_cstring`, `dict_write_cstring != DICT_OK` controllato, `app_message_outbox_send`, `dict_find` | Sì | `pebble.h` AppMessage/Dictionary (H 2420-2669) | Header + emulatore con server finto (invio, risposta, errore outbox) |
| Dettatura | `dictation_session_create(1024, cb, NULL)`, `dictation_session_start`, `dictation_session_destroy`; stato `DictationSessionStatus*` | Sì | `pebble.h` Dictation (H 2287-2360) | Header + emulatore (transcribe del tool Pebble); UI nativa di dettatura prevale, la schermata 02 del mock non viene forzata |
| Connessione/focus | `connection_service_peek_pebble_app_connection()`, `app_focus_service_subscribe`, `app_focus_service_unsubscribe` | Sì | `pebble.h` Connection/AppFocus | Header + build + emulatore |
| Ciclo app | `app_event_loop()` | Sì | `pebble.h` | Build + emulatore |

## API lato telefono (PebbleKit JS / WebView impostazioni)

| API | Uso | Ufficiale | Fonte | Verificata |
|---|---|---|---|---|
| `Pebble.addEventListener` (`ready`, `appmessage`, `configmessage`, `showConfiguration`, `webviewclosed`) | ciclo evento PKJS | Sì | docs PebbleKit JS | Test protocollo + emulatore |
| `Pebble.sendAppMessage(msg, ok, err)` | messaggi verso l'orologio, coda con un solo invio in volo | Sì | docs PebbleKit JS | Test + emulatore |
| `Pebble.openURL(data:...)` / `Pebble.sendMessage("pkjs", m)` | pagina impostazioni, login e opzioni luce | Sì | docs PebbleKit JS / configurazione | Emulatore con `emu-app-config` |
| `XMLHttpRequest` | HTTPS verso `api.openbot.run` e `signal.openbot.run` (solo in build di produzione) | Sì (ambiente PKJS) | docs PebbleKit JS | Test con server locale; produzione solo `https://api.openbot.run` e `https://signal.openbot.run` |
| `localStorage` | credenziali sessione orologio, agente scelto, impostazioni luce | Sì | docs PebbleKit JS | Test + emulatore |
| WebView: `window.crypto.getRandomValues`, `location`, `document`, `setTimeout`, `Pebble.sendMessage` (quando c'è) | pagina impostazioni, seme casuale di 48 byte | Sì (WebView) | docs configurazione Pebble | Emulatore con browser finto |
| `setTimeout`/`clearTimeout` in PKJS | attese e polling | Sì | JS standard in PKJS | Test + emulatore |

## Non verificate (comportamento, non firma)

- La resa esatta di StatusBarLayer (font/ora), MenuLayer (separatori, raggi) e ActionBarLayer
  (hitbox estesa a x=156) sul firmware di Pebble Time 2 vero: le API sono ufficiali, l'aspetto è
  stato confrontato con le tavole Sistema nell'emulatore.
- Touch con coordinate reali: in emulatore il touch arriva ma il dispositivo QEMU riporta (0,0)
  per x/y; le zone sono coperte dai 80 test host. Pressione lunga 700 ms verificata in emulatore;
  verificato in emulatore anche il rilascio del dito sopra il menu dopo un long press e il tap
  successivo non più bloccato.
- Mascotte pastello (24 px in lista/risposta, 32/44 px) e resa firmware di menu/testata: da
  provare sul Pebble Time 2 vero.
- Vibrazioni, luce reale (accensione durante l'attesa, timeout 20/60/180 s, luce neutra alla
  risposta), fluidità a 60 Hz delle animazioni e consumo batteria: da provare al polso.
