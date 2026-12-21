// OpenBot for Pebble Time 2: tap or press, speak, read the agent's reply.
// All networking and encryption happen in PebbleKit JS on the phone; this file is only the UI.
// Look (design-v4/rubrica): pastel mascot, white background, native StatusBarLayer and ActionBarLayer,
// native MenuLayer for the Bot list, system Gothic fonts, one blue action label, answers in pages.
// Touch uses the official recognizers (tap, vertical pan, swipe right) and TouchService raw
// events only for the optional long press (700 ms, cancels after 12 px of movement).
// Every gesture has a button twin and is documented next to its handler.
#include <pebble.h>
#include <ctype.h>
#include <stdio.h>
#include <string.h>
#include <time.h>
#include "sprites.h"
#include "ui_logic.h"

// Keep in sync with STATE and CMD in js/src/index.js.
enum { STATE_SETUP = 0, STATE_READY, STATE_BUSY, STATE_REPLY, STATE_ERROR, STATE_ASKING };
enum { CMD_HELLO = 1, CMD_SEND = 2, CMD_SELECT = 3 };

enum { SCR_HOME = UI_SCR_HOME, SCR_LISTEN = UI_SCR_LISTEN, SCR_WAIT = UI_SCR_WAIT,
       SCR_ANSWER = UI_SCR_ANSWER, SCR_ERROR = UI_SCR_ERROR, SCR_SETUP = UI_SCR_SETUP };

#define SCREEN_W 200
#define CONTENT_W 166
#define ACTION_W 34
#define MAX_AGENTS 20
#define NAME_LEN 64
#define ID_LEN 96
#define TEXT_LEN 1800
#define PERSIST_SETTINGS 1

// Rubrica vocale layout (design-v4/rubrica/NOTE.md): pastel mascot, professional interface.
#define ANSWER_X 8
#define ANSWER_W 146
#define ANSWER_Y 66
#define ANSWER_PAGE_H 144
#define MSG_ERR_Y 102
#define MSG_SETUP_Y 92
#define ACTION_Y 196
#define HOME_PRALA_Y 178
#define WAIT_LABEL_Y 113

// Durations, distances and thresholds (declared in docs-COMANDI.md).
#define PAGE_ANIM_MS 180
#define PAGE_ANIM_PX 24
#define CARD_ANIM_MS 80
#define CARD_ANIM_PX 24
#define DASH_ANIM_MS 300
#define LONG_PRESS_MS UI_LONG_PRESS_MS
#define LONG_MOVE_PX UI_LONG_MOVE_PX
#define PAN_FAR_PX UI_PAN_FAR_PX
#define PAN_FLICK_PX_S UI_PAN_FLICK_PX_S
#define TAP_BLOCK_MS 120

// Palette: system white/black, accent #0055AA, gray only for the decorative scroll track.
#define C_BLUE GColorFromHEX(0x0055AA)
#define C_GRAY GColorFromHEX(0xAAAAAA)

static Window *s_window;
static Layer *s_stage;
static Layer *s_answer_mask, *s_err_mask;
static StatusBarLayer *s_status_bar;
static ActionBarLayer *s_action_bar;
static ScrollLayer *s_scroll;
static TextLayer *s_body;
static DictationSession *s_dictation;

static AppTimer *s_dash_timer, *s_watchdog, *s_light_timer;
static time_t s_watchdog_deadline;
static AppTimer *s_tap_timer, *s_long_timer;
static GBitmap *s_mascot[4][4];   // per Bot: 0=44 Home, 1=32 Invio/Attesa, 2=24 Answer/list, 3=24 selected
static GBitmap *s_icon_up, *s_icon_down, *s_icon_mic, *s_icon_retry, *s_icon_back;
static GBitmap *s_warn, *s_lock;
static GBitmap *s_bar_icon[3];

static Animation *s_page_anim;
static int s_page_from_off, s_page_to_off;
static PropertyAnimation *s_card_pa;

static Window *s_menu_window;
static MenuLayer *s_menu;
static StatusBarLayer *s_menu_status;
static Layer *s_menu_header;

static int s_state = -1;      // -1 before the first set_state (so the first one counts as a change)
static bool s_home;           // showing the Bot home instead of the last answer
enum { ERR_RETRY = 0, ERR_HOME, ERR_MENU, ERR_HELLO };
static int s_error_action = ERR_RETRY;  // error screen action (Riprova/Torna al Bot/Scegli Bot/Ricontrolla)
static int s_dash;            // active dash 0..2 on Invio/Attesa
static int s_card_dy;         // how far below its place the answer text still is
static int s_page_h = 144;    // height of one page of text, a whole number of lines
static int s_lh24 = 24, s_lh18 = 21;  // measured line heights (24 regular, 18 bold)
static int s_page;            // current page, 0-based
static bool s_tap_blocked;
static bool s_touch_down, s_long_fired;
static GPoint s_touch_start;

static char s_text[TEXT_LEN] = "";
static char s_status[64] = "Mi collego";
static char s_agent[NAME_LEN] = "OpenBot";
static char s_agents[MAX_AGENTS][NAME_LEN];
static uint8_t s_agent_bots[MAX_AGENTS];
static int s_bot;
static char s_agent_ids[MAX_AGENTS][ID_LEN];
static int s_agent_count, s_agent_index;
static char s_menu_name[NAME_LEN + 8];
static char s_stage_name[NAME_LEN + 8];

// Light while waiting (see docs-LUCE.md).
static int s_light_secs = 60;
static bool s_light_held;

