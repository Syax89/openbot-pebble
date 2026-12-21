// OpenBot for Pebble Time 2: press, speak, read the agent's reply.
// All networking and encryption happen in PebbleKit JS on the phone; this file is only the UI.
// Look: clean pixel style (dark blue title bar, round coloured avatars, reply card, key hints).
#include <pebble.h>
#include <ctype.h>

// Keep in sync with STATE and CMD in js/src/index.js.
enum { STATE_SETUP = 0, STATE_READY, STATE_BUSY, STATE_REPLY, STATE_ERROR, STATE_ASKING };
enum { CMD_HELLO = 1, CMD_SEND = 2, CMD_SELECT = 3 };

#define TITLE_H 26
#define FOOTER_H 18
#define PAD 4
#define MAX_AGENTS 20
#define NAME_LEN 64
#define ID_LEN 96
#define TEXT_LEN 1800

// Palette (all channels 00/55/AA/FF, so it is exact on the 64-colour screen).
#define C_NAVY GColorFromHEX(0x000055)
#define C_BLUE GColorFromHEX(0x00AAFF)
#define C_COBALT GColorFromHEX(0x0055AA)
#define C_CYAN GColorFromHEX(0x00FFFF)
#define C_GRAY GColorFromHEX(0xAAAAAA)
#define C_DARK GColorFromHEX(0x555555)
#define C_ORANGE GColorFromHEX(0xFFAA00)
#define C_RED GColorFromHEX(0xFF5555)

static Window *s_window;
static Layer *s_title, *s_footer, *s_stage, *s_card;
static ScrollLayer *s_scroll;
static TextLayer *s_body;
static DictationSession *s_dictation;
static AppTimer *s_anim_timer, *s_watchdog;

static Window *s_menu_window;
static MenuLayer *s_menu;
static Layer *s_menu_title, *s_menu_footer;

static int s_state = STATE_BUSY;
static int s_frame;
static char s_text[TEXT_LEN] = "";
static char s_status[64] = "Mi collego";
static char s_agent[NAME_LEN] = "OpenBot";
static char s_agents[MAX_AGENTS][NAME_LEN];
static char s_agent_ids[MAX_AGENTS][ID_LEN];  // the phone picks an agent by id, never by position
static int s_agent_count, s_agent_index;

// ---- small drawing helpers ----

static GColor agent_color(const char *name) {
  static const uint32_t palette[] = {0x00AAFF, 0x00AA55, 0xAA55FF, 0xFF55AA, 0x55AAFF, 0xFF5500};
  if (strcmp(name, "Angelina") == 0) return C_ORANGE;
  unsigned h = 7;
  for (const char *p = name; *p; p++) h = h * 31 + (unsigned char)*p;
  return GColorFromHEX(palette[h % (sizeof(palette) / sizeof(palette[0]))]);
}

// Round avatar with the agent's initial, like the official apps.
static void draw_avatar(GContext *ctx, GPoint c, int r, const char *name, bool big) {
  graphics_context_set_fill_color(ctx, agent_color(name));
  graphics_fill_circle(ctx, c, r);
  char initial[2] = {'?', '\0'};
  for (const char *p = name; *p; p++) {
    if (isalnum((unsigned char)*p)) {
      initial[0] = (*p >= 'a' && *p <= 'z') ? *p - 32 : *p;
      break;
    }
  }
  graphics_context_set_text_color(ctx, GColorBlack);
  GFont font = fonts_get_system_font(big ? FONT_KEY_GOTHIC_24_BOLD : FONT_KEY_GOTHIC_14_BOLD);
  int h = big ? 30 : 18;
  graphics_draw_text(ctx, initial, font, GRect(c.x - r, c.y - h / 2 - (big ? 4 : 2), 2 * r, h),
                     GTextOverflowModeFill, GTextAlignmentCenter, NULL);
}

