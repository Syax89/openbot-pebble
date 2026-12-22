// OpenBot for Pebble Time 2: tap or press, speak, read the agent's reply.
// All networking and encryption happen in PebbleKit JS on the phone; this file is only the UI.
// Look (design/system.md): white background, flat pastel shapes, system Gothic fonts. The picture is one
// continuous scene (scene.c): this file decides what to show, the scene moves things to their place.
// Touch uses the official recognizers (tap, vertical pan, swipe right) and TouchService raw
// events only for the optional long press (700 ms, cancels after 12 px of movement).
// Every gesture has a button twin and is documented next to its handler.
#include <pebble.h>
#include <ctype.h>
#include <stdio.h>
#include <string.h>
#include <time.h>
#include "scene.h"
#include "ui_logic.h"

// Keep in sync with STATE and CMD in phone/src/index.js.
enum { STATE_SETUP = 0, STATE_READY, STATE_BUSY, STATE_REPLY, STATE_ERROR, STATE_ASKING };
enum { CMD_HELLO = 1, CMD_SEND = 2, CMD_SELECT = 3, CMD_KEY = 4 };

enum { SCR_HOME = UI_SCR_HOME, SCR_LISTEN = UI_SCR_LISTEN, SCR_WAIT = UI_SCR_WAIT,
       SCR_ANSWER = UI_SCR_ANSWER, SCR_ERROR = UI_SCR_ERROR, SCR_SETUP = UI_SCR_SETUP,
       SCR_LIST = UI_SCR_LIST };

#define MAX_AGENTS 20
#define NAME_LEN 64
#define ID_LEN 96
#define TEXT_LEN 1800
#define PERSIST_SETTINGS 1
#define PERSIST_LANG 2
#define PERSIST_STYLE 3
#define PERSIST_KEY 4

// Page text (the rest of the layout lives in scene.c).
#define ANSWER_X 10
#define ANSWER_W 160
#define ANSWER_Y 68
#define ANSWER_PAGE_H 144
#define MSG_X 10
#define MSG_W 158
#define MSG_Y 100
#define MSG_H 72

#define TAIL_PX 6             // room under the last line for the tails of p, g, q

#define PAGE_ANIM_MS 380
#define SELECT_DELAY_MS 900   // Bots can be flicked through; the phone is told once, at the end
#define REPEAT_MS 220
#define LONG_PRESS_MS UI_LONG_PRESS_MS
#define LONG_MOVE_PX UI_LONG_MOVE_PX
#define PAN_FAR_PX UI_PAN_FAR_PX
#define PAN_FLICK_PX_S UI_PAN_FLICK_PX_S
#define TAP_BLOCK_MS 120
#define LINK_LOST_MS 8000     // how long the phone may be away before a wait is given up
#define LINK_BACK_MS 3000     // time for the phone to start its part of Wink again

static Window *s_window;
static Layer *s_stage;
static Layer *s_mask;
static StatusBarLayer *s_status_bar;
static ScrollLayer *s_scroll;
static TextLayer *s_body;
static DictationSession *s_dictation;

static AppTimer *s_select_timer, *s_watchdog, *s_light_timer, *s_link_timer;
static bool s_no_link;        // the error on screen is about the phone being away: it mends itself
static time_t s_watchdog_deadline;
static AppTimer *s_tap_timer, *s_long_timer;
static Animation *s_page_anim;
static int s_page_from_off, s_page_to_off;
static int s_state = -1;      // -1 before the first set_state (so the first one counts as a change)
static bool s_home;           // showing the Bot home instead of the last answer
enum { ERR_RETRY = 0, ERR_HOME, ERR_MENU, ERR_HELLO };
static int s_error_action = ERR_RETRY;  // error screen action (Riprova/Torna al Bot/Scegli Bot/Ricontrolla)
static int s_page_h = 144;    // height of one page of text, a whole number of lines
static int s_lh24 = 24, s_lh18 = 21;  // measured line heights (24 regular, 18 bold)
static int s_page;            // current page, 0-based
static bool s_list;           // Bots lined up as a list
static int s_list_row;
static bool s_picked;         // a Bot was picked here: news about any other Bot is out of date
static int s_select_tries;
static int s_body_scr = -1;   // screen the page text was laid out for
static int s_body_y;          // its place
static int s_body_dy;         // how far below its place the page text is
static bool s_tap_blocked;
static bool s_touch_down, s_long_fired;
static GPoint s_touch_start;

static char s_text[TEXT_LEN] = "";
static char s_shown[TEXT_LEN] = "";  // what the page text layer holds; outlives s_text while it slides away
static char s_said[128] = "";        // the question just dictated
static char s_status[64] = "Mi collego";
static char s_agent[NAME_LEN] = "Wink";
static char s_agents[MAX_AGENTS][NAME_LEN];
static uint8_t s_agent_bots[MAX_AGENTS];
static int s_bot;
static char s_agent_ids[MAX_AGENTS][ID_LEN];
static int s_agent_count, s_agent_index;
// Light while waiting (see docs/backlight.md).
static int s_light_secs = 60;
static bool s_light_held;

// The phone decides the language (LANG); before the first contact, the watch's own language.
// Same order as LANGS in phone/src/index.js. The first two numbers are also what older versions saved.
enum { LANG_EN, LANG_IT, LANG_DE, LANG_FR, LANG_ES, LANG_COUNT };
static const char *const LANGS[LANG_COUNT] = {"en", "it", "de", "fr", "es"};
static uint8_t s_lang;

static const char *pick(const char *it, const char *en, const char *de, const char *fr, const char *es) {
  switch (s_lang) {
    case LANG_IT: return it;
    case LANG_DE: return de;
    case LANG_FR: return fr;
    case LANG_ES: return es;
    default: return en;
  }
}
#define T(it, en, de, fr, es) pick(it, en, de, fr, es)

static uint8_t system_lang(void) {
  const char *locale = i18n_get_system_locale();
  for (uint8_t i = 0; i < LANG_COUNT; i++) {
    if (strncmp(locale, LANGS[i], 2) == 0) return i;
  }
  return LANG_EN;
}

// The phone's STATUS words are codes in Italian; this is what the user reads.
static const char *status_text(const char *code) {
  if (strcmp(code, "Mi collego") == 0) return T("Mi collego", "Connecting", "Verbinde", "Connexion", "Conectando");
  if (strcmp(code, "Controllo") == 0) return T("Controllo", "Checking", "Prüfe", "Vérification", "Comprobando");
  if (strcmp(code, "Sta pensando") == 0) return T("Sta pensando", "Thinking", "Denkt nach", "Réfléchit", "Pensando");
  if (strcmp(code, "Sta lavorando") == 0) return T("Sta lavorando", "Working", "Arbeitet", "Travaille", "Trabajando");
  if (strcmp(code, "Continua a lavorare") == 0) return T("Continua a lavorare", "Still working", "Arbeitet noch", "Travaille encore", "Sigue trabajando");
  return code;
}

// ---- state helpers ----