// ---- state helpers ----

static bool has_text(void) { return s_text[0] != '\0'; }
static bool card_mode(void) {
  if (s_state == STATE_REPLY || s_state == STATE_ASKING) return true;
  return s_state == STATE_READY && has_text() && !s_home;
}

static int screen_now(void) {
  if (s_state == STATE_BUSY) return strcmp(s_status, "Invio") == 0 ? SCR_LISTEN : SCR_WAIT;
  if (s_state == STATE_ERROR) return SCR_ERROR;
  if (s_state == STATE_SETUP) return SCR_SETUP;
  if (s_state == STATE_READY) return (has_text() && !s_home) ? SCR_ANSWER : SCR_HOME;
  if (s_state == STATE_REPLY || s_state == STATE_ASKING) return SCR_ANSWER;
  return SCR_WAIT;
}

static int scroll_total(void) { return scroll_layer_get_content_size(s_scroll).h; }
static int page_count(void) { return s_page_h > 0 ? (scroll_total() + s_page_h - 1) / s_page_h : 1; }
static bool scrollable(void) { return page_count() > 1; }
static int current_page(void) {
  int pages = page_count();
  int p = s_page;
  if (p < 0) p = 0;
  if (p > pages - 1) p = pages - 1;
  return p;
}

// ---- assets: pastel mascot at 44/32/24 px and system ActionBar icons ----

static void load_assets(void) {
  for (int b = 0; b < 4; b++) {
    for (int i = 0; i < 4; i++) {
      if (!s_mascot[b][i]) s_mascot[b][i] = gbitmap_create_with_resource(SPRITE_BOT[b][i]);
    }
  }
  if (!s_icon_up) s_icon_up = gbitmap_create_with_resource(RESOURCE_ID_ICON_UP);
  if (!s_icon_down) s_icon_down = gbitmap_create_with_resource(RESOURCE_ID_ICON_DOWN);
  if (!s_icon_mic) s_icon_mic = gbitmap_create_with_resource(RESOURCE_ID_ICON_MIC);
  if (!s_icon_retry) s_icon_retry = gbitmap_create_with_resource(RESOURCE_ID_ICON_RETRY);
  if (!s_icon_back) s_icon_back = gbitmap_create_with_resource(RESOURCE_ID_ICON_BACK);
  if (!s_warn) s_warn = gbitmap_create_with_resource(RESOURCE_ID_WARN);
  if (!s_lock) s_lock = gbitmap_create_with_resource(RESOURCE_ID_LOCK);
}

static void draw_bitmap(GContext *ctx, const GBitmap *bm, GRect where) {
  if (!bm) return;
  graphics_context_set_compositing_mode(ctx, GCompOpSet);
  graphics_draw_bitmap_in_rect(ctx, bm, where);
  graphics_context_set_compositing_mode(ctx, GCompOpAssign);
}

static void draw_mascot(GContext *ctx, GRect where, int size_index) {
  draw_bitmap(ctx, s_mascot[s_bot & 3][size_index], where);
}

// ---- drawing helpers ----

static void draw_text(GContext *ctx, const char *text, const char *font, GRect r, GTextAlignment align, GColor color) {
  graphics_context_set_text_color(ctx, color);
  graphics_draw_text(ctx, text, fonts_get_system_font(font), r, GTextOverflowModeTrailingEllipsis, align, NULL);
}

// Truncate with an ellipsis until the text fits max_w in this font (UTF-8 aware).
static void trim_text(char *out, size_t out_sz, const char *in, const char *font_key, int max_w) {
  GFont f = fonts_get_system_font(font_key);
  snprintf(out, out_sz, "%s", in);
  GSize s = graphics_text_layout_get_content_size(out, f, GRect(0, 0, 1000, 100), GTextOverflowModeFill, GTextAlignmentLeft);
  if (s.w <= max_w) return;
  size_t len = strlen(out);
  char tmp[NAME_LEN + 8];
  while (len > 0) {
    len--;
    while (len > 0 && ((unsigned char)out[len] & 0xC0) == 0x80) len--;
    out[len] = '\0';
    snprintf(tmp, sizeof(tmp), "%s\xE2\x80\xA6", out);
    GSize ts = graphics_text_layout_get_content_size(tmp, f, GRect(0, 0, 1000, 100), GTextOverflowModeFill, GTextAlignmentLeft);
    if (ts.w <= max_w) {
      snprintf(out, out_sz, "%s", tmp);
      return;
    }
  }
  snprintf(out, out_sz, "\xE2\x80\xA6");
}

static void draw_action_label(GContext *ctx, const char *label, int content_w) {
  draw_text(ctx, label, FONT_KEY_GOTHIC_18_BOLD, GRect(0, ACTION_Y - 12, content_w, 26), GTextAlignmentCenter, C_BLUE);
}

// ---- layout / chrome ----

static void answer_mask_draw(Layer *layer, GContext *ctx) {
  graphics_context_set_fill_color(ctx, GColorWhite);
  graphics_fill_rect(ctx, layer_get_bounds(layer), 0, GCornerNone);
}