static void draw_title(GContext *ctx, GRect b, const char *name, const char *right, GColor right_color) {
  graphics_context_set_fill_color(ctx, C_NAVY);
  graphics_fill_rect(ctx, b, 0, GCornerNone);
  graphics_context_set_fill_color(ctx, C_BLUE);
  graphics_fill_rect(ctx, GRect(0, 0, 3, b.size.h), 0, GCornerNone);
  graphics_context_set_stroke_color(ctx, C_COBALT);
  graphics_draw_line(ctx, GPoint(0, b.size.h - 1), GPoint(b.size.w, b.size.h - 1));
  draw_avatar(ctx, GPoint(16, 13), 9, name, false);
  graphics_context_set_text_color(ctx, GColorWhite);
  graphics_draw_text(ctx, name, fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD),
                     GRect(30, 0, 90, 24), GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
  graphics_context_set_text_color(ctx, right_color);
  graphics_draw_text(ctx, right, fonts_get_system_font(FONT_KEY_GOTHIC_14),
                     GRect(124, 3, 72, 18), GTextOverflowModeTrailingEllipsis, GTextAlignmentRight, NULL);
}

// Footer: key hints, the main action in cyan.
static void draw_hints(GContext *ctx, GRect b, const char *left, const char *action) {
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_rect(ctx, b, 0, GCornerNone);
  GFont font = fonts_get_system_font(FONT_KEY_GOTHIC_14);
  graphics_context_set_text_color(ctx, C_GRAY);
  graphics_draw_text(ctx, left, font, GRect(PAD + 2, 0, 120, 16), GTextOverflowModeTrailingEllipsis,
                     GTextAlignmentLeft, NULL);
  graphics_context_set_text_color(ctx, C_CYAN);
  graphics_draw_text(ctx, action, font, GRect(100, 0, b.size.w - 100 - PAD - 2, 16),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentRight, NULL);
}

static bool has_icon(void) { return s_state == STATE_SETUP || s_state == STATE_ERROR; }

static const char *state_label(void) {
  switch (s_state) {
    case STATE_SETUP: return "accesso";
    case STATE_READY: return "pronto";
    case STATE_BUSY: return "sta pensando";
    case STATE_REPLY: return "risposta";
    case STATE_ASKING: return "ti aspetta";
    default: return "errore";
  }
}

static GColor state_color(void) {
  switch (s_state) {
    case STATE_SETUP: return C_ORANGE;
    case STATE_ERROR: return C_RED;
    case STATE_ASKING: return C_ORANGE;
    case STATE_BUSY: return C_BLUE;
    default: return C_GRAY;
  }
}

// ---- layout ----

static void relayout(void) {
  GRect root = layer_get_bounds(window_get_root_layer(s_window));
  int top = TITLE_H + 6 + (has_icon() ? 38 : 0);
  int bottom = root.size.h - FOOTER_H - 4;
  GRect card = GRect(6, top, root.size.w - 12, bottom - top);
  layer_set_frame(s_card, card);
  layer_set_frame(scroll_layer_get_layer(s_scroll), GRect(card.origin.x + 4, card.origin.y + 4, card.size.w - 14, card.size.h - 8));
  bool busy = s_state == STATE_BUSY;
  layer_set_hidden(s_card, busy);
  layer_set_hidden(scroll_layer_get_layer(s_scroll), busy);
}

static void set_body(const char *text) {
  if (text != s_text) {
    strncpy(s_text, text, sizeof(s_text) - 1);
    s_text[sizeof(s_text) - 1] = '\0';
  }
  GRect bounds = layer_get_bounds(scroll_layer_get_layer(s_scroll));
  text_layer_set_size(s_body, GSize(bounds.size.w - PAD, 8000));
  text_layer_set_text(s_body, s_text);
  GSize size = text_layer_get_content_size(s_body);
  text_layer_set_size(s_body, GSize(bounds.size.w - PAD, size.h + 8));
  scroll_layer_set_content_size(s_scroll, GSize(bounds.size.w, size.h + 12));
  scroll_layer_set_content_offset(s_scroll, GPointZero, false);
  layer_mark_dirty(s_card);
  layer_mark_dirty(s_stage);
}

static void anim_tick(void *data) {
  s_anim_timer = NULL;
  if (s_state != STATE_BUSY) return;
  s_frame++;
  layer_mark_dirty(s_stage);
  s_anim_timer = app_timer_register(300, anim_tick, NULL);
}

static void stop_timers(void) {
  if (s_anim_timer) {
    app_timer_cancel(s_anim_timer);
    s_anim_timer = NULL;
  }
  if (s_watchdog) {
    app_timer_cancel(s_watchdog);
    s_watchdog = NULL;
  }
}

static void cancel_watchdog(void) {
  if (s_watchdog) {
    app_timer_cancel(s_watchdog);
    s_watchdog = NULL;
  }
}