static bool has_text(void) { return s_text[0] != '\0'; }
static bool card_mode(void) {
  if (s_state == STATE_REPLY || s_state == STATE_ASKING) return true;
  return s_state == STATE_READY && has_text() && !s_home;
}

static int screen_now(void) {
  if (s_list) return SCR_LIST;
  if (s_state == STATE_BUSY) return strcmp(s_status, "Invio") == 0 ? SCR_LISTEN : SCR_WAIT;
  if (s_state == STATE_ERROR) return SCR_ERROR;
  if (s_state == STATE_SETUP) return SCR_SETUP;
  if (s_state == STATE_READY) return (has_text() && !s_home) ? SCR_ANSWER : SCR_HOME;
  if (s_state == STATE_REPLY || s_state == STATE_ASKING) return SCR_ANSWER;
  return SCR_WAIT;
}

static bool body_screen(void) {
  int scr = screen_now();
  return scr == SCR_ANSWER || scr == SCR_ERROR || scr == SCR_SETUP;
}

static int scroll_total(void) { return scroll_layer_get_content_size(s_scroll).h - TAIL_PX; }
static int page_count(void) { return body_screen() && s_page_h > 0 ? (scroll_total() + s_page_h - 1) / s_page_h : 1; }
static bool scrollable(void) { return page_count() > 1; }
static int current_page(void) {
  int pages = page_count();
  int p = s_page;
  if (p < 0) p = 0;
  if (p > pages - 1) p = pages - 1;
  return p;
}

// ---- what the scene shows ----

int scene_bot_count(void) { return s_agent_count; }

const char *scene_bot_name(int index) {
  // While not browsing the list, the phone's own name for the Bot in use wins.
  if (index >= s_agent_count || (!s_list && index == s_agent_index)) return s_state == STATE_SETUP ? "Wink" : s_agent;
  return s_agents[index];
}

int scene_bot_shape(int index) {
  if (index >= s_agent_count || (!s_list && index == s_agent_index)) return s_bot & 3;
  return s_agent_bots[index] & 3;
}

// The whole page moves, window and all: pages before and after stay out of sight.
static void move_y(Layer *layer, int y) {
  GRect f = layer_get_frame(layer);
  if (f.origin.y == y) return;
  f.origin.y = y;
  layer_set_frame(layer, f);
}

void scene_body_moved(int dy) {
  s_body_dy = dy;
  if (!s_scroll) return;
  move_y(scroll_layer_get_layer(s_scroll), s_body_y + dy);
  move_y(s_mask, s_body_y + dy);
  layer_set_hidden(s_mask, dy != 0 || layer_get_hidden(scroll_layer_get_layer(s_scroll)));
}

void scene_body_gone(void) {
  if (!s_scroll) return;
  layer_set_hidden(scroll_layer_get_layer(s_scroll), true);
  layer_set_hidden(s_mask, true);
}

static const char *error_label(void) {
  if (s_state == STATE_SETUP || s_error_action == ERR_HELLO) return T("Ricontrolla", "Check again", "Erneut prüfen", "Vérifier", "Comprobar");
  if (s_error_action == ERR_HOME) return T("Torna al Bot", "Back to Bot", "Zum Bot", "Retour au Bot", "Volver al Bot");
  if (s_error_action == ERR_MENU) return T("Scegli Bot", "Choose Bot", "Bot wählen", "Choisir un Bot", "Elegir Bot");
  return T("Riprova", "Try again", "Nochmal", "Réessayer", "Reintentar");
}

static void refresh(void) {
  if (!s_stage) return;
  int scr = screen_now();
  SceneView v = {.screen = scr, .page = current_page(), .pages = page_count()};
  v.up = v.page > 0;
  v.down = v.page + 1 < v.pages;
  if (scr == SCR_HOME) {
    v.icon = SCENE_ICON_MIC;
    v.card = T("Parla", "Talk", "Sprechen", "Parler", "Hablar");
  } else if (scr == SCR_ANSWER) {
    v.icon = s_state == STATE_ASKING ? SCENE_ICON_NONE : SCENE_ICON_MIC;
  } else if (scr == SCR_ERROR || scr == SCR_SETUP) {
    v.card = error_label();
    v.icon = SCENE_ICON_RETRY;
    if (scr == SCR_ERROR && s_error_action == ERR_HOME) v.icon = SCENE_ICON_BACK;
    if (scr == SCR_ERROR && s_error_action == ERR_MENU) v.icon = SCENE_ICON_LIST;
  } else if (scr == SCR_LISTEN || scr == SCR_WAIT) {
    const char *status = scr == SCR_LISTEN ? T("Invio in corso", "Sending", "Wird gesendet", "Envoi en cours", "Enviando") : status_text(s_status);
    v.question = s_said[0] != '\0';
    v.card = v.question ? s_said : status;
    v.label = status;
    v.working = true;
  }
  scene_apply(&v);
}

static void mask_draw(Layer *layer, GContext *ctx) {
  graphics_context_set_fill_color(ctx, GColorWhite);
  graphics_fill_rect(ctx, layer_get_bounds(layer), 0, GCornerNone);
}

static void relayout(void) {
  GRect view;
  const char *font = FONT_KEY_GOTHIC_24;
  GTextAlignment align = GTextAlignmentLeft;
  int mask = 8;
  if (screen_now() == SCR_ANSWER) {
    s_page_h = ANSWER_PAGE_H / s_lh24 * s_lh24;
    view = GRect(ANSWER_X, ANSWER_Y, ANSWER_W, s_page_h);
  } else {
    align = GTextAlignmentCenter;
    GSize sz = graphics_text_layout_get_content_size(s_text, fonts_get_system_font(FONT_KEY_GOTHIC_24_BOLD), GRect(0, 0, MSG_W, 2000),
                                                     GTextOverflowModeWordWrap, align);
    if (s_state == STATE_ERROR && sz.h <= 60) {  // up to two lines of 24 Bold
      font = FONT_KEY_GOTHIC_24_BOLD;
      s_page_h = 60;
    } else {
      font = FONT_KEY_GOTHIC_18_BOLD;
      s_page_h = MSG_H / s_lh18 * s_lh18;
    }
    mask = 6;
    view = GRect(MSG_X, MSG_Y, MSG_W, s_page_h);
  }
  text_layer_set_font(s_body, fonts_get_system_font(font));
  text_layer_set_text_alignment(s_body, align);
  s_body_y = view.origin.y;
  view.origin.y += s_body_dy;
  view.size.h += TAIL_PX;
  layer_set_frame(scroll_layer_get_layer(s_scroll), view);
  // White strip over the first px: descenders of a page's last line would show on the next page.
  layer_set_frame(s_mask, GRect(view.origin.x, view.origin.y, view.size.w, mask));
}

// ---- light while waiting ----
// Why it used to go dark: the watch switches the backlight off a few seconds after the last touch
// or button press, and while the phone is thinking nobody touches anything. We hold the light for
// a limited time while waiting (never forever, to spare the battery), give it back to the system
// with the answer, and skip the hold when the battery is low.