static void relayout(void) {
  if (!s_scroll || !s_body) return;
  GRect view;
  int scr = screen_now();
  if (scr == SCR_ANSWER) {
    GFont f = fonts_get_system_font(FONT_KEY_GOTHIC_24);
    int lh = s_lh24 > 0 ? s_lh24 : 24;
    int lines = ANSWER_PAGE_H / lh;
    if (lines < 1) lines = 1;
    s_page_h = lines * lh;
    text_layer_set_font(s_body, f);
    text_layer_set_text_alignment(s_body, GTextAlignmentLeft);
    view = GRect(ANSWER_X, ANSWER_Y, ANSWER_W, s_page_h);
  } else if (s_state == STATE_ERROR) {
    GFont f24 = fonts_get_system_font(FONT_KEY_GOTHIC_24_BOLD);
    GSize sz = graphics_text_layout_get_content_size(s_text, f24, GRect(0, 0, 154, 2000),
                                                     GTextOverflowModeWordWrap, GTextAlignmentCenter);
    const char *fk;
    if (sz.h <= 60) {
      // Up to two lines of Gothic 24 Bold fit in one page (error box y=102..162).
      fk = FONT_KEY_GOTHIC_24_BOLD;
      s_page_h = 60;
    } else {
      fk = FONT_KEY_GOTHIC_18_BOLD;
      int lines = 3;
      if (lines * s_lh18 > 88) lines = 88 / s_lh18;
      if (lines < 1) lines = 1;
      s_page_h = lines * s_lh18;
    }
    text_layer_set_font(s_body, fonts_get_system_font(fk));
    text_layer_set_text_alignment(s_body, GTextAlignmentCenter);
    view = GRect(6, MSG_ERR_Y, 154, s_page_h);
  } else if (s_state == STATE_SETUP) {
    int lh = s_lh18;
    int lines = 74 / lh;
    if (lines < 1) lines = 1;
    s_page_h = lines * lh;
    text_layer_set_font(s_body, fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD));
    text_layer_set_text_alignment(s_body, GTextAlignmentCenter);
    view = GRect(12, MSG_SETUP_Y, 142, s_page_h);
  } else {
    s_page_h = 144;
    view = GRect(ANSWER_X, ANSWER_Y, ANSWER_W, s_page_h);
  }
  layer_set_frame(scroll_layer_get_layer(s_scroll), view);
  bool show = scr == SCR_ANSWER || s_state == STATE_ERROR || s_state == STATE_SETUP;
  layer_set_hidden(scroll_layer_get_layer(s_scroll), !show);
  if (s_answer_mask) layer_set_hidden(s_answer_mask, scr != SCR_ANSWER);
  if (s_err_mask) layer_set_hidden(s_err_mask, scr != SCR_ERROR);
}

static void update_action_bar(void) {
  if (!s_action_bar || !s_status_bar) return;
  int scr = screen_now();
  bool bar = scr == SCR_HOME || scr == SCR_ANSWER || scr == SCR_ERROR || scr == SCR_SETUP;
  int16_t width = bar ? CONTENT_W : SCREEN_W;
  Layer *sl = status_bar_layer_get_layer(s_status_bar);
  GRect sf = layer_get_frame(sl);
  if (sf.size.w != width) {
    sf.size.w = width;
    layer_set_frame(sl, sf);
    layer_mark_dirty(sl);
  }
  Layer *al = action_bar_layer_get_layer(s_action_bar);
  layer_set_hidden(al, !bar);
  GBitmap *up = NULL, *sel = NULL, *down = NULL;
  if (bar) {
    if (scr == SCR_HOME) {
      if (s_agent_count > 1) {
        up = s_icon_up;
        down = s_icon_down;
      }
      sel = s_icon_mic;
    } else if (scr == SCR_ANSWER) {
      int pages = page_count(), page = current_page();
      if (page > 0) up = s_icon_up;
      if (page + 1 < pages) down = s_icon_down;
      sel = s_state == STATE_ASKING ? NULL : s_icon_mic;
    } else if (scr == SCR_ERROR || scr == SCR_SETUP) {
      int pages = page_count(), page = current_page();
      if (pages > 1) {
        if (page > 0) up = s_icon_up;
        if (page + 1 < pages) down = s_icon_down;
      }
      sel = s_icon_retry;
      // "Torna al Bot" uses a white left arrow (no retry arrow: the message was not sent twice);
      // "Scegli Bot" opens the list and has no centre icon.
      if (scr == SCR_ERROR && s_error_action == ERR_HOME) sel = s_icon_back;
      else if (scr == SCR_ERROR && s_error_action == ERR_MENU) sel = NULL;
    }
  }
  GBitmap *want[3] = {up, sel, down};
  ButtonId ids[3] = {BUTTON_ID_UP, BUTTON_ID_SELECT, BUTTON_ID_DOWN};
  for (int i = 0; i < 3; i++) {
    if (s_bar_icon[i] != want[i]) {
      s_bar_icon[i] = want[i];
      action_bar_layer_set_icon(s_action_bar, ids[i], want[i]);
    }
  }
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
  BatteryChargeState battery = battery_state_service_peek();
  if (!battery.is_charging && battery.charge_percent < 20) return;  // low battery: leave the light alone
  light_enable(true);
  s_light_held = true;
  s_light_timer = app_timer_register((uint32_t)s_light_secs * 1000, light_expired, NULL);
}

static void light_answer(void) {
  light_release();
  light_enable_interaction();  // neutral light with the user's own backlight time; no per-Bot colour
}

static void light_all_off(void) {
  light_release();
}

static void focus_changed(bool in_focus) {
  if (!in_focus) {
    light_release();  // a notification or dictation took the screen
  } else if (s_state == STATE_BUSY) {
    light_hold();
  }
}

static void settings_apply(int secs, bool save) {
  s_light_secs = secs;
  if (save) persist_write_int(PERSIST_SETTINGS, secs);
  if (s_state == STATE_BUSY) {
    light_release();
    light_hold();
  }
}