static void set_state(int state, const char *status) {
  s_state = state;
  if (status) {
    strncpy(s_status, status, sizeof(s_status) - 1);
    s_status[sizeof(s_status) - 1] = '\0';
  }
  if (state == STATE_BUSY && !s_anim_timer) s_anim_timer = app_timer_register(300, anim_tick, NULL);
  relayout();
  set_body(s_text);
  layer_mark_dirty(s_title);
  layer_mark_dirty(s_footer);
  layer_mark_dirty(s_stage);
}

static void watchdog_fired(void *data) {
  s_watchdog = NULL;
  if (s_state != STATE_BUSY) return;
  set_body("Il telefono non risponde.\n\nApri l'app Pebble sull'iPhone e riprova.");
  set_state(STATE_ERROR, "Riprova");
}

static void arm_watchdog(uint32_t ms) {
  cancel_watchdog();
  s_watchdog = app_timer_register(ms, watchdog_fired, NULL);
}

// ---- main screen layers ----

static void title_draw(Layer *layer, GContext *ctx) {
  draw_title(ctx, layer_get_bounds(layer), s_agent, state_label(), state_color());
}

static void footer_draw(Layer *layer, GContext *ctx) {
  GRect b = layer_get_bounds(layer);
  switch (s_state) {
    case STATE_BUSY: draw_hints(ctx, b, "BACK esci", ""); break;
    case STATE_SETUP: draw_hints(ctx, b, "BACK esci", "SEL ricontrolla"); break;
    case STATE_ERROR: {
      GSize content = scroll_layer_get_content_size(s_scroll);
      GRect view = layer_get_bounds(scroll_layer_get_layer(s_scroll));
      draw_hints(ctx, b, content.h > view.size.h ? "SU/GIU scorri" : "BACK esci", "SEL riprova");
      break;
    }
    default: {
      GSize content = scroll_layer_get_content_size(s_scroll);
      GRect view = layer_get_bounds(scroll_layer_get_layer(s_scroll));
      draw_hints(ctx, b, content.h > view.size.h ? "SU/GIU scorri" : s_agent_count > 1 ? "tieni SEL: agenti" : "", "SEL parla");
      break;
    }
  }
}

// Card with the text (reply, errors...) and a thin scroll bar.
static void card_draw(Layer *layer, GContext *ctx) {
  GRect b = layer_get_bounds(layer);
  GColor border = s_state == STATE_ERROR ? C_RED : s_state == STATE_SETUP || s_state == STATE_ASKING ? C_ORANGE : C_COBALT;
  graphics_context_set_fill_color(ctx, C_NAVY);
  graphics_fill_rect(ctx, b, 5, GCornersAll);
  graphics_context_set_stroke_color(ctx, border);
  graphics_draw_round_rect(ctx, b, 5);
  GSize content = scroll_layer_get_content_size(s_scroll);
  GRect view = layer_get_bounds(scroll_layer_get_layer(s_scroll));
  if (content.h > view.size.h) {
    int track_h = b.size.h - 10;
    int thumb_h = track_h * view.size.h / content.h;
    if (thumb_h < 8) thumb_h = 8;
    int range = content.h - view.size.h;
    int off = -scroll_layer_get_content_offset(s_scroll).y;
    if (off < 0) off = 0;
    if (off > range) off = range;
    int thumb_y = (track_h - thumb_h) * off / range;
    graphics_context_set_fill_color(ctx, C_DARK);
    graphics_fill_rect(ctx, GRect(b.size.w - 7, 5, 3, track_h), 0, GCornerNone);
    graphics_context_set_fill_color(ctx, C_BLUE);
    graphics_fill_rect(ctx, GRect(b.size.w - 7, 5 + thumb_y, 3, thumb_h), 0, GCornerNone);
  }
}

static void scroll_moved(ScrollLayer *scroll_layer, void *context) {
  layer_mark_dirty(s_card);
}