static void light_release(void) {
  if (s_light_timer) {
    app_timer_cancel(s_light_timer);
    s_light_timer = NULL;
  }
  if (s_light_held) {
    light_enable(false);  // put the backlight back into automatic control
    s_light_held = false;
  }
}

static void light_expired(void *data) {
  s_light_timer = NULL;
  light_release();
}

static void light_hold(void) {
  if (s_light_secs <= 0 || s_light_held) return;
  // light_enable() ignores daylight and the user's own backlight settings. If the button press just before
  // did not switch the light on, the watch had a reason: do not force it.
  if (!light_is_on()) return;
  BatteryChargeState battery = battery_state_service_peek();
  if (!battery.is_charging && battery.charge_percent < 20) return;  // low battery: leave the light alone
  light_enable(true);
  s_light_held = true;
  s_light_timer = app_timer_register((uint32_t)s_light_secs * 1000, light_expired, NULL);
}

// End of a wait. light_enable(false) alone would switch the screen off at once, even right after a
// button press: start the normal interaction time again.
static void light_done(void) {
  light_release();
  light_enable_interaction();  // neutral light with the user's own backlight time; no per-Bot colour
}

// Something else takes the screen, or Wink closes: the normal time, not darkness.
static void light_give_back(void) {
  if (s_light_held) light_done();
}

static void focus_changed(bool in_focus) {
  scene_pause(!in_focus);
  if (!in_focus) {
    light_give_back();  // a notification or dictation took the screen
  } else if (s_state == STATE_BUSY) {
    light_hold();
  }
}

static void backlight_changed(bool on) {
  if (on) scene_awake();
}

static void settings_apply(int secs, bool save) {
  if (secs == s_light_secs) return;  // the phone repeats the settings at every start
  s_light_secs = secs;
  if (save) persist_write_int(PERSIST_SETTINGS, secs);
  if (!s_light_held) return;
  app_timer_cancel(s_light_timer);
  s_light_timer = NULL;
  if (secs > 0) s_light_timer = app_timer_register((uint32_t)secs * 1000, light_expired, NULL);
  else light_done();
}

// ---- turning pages: the text scrolls the whole way, no jump ----

static void page_anim_cancel(bool settle) {
  if (s_page_anim) {
    Animation *a = s_page_anim;
    s_page_anim = NULL;
    animation_unschedule(a);  // the system destroys it
  }
  if (settle && s_scroll) {
    scroll_layer_set_content_offset(s_scroll, GPoint(0, -current_page() * s_page_h), false);
  }
}

static void page_anim_update(Animation *animation, const AnimationProgress progress) {
  int off = s_page_from_off + (int)((int64_t)(s_page_to_off - s_page_from_off) * progress / ANIMATION_NORMALIZED_MAX);
  if (s_scroll) scroll_layer_set_content_offset(s_scroll, GPoint(0, off), false);
}

static void page_anim_stopped(Animation *animation, bool finished, void *context) {
  if (animation != s_page_anim) return;
  s_page_anim = NULL;
  if (s_scroll) scroll_layer_set_content_offset(s_scroll, GPoint(0, -current_page() * s_page_h), false);
}

static void goto_page(int page, bool animated) {
  if (!s_scroll) return;
  int pages = page_count();
  if (page < 0) page = 0;
  if (page > pages - 1) page = pages - 1;
  int old = current_page();
  if (page == old) {
    if (s_page_anim) page_anim_cancel(true);
    if (!animated) scroll_layer_set_content_offset(s_scroll, GPoint(0, -page * s_page_h), false);
    return;
  }
  page_anim_cancel(false);
  s_page = page;
  int target_off = -page * s_page_h;
  if (!animated) {
    scroll_layer_set_content_offset(s_scroll, GPoint(0, target_off), false);
  } else {
    int start_off = scroll_layer_get_content_offset(s_scroll).y;
    Animation *a = animation_create();
    if (a) {
      static const AnimationImplementation impl = {.update = page_anim_update};
      animation_set_implementation(a, &impl);
      animation_set_duration(a, PAGE_ANIM_MS);
      animation_set_curve(a, AnimationCurveEaseInOut);
      animation_set_handlers(a, (AnimationHandlers){.stopped = page_anim_stopped}, NULL);
      s_page_anim = a;
      s_page_from_off = start_off;
      s_page_to_off = target_off;
      animation_schedule(a);
    } else {
      scroll_layer_set_content_offset(s_scroll, GPoint(0, target_off), false);
    }
  }
  refresh();
}

// ---- text layout ----

static void measure_lines(void) {
  static const char *fonts[2] = {FONT_KEY_GOTHIC_24, FONT_KEY_GOTHIC_18_BOLD};
  int *out[2] = {&s_lh24, &s_lh18};
  text_layer_set_size(s_body, GSize(176, 400));
  for (int i = 0; i < 2; i++) {
    text_layer_set_font(s_body, fonts_get_system_font(fonts[i]));
    text_layer_set_text(s_body, "A");
    int one = text_layer_get_content_size(s_body).h;
    text_layer_set_text(s_body, "A\nA");
    int two = text_layer_get_content_size(s_body).h;
    *out[i] = two - one > 10 ? two - one : (i == 0 ? 24 : 21);
  }
  text_layer_set_text(s_body, "");
}

// Put s_text on its screen. Text that is leaving is not touched: it slides away as it was.
static void show_body(void) {
  if (!s_scroll || !s_body) return;
  if (!body_screen()) {
    page_anim_cancel(false);
    s_body_scr = -1;
    return;
  }
  int scr = screen_now();
  if (s_body_scr == scr && strcmp(s_shown, s_text) == 0) return;
  s_body_scr = scr;
  page_anim_cancel(false);
  s_page = 0;
  memcpy(s_shown, s_text, sizeof(s_shown));
  relayout();
  int w = layer_get_bounds(scroll_layer_get_layer(s_scroll)).size.w;
  text_layer_set_size(s_body, GSize(w, 8000));
  text_layer_set_text(s_body, s_shown);
  int pages = (text_layer_get_content_size(s_body).h + s_page_h - 1) / s_page_h;
  if (pages < 1) pages = 1;
  layer_set_frame(text_layer_get_layer(s_body), GRect(0, 0, w, pages * s_page_h + TAIL_PX));
  scroll_layer_set_content_size(s_scroll, GSize(w, pages * s_page_h + TAIL_PX));
  scroll_layer_set_content_offset(s_scroll, GPointZero, false);
  layer_set_hidden(scroll_layer_get_layer(s_scroll), false);
  layer_set_hidden(s_mask, false);
  refresh();
  scene_body_enter();
}

static void set_text(const char *text) {
  strncpy(s_text, text, sizeof(s_text) - 1);
  s_text[sizeof(s_text) - 1] = '\0';
}