// ---- animations (native Animation / PropertyAnimation) ----

static void card_anim_cancel(void) {
  if (s_card_pa) {
    PropertyAnimation *pa = s_card_pa;
    s_card_pa = NULL;
    animation_unschedule(property_animation_get_animation(pa));
    property_animation_destroy(pa);
  }
  s_card_dy = 0;
}

static void card_anim_stopped(Animation *animation, bool finished, void *context) {
  if (!s_card_pa || animation != property_animation_get_animation(s_card_pa)) return;
  PropertyAnimation *pa = s_card_pa;
  s_card_pa = NULL;
  s_card_dy = 0;
  if (s_body) {
    GRect f = layer_get_frame(text_layer_get_layer(s_body));
    f.origin.y = 0;
    layer_set_frame(text_layer_get_layer(s_body), f);
  }
  property_animation_destroy(pa);
}

static void start_card_anim(void) {
  card_anim_cancel();
  if (!card_mode() || !s_body) return;
  Layer *tl = text_layer_get_layer(s_body);
  GRect cur = layer_get_frame(tl);
  GRect from = GRect(cur.origin.x, CARD_ANIM_PX, cur.size.w, cur.size.h);
  GRect to = GRect(cur.origin.x, 0, cur.size.w, cur.size.h);
  s_card_dy = CARD_ANIM_PX;
  layer_set_frame(tl, from);
  PropertyAnimation *pa = property_animation_create_layer_frame(tl, &from, &to);
  if (!pa) {
    layer_set_frame(tl, to);
    s_card_dy = 0;
    return;
  }
  Animation *a = property_animation_get_animation(pa);
  animation_set_duration(a, CARD_ANIM_MS);
  animation_set_curve(a, AnimationCurveEaseOut);
  animation_set_handlers(a, (AnimationHandlers){.stopped = card_anim_stopped}, NULL);
  s_card_pa = pa;
  animation_schedule(a);
}