// Stage: the "thinking" screen (big avatar, moving dots, what you said) and the icon + heading
// above the card for login and error screens.
static void stage_draw(Layer *layer, GContext *ctx) {
  GRect b = layer_get_bounds(layer);
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_rect(ctx, b, 0, GCornerNone);
  if (s_state == STATE_BUSY) {
    GPoint c = GPoint(b.size.w / 2, 68);
    draw_avatar(ctx, c, 22, s_agent, true);
    graphics_context_set_fill_color(ctx, GColorBlack);
    graphics_fill_circle(ctx, GPoint(c.x + 17, c.y + 17), 9);
    graphics_context_set_fill_color(ctx, C_BLUE);
    graphics_fill_circle(ctx, GPoint(c.x + 17, c.y + 17), 7);
    for (int i = 0; i < 3; i++) {
      graphics_context_set_fill_color(ctx, i == s_frame % 3 ? C_CYAN : C_BLUE);
      graphics_fill_circle(ctx, GPoint(b.size.w / 2 - 14 + i * 14, 112), 4);
    }
    graphics_context_set_text_color(ctx, GColorWhite);
    graphics_draw_text(ctx, s_status, fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD),
                       GRect(PAD, 124, b.size.w - 2 * PAD, 22), GTextOverflowModeTrailingEllipsis,
                       GTextAlignmentCenter, NULL);
    graphics_context_set_text_color(ctx, C_GRAY);
    graphics_draw_text(ctx, s_text, fonts_get_system_font(FONT_KEY_GOTHIC_14),
                       GRect(12, 148, b.size.w - 24, 40), GTextOverflowModeTrailingEllipsis,
                       GTextAlignmentCenter, NULL);
    // Indeterminate bar.
    int track_w = 100, x0 = (b.size.w - track_w) / 2, thumb = 36;
    int pos = (s_frame * 6) % (track_w - thumb + 1);
    if ((s_frame * 6 / (track_w - thumb + 1)) % 2) pos = track_w - thumb - pos;
    graphics_context_set_fill_color(ctx, C_NAVY);
    graphics_fill_rect(ctx, GRect(x0, 194, track_w, 6), 3, GCornersAll);
    graphics_context_set_fill_color(ctx, C_BLUE);
    graphics_fill_rect(ctx, GRect(x0 + pos, 194, thumb, 6), 3, GCornersAll);
  } else if (has_icon()) {
    GColor color = s_state == STATE_ERROR ? C_RED : C_ORANGE;
    GPoint c = GPoint(22, TITLE_H + 6 + 17);
    graphics_context_set_stroke_color(ctx, color);
    graphics_draw_circle(ctx, c, 16);
    graphics_context_set_fill_color(ctx, color);
    if (s_state == STATE_ERROR) {  // exclamation mark
      graphics_fill_rect(ctx, GRect(c.x - 2, c.y - 9, 4, 11), 1, GCornersAll);
      graphics_fill_rect(ctx, GRect(c.x - 2, c.y + 5, 4, 4), 1, GCornersAll);
    } else {  // phone
      graphics_draw_round_rect(ctx, GRect(c.x - 6, c.y - 10, 12, 20), 2);
      graphics_fill_rect(ctx, GRect(c.x - 2, c.y + 6, 4, 2), 0, GCornerNone);
    }
    graphics_context_set_text_color(ctx, GColorWhite);
    graphics_draw_text(ctx, s_state == STATE_ERROR ? "Qualcosa non va" : "Serve il login",
                       fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD),
                       GRect(44, TITLE_H + 6 + 6, b.size.w - 48, 24), GTextOverflowModeTrailingEllipsis,
                       GTextAlignmentLeft, NULL);
  }
}

// ---- phone link ----

static bool send_cmd(int cmd, const char *text) {
  DictionaryIterator *out;
  if (app_message_outbox_begin(&out) != APP_MSG_OK) return false;
  dict_write_int32(out, MESSAGE_KEY_CMD, cmd);
  // The outbox (1280 B) is larger than the dictation buffer (1024 B), so this always fits.
  if (text && dict_write_cstring(out, MESSAGE_KEY_TEXT, text) != DICT_OK) return false;
  return app_message_outbox_send() == APP_MSG_OK;
}

// One agent per line: "name<TAB>id".
static void parse_agents(const char *list) {
  s_agent_count = 0;
  const char *p = list;
  while (*p && s_agent_count < MAX_AGENTS) {
    int n = 0, tab = -1;
    while (p[n] && p[n] != '\n') {
      if (p[n] == '\t' && tab < 0) tab = n;
      n++;
    }
    int name_n = tab >= 0 ? tab : n;
    int copy = name_n < NAME_LEN - 1 ? name_n : NAME_LEN - 1;
    memcpy(s_agents[s_agent_count], p, copy);
    s_agents[s_agent_count][copy] = '\0';
    int id_n = tab >= 0 ? n - tab - 1 : 0;
    if (id_n > ID_LEN - 1) id_n = 0;  // an id that does not fit would pick the wrong agent: leave it empty
    memcpy(s_agent_ids[s_agent_count], p + (tab >= 0 ? tab + 1 : 0), id_n);
    s_agent_ids[s_agent_count][id_n] = '\0';
    s_agent_count++;
    p += n;
    if (*p == '\n') p++;
  }
  if (s_menu) menu_layer_reload_data(s_menu);
}