static void stop_timers(void) {
  if (s_select_timer) {
    app_timer_cancel(s_select_timer);
    s_select_timer = NULL;
  }
  if (s_link_timer) {
    app_timer_cancel(s_link_timer);
    s_link_timer = NULL;
  }
  if (s_watchdog) {
    app_timer_cancel(s_watchdog);
    s_watchdog = NULL;
  }
  s_watchdog_deadline = 0;
  if (s_tap_timer) {
    app_timer_cancel(s_tap_timer);
    s_tap_timer = NULL;
  }
  if (s_long_timer) {
    app_timer_cancel(s_long_timer);
    s_long_timer = NULL;
  }
  s_tap_blocked = false;
  s_touch_down = false;
  s_long_fired = false;
  page_anim_cancel(false);
  scene_stop();
  light_give_back();
}

static void cancel_watchdog(void) {
  if (s_watchdog) {
    app_timer_cancel(s_watchdog);
    s_watchdog = NULL;
  }
  s_watchdog_deadline = 0;
}

static void set_state(int state, const char *status) {
  bool changed = state != s_state;
  int previous = s_state;
  s_state = state;
  s_no_link = false;
  if (status) {
    strncpy(s_status, status, sizeof(s_status) - 1);
    s_status[sizeof(s_status) - 1] = '\0';
  }
  if (state == STATE_SETUP) s_list = s_picked = false;
  if (state != STATE_BUSY) s_said[0] = '\0';
  if (changed) {
    if (state == STATE_BUSY) light_hold();
    else if (previous == STATE_BUSY) light_done();
  }
  if (state == STATE_ERROR) {
    if (status && strcmp(status, "Scegli Bot") == 0) s_error_action = ERR_MENU;
    else if (status && strcmp(status, "Ricontrolla") == 0) s_error_action = ERR_HELLO;
    else if (status && (strcmp(status, "Torna al Bot") == 0 || strcmp(status, "Indietro") == 0)) s_error_action = ERR_HOME;
    else s_error_action = ERR_RETRY;
    if (changed) vibes_long_pulse();
  } else {
    s_error_action = ERR_RETRY;
  }
  show_body();
  refresh();
}

static void enter_error(const char *text, bool retry) {
  set_text(text);
  set_state(STATE_ERROR, retry ? "Riprova" : "Indietro");
}

// Something that asking the phone again can clear.
static void enter_check(const char *text) {
  set_text(text);
  set_state(STATE_ERROR, "Ricontrolla");
}

static void enter_no_link(void) {
  enter_check(T("Telefono non collegato.", "Phone not connected.", "Telefon nicht verbunden.", "Téléphone non connecté.", "Teléfono no conectado."));
  s_no_link = true;
}

// The phone may have got the message: do not invite the user to say it again.
static void enter_unsure(void) {
  enter_check(T("Il telefono non risponde.\nControlla su OpenBot prima di riprovare.", "Phone not responding.\nCheck in OpenBot before trying again.", "Telefon antwortet nicht.\nSieh in OpenBot nach, bevor du es nochmal versuchst.", "Le téléphone ne répond pas.\nVérifie dans OpenBot avant de réessayer.", "El teléfono no responde.\nMira en OpenBot antes de reintentar."));
}

static void watchdog_fired(void *data) {
  s_watchdog = NULL;
  s_watchdog_deadline = 0;
  if (s_state != STATE_BUSY) return;
  enter_unsure();
}

static void arm_watchdog(uint32_t ms) {
  cancel_watchdog();
  s_watchdog = app_timer_register(ms, watchdog_fired, NULL);
  s_watchdog_deadline = time(NULL) + (time_t)((ms + 999) / 1000);
}

// A BUSY update keeps a longer watchdog already running (for example the 110 s send timeout)
// and only raises shorter ones to 90 s; heartbeats keep extending it while work continues.
static void arm_watchdog_at_least(uint32_t ms) {
  time_t want = time(NULL) + (time_t)((ms + 999) / 1000);
  if (s_watchdog && s_watchdog_deadline > want) return;
  arm_watchdog(ms);
}

// ---- phone link ----

static bool send_cmd(int cmd, const char *text) {
  DictionaryIterator *out;
  if (app_message_outbox_begin(&out) != APP_MSG_OK) return false;
  dict_write_int32(out, MESSAGE_KEY_CMD, cmd);
  // Every command names the Bot it is for, so the phone can never act on the previous one.
  if (s_picked && s_agent_index < s_agent_count && s_agent_ids[s_agent_index][0] &&
      dict_write_cstring(out, MESSAGE_KEY_ID, s_agent_ids[s_agent_index]) != DICT_OK) return false;
  // The outbox (1280 B) is larger than the dictation buffer (1024 B), so this always fits.
  if (text && dict_write_cstring(out, MESSAGE_KEY_TEXT, text) != DICT_OK) return false;
  return app_message_outbox_send() == APP_MSG_OK;
}

static void parse_agents(const char *list) {
  s_agent_count = 0;
  const char *p = list;
  while (*p && s_agent_count < MAX_AGENTS) {
    int n = 0, tab = -1, tab2 = -1;
    while (p[n] && p[n] != '\n') {
      if (p[n] == '\t') {
        if (tab < 0) tab = n;
        else if (tab2 < 0) tab2 = n;
      }
      n++;
    }
    int name_n = tab >= 0 ? tab : n;
    int copy = name_n < NAME_LEN - 1 ? name_n : NAME_LEN - 1;
    memcpy(s_agents[s_agent_count], p, copy);
    s_agents[s_agent_count][copy] = '\0';
    int id_end = tab2 >= 0 ? tab2 : n;
    int id_n = tab >= 0 ? id_end - tab - 1 : 0;
    if (id_n > ID_LEN - 1) id_n = 0;
    memcpy(s_agent_ids[s_agent_count], p + (tab >= 0 ? tab + 1 : 0), id_n);
    s_agent_ids[s_agent_count][id_n] = '\0';
    s_agent_bots[s_agent_count] = tab2 >= 0 && p[tab2 + 1] >= '0' && p[tab2 + 1] <= '3' ? p[tab2 + 1] - '0' : 0;
    s_agent_count++;
    p += n;
    if (*p == '\n') p++;
  }
}

// The key that opens the session stored on the phone (phone/src/vault.js) is kept here, never there.
#define KEY_LEN 43
static AppTimer *s_key_timer;
static int s_key_tries;

static void key_send(void *data) {
  s_key_timer = NULL;
  char key[KEY_LEN + 1] = "";
  if (persist_exists(PERSIST_KEY)) persist_read_string(PERSIST_KEY, key, sizeof(key));
  DictionaryIterator *out;
  if (app_message_outbox_begin(&out) == APP_MSG_OK) {
    dict_write_int32(out, MESSAGE_KEY_CMD, CMD_KEY);
    dict_write_cstring(out, MESSAGE_KEY_KEY, key);
    if (app_message_outbox_send() == APP_MSG_OK) return;
  }
  if (++s_key_tries < 5) s_key_timer = app_timer_register(300, key_send, NULL);  // the phone asks again anyway
}