static void page_anim_cancel(bool settle) {
  if (s_page_anim) {
    Animation *a = s_page_anim;
    s_page_anim = NULL;
    animation_unschedule(a);
    animation_destroy(a);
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
  animation_destroy(animation);
  update_action_bar();
  if (s_stage) layer_mark_dirty(s_stage);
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
    int dir = page > old ? 1 : -1;
    int start_off = target_off + (dir > 0 ? PAGE_ANIM_PX : -PAGE_ANIM_PX);
    scroll_layer_set_content_offset(s_scroll, GPoint(0, start_off), false);
    Animation *a = animation_create();
    if (a) {
      static const AnimationImplementation impl = {.update = page_anim_update};
      animation_set_implementation(a, &impl);
      animation_set_duration(a, PAGE_ANIM_MS);
      animation_set_curve(a, AnimationCurveEaseOut);
      animation_set_handlers(a, (AnimationHandlers){.stopped = page_anim_stopped}, NULL);
      s_page_anim = a;
      s_page_from_off = start_off;
      s_page_to_off = target_off;
      animation_schedule(a);
    } else {
      scroll_layer_set_content_offset(s_scroll, GPoint(0, target_off), false);
    }
  }
  update_action_bar();
  if (s_stage) layer_mark_dirty(s_stage);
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

static void set_body(const char *text) {
  if (!s_scroll || !s_body) return;
  if (text != s_text) {
    strncpy(s_text, text, sizeof(s_text) - 1);
    s_text[sizeof(s_text) - 1] = '\0';
  }
  page_anim_cancel(false);
  s_page = 0;
  relayout();
  GRect bounds = layer_get_bounds(scroll_layer_get_layer(s_scroll));
  text_layer_set_size(s_body, GSize(bounds.size.w, 8000));
  text_layer_set_text(s_body, s_text);
  GSize size = text_layer_get_content_size(s_body);
  int pages = (size.h + s_page_h - 1) / s_page_h;
  if (pages < 1) pages = 1;
  int content_h = pages * s_page_h;
  text_layer_set_size(s_body, GSize(bounds.size.w, content_h));
  layer_set_frame(text_layer_get_layer(s_body), GRect(0, s_card_dy, bounds.size.w, content_h));
  scroll_layer_set_content_size(s_scroll, GSize(bounds.size.w, content_h));
  scroll_layer_set_content_offset(s_scroll, GPointZero, false);
  update_action_bar();
  if (s_stage) layer_mark_dirty(s_stage);
}

// ---- dash progress on Invio / Attesa (design-v4/rubrica: one blue dash every 300 ms) ----

static void dash_tick(void *data) {
  s_dash_timer = NULL;
  int scr = screen_now();
  if (scr != SCR_LISTEN && scr != SCR_WAIT) return;
  s_dash = (s_dash + 1) % 3;
  if (s_stage) layer_mark_dirty(s_stage);
  s_dash_timer = app_timer_register(DASH_ANIM_MS, dash_tick, NULL);
}

static void dash_sync(void) {
  int scr = screen_now();
  bool want = scr == SCR_LISTEN || scr == SCR_WAIT;
  if (want && !s_dash_timer) s_dash_timer = app_timer_register(DASH_ANIM_MS, dash_tick, NULL);
  if (!want && s_dash_timer) {
    app_timer_cancel(s_dash_timer);
    s_dash_timer = NULL;
  }
}

static void dash_restart(void) {
  if (s_dash_timer) {
    app_timer_cancel(s_dash_timer);
    s_dash_timer = NULL;
  }
  s_dash = 0;
  dash_sync();
}

static void stop_timers(void) {
  if (s_dash_timer) {
    app_timer_cancel(s_dash_timer);
    s_dash_timer = NULL;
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
  card_anim_cancel();
  light_all_off();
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
  bool was_sending = s_state == STATE_BUSY && strcmp(s_status, "Invio") == 0;
  s_state = state;
  if (status) {
    strncpy(s_status, status, sizeof(s_status) - 1);
    s_status[sizeof(s_status) - 1] = '\0';
  }
  bool is_sending = state == STATE_BUSY && strcmp(s_status, "Invio") == 0;
  if (changed) {
    if (state == STATE_BUSY) light_hold();
    else if (previous == STATE_BUSY) {
      if (state == STATE_REPLY || state == STATE_ASKING) light_answer();
      else light_release();
    }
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
  set_body(s_text);
  update_action_bar();
  if (changed || (state == STATE_BUSY && was_sending != is_sending)) dash_restart();
  else dash_sync();
  if (s_stage) layer_mark_dirty(s_stage);
}

static void enter_error(const char *text, bool retry) {
  set_body(text);
  set_state(STATE_ERROR, retry ? "Riprova" : "Indietro");
  update_action_bar();
  if (s_stage) layer_mark_dirty(s_stage);
}

static void watchdog_fired(void *data) {
  s_watchdog = NULL;
  s_watchdog_deadline = 0;
  if (s_state != STATE_BUSY) return;
  set_body("Il telefono non risponde.\nControlla su OpenBot prima di riprovare.");
  set_state(STATE_ERROR, "Ricontrolla");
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

// ---- screens ----

static void draw_scrollbar(GContext *ctx) {
  int pages = page_count(), page = current_page();
  if (pages < 2) return;
  int track = ANSWER_PAGE_H;
  int thumb = track / pages;
  if (thumb < 12) thumb = 12;
  int pos = (track - thumb) * page / (pages - 1);
  graphics_context_set_fill_color(ctx, C_GRAY);
  graphics_fill_rect(ctx, GRect(160, ANSWER_Y, 3, track), 0, GCornerNone);
  graphics_context_set_fill_color(ctx, C_BLUE);
  graphics_fill_rect(ctx, GRect(160, ANSWER_Y + pos, 3, thumb), 0, GCornerNone);
}

static void draw_counter(GContext *ctx, int page, int pages, GRect r, GTextAlignment align) {
  if (pages < 2) return;
  char counter[24];
  if (pages >= 10) snprintf(counter, sizeof(counter), "%d/%d", page + 1, pages);
  else snprintf(counter, sizeof(counter), "%d / %d", page + 1, pages);
  draw_text(ctx, counter, FONT_KEY_GOTHIC_18_BOLD, r, align, C_BLUE);
}

static void stage_draw(Layer *layer, GContext *ctx) {
  graphics_context_set_fill_color(ctx, GColorWhite);
  graphics_fill_rect(ctx, layer_get_bounds(layer), 0, GCornerNone);
  int scr = screen_now();
  const char *agent = s_state == STATE_SETUP ? "OpenBot" : s_agent;

  if (scr == SCR_HOME) {
    if (s_agent_count >= 1) {
      graphics_context_set_fill_color(ctx, C_BLUE);
      for (int i = 0; i < 3; i++) graphics_fill_rect(ctx, GRect(10, 36 + i * 5, 15, 2), 0, GCornerNone);
      draw_text(ctx, "Bot", FONT_KEY_GOTHIC_18_BOLD, GRect(31, 30, 90, 26), GTextAlignmentLeft, C_BLUE);
    } else {
      trim_text(s_stage_name, sizeof(s_stage_name), agent, FONT_KEY_GOTHIC_18_BOLD, 120);
      draw_text(ctx, s_stage_name, FONT_KEY_GOTHIC_18_BOLD, GRect(10, 30, 140, 26), GTextAlignmentLeft, GColorBlack);
    }
    draw_mascot(ctx, GRect(61, 76, 44, 44), 0);
    trim_text(s_stage_name, sizeof(s_stage_name), agent, FONT_KEY_GOTHIC_24_BOLD, CONTENT_W - 8);
    draw_text(ctx, s_stage_name, FONT_KEY_GOTHIC_24_BOLD, GRect(4, 122, CONTENT_W - 8, 34), GTextAlignmentCenter, GColorBlack);
    draw_text(ctx, "Parla", FONT_KEY_GOTHIC_18_BOLD, GRect(0, HOME_PRALA_Y, CONTENT_W, 26), GTextAlignmentCenter, C_BLUE);
    return;
  }

  if (scr == SCR_LISTEN || scr == SCR_WAIT) {
    trim_text(s_stage_name, sizeof(s_stage_name), agent, FONT_KEY_GOTHIC_18_BOLD, SCREEN_W - 16);
    draw_text(ctx, s_stage_name, FONT_KEY_GOTHIC_18_BOLD, GRect(8, 23, SCREEN_W - 16, 24), GTextAlignmentCenter, GColorBlack);
    draw_mascot(ctx, GRect(84, 67, 32, 32), 1);
    draw_text(ctx, scr == SCR_LISTEN ? "Invio in corso" : "In attesa", FONT_KEY_GOTHIC_24_BOLD,
              GRect(8, WAIT_LABEL_Y, SCREEN_W - 16, 34), GTextAlignmentCenter, GColorBlack);
    for (int i = 0; i < 3; i++) {
      graphics_context_set_fill_color(ctx, i == s_dash ? C_BLUE : GColorBlack);
      graphics_fill_rect(ctx, GRect(84 + i * 12, 158, 8, 3), 0, GCornerNone);
    }
    return;
  }

  if (scr == SCR_ANSWER) {
    int pages = page_count(), page = current_page();
    draw_mascot(ctx, GRect(8, 31, 24, 24), 2);
    int name_w = pages > 1 ? 78 : 116;
    trim_text(s_stage_name, sizeof(s_stage_name), agent, FONT_KEY_GOTHIC_18_BOLD, name_w);
    draw_text(ctx, s_stage_name, FONT_KEY_GOTHIC_18_BOLD, GRect(40, 29, name_w + 2, 24), GTextAlignmentLeft, GColorBlack);
    draw_counter(ctx, page, pages, GRect(108, 29, 56, 24), GTextAlignmentCenter);
    draw_scrollbar(ctx);
    return;
  }

  if (scr == SCR_ERROR) {
    int pages = page_count(), page = current_page();
    draw_bitmap(ctx, s_warn, GRect(71, 51, 24, 24));
    draw_counter(ctx, page, pages, GRect(116, 25, 42, 24), GTextAlignmentRight);
    const char *label = "Riprova";
    if (s_error_action == ERR_HOME) label = "Torna al Bot";
    else if (s_error_action == ERR_MENU) label = "Scegli Bot";
    else if (s_error_action == ERR_HELLO) label = "Ricontrolla";
    draw_action_label(ctx, label, CONTENT_W);
    return;
  }

  if (scr == SCR_SETUP) {
    draw_bitmap(ctx, s_lock, GRect(71, 51, 24, 24));
    draw_counter(ctx, current_page(), page_count(), GRect(116, 25, 42, 24), GTextAlignmentRight);
    draw_action_label(ctx, "Ricontrolla", CONTENT_W);
    return;
  }
}

static void scroll_moved(ScrollLayer *scroll_layer, void *context) {
  if (s_stage) layer_mark_dirty(s_stage);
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
  if (s_menu) {
    menu_layer_reload_data(s_menu);
    if (s_menu_header) layer_mark_dirty(s_menu_header);
  }
  update_action_bar();
  if (s_stage) layer_mark_dirty(s_stage);
}

static void inbox_received(DictionaryIterator *iter, void *context) {
  Tuple *light = dict_find(iter, MESSAGE_KEY_LIGHT);
  if (light) {
    int secs = light->value->int32;
    if (secs < 0 || secs > 600) secs = 60;
    settings_apply(secs, true);
    return;
  }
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
  if (fresh_answer) start_card_anim();
  if (next == STATE_BUSY) arm_watchdog_at_least(90000);
  else cancel_watchdog();
  if (fresh_answer) vibes_double_pulse();
}

static void outbox_failed(DictionaryIterator *iter, AppMessageResult reason, void *context) {
  cancel_watchdog();
  enter_error("Il telefono non risponde.", true);
}

// ---- dictation ----

static void send_said(const char *text) {
  s_home = false;
  set_body("");
  set_state(STATE_BUSY, "Invio");
  if (send_cmd(CMD_SEND, text)) {
    vibes_short_pulse();
    arm_watchdog(110000);
  } else {
    enter_error("Il telefono non risponde.", true);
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
      enter_error("Non ho sentito niente.", true);
      return;
    case DictationSessionStatusFailureConnectivityError:
      enter_error("Dettatura senza internet.", true);
      return;
    case DictationSessionStatusFailureRecognizerError:
      enter_error("Non ho capito le parole.", true);
      return;
    case DictationSessionStatusFailureDisabled:
      enter_error("Dettatura non disponibile.\nControlla le impostazioni dell'orologio.", false);
      return;
    default:
      enter_error("Dettatura non disponibile.\nControlla le impostazioni dell'orologio.", false);
      return;
  }
}

static void retry_hello(void) {
  if (!connection_service_peek_pebble_app_connection()) {
    set_body("Telefono non collegato.");
    set_state(STATE_ERROR, "Ricontrolla");
    return;
  }
  set_body("");
  set_state(STATE_BUSY, "Controllo");
  if (send_cmd(CMD_HELLO, NULL)) {
    arm_watchdog(55000);
  } else {
    enter_error("Il telefono non risponde.", true);
  }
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
    enter_error("Telefono non collegato.", true);
    return;
  }
  // A new session each time: a reused one is what tends to come back "not available".
  if (s_dictation) dictation_session_destroy(s_dictation);
  s_dictation = dictation_session_create(1024, dictation_done, NULL);
  if (!s_dictation || dictation_session_start(s_dictation) != DictationSessionStatusSuccess) {
    enter_error("Dettatura non disponibile.\nControlla le impostazioni dell'orologio.", false);
  }
}

// ---- Bot list (native MenuLayer) ----

static void choose_agent(int row);

static void menu_header_draw(Layer *layer, GContext *ctx) {
  graphics_context_set_fill_color(ctx, GColorWhite);
  graphics_fill_rect(ctx, layer_get_bounds(layer), 0, GCornerNone);
  static char index[16];
  int row = s_menu ? menu_layer_get_selected_index(s_menu).row : s_agent_index;
  snprintf(index, sizeof(index), "%d / %d", row + 1, s_agent_count);
  draw_text(ctx, "Bot", FONT_KEY_GOTHIC_18_BOLD, GRect(10, 0, 80, 25), GTextAlignmentLeft, GColorBlack);
  draw_text(ctx, index, FONT_KEY_GOTHIC_18_BOLD, GRect(143, 0, 60, 25), GTextAlignmentCenter, C_BLUE);
}

static uint16_t menu_rows(MenuLayer *menu, uint16_t section, void *context) {
  return s_agent_count;
}

static void menu_draw_row(GContext *ctx, const Layer *cell, MenuIndex *index, void *context) {
  if (index->row >= s_agent_count) return;
  /* menu_cell_basic_draw reserves a 24 px icon column at x=10 and starts the title at x=45
     with no leading spaces (Rubrica vocale). The selected row uses the white-ringed asset. */
  trim_text(s_menu_name, sizeof(s_menu_name), s_agents[index->row], FONT_KEY_GOTHIC_24_BOLD, 140);
  int bot = s_agent_bots[index->row] & 3;
  bool selected = s_menu && menu_layer_get_selected_index(s_menu).row == (int)index->row;
  menu_cell_basic_draw(ctx, cell, s_menu_name, NULL, s_mascot[bot][selected ? 3 : 2]);
}

static void menu_select(MenuLayer *menu, MenuIndex *index, void *context) {
  choose_agent(index->row);
}

static void menu_selection_changed(MenuLayer *menu, MenuIndex new_index, MenuIndex old_index, void *context) {
  if (s_menu_header) layer_mark_dirty(s_menu_header);
}

static void choose_agent(int row) {
  if (row < 0 || row >= s_agent_count) return;
  if (row == s_agent_index && s_state == STATE_READY) {
    if (window_stack_get_top_window() == s_menu_window) window_stack_pop(true);
    return;  // same Bot: close the list without a new network round
  }
  s_agent_index = row;
  strncpy(s_agent, s_agents[row], sizeof(s_agent) - 1);
  s_agent[sizeof(s_agent) - 1] = '\0';
  s_home = true;
  s_text[0] = '\0';
  s_bot = s_agent_bots[row] & 3;
  if (window_stack_get_top_window() == s_menu_window) window_stack_pop(true);
  set_body("");
  if (send_cmd(CMD_SELECT, s_agent_ids[row])) {
    set_state(STATE_BUSY, "Mi collego");
    arm_watchdog(55000);
  } else {
    enter_error("Il telefono non risponde.", true);
  }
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
  if (window_stack_get_top_window() == s_window) window_stack_push(s_menu_window, true);
}

static void to_home(void) {
  s_home = true;
  page_anim_cancel(false);
  s_card_dy = 0;
  if (s_state == STATE_REPLY || s_state == STATE_ASKING || s_state == STATE_ERROR) {
    set_state(STATE_READY, "Premi per parlare");
  } else {
    set_body(s_text);
    update_action_bar();
    dash_sync();
    if (s_stage) layer_mark_dirty(s_stage);
  }
}

static void go_back(void) {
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
  choose_agent(row);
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
  window_single_click_subscribe(BUTTON_ID_UP, move_click);
  window_single_click_subscribe(BUTTON_ID_DOWN, move_click);
  window_single_click_subscribe(BUTTON_ID_BACK, back_click);
}

static void tap_action(GPoint p) {
  int scr = screen_now();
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
      if (action != UI_ACT_NONE) run_action(action, true);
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

static void menu_window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  GRect b = layer_get_bounds(root);
  window_set_background_color(window, GColorWhite);
  load_assets();
  s_menu_status = status_bar_layer_create();
  status_bar_layer_set_colors(s_menu_status, GColorWhite, GColorBlack);
  status_bar_layer_set_separator_mode(s_menu_status, StatusBarLayerSeparatorModeNone);
  Layer *msl = status_bar_layer_get_layer(s_menu_status);
  layer_set_frame(msl, GRect(0, 0, b.size.w, STATUS_BAR_LAYER_HEIGHT));
  layer_add_child(root, msl);

  s_menu = menu_layer_create(GRect(0, 45, b.size.w, b.size.h - 45));
  menu_layer_set_callbacks(s_menu, NULL, (MenuLayerCallbacks){
    .get_num_rows = menu_rows,
    .draw_row = menu_draw_row,
    .select_click = menu_select,
    .selection_changed = menu_selection_changed,
  });
  menu_layer_set_normal_colors(s_menu, GColorWhite, GColorBlack);
  menu_layer_set_highlight_colors(s_menu, GColorBlack, GColorWhite);
  menu_layer_set_center_focused(s_menu, false);
  menu_layer_pad_bottom_enable(s_menu, false);
  menu_layer_set_click_config_onto_window(s_menu, window);
  layer_add_child(root, menu_layer_get_layer(s_menu));

  s_menu_header = layer_create(GRect(0, STATUS_BAR_LAYER_HEIGHT, b.size.w, 25));
  layer_set_update_proc(s_menu_header, menu_header_draw);
  layer_add_child(root, s_menu_header);

  if (s_agent_index < s_agent_count) {
    menu_layer_set_selected_index(s_menu, (MenuIndex){0, s_agent_index}, MenuRowAlignNone, false);
  }
  layer_mark_dirty(s_menu_header);
}

static void menu_window_unload(Window *window) {
  menu_layer_destroy(s_menu);
  s_menu = NULL;
  layer_destroy(s_menu_header);
  s_menu_header = NULL;
  status_bar_layer_destroy(s_menu_status);
  s_menu_status = NULL;
}

// ---- main window ----

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  GRect b = layer_get_bounds(root);
  window_set_background_color(window, GColorWhite);

  s_stage = layer_create(b);
  layer_set_update_proc(s_stage, stage_draw);
  layer_add_child(root, s_stage);

  s_status_bar = status_bar_layer_create();
  status_bar_layer_set_colors(s_status_bar, GColorWhite, GColorBlack);
  status_bar_layer_set_separator_mode(s_status_bar, StatusBarLayerSeparatorModeNone);
  Layer *sbl = status_bar_layer_get_layer(s_status_bar);
  layer_set_frame(sbl, GRect(0, 0, CONTENT_W, STATUS_BAR_LAYER_HEIGHT));
  layer_add_child(root, sbl);

  s_scroll = scroll_layer_create(GRect(ANSWER_X, ANSWER_Y, ANSWER_W, ANSWER_PAGE_H));
  scroll_layer_set_shadow_hidden(s_scroll, true);
  scroll_layer_set_callbacks(s_scroll, (ScrollLayerCallbacks){.content_offset_changed_handler = scroll_moved});
  s_body = text_layer_create(GRect(0, 0, ANSWER_W, 8000));
  text_layer_set_background_color(s_body, GColorClear);
  text_layer_set_text_color(s_body, GColorBlack);
  text_layer_set_overflow_mode(s_body, GTextOverflowModeWordWrap);
  scroll_layer_add_child(s_scroll, text_layer_get_layer(s_body));
  layer_add_child(root, scroll_layer_get_layer(s_scroll));
  // 8 px white strip above the answer text: line 6's descenders live in the next page's top
  // margin of the continuous TextLayer; the strip hides them so a page never starts with a stray mark.
  s_answer_mask = layer_create(GRect(ANSWER_X, ANSWER_Y, ANSWER_W, 8));
  layer_set_update_proc(s_answer_mask, answer_mask_draw);
  layer_add_child(root, s_answer_mask);
  layer_set_hidden(s_answer_mask, true);
  // Same trick for paginated error text (Gothic 18 Bold): hide descenders bleeding into the next page.
  s_err_mask = layer_create(GRect(6, MSG_ERR_Y, 154, 6));
  layer_set_update_proc(s_err_mask, answer_mask_draw);
  layer_add_child(root, s_err_mask);
  layer_set_hidden(s_err_mask, true);
  measure_lines();

  load_assets();

  s_action_bar = action_bar_layer_create();
  action_bar_layer_set_background_color(s_action_bar, GColorBlack);
  action_bar_layer_add_to_window(s_action_bar, window);
  action_bar_layer_set_click_config_provider(s_action_bar, click_config);
  for (int i = 0; i < 3; i++) s_bar_icon[i] = NULL;

  // Touch: opt-in system navigation is enabled in init; this window takes over with the official
  // recognizers (system bridge disabled only here). The menu window keeps the native bridge.
  window_set_touch_bridge_disabled(window, true);
  window_attach_recognizer(window, tap_recognizer_create(tap_handler, NULL));
  window_attach_recognizer(window, pan_recognizer_create(pan_handler, NULL, PanAxis_Vertical));
  window_attach_recognizer(window, swipe_recognizer_create(swipe_handler, NULL, SwipeDirection_Right));
  touch_service_subscribe(raw_touch_handler, NULL);

  app_focus_service_subscribe(focus_changed);

  set_body("");
  if (!connection_service_peek_pebble_app_connection()) {
    set_body("Telefono non collegato.");
    set_state(STATE_ERROR, "Ricontrolla");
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
  for (int b = 0; b < 4; b++) {
    for (int i = 0; i < 4; i++) {
      if (s_mascot[b][i]) gbitmap_destroy(s_mascot[b][i]);
      s_mascot[b][i] = NULL;
    }
  }
  if (s_warn) { gbitmap_destroy(s_warn); s_warn = NULL; }
  if (s_lock) { gbitmap_destroy(s_lock); s_lock = NULL; }
  if (s_icon_up) { gbitmap_destroy(s_icon_up); s_icon_up = NULL; }
  if (s_icon_down) { gbitmap_destroy(s_icon_down); s_icon_down = NULL; }
  if (s_icon_mic) { gbitmap_destroy(s_icon_mic); s_icon_mic = NULL; }
  if (s_icon_retry) { gbitmap_destroy(s_icon_retry); s_icon_retry = NULL; }
  if (s_icon_back) { gbitmap_destroy(s_icon_back); s_icon_back = NULL; }
  if (s_action_bar) {
    action_bar_layer_remove_from_window(s_action_bar);
    action_bar_layer_destroy(s_action_bar);
    s_action_bar = NULL;
  }
  if (s_status_bar) {
    status_bar_layer_destroy(s_status_bar);
    s_status_bar = NULL;
  }
  text_layer_destroy(s_body);
  scroll_layer_destroy(s_scroll);
  layer_destroy(s_answer_mask);
  s_answer_mask = NULL;
  layer_destroy(s_err_mask);
  s_err_mask = NULL;
  layer_destroy(s_stage);
  s_body = NULL;
  s_scroll = NULL;
  s_stage = NULL;
}

static void init(void) {
  if (persist_exists(PERSIST_SETTINGS)) {
    int secs = persist_read_int(PERSIST_SETTINGS) & 0xFFFF;  // older builds set a tint bit; ignored now
    s_light_secs = secs <= 600 ? secs : 60;
  }
  app_message_register_inbox_received(inbox_received);
  app_message_register_outbox_failed(outbox_failed);
  app_message_open(2560, 1280);
  app_touch_navigation_enable(true);

  s_window = window_create();
  window_set_window_handlers(s_window, (WindowHandlers){.load = window_load, .appear = window_appear, .unload = window_unload});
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