static void inbox_received(DictionaryIterator *iter, void *context) {
  Tuple *t = dict_find(iter, MESSAGE_KEY_AGENTS);
  if (t) {
    parse_agents(t->value->cstring);
    Tuple *i = dict_find(iter, MESSAGE_KEY_INDEX);
    if (i) s_agent_index = i->value->int32;
    return;
  }
  Tuple *state = dict_find(iter, MESSAGE_KEY_STATE);
  if (!state) return;
  int next = state->value->int32;
  Tuple *agent = dict_find(iter, MESSAGE_KEY_AGENT);
  if (agent) {
    strncpy(s_agent, agent->value->cstring, sizeof(s_agent) - 1);
    s_agent[sizeof(s_agent) - 1] = '\0';
  }
  Tuple *text = dict_find(iter, MESSAGE_KEY_TEXT);
  if (text) {
    strncpy(s_text, text->value->cstring, sizeof(s_text) - 1);
    s_text[sizeof(s_text) - 1] = '\0';
  }
  Tuple *status = dict_find(iter, MESSAGE_KEY_STATUS);
  set_state(next, status ? status->value->cstring : NULL);
  // While the phone works on a request it answers within seconds; polling then takes over.
  cancel_watchdog();
  if (next == STATE_BUSY) arm_watchdog(90000);  // the phone repeats BUSY every ~30 s while it works
  if ((next == STATE_REPLY || next == STATE_ASKING) && text) {
    if (next == STATE_ASKING) vibes_double_pulse(); else vibes_short_pulse();
    light_enable_interaction();
  }
}

static void outbox_failed(DictionaryIterator *iter, AppMessageResult reason, void *context) {
  cancel_watchdog();
  set_body("Non riesco a parlare col telefono.\n\nControlla che il Bluetooth sia acceso e che l'app Pebble sia aperta.");
  set_state(STATE_ERROR, "Riprova");
}

// ---- dictation ----

static void dictation_done(DictationSession *session, DictationSessionStatus status,
                           char *transcription, void *context) {
  switch (status) {
    case DictationSessionStatusSuccess:
      set_body("");
      set_state(STATE_BUSY, "Invio");
      if (send_cmd(CMD_SEND, transcription)) {
        arm_watchdog(75000);
      } else {
        set_body("Non riesco a parlare col telefono.\n\nRiprova tra un attimo.");
        set_state(STATE_ERROR, "Riprova");
      }
      return;
    case DictationSessionStatusFailureTranscriptionRejected:
    case DictationSessionStatusFailureTranscriptionRejectedWithError:
      return;  // the user backed out
    case DictationSessionStatusFailureNoSpeechDetected:
      set_body("Non ho sentito niente.\n\nPremi e riprova, un po' più vicino.");
      break;
    case DictationSessionStatusFailureConnectivityError:
      set_body("La dettatura ha bisogno di internet sul telefono.\n\nControlla la rete e riprova.");
      break;
    case DictationSessionStatusFailureRecognizerError:
      set_body("Non ho capito le parole.\n\nPremi e riprova.");
      break;
    default:
      set_body("La dettatura non è disponibile in questo momento (a volte succede al secondo tentativo).\n\n"
               "Esci col tasto indietro, riapri OpenBot e riprova. Se insiste, riapri l'app Pebble sull'iPhone.");
      break;
  }
  set_state(STATE_ERROR, "Premi per riprovare");
}