// "?" asks for the key, "-" forgets it, 43 characters store it. The answer is what is really stored.
static void key_received(const char *text) {
  if (strcmp(text, "-") == 0) {
    persist_delete(PERSIST_KEY);
    return;
  }
  if (strlen(text) == KEY_LEN) persist_write_string(PERSIST_KEY, text);
  else if (strcmp(text, "?") != 0) return;
  if (s_key_timer) app_timer_cancel(s_key_timer);
  s_key_tries = 0;
  key_send(NULL);
}

static void inbox_received(DictionaryIterator *iter, void *context) {
  Tuple *key = dict_find(iter, MESSAGE_KEY_KEY);
  if (key) {
    if (key->type == TUPLE_CSTRING) key_received(key->value->cstring);
    return;
  }
  Tuple *lang = dict_find(iter, MESSAGE_KEY_LANG);
  if (lang && lang->value->int32 >= 0 && lang->value->int32 < LANG_COUNT && lang->value->int32 != s_lang) {
    s_lang = lang->value->int32;
    persist_write_data(PERSIST_LANG, &s_lang, sizeof(s_lang));
    refresh();
  }
  Tuple *style = dict_find(iter, MESSAGE_KEY_STYLE);
  if (style) {
    if (!persist_exists(PERSIST_STYLE) || persist_read_int(PERSIST_STYLE) != style->value->int32) persist_write_int(PERSIST_STYLE, style->value->int32);
    scene_style(style->value->int32, true);
  }
  Tuple *light = dict_find(iter, MESSAGE_KEY_LIGHT);
  if (light) {
    int secs = light->value->int32;
    if (secs < 0 || secs > 600) secs = 60;
    settings_apply(secs, true);
    return;
  }
  Tuple *t = dict_find(iter, MESSAGE_KEY_AGENTS);
  if (t) {
    char picked[ID_LEN] = "";
    if (s_picked && s_agent_index < s_agent_count) strcpy(picked, s_agent_ids[s_agent_index]);
    int old_index = s_agent_index, old_count = s_agent_count;
    parse_agents(t->value->cstring);
    Tuple *i = dict_find(iter, MESSAGE_KEY_INDEX);
    if (i && i->value->int32 >= 0 && i->value->int32 < s_agent_count) s_agent_index = i->value->int32;
    bool found = false;
    for (int k = 0; picked[0] && k < s_agent_count; k++) {
      if (strcmp(s_agent_ids[k], picked) == 0) {
        s_agent_index = k;
        found = true;
      }
    }
    // The Bot picked here is gone. Its place now belongs to another one: do not talk to that one in its name.
    if (picked[0] && !found) s_picked = false;
    if (s_agent_index >= s_agent_count) s_agent_index = 0;
    if (s_list_row >= s_agent_count) s_list_row = s_agent_count > 0 ? s_agent_count - 1 : 0;
    if (s_agent_count == 0) s_list = false;
    // Same place in the same list: leave a turn of the ring alone.
    if (s_agent_index != old_index || s_agent_count != old_count) scene_ring_reset(s_list ? s_list_row : s_agent_index);
    refresh();
    return;
  }
  Tuple *state = dict_find(iter, MESSAGE_KEY_STATE);
  if (!state) return;
  int next = state->value->int32;
  Tuple *id = dict_find(iter, MESSAGE_KEY_ID);
  if (s_picked && id && next != STATE_SETUP && s_agent_index < s_agent_count && s_agent_ids[s_agent_index][0] &&
      strcmp(id->value->cstring, s_agent_ids[s_agent_index]) != 0) return;
  Tuple *agent = dict_find(iter, MESSAGE_KEY_AGENT);
  if (agent) {
    strncpy(s_agent, agent->value->cstring, sizeof(s_agent) - 1);
    s_agent[sizeof(s_agent) - 1] = '\0';
  }
  Tuple *bot = dict_find(iter, MESSAGE_KEY_BOT);
  if (bot) s_bot = bot->value->int32 & 3;
  Tuple *text = dict_find(iter, MESSAGE_KEY_TEXT);
  bool take_text = text && next != STATE_BUSY;
  bool fresh_answer = take_text && (next == STATE_REPLY || next == STATE_ASKING) &&
                      !(s_state == next && strcmp(s_text, text->value->cstring) == 0);
  if (take_text) {
    strncpy(s_text, text->value->cstring, sizeof(s_text) - 1);
    s_text[sizeof(s_text) - 1] = '\0';
    s_home = false;
  }
  if (next == STATE_REPLY || next == STATE_ASKING) s_home = false;
  Tuple *status = dict_find(iter, MESSAGE_KEY_STATUS);
  set_state(next, status ? status->value->cstring : NULL);
  if (next == STATE_BUSY) arm_watchdog_at_least(90000);
  else cancel_watchdog();
  if (fresh_answer) vibes_double_pulse();
}

static void select_later(uint32_t ms);

static void outbox_failed(DictionaryIterator *iter, AppMessageResult reason, void *context) {
  Tuple *cmd = iter ? dict_find(iter, MESSAGE_KEY_CMD) : NULL;
  if (cmd && cmd->value->int32 == CMD_SELECT) {  // no harm done: the next command names the Bot anyway
    if (!s_select_timer && s_select_tries < 3) select_later(1000);
    return;
  }
  if (cmd && cmd->value->int32 == CMD_KEY) return;  // the phone asks again
  if (s_state != STATE_BUSY) return;  // the answer came anyway, only the receipt was lost
  cancel_watchdog();
  if (cmd && cmd->value->int32 == CMD_HELLO) enter_check(T("Il telefono non risponde.", "Phone not responding.", "Telefon antwortet nicht.", "Le téléphone ne répond pas.", "El teléfono no responde."));
  else if (reason == APP_MSG_SEND_TIMEOUT) enter_unsure();
  else enter_error(T("Il telefono non risponde.", "Phone not responding.", "Telefon antwortet nicht.", "Le téléphone ne répond pas.", "El teléfono no responde."), true);
}

// ---- dictation ----

static void select_cancel(void) {
  if (!s_select_timer) return;
  app_timer_cancel(s_select_timer);
  s_select_timer = NULL;
}

static void send_said(const char *text) {
  select_cancel();  // the message itself names the Bot
  s_home = false;
  s_text[0] = '\0';
  // Cut on a whole UTF-8 character; the card shows two lines anyway.
  strncpy(s_said, text, sizeof(s_said) - 1);
  s_said[sizeof(s_said) - 1] = '\0';
  if (strlen(text) > sizeof(s_said) - 1) {
    size_t n = sizeof(s_said) - 1;
    while (n > 0 && ((unsigned char)text[n] & 0xC0) == 0x80) n--;
    s_said[n] = '\0';
  }
  set_state(STATE_BUSY, "Invio");
  if (send_cmd(CMD_SEND, text)) {
    vibes_short_pulse();
    arm_watchdog(110000);
  } else {
    enter_error(T("Il telefono non risponde.", "Phone not responding.", "Telefon antwortet nicht.", "Le téléphone ne répond pas.", "El teléfono no responde."), true);
  }
}