static void start_dictation(void) {
  if (s_state == STATE_BUSY) {  // already working: a second dictation would send a second message
    vibes_short_pulse();
    return;
  }
  if (s_state == STATE_SETUP) {  // "recheck": ask the phone again whether the login is done
    set_body("");
    set_state(STATE_BUSY, "Controllo");
    if (send_cmd(CMD_HELLO, NULL)) {
      arm_watchdog(45000);
    } else {
      set_body("Non riesco a parlare col telefono.\n\nControlla il Bluetooth e l'app Pebble sull'iPhone.");
      set_state(STATE_ERROR, "Riprova");
    }
    return;
  }
  if (!connection_service_peek_pebble_app_connection()) {
    set_body("Il telefono non è collegato.\n\nControlla il Bluetooth e l'app Pebble sull'iPhone.");
    set_state(STATE_ERROR, "Riprova");
    return;
  }
  // A new session each time: a reused one is what tends to come back "not available".
  if (s_dictation) dictation_session_destroy(s_dictation);
  s_dictation = dictation_session_create(1024, dictation_done, NULL);
  if (!s_dictation || dictation_session_start(s_dictation) != DictationSessionStatusSuccess) {
    set_body("La dettatura non è disponibile in questo momento.\n\nEsci col tasto indietro, riapri OpenBot e riprova.");
    set_state(STATE_ERROR, "Riprova");
  }
}

// ---- agent picker ----

static void menu_title_draw(Layer *layer, GContext *ctx) {
  draw_title(ctx, layer_get_bounds(layer), s_agent, "agenti", C_GRAY);
}

static void menu_footer_draw(Layer *layer, GContext *ctx) {
  draw_hints(ctx, layer_get_bounds(layer), "BACK annulla", "SEL scegli");
}

static uint16_t menu_rows(MenuLayer *menu, uint16_t section, void *context) {
  return s_agent_count;
}

static int16_t menu_row_height(MenuLayer *menu, MenuIndex *index, void *context) {
  return 40;
}

static void menu_draw_row(GContext *ctx, const Layer *cell, MenuIndex *index, void *context) {
  GRect b = layer_get_bounds(cell);
  bool selected = menu_cell_layer_is_highlighted(cell);
  graphics_context_set_fill_color(ctx, selected ? C_COBALT : GColorBlack);
  graphics_fill_rect(ctx, GRect(3, 2, b.size.w - 6, b.size.h - 4), 4, GCornersAll);
  const char *name = s_agents[index->row];
  draw_avatar(ctx, GPoint(22, b.size.h / 2), 14, name, false);
  graphics_context_set_text_color(ctx, GColorWhite);
  bool current = index->row == s_agent_index;
  graphics_draw_text(ctx, name, fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD),
                     GRect(42, current ? 0 : 8, b.size.w - 62, 22), GTextOverflowModeTrailingEllipsis,
                     GTextAlignmentLeft, NULL);
  if (current) {
    graphics_context_set_text_color(ctx, selected ? C_CYAN : C_GRAY);
    graphics_draw_text(ctx, "in uso", fonts_get_system_font(FONT_KEY_GOTHIC_14), GRect(42, 20, b.size.w - 62, 16),
                       GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
  }
}

static void menu_select(MenuLayer *menu, MenuIndex *index, void *context) {
  s_agent_index = index->row;
  strncpy(s_agent, s_agents[index->row], sizeof(s_agent) - 1);
  s_agent[sizeof(s_agent) - 1] = '\0';
  set_body("");
  window_stack_pop(true);
  if (send_cmd(CMD_SELECT, s_agent_ids[index->row])) {
    set_state(STATE_BUSY, "Mi collego");
    arm_watchdog(45000);
  } else {
    set_body("Non riesco a parlare col telefono.\n\nControlla il Bluetooth e l'app Pebble sull'iPhone.");
    set_state(STATE_ERROR, "Riprova");
  }
}

static void menu_window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  GRect b = layer_get_bounds(root);
  window_set_background_color(window, GColorBlack);
  s_menu = menu_layer_create(GRect(0, TITLE_H + 2, b.size.w, b.size.h - TITLE_H - 2 - FOOTER_H));
  menu_layer_set_callbacks(s_menu, NULL, (MenuLayerCallbacks){
    .get_num_rows = menu_rows,
    .get_cell_height = menu_row_height,
    .draw_row = menu_draw_row,
    .select_click = menu_select,
  });
  menu_layer_set_normal_colors(s_menu, GColorBlack, GColorWhite);
  menu_layer_set_highlight_colors(s_menu, C_COBALT, GColorWhite);
  menu_layer_set_click_config_onto_window(s_menu, window);
  layer_add_child(root, menu_layer_get_layer(s_menu));
  s_menu_title = layer_create(GRect(0, 0, b.size.w, TITLE_H));
  layer_set_update_proc(s_menu_title, menu_title_draw);
  layer_add_child(root, s_menu_title);
  s_menu_footer = layer_create(GRect(0, b.size.h - FOOTER_H, b.size.w, FOOTER_H));
  layer_set_update_proc(s_menu_footer, menu_footer_draw);
  layer_add_child(root, s_menu_footer);
  if (s_agent_index < s_agent_count) {
    menu_layer_set_selected_index(s_menu, (MenuIndex){0, s_agent_index}, MenuRowAlignCenter, false);
  }
}