static void dictation_done(DictationSession *session, DictationSessionStatus status,
                           char *transcription, void *context) {
  switch (status) {
    case DictationSessionStatusSuccess:
      send_said(transcription);
      return;
    case DictationSessionStatusFailureTranscriptionRejected:
    case DictationSessionStatusFailureTranscriptionRejectedWithError:
      return;  // the user backed out
    case DictationSessionStatusFailureNoSpeechDetected:
      enter_error(T("Non ho sentito niente.", "I didn't hear anything.", "Ich habe nichts gehört.", "Je n'ai rien entendu.", "No he oído nada."), true);
      return;
    case DictationSessionStatusFailureConnectivityError:
      enter_error(T("Dettatura senza internet.", "No internet for dictation.", "Kein Internet für das Diktat.", "Pas d'internet pour la dictée.", "Sin internet para el dictado."), true);
      return;
    case DictationSessionStatusFailureRecognizerError:
      enter_error(T("Non ho capito le parole.", "I didn't catch that.", "Das habe ich nicht verstanden.", "Je n'ai pas compris.", "No te he entendido."), true);
      return;
    case DictationSessionStatusFailureDisabled:
      enter_error(T("Dettatura non disponibile.\nControlla le impostazioni dell'orologio.", "Dictation unavailable.\nCheck the watch settings.", "Diktat nicht verfügbar.\nPrüfe die Einstellungen der Uhr.", "Dictée indisponible.\nVérifie les réglages de la montre.", "Dictado no disponible.\nRevisa los ajustes del reloj."), false);
      return;
    default:
      enter_error(T("Dettatura non disponibile.\nControlla le impostazioni dell'orologio.", "Dictation unavailable.\nCheck the watch settings.", "Diktat nicht verfügbar.\nPrüfe die Einstellungen der Uhr.", "Dictée indisponible.\nVérifie les réglages de la montre.", "Dictado no disponible.\nRevisa los ajustes del reloj."), false);
      return;
  }
}

static void retry_hello(void) {
  if (!connection_service_peek_pebble_app_connection()) {
    enter_no_link();
    return;
  }
  select_cancel();
  set_text("");
  set_state(STATE_BUSY, "Controllo");
  if (send_cmd(CMD_HELLO, NULL)) {
    arm_watchdog(55000);
  } else {
    enter_check(T("Il telefono non risponde.", "Phone not responding.", "Telefon antwortet nicht.", "Le téléphone ne répond pas.", "El teléfono no responde."));
  }
}

// ---- the phone goes away and comes back ----
// A short gap is normal and is not shown. After a longer one the wait is over: say so at once instead
// of leaving the user in front of it, and start again without a press when the phone is back.

static void link_check(void *data) {
  s_link_timer = NULL;
  bool connected = connection_service_peek_pebble_app_connection();
  if (!connected && s_state == STATE_BUSY) {
    cancel_watchdog();
    enter_no_link();
  } else if (connected && s_state == STATE_ERROR && s_no_link) {
    retry_hello();  // only asks how things are: it never sends a message again
  }
}

static void link_changed(bool connected) {
  if (s_link_timer) app_timer_cancel(s_link_timer);
  s_link_timer = app_timer_register(connected ? LINK_BACK_MS : LINK_LOST_MS, link_check, NULL);
}

static void start_dictation(void) {
  if (s_state == STATE_BUSY || s_state == STATE_ASKING) {
    vibes_short_pulse();
    return;
  }
  if (s_state == STATE_SETUP) {  // "Ricontrolla": ask the phone again whether the login is done
    retry_hello();
    return;
  }
  if (!connection_service_peek_pebble_app_connection()) {
    enter_error(T("Telefono non collegato.", "Phone not connected.", "Telefon nicht verbunden.", "Téléphone non connecté.", "Teléfono no conectado."), true);
    return;
  }
  // A new session each time: a reused one is what tends to come back "not available".
  if (s_dictation) dictation_session_destroy(s_dictation);
  s_dictation = dictation_session_create(1024, dictation_done, NULL);
  if (!s_dictation || dictation_session_start(s_dictation) != DictationSessionStatusSuccess) {
    enter_error(T("Dettatura non disponibile.\nControlla le impostazioni dell'orologio.", "Dictation unavailable.\nCheck the watch settings.", "Diktat nicht verfügbar.\nPrüfe die Einstellungen der Uhr.", "Dictée indisponible.\nVérifie les réglages de la montre.", "Dictado no disponible.\nRevisa los ajustes del reloj."), false);
  }
}

// ---- choosing a Bot ----

// Changing Bot is local and instant. Once the choice settles the phone is told, in silence, so it can
// look for a new answer; if that fails nothing breaks, because every command names its Bot.
static void select_send(void *data) {
  s_select_timer = NULL;
  s_select_tries++;
  if (!send_cmd(CMD_SELECT, s_agent_ids[s_agent_index]) && s_select_tries < 3) select_later(1000);
}

static void select_later(uint32_t ms) {
  if (s_select_timer) app_timer_cancel(s_select_timer);
  s_select_timer = app_timer_register(ms, select_send, NULL);
}

// Do not lose the choice when leaving within SELECT_DELAY_MS.
static void select_flush(void) {
  if (!s_select_timer) return;
  app_timer_cancel(s_select_timer);
  select_send(NULL);
}

static void choose_agent(int row, int direction) {
  if (row < 0 || row >= s_agent_count) return;
  scene_ring_to(row, direction);
  if (row == s_agent_index && s_state == STATE_READY) {
    s_home = true;
    show_body();
    refresh();
    return;  // same Bot: no new network round
  }
  s_agent_index = row;
  strncpy(s_agent, s_agents[row], sizeof(s_agent) - 1);
  s_agent[sizeof(s_agent) - 1] = '\0';
  s_bot = s_agent_bots[row] & 3;
  s_home = true;
  s_text[0] = '\0';
  s_picked = true;
  s_select_tries = 0;
  cancel_watchdog();
  light_enable_interaction();
  select_later(SELECT_DELAY_MS);
  set_state(STATE_READY, "Premi per parlare");
}

// ---- gestures ----

//  Screen       tap                              vertical pan / swipe    swipe right   button twin
//  Home         ☰ Bot = list; Bot / Parla = speak  swipe up/down = Bot    leave app     UP/DOWN, SELECT, BACK
//  Answer       mic slot or Bot avatar = speak     up/down = page          back to Bot   UP/DOWN, SELECT, BACK
//  Error/login  action label / retry = go          pages if long text      back/leave    SELECT, BACK
//  Invio/Attesa -                                  -                       leave app     BACK
//  Touch long press (700 ms, cancelled past 12 px) = SELECT long: list on Home; no action on Answer.
//  Gesture thresholds: tap = acknowledged tap only on release; pan page/bot change = 24 px or 350 px/s;
//  swipe right = fast right flick recognised by the system; tap is ignored for 120 ms after pan/swipe.
//  On Answer the mic slot is x=156..199, y=92..135: a drag or swipe cancels the tap, so scrolling never
//  starts a dictation.

static void menu_open(void) {
  if (s_state == STATE_BUSY || s_state == STATE_SETUP || s_agent_count == 0) {
    vibes_short_pulse();
    return;
  }
  s_list = true;
  s_list_row = s_agent_index;
  scene_ring_to(s_list_row, 0);
  show_body();
  refresh();
}

static void menu_close(int row) {
  s_list = false;
  if (row >= 0) {
    choose_agent(row, 0);
  } else {
    scene_ring_to(s_agent_index, 0);
    show_body();
    refresh();
  }
}

static void list_move(int rows) {
  int row = s_list_row + rows;
  if (row < 0) row = 0;
  if (row > s_agent_count - 1) row = s_agent_count - 1;
  if (row == s_list_row) {
    vibes_short_pulse();
    return;
  }
  s_list_row = row;
  light_enable_interaction();
  scene_ring_to(row, 0);
}

static void to_home(void) {
  s_home = true;
  if (s_state != STATE_READY) {
    set_state(STATE_READY, "Premi per parlare");
  } else {
    show_body();
    refresh();
  }
}

static void go_back(void) {
  if (s_list) {
    menu_close(-1);
    return;
  }
  select_flush();
  if (screen_now() == SCR_ANSWER) {
    to_home();
    return;
  }
  if (s_state == STATE_ERROR) {
    s_home = true;
    s_text[0] = '\0';
    set_state(STATE_READY, "Premi per parlare");
    return;
  }
  window_stack_pop(true);
}

static void error_action(void) {
  if (s_state == STATE_ERROR) {
    if (s_error_action == ERR_MENU) {
      if (s_agent_count > 0) menu_open();
      else vibes_short_pulse();
      return;
    }
    if (s_error_action == ERR_HELLO) {
      retry_hello();
      return;
    }
    if (s_error_action == ERR_HOME) {
      s_home = true;
      s_text[0] = '\0';
      set_state(STATE_READY, "Premi per parlare");
      return;
    }
  }
  start_dictation();
}

static void switch_agent(int delta) {
  if (s_list) {
    list_move(delta);
    return;
  }
  if (s_state != STATE_READY || card_mode() || s_agent_count <= 1) {
    vibes_short_pulse();
    return;
  }
  int row = s_agent_index + delta;
  if (row < 0) row = s_agent_count - 1;
  if (row >= s_agent_count) row = 0;
  if (row == s_agent_index) {
    vibes_short_pulse();
    return;
  }
  choose_agent(row, delta);
}

static void run_action(int action, bool down) {
  switch (action) {
    case UI_ACT_MENU: menu_open(); break;
    case UI_ACT_SPEAK:
      if (s_state == STATE_ASKING) { vibes_short_pulse(); break; }
      start_dictation();
      break;
    case UI_ACT_RETRY: error_action(); break;
    case UI_ACT_BOT_PREV: switch_agent(-1); break;
    case UI_ACT_BOT_NEXT: switch_agent(1); break;
    case UI_ACT_LIST_PICK: menu_close(s_list_row); break;
    case UI_ACT_PAGE_PREV: goto_page(current_page() - 1, true); break;
    case UI_ACT_PAGE_NEXT: goto_page(current_page() + 1, true); break;
    default: break;
  }
  (void)down;
}

static void action_updown(bool down) {
  run_action(ui_move_action(screen_now(), down ? 1 : 0, scrollable() ? 1 : 0), down);
}

static void action_select(void) {
  int action = ui_select_action(screen_now());
  if (action == UI_ACT_NONE) vibes_short_pulse();
  else run_action(action, false);
}

static void select_click(ClickRecognizerRef recognizer, void *context) {
  action_select();
}

static void run_long_action(int action) {
  if (action == UI_ACT_MENU) menu_open();
}

static void select_long(ClickRecognizerRef recognizer, void *context) {
  run_long_action(ui_long_action(screen_now()));
}

static void move_click(ClickRecognizerRef recognizer, void *context) {
  bool down = click_recognizer_get_button_id(recognizer) == BUTTON_ID_DOWN;
  action_updown(down);
}

static void back_click(ClickRecognizerRef recognizer, void *context) {
  go_back();
}

static void click_config(void *context) {
  window_single_click_subscribe(BUTTON_ID_SELECT, select_click);
  window_long_click_subscribe(BUTTON_ID_SELECT, 700, select_long, NULL);
  window_single_repeating_click_subscribe(BUTTON_ID_UP, REPEAT_MS, move_click);
  window_single_repeating_click_subscribe(BUTTON_ID_DOWN, REPEAT_MS, move_click);
  window_single_click_subscribe(BUTTON_ID_BACK, back_click);
}

static void tap_action(GPoint p) {
  int scr = screen_now();
  if (scr == SCR_LIST) {
    int row = ui_list_row(s_list_row, s_agent_count, p.y);
    if (row >= 0) menu_close(row);
    return;
  }
  int action = ui_tap_action(scr, p.x, p.y, s_agent_count);
  if (action == UI_ACT_NONE) return;
  if (action == UI_ACT_SPEAK && s_state == STATE_ASKING) return;
  run_action(action, action == UI_ACT_BOT_NEXT || action == UI_ACT_PAGE_NEXT);
}

static void tap_block_clear_cb(void *data) {
  s_tap_timer = NULL;
  s_tap_blocked = false;
}

static void tap_block(uint32_t ms) {
  if (s_tap_timer) {
    app_timer_cancel(s_tap_timer);
    s_tap_timer = NULL;
  }
  s_tap_blocked = true;
  s_tap_timer = app_timer_register(ms, tap_block_clear_cb, NULL);
}

static void tap_block_now(void) {
  if (s_tap_timer) {
    app_timer_cancel(s_tap_timer);
    s_tap_timer = NULL;
  }
  s_tap_blocked = true;
}

static void long_timer_cb(void *data) {
  s_long_timer = NULL;
  if (!s_touch_down || window_stack_get_top_window() != s_window) return;
  int action = ui_long_action(screen_now());
  if (action != UI_ACT_NONE) {
    s_long_fired = true;
    tap_block_now();
    run_long_action(action);
  }
}

static void long_cancel(void) {
  if (s_long_timer) {
    app_timer_cancel(s_long_timer);
    s_long_timer = NULL;
  }
}