static void menu_window_unload(Window *window) {
  menu_layer_destroy(s_menu);
  s_menu = NULL;
  layer_destroy(s_menu_title);
  layer_destroy(s_menu_footer);
  s_menu_title = s_menu_footer = NULL;
}

// ---- main window ----

static void select_click(ClickRecognizerRef recognizer, void *context) {
  start_dictation();
}

static void select_long_click(ClickRecognizerRef recognizer, void *context) {
  if (s_agent_count == 0 || s_state == STATE_SETUP) {
    vibes_short_pulse();
    return;
  }
  window_stack_push(s_menu_window, true);
}

static void click_config(void *context) {
  window_single_click_subscribe(BUTTON_ID_SELECT, select_click);
  window_long_click_subscribe(BUTTON_ID_SELECT, 500, select_long_click, NULL);
}

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  GRect b = layer_get_bounds(root);
  window_set_background_color(window, GColorBlack);

  s_stage = layer_create(b);
  layer_set_update_proc(s_stage, stage_draw);
  layer_add_child(root, s_stage);

  s_card = layer_create(GRect(6, TITLE_H + 6, b.size.w - 12, 100));
  layer_set_update_proc(s_card, card_draw);
  layer_add_child(root, s_card);

  s_scroll = scroll_layer_create(GRect(10, TITLE_H + 10, b.size.w - 26, 92));
  scroll_layer_set_shadow_hidden(s_scroll, true);
  scroll_layer_set_callbacks(s_scroll, (ScrollLayerCallbacks){
    .click_config_provider = click_config,
    .content_offset_changed_handler = scroll_moved,
  });
  scroll_layer_set_click_config_onto_window(s_scroll, window);
  s_body = text_layer_create(GRect(PAD / 2, 0, b.size.w - 26 - PAD, 8000));
  text_layer_set_font(s_body, fonts_get_system_font(FONT_KEY_GOTHIC_18));
  text_layer_set_background_color(s_body, GColorClear);
  text_layer_set_text_color(s_body, GColorWhite);
  scroll_layer_add_child(s_scroll, text_layer_get_layer(s_body));
  layer_add_child(root, scroll_layer_get_layer(s_scroll));

  s_title = layer_create(GRect(0, 0, b.size.w, TITLE_H));
  layer_set_update_proc(s_title, title_draw);
  layer_add_child(root, s_title);

  s_footer = layer_create(GRect(0, b.size.h - FOOTER_H, b.size.w, FOOTER_H));
  layer_set_update_proc(s_footer, footer_draw);
  layer_add_child(root, s_footer);

  set_body("");
  set_state(STATE_BUSY, "Mi collego");
  arm_watchdog(30000);
}

static void window_unload(Window *window) {
  stop_timers();  // timers must not touch layers that are gone
  text_layer_destroy(s_body);
  scroll_layer_destroy(s_scroll);
  layer_destroy(s_stage);
  layer_destroy(s_card);
  layer_destroy(s_title);
  layer_destroy(s_footer);
}

static void init(void) {
  app_message_register_inbox_received(inbox_received);
  app_message_register_outbox_failed(outbox_failed);
  app_message_open(2560, 1280);

  s_window = window_create();
  window_set_window_handlers(s_window, (WindowHandlers){.load = window_load, .unload = window_unload});
  s_menu_window = window_create();
  window_set_window_handlers(s_menu_window, (WindowHandlers){.load = menu_window_load, .unload = menu_window_unload});
  window_stack_push(s_window, true);
}

static void deinit(void) {
  stop_timers();
  if (s_dictation) dictation_session_destroy(s_dictation);
  window_destroy(s_menu_window);
  window_destroy(s_window);
}

int main(void) {
  init();
  app_event_loop();
  deinit();
}