static void raw_touch_handler(const TouchEvent *event, void *context) {
  if (!event || event->non_navigational) return;
  if (window_stack_get_top_window() != s_window) {
    // A long press can open the Bot list while the finger is still down: the liftoff then arrives
    // over the menu window. End the gesture here, otherwise the tap block would stay on forever.
    if (event->type == TouchEvent_Liftoff && (s_touch_down || s_long_fired)) {
      s_touch_down = false;
      s_long_fired = false;
      long_cancel();
      tap_block(TAP_BLOCK_MS);
    }
    return;
  }
  switch (event->type) {
    case TouchEvent_Touchdown:
      s_touch_down = true;
      s_long_fired = false;
      s_touch_start = GPoint(event->x, event->y);
      long_cancel();
      s_long_timer = app_timer_register(LONG_PRESS_MS, long_timer_cb, NULL);
      break;
    case TouchEvent_PositionUpdate: {
      int dx = event->x - s_touch_start.x;
      int dy = event->y - s_touch_start.y;
      if (dx * dx + dy * dy > LONG_MOVE_PX * LONG_MOVE_PX) long_cancel();
      break;
    }
    case TouchEvent_Liftoff:
      s_touch_down = false;
      long_cancel();
      if (s_long_fired) {
        s_long_fired = false;
        tap_block(TAP_BLOCK_MS);
      }
      break;
  }
}

static void tap_handler(const Recognizer *recognizer, RecognizerEvent event) {
  if (event != RecognizerEvent_Completed) return;
  if (s_tap_blocked) return;
  GPoint p = tap_recognizer_get_tap_point(recognizer);
  tap_action(p);
}

static void pan_handler(const Recognizer *recognizer, RecognizerEvent event) {
  switch (event) {
    case RecognizerEvent_Started:
      tap_block_now();
      break;
    case RecognizerEvent_Completed: {
      GPoint d = pan_recognizer_get_total_delta(recognizer);
      GPoint v = pan_recognizer_get_velocity(recognizer);
      tap_block(TAP_BLOCK_MS);
      int action = ui_pan_action(screen_now(), d.y, v.y, scrollable() ? 1 : 0);
      if (action != UI_ACT_NONE && s_list) list_move(ui_list_drag(d.y ? d.y : v.y));
      else if (action != UI_ACT_NONE) run_action(action, true);
      break;
    }
    case RecognizerEvent_Cancelled:
      tap_block(TAP_BLOCK_MS);
      break;
    default:
      break;
  }
}

static void swipe_handler(const Recognizer *recognizer, RecognizerEvent event) {
  if (event == RecognizerEvent_Completed) {
    tap_block(TAP_BLOCK_MS);
    go_back();
  }
}

// ---- main window ----

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  GRect b = layer_get_bounds(root);
  window_set_background_color(window, GColorWhite);

  s_status_bar = status_bar_layer_create();
  status_bar_layer_set_colors(s_status_bar, GColorWhite, GColorBlack);
  status_bar_layer_set_separator_mode(s_status_bar, StatusBarLayerSeparatorModeNone);
  Layer *sbl = status_bar_layer_get_layer(s_status_bar);
  layer_set_frame(sbl, GRect(0, 0, b.size.w, STATUS_BAR_LAYER_HEIGHT));

  layer_add_child(root, scene_create_back(b));  // slashes, under the page text

  s_scroll = scroll_layer_create(GRect(ANSWER_X, ANSWER_Y, ANSWER_W, ANSWER_PAGE_H));
  scroll_layer_set_shadow_hidden(s_scroll, true);
  s_body = text_layer_create(GRect(0, 0, ANSWER_W, 8000));
  text_layer_set_background_color(s_body, GColorClear);
  text_layer_set_text_color(s_body, GColorBlack);
  text_layer_set_overflow_mode(s_body, GTextOverflowModeWordWrap);
  scroll_layer_add_child(s_scroll, text_layer_get_layer(s_body));
  layer_add_child(root, scroll_layer_get_layer(s_scroll));
  s_mask = layer_create(GRect(ANSWER_X, ANSWER_Y, ANSWER_W, 8));
  layer_set_update_proc(s_mask, mask_draw);
  layer_add_child(root, s_mask);
  layer_set_hidden(scroll_layer_get_layer(s_scroll), true);
  layer_set_hidden(s_mask, true);
  measure_lines();

  // The shapes travel over the page text and under the clock.
  s_stage = scene_create(b);
  layer_add_child(root, s_stage);
  layer_add_child(root, scene_create_ink(b));
  layer_add_child(root, sbl);
  window_set_click_config_provider(window, click_config);

  // Touch: opt-in system navigation is enabled in init; this window takes over with the official
  // recognizers (system bridge disabled).
  window_set_touch_bridge_disabled(window, true);
  window_attach_recognizer(window, tap_recognizer_create(tap_handler, NULL));
  window_attach_recognizer(window, pan_recognizer_create(pan_handler, NULL, PanAxis_Vertical));
  window_attach_recognizer(window, swipe_recognizer_create(swipe_handler, NULL, SwipeDirection_Right));
  touch_service_subscribe(raw_touch_handler, NULL);

  app_focus_service_subscribe(focus_changed);
  backlight_service_subscribe(backlight_changed);
  connection_service_subscribe((ConnectionHandlers){.pebble_app_connection_handler = link_changed});

  if (!connection_service_peek_pebble_app_connection()) {
    enter_no_link();
  } else {
    set_state(STATE_BUSY, "Mi collego");
    arm_watchdog(55000);
  }
}

static void window_appear(Window *window) {
  // Returning from the Bot list: forget any pending gesture or tap block from before the menu.
  if (s_tap_timer) {
    app_timer_cancel(s_tap_timer);
    s_tap_timer = NULL;
  }
  s_tap_blocked = false;
  s_touch_down = false;
  s_long_fired = false;
  long_cancel();
}

static void window_unload(Window *window) {
  stop_timers();
  touch_service_unsubscribe();
  app_focus_service_unsubscribe();
  backlight_service_unsubscribe();
  connection_service_unsubscribe();
  if (s_status_bar) {
    status_bar_layer_destroy(s_status_bar);
    s_status_bar = NULL;
  }
  text_layer_destroy(s_body);
  scroll_layer_destroy(s_scroll);
  layer_destroy(s_mask);
  scene_destroy();
  s_mask = NULL;
  s_body = NULL;
  s_scroll = NULL;
  s_stage = NULL;
}

static void init(void) {
  if (persist_exists(PERSIST_SETTINGS)) {
    int secs = persist_read_int(PERSIST_SETTINGS) & 0xFFFF;  // older builds set a tint bit; ignored now
    s_light_secs = secs <= 600 ? secs : 60;
  }
  if (persist_read_data(PERSIST_LANG, &s_lang, sizeof(s_lang)) != sizeof(s_lang) || s_lang >= LANG_COUNT) s_lang = system_lang();
  if (persist_exists(PERSIST_STYLE)) scene_style(persist_read_int(PERSIST_STYLE), false);
  app_message_register_inbox_received(inbox_received);
  app_message_register_outbox_failed(outbox_failed);
  app_message_open(2560, 1280);
  app_touch_navigation_enable(true);

  s_window = window_create();
  window_set_window_handlers(s_window, (WindowHandlers){.load = window_load, .appear = window_appear, .unload = window_unload});
  window_stack_push(s_window, true);
}

static void deinit(void) {
  stop_timers();
  if (s_dictation) dictation_session_destroy(s_dictation);
  window_destroy(s_window);
}

int main(void) {
  init();
  app_event_loop();
  deinit();
}
