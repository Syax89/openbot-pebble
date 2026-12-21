// Drawing and motion for the continuous scene. One timer runs only while something moves.
#include "scene.h"
#include "shapes.h"
#include "ui_logic.h"

#define ONE 1024
#define W 200
#define FRAME_MS 20
#define IDLE_FRAME_MS 66      // only the waiting dots are moving
#define POSE_MS 600
#define SLASH_MS 620
#define RING_MS 420
#define SWAP_MS 420
#define PAGE_MS 380
#define BODY_AWAY 170
#define LIST_Y UI_LIST_Y
#define LIST_STEP UI_LIST_STEP
#define BUMP_X 209
#define BUMP_R 40
#define MID_Y 114
#define BAR_X 10
#define BAR_W 162
#define BAR_Y 60

// Pose: where everything is. Every screen fills all of it.
enum {
  P_BX, P_BY, P_BR,           // Bot shape
  P_TRI, P_LOCK,              // Bot turned into the warning triangle / the padlock
  P_LIST,                     // Bots lined up as a list
  P_NX, P_NY, P_NLEFT, P_NMAX,  // name: anchor, top, 0 centred .. ONE left aligned, max width
  P_CX, P_CY, P_CW, P_CH,     // card
  P_BAR,                      // card turned into the reading bar
  P_UX, P_DX, P_ARROW,        // side shapes: pushed off the edge; turned into arrows
  P_SX,                       // SELECT bump pushed off the edge
  P_MX, P_MY, P_MDX, P_MDY, P_MW, P_MH,  // three marks: menu lines / waiting dots
  P_KX, P_KY,                 // counter
  P_LX,                       // state line
  P_PX, P_PW, P_PH,           // black plate under the name: left edge, width (0 = as the name), height
  P_BURST,                    // star behind the Bot
  P_BODY,                     // page text, px below its place
  P_COUNT
};

typedef struct { int32_t from, to; int32_t t0; int16_t ms; } Tween;

static Layer *s_layer, *s_card, *s_back, *s_ink;
static AppTimer *s_timer;
static time_t s_epoch;
static int16_t s_from[P_COUNT], s_to[P_COUNT];
static Tween s_pose, s_ring, s_page, s_pages_t, s_card_swap, s_label_swap, s_icon_swap, s_count_swap, s_slash;
static int s_slash_dir = 1;
static char s_count_old[28];
static SceneView s_view;
static bool s_ready;
static char s_card_new[128], s_card_old[128], s_label_new[32], s_label_old[32];
static int s_icon_new, s_icon_old;
static bool s_body_out;
static GPoint s_points[SHAPE_POINTS];
static GPathInfo s_path_info = {.num_points = SHAPE_POINTS, .points = s_points};
static GPath *s_path;

static const uint8_t PASTEL[4] = {0xEB, 0xFD, 0xDE, 0xEF};  // AAAAFF, FFFF55, 55FFAA, AAFFFF
static const uint8_t ACCENT[4] = {0xD6, 0xE4, 0xC4, 0xC6};  // 5555AA, AA5500, 005500, 0055AA
#define CORAL 0xFA            // FFAAAA
#define CORAL_DARK 0xE1       // AA0055

// ---- time and blending ----

static int32_t now_ms(void) {
  time_t s;
  uint16_t ms;
  time_ms(&s, &ms);
  return (int32_t)(s - s_epoch) * 1000 + ms;
}

static int mix(int a, int b, int p) { return a + (b - a) * p / ONE; }

static int ease(int p) {  // cubic in-out
  if (p < ONE / 2) return (int)((int64_t)4 * p * p * p / (ONE * ONE));
  int q = ONE - p;
  return ONE - (int)((int64_t)4 * q * q * q / (ONE * ONE));
}

static int ease_out(int p) {
  int q = ONE - p;
  return ONE - (int)((int64_t)q * q * q / (ONE * ONE));
}

// Shoots past the target and snaps back.
static int ease_snap(int p) {
  int q = p - ONE;
  int q2 = q * q / ONE;
  return ONE + (int)((int64_t)2600 * q2 / ONE * q / ONE) + 1576 * q2 / ONE;
}

// When each group starts, out of ONE: things land one after the other.
static int delay_of(int i) {
  if (i >= P_NX && i <= P_NMAX) return 90;
  if (i >= P_PX && i <= P_PH) return 60;
  if (i >= P_CX && i <= P_BAR) return 200;
  if (i == P_UX || i == P_DX || i == P_SX) return 300;
  if (i == P_KX || i == P_KY) return 150;
  return 0;
}

static bool snaps(int i) {
  switch (i) {
    case P_BX: case P_BY: case P_BR: case P_NX: case P_NY: case P_PX: case P_CX: case P_CY: case P_BURST:
    case P_UX: case P_DX: case P_SX: case P_MX: case P_MY: case P_KX: return true;
    default: return false;
  }
}

static int progress(const Tween *t, int32_t now) {
  int32_t d = now - t->t0;
  if (t->ms <= 0 || d >= t->ms || d < 0) return ONE;
  return d * ONE / t->ms;
}

static bool running(const Tween *t, int32_t now) { return progress(t, now) < ONE; }

static int value(const Tween *t, int32_t now) {
  int p = progress(t, now);
  return p >= ONE ? t->to : t->from + (int)((int64_t)(t->to - t->from) * ease_out(p) / ONE);
}

static void go(Tween *t, int to, int ms, int32_t now) {
  t->from = value(t, now);
  t->to = to;
  t->t0 = now;
  t->ms = ms;
}

static int pose_at(int i, int32_t now) {
  int p = progress(&s_pose, now);
  // Page text gets out of the way first and comes in last, so it never crosses the other words.
  if (i == P_BODY && p < ONE) {
    if (s_to[i] > s_from[i]) p = p * 2 < ONE ? p * 2 : ONE;
    else p = p > ONE / 4 ? (p - ONE / 4) * 4 / 3 : 0;
  }
  if (p >= ONE) return s_to[i];
  if (i != P_BODY) {
    p = (p - delay_of(i)) * ONE / (ONE - 300);
    if (p <= 0) return s_from[i];
    if (p >= ONE) return s_to[i];
  }
  return mix(s_from[i], s_to[i], snaps(i) ? ease_snap(p) : ease(p));
}

static GColor blend(uint8_t a, uint8_t b, int p) {
  GColor x = {.argb = a}, y = {.argb = b}, o = {.argb = 0xC0};
  o.r = (mix(x.r * 16, y.r * 16, p) + 8) / 16;
  o.g = (mix(x.g * 16, y.g * 16, p) + 8) / 16;
  o.b = (mix(x.b * 16, y.b * 16, p) + 8) / 16;
  return o;
}

static bool has_body(int scr) { return scr == UI_SCR_ANSWER || scr == UI_SCR_ERROR || scr == UI_SCR_SETUP; }

static int wrap(int i, int n) { return n > 0 ? ((i % n) + n) % n : 0; }

// Colour of the scene: while the ring turns it goes from one Bot's colour to the next one's.
static uint8_t ring_color(const uint8_t *table, int ring) {
  int n = scene_bot_count();
  int at = ring >= 0 ? ring / ONE : -((-ring + ONE - 1) / ONE);
  int frac = ring - at * ONE;
  uint8_t a = table[scene_bot_shape(wrap(at, n))], b = table[scene_bot_shape(wrap(at + 1, n))];
  if (table == ACCENT) return frac < ONE / 2 ? a : b;
  // Through white: lilac and yellow blended directly would pass through grey.
  return frac < ONE / 2 ? blend(a, 0xFF, frac * 2).argb : blend(0xFF, b, frac * 2 - ONE).argb;
}

// ---- clock of the scene ----

static bool moving(int32_t now) {
  return running(&s_pose, now) || running(&s_ring, now) || running(&s_page, now) || running(&s_pages_t, now) ||
         running(&s_card_swap, now) || running(&s_label_swap, now) || running(&s_icon_swap, now) || running(&s_count_swap, now) ||
         running(&s_slash, now);
}

static void place(int32_t now) {
  int page = value(&s_page, now), pages = value(&s_pages_t, now);
  int bar = pose_at(P_BAR, now), w = pose_at(P_CW, now);
  if (bar > 0 && pages > 0) w = mix(w, BAR_W * (page + ONE) / (pages * ONE), bar);
  layer_set_frame(s_card, GRect(pose_at(P_CX, now), pose_at(P_CY, now), w, pose_at(P_CH, now)));
  scene_body_moved(pose_at(P_BODY, now));
  if (s_body_out && !running(&s_pose, now)) {
    s_body_out = false;
    scene_body_gone();
  }
  layer_mark_dirty(s_layer);
  layer_mark_dirty(s_card);
  if (s_back) layer_mark_dirty(s_back);
  if (s_ink) layer_mark_dirty(s_ink);
}

static void tick(void *data) {
  s_timer = NULL;
  if (!s_layer) return;
  int32_t now = now_ms();
  place(now);
  bool move = moving(now);
  if (move || s_view.working) s_timer = app_timer_register(move ? FRAME_MS : IDLE_FRAME_MS, tick, NULL);
}

static void wake(void) {
  if (s_timer) app_timer_cancel(s_timer);
  s_timer = app_timer_register(1, tick, NULL);
}

// ---- drawing ----

static void draw_turned(GContext *ctx, int cx, int cy, int r, int a, int b, int p, int turn, GColor color) {
  if (r < 1) return;
  for (int i = 0; i < SHAPE_POINTS; i++) {
    int32_t rad = mix(SHAPE_RADII[a][i], SHAPE_RADII[b][i], p) * r;  // px * 4096
    int32_t ang = TRIG_MAX_ANGLE * i / SHAPE_POINTS + turn;
    int32_t sx = (int32_t)((int64_t)sin_lookup(ang) * rad / TRIG_MAX_RATIO);
    int32_t sy = (int32_t)((int64_t)cos_lookup(ang) * rad / TRIG_MAX_RATIO);
    s_points[i] = GPoint(cx + (sx + (sx < 0 ? -2000 : 2000)) / 4096, cy - (sy + (sy < 0 ? -2000 : 2000)) / 4096);
  }
  graphics_context_set_fill_color(ctx, color);
  gpath_draw_filled(ctx, s_path);
}

static void draw_shape(GContext *ctx, int cx, int cy, int r, int a, int b, int p, GColor color) {
  draw_turned(ctx, cx, cy, r, a, b, p, 0, color);
}

// Slanted plate: leans right by `lean` and its long edges are not quite parallel.
static void draw_plate(GContext *ctx, int x, int y, int w, int h, int lean, int tilt, GColor color) {
  s_points[0] = GPoint(x + lean, y + tilt);
  s_points[1] = GPoint(x + w, y - tilt);
  s_points[2] = GPoint(x + w - lean, y + h);
  s_points[3] = GPoint(x, y + h);
  s_path->num_points = 4;
  graphics_context_set_fill_color(ctx, color);
  gpath_draw_filled(ctx, s_path);
  s_path->num_points = SHAPE_POINTS;
}

static void draw_pill(GContext *ctx, int cx, int cy, int hw, int hh) {
  if (hw < 1) hw = 1;
  if (hh < 1) hh = 1;
  graphics_fill_rect(ctx, GRect(cx - hw, cy - hh, hw * 2, hh * 2), hw < hh ? hw : hh, GCornersAll);
}

// Two eyes; in a warning they line up as "!", in a padlock as the keyhole.
static void draw_eyes(GContext *ctx, int cx, int cy, int r, int look, int tri, int lock, int open, int turn) {
  if (r < 4) return;
  graphics_context_set_fill_color(ctx, GColorBlack);
  int x1 = -300, y1 = 0, w1 = 110, h1 = 175, x2 = 300, y2 = 0, w2 = 110, h2 = 175;
  h1 = h2 = h1 * open / ONE;
  y1 = y2 = look;
#define TO(v, t, l) v = mix(mix(v, t, tri), l, lock)
  TO(x1, 0, 0); TO(y1, -140, -120); TO(w1, 85, 180); TO(h1, 280, 180);
  TO(x2, 0, 0); TO(y2, 330, 140); TO(w2, 95, 85); TO(h2, 95, 260);
#undef TO
  int32_t sn = sin_lookup(turn), cs = cos_lookup(turn);
#define ROT(x, y) do { int x_ = (x * cs - y * sn) / TRIG_MAX_RATIO; y = (x * sn + y * cs) / TRIG_MAX_RATIO; x = x_; } while (0)
  ROT(x1, y1);
  ROT(x2, y2);
#undef ROT
  draw_pill(ctx, cx + x1 * r / ONE, cy + y1 * r / ONE, (w1 * r + 512) / ONE, (h1 * r + 512) / ONE);
  draw_pill(ctx, cx + x2 * r / ONE, cy + y2 * r / ONE, (w2 * r + 512) / ONE, (h2 * r + 512) / ONE);
}

static void text(GContext *ctx, const char *t, const char *font, GRect r, GTextAlignment al, GColor c) {
  graphics_context_set_text_color(ctx, c);
  graphics_draw_text(ctx, t, fonts_get_system_font(font), r, GTextOverflowModeTrailingEllipsis, al, NULL);
}

static int text_w(const char *t, const char *font, int max) {
  GSize s = graphics_text_layout_get_content_size(t, fonts_get_system_font(font), GRect(0, 0, 600, 40),
                                                  GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft);
  return s.w + 2 < max ? s.w + 2 : max;
}

static void draw_icon(GContext *ctx, int icon, int x, int y) {
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_context_set_stroke_color(ctx, GColorBlack);
  graphics_context_set_stroke_width(ctx, 3);
  if (icon == SCENE_ICON_MIC) {
    graphics_fill_rect(ctx, GRect(x - 4, y - 11, 8, 14), 4, GCornersAll);
    graphics_context_set_stroke_width(ctx, 2);
    graphics_draw_arc(ctx, GRect(x - 8, y - 8, 16, 15), GOvalScaleModeFitCircle, DEG_TO_TRIGANGLE(95), DEG_TO_TRIGANGLE(265));
    graphics_fill_rect(ctx, GRect(x - 1, y + 7, 2, 4), 0, GCornerNone);
    graphics_fill_rect(ctx, GRect(x - 5, y + 10, 10, 2), 0, GCornerNone);
  } else if (icon == SCENE_ICON_RETRY) {
    graphics_draw_arc(ctx, GRect(x - 9, y - 9, 18, 18), GOvalScaleModeFitCircle, DEG_TO_TRIGANGLE(50), DEG_TO_TRIGANGLE(330));
    draw_shape(ctx, x + 6, y - 6, 6, SHAPE_TRI_DOWN, SHAPE_TRI_DOWN, 0, GColorBlack);
  } else if (icon == SCENE_ICON_BACK) {
    graphics_draw_line(ctx, GPoint(x - 8, y), GPoint(x + 8, y));
    graphics_draw_line(ctx, GPoint(x - 8, y), GPoint(x - 1, y - 7));
    graphics_draw_line(ctx, GPoint(x - 8, y), GPoint(x - 1, y + 7));
  } else if (icon == SCENE_ICON_LIST) {
    for (int i = -1; i <= 1; i++) graphics_fill_rect(ctx, GRect(x - 8, y + i * 6 - 1, 16, 3), 1, GCornersAll);
  }
}

// Place of a Bot `rel` steps (ONE = one Bot) after the current one.
static void ring_place(int rel, const int *p, int *x, int *y, int *r) {
  int d = rel < 0 ? -rel : rel;
  int side = rel < 0 ? p[P_UX] : p[P_DX];
  int near = d < ONE ? d : ONE, far = d > ONE ? d - ONE : 0;
  int ex = 186 + side, ey = rel < 0 ? 44 : 186, er = mix(13, 8, p[P_ARROW]);
  *x = mix(p[P_BX], ex, near) + far * 26 / ONE;
  *y = mix(p[P_BY], ey, near) + (rel < 0 ? -far : far) * 66 / ONE;
  *r = mix(p[P_BR], er, near);
  *x = mix(*x, 34, p[P_LIST]);
  *y = mix(*y, LIST_Y + rel * LIST_STEP / ONE, p[P_LIST]);
  *r = mix(*r, mix(21, 14, near), p[P_LIST]);
}

static void draw_counter(GContext *ctx, const int *p, int32_t now, int ring, GColor color) {
  if (p[P_KY] < -20) return;
  bool pages = has_body(s_view.screen);
  int total = pages ? s_view.pages : scene_bot_count();
  if (total < 1) return;
  int at = pages ? value(&s_page, now) : ring;
  int base = at >= 0 ? at / ONE : -((-at + ONE - 1) / ONE);
  int frac = at - base * ONE;
  char buf[28];
  int x = p[P_KX], y = p[P_KY];
  // From "Bot 1 of 4" to "page 1 of 3": the old count leaves upwards, the new one comes in from the nearer side.
  if (running(&s_count_swap, now)) {
    int s = ease(progress(&s_count_swap, now));
    text(ctx, s_count_old, FONT_KEY_GOTHIC_18_BOLD, GRect(x + 12, y - 46 * s / ONE, 44, 22), GTextAlignmentLeft, color);
    snprintf(buf, sizeof(buf), "%d/%d", wrap(at / ONE, total) + 1, total);
    text(ctx, buf, FONT_KEY_GOTHIC_18_BOLD, GRect(x + 12 + (x < W / 2 ? -80 : 80) * (ONE - s) / ONE, y, 44, 22), GTextAlignmentLeft, color);
    return;
  }
  // The figure rolls like an odometer; the total stays.
  for (int i = 0; i < 2; i++) {
    if (i == 1 && (frac == 0 || (p[P_LIST] > 0 && frac < ONE / 3))) break;  // rows sit right below in the list
    snprintf(buf, sizeof(buf), "%d", wrap(base + i, total) + 1);
    text(ctx, buf, FONT_KEY_GOTHIC_18_BOLD, GRect(x, y + (i * ONE - frac) * 22 / ONE, 22, 22), GTextAlignmentRight, color);
  }
  if (frac) {
    graphics_context_set_fill_color(ctx, GColorWhite);
    graphics_fill_rect(ctx, GRect(x, y - 20, 22, 25), 0, GCornerNone);
    graphics_fill_rect(ctx, GRect(x, y + 21, 22, p[P_LIST] > 0 ? 5 : 24), 0, GCornerNone);
  }
  snprintf(buf, sizeof(buf), "/%d", total);
  text(ctx, buf, FONT_KEY_GOTHIC_18_BOLD, GRect(x + 23, y, 28, 22), GTextAlignmentLeft, color);
}

// Three marks: menu lines, then waiting dots, then tucked away behind the Bot or the bar.
static void draw_marks(GContext *ctx, const int *p, int32_t now, GColor accent) {
  for (int i = 0; i < 3; i++) {
    int hop = 0;
    if (s_view.working && s_view.screen != UI_SCR_HOME) {
      int32_t phase = ((now % 1200) - i * 150 + 1200) % 1200;
      if (phase < 600) hop = sin_lookup(TRIG_MAX_ANGLE / 2 * phase / 600) * 8 / TRIG_MAX_RATIO;
    }
    int w = p[P_MW], h = p[P_MH];
    draw_plate(ctx, p[P_MX] + i * p[P_MDX] - w / 2, p[P_MY] + i * p[P_MDY] - h / 2 - hop, w, h, h > 5 ? 3 : 1, 0, accent);
  }
}

// Names: a strip that rolls with the ring, or one per row in the list.
static void draw_names(GContext *ctx, const int *p, int ring) {
  int n = scene_bot_count();
  int first = ring / ONE - 3, last = ring / ONE + 3;

  // Black plate: hugs the current name, stretches with the ring, becomes the highlighted row.
  {
    int at = ring >= 0 ? ring / ONE : -((-ring + ONE - 1) / ONE), frac = ring - at * ONE;
    int w = text_w(scene_bot_name(wrap(at, n)), FONT_KEY_GOTHIC_24_BOLD, p[P_NMAX]);
    if (frac) w = mix(w, text_w(scene_bot_name(wrap(at + 1, n)), FONT_KEY_GOTHIC_24_BOLD, p[P_NMAX]), frac);
    int x = p[P_NX] - w / 2 * (ONE - p[P_NLEFT]) / ONE - 12;
    int y = mix(p[P_NY] + 3, LIST_Y - p[P_PH] / 2, p[P_LIST]);
    int kick = sin_lookup(TRIG_MAX_ANGLE / 2 * frac / ONE) * 10 / TRIG_MAX_RATIO;
    draw_plate(ctx, mix(x, p[P_PX], p[P_LIST]) - kick, y, mix(w + 24, p[P_PW], p[P_LIST]) + kick * 2, p[P_PH], 7, 2, GColorBlack);
  }
  for (int k = first; k <= last; k++) {
    int rel = k * ONE - ring, d = rel < 0 ? -rel : rel;
    bool real = n <= 1 ? k == s_ring.to / ONE : true;
    if (!real || (p[P_LIST] == 0 && d >= ONE) || (p[P_LIST] > 0 && (k < 0 || k >= (n > 0 ? n : 1)))) continue;
    const char *name = scene_bot_name(wrap(k, n));
    int w = text_w(name, FONT_KEY_GOTHIC_24_BOLD, p[P_NMAX]);
    int x = p[P_NX] - w / 2 * (ONE - p[P_NLEFT]) / ONE;
    int y = p[P_NY] + rel * 38 / ONE;
    if (p[P_LIST] > 0) {
      if (d >= ONE / 2) { x = W + 10; y = LIST_Y - 17 + rel * LIST_STEP / ONE; }
      x = mix(x, 66, p[P_LIST]);
      y = mix(y, LIST_Y - 17 + rel * LIST_STEP / ONE, p[P_LIST]);
    }
    // White on its black plate; a name rolling off the plate is white on white, so it needs no mask.
    text(ctx, name, FONT_KEY_GOTHIC_24_BOLD, GRect(x, y, w + 2, 30), GTextAlignmentLeft,
         p[P_LIST] > 0 && d >= ONE / 2 ? GColorDarkGray : GColorWhite);
  }
}

static void draw(Layer *layer, GContext *ctx) {
  int32_t now = now_ms();
  int p[P_COUNT];
  for (int i = 0; i < P_COUNT; i++) p[i] = pose_at(i, now);
  int n = scene_bot_count();
  int ring = value(&s_ring, now);
  GColor pastel = blend(ring_color(PASTEL, ring), CORAL, p[P_TRI]);
  GColor accent = blend(ring_color(ACCENT, ring), CORAL_DARK, p[P_TRI]);
  graphics_context_set_antialiased(ctx, true);

  draw_counter(ctx, p, now, ring, GColorDarkGray);

  int first = ring / ONE - 3, last = ring / ONE + 3;
  if (p[P_LIST] > 0) draw_names(ctx, p, ring);  // in the list the shapes stand on the black row

  // State line: the old words leave to the left while the new ones come in from the right.
  if (p[P_LX] < W) {
    int s = running(&s_label_swap, now) ? ease(progress(&s_label_swap, now)) : ONE;
    if (s < ONE) text(ctx, s_label_old, FONT_KEY_GOTHIC_18, GRect(p[P_LX] - W * s / ONE, 111, W, 24), GTextAlignmentCenter, GColorBlack);
    text(ctx, s_label_new, FONT_KEY_GOTHIC_18, GRect(p[P_LX] + W * (ONE - s) / ONE, 111, W, 24), GTextAlignmentCenter, GColorBlack);
  }

  draw_marks(ctx, p, now, accent);

  // Track of the reading bar grows from the left.
  if (p[P_BAR] > 0) {
    graphics_context_set_fill_color(ctx, pastel);
    graphics_fill_rect(ctx, GRect(BAR_X, BAR_Y, BAR_W * p[P_BAR] / ONE, 4), 2, GCornersAll);
  }

  // Everything that turns: with the ring, with a change of screen, and slowly while waiting.
  int go_p = progress(&s_pose, now);
  int32_t spin = ring * (TRIG_MAX_ANGLE / 8) / ONE + (go_p < ONE ? ease(go_p) * (TRIG_MAX_ANGLE / 6) / ONE : 0);
  if (s_view.working) spin += (now % 6000) * (TRIG_MAX_ANGLE / 6) / 1000;
  int wobble = go_p < ONE ? -s_slash_dir * sin_lookup(TRIG_MAX_ANGLE * go_p / ONE) * 16 / TRIG_MAX_RATIO : 0;  // degrees

  // SELECT bump. A new icon comes from the edge behind the old one.
  int sw = running(&s_icon_swap, now) ? ease(progress(&s_icon_swap, now)) : ONE;
  int off = p[P_SX], icon = s_icon_new;
  if (sw < ONE) {
    if (sw < ONE / 2) { icon = s_icon_old; off += sw * 2 * 40 / ONE; }
    else off += (ONE - sw) * 2 * 40 / ONE;
  }
  if (off < 40) {
    int turn = spin / 2 + sw * (TRIG_MAX_ANGLE / 6) / ONE;
    draw_turned(ctx, BUMP_X + off - 3, MID_Y + 3, BUMP_R + 2, SHAPE_STAR, SHAPE_CIRCLE, 480, turn, GColorBlack);
    draw_turned(ctx, BUMP_X + off, MID_Y, BUMP_R, SHAPE_STAR, SHAPE_CIRCLE, 480, turn, pastel);
    draw_icon(ctx, icon, 188 + off, MID_Y);
  }

  // Star behind the Bot, in the next Bot's colour.
  if (p[P_BURST] > 6) {
    int grow = running(&s_ring, now) ? sin_lookup(TRIG_MAX_ANGLE / 2 * progress(&s_ring, now) / ONE) * 10 / TRIG_MAX_RATIO : 0;
    int32_t turn = spin + TRIG_MAX_ANGLE / 40;
    GColor c = blend(ring_color(PASTEL, n > 1 ? ring + ONE : ring), CORAL, 0);
    if (n <= 1) c = GColorFromHEX(0xFFFF55);
    if (p[P_TRI] > ONE / 2) c = GColorFromHEX(0xFFFF55);
    draw_turned(ctx, p[P_BX] + 3, p[P_BY] + 3, p[P_BURST] + grow, SHAPE_STAR, SHAPE_STAR, 0, turn, GColorBlack);
    draw_turned(ctx, p[P_BX], p[P_BY], p[P_BURST] + grow, SHAPE_STAR, SHAPE_STAR, 0, turn, c);
  }

  // Bots, far ones first so the current one is on top.
  int blink = s_view.working && now % 2800 < 140 ? ONE / 8 : ONE;
  for (int pass = 1; pass >= 0; pass--) {
    for (int k = first; k <= last; k++) {
      int rel = k * ONE - ring, d = rel < 0 ? -rel : rel;
      if ((d < ONE / 2) != (pass == 0) || d >= 2 * ONE + ONE / 2) continue;
      int x, y, r;
      ring_place(rel, p, &x, &y, &r);
      if (n <= 1 && d > 0 && p[P_ARROW] == 0) continue;
      if (k < 0 || k >= (n > 0 ? n : 1)) r = r * (ONE - p[P_LIST]) / ONE;  // the list does not go round
      int b = scene_bot_shape(wrap(k, n));
      if (pass == 0) {
        if (p[P_LOCK] > 0) {
          int up = r * 3 / 4 * p[P_LOCK] / ONE;
          graphics_context_set_stroke_color(ctx, accent);
          graphics_context_set_stroke_width(ctx, 5);
          graphics_draw_arc(ctx, GRect(x - r / 2, y - r / 3 - up, r, r), GOvalScaleModeFitCircle, DEG_TO_TRIGANGLE(270), DEG_TO_TRIGANGLE(450));
          graphics_draw_line(ctx, GPoint(x - r / 2 + 2, y + r / 6 - up), GPoint(x - r / 2 + 2, y));
          graphics_draw_line(ctx, GPoint(x + r / 2 - 3, y + r / 6 - up), GPoint(x + r / 2 - 3, y));
        }
        int target = p[P_LOCK] > 0 ? SHAPE_SQUARE : SHAPE_TRI_UP;
        int turn = p[P_LOCK] > 0 ? p[P_LOCK] : p[P_TRI];
        int lean = DEG_TO_TRIGANGLE(wobble + rel * 40 / ONE);
        if (r > 16) draw_turned(ctx, x + 3, y + 4, r, b, target, turn, lean, GColorBlack);
        draw_turned(ctx, x, y, r, b, target, turn, lean, blend(PASTEL[b], CORAL, p[P_TRI]));
        draw_eyes(ctx, x, y, r, (s_ring.to - ring) / 5, p[P_TRI], p[P_LOCK], blink, lean);
      } else {
        int a = d < ONE ? 0 : p[P_ARROW];
        int lean = d < ONE ? DEG_TO_TRIGANGLE(rel * 40 / ONE) : 0;
        draw_turned(ctx, x, y, r, b, rel < 0 ? SHAPE_TRI_UP : SHAPE_TRI_DOWN, a, lean,
                   blend(PASTEL[b], accent.argb, a));
        if (a < ONE / 2) draw_eyes(ctx, x, y, r * (ONE - a) / ONE, 0, 0, 0, ONE, lean);
      }
    }
  }

  if (p[P_LIST] == 0) draw_names(ctx, p, ring);

  // Rows scrolling up go under the menu line and the counter.
  if (p[P_LIST] > ONE * 3 / 4) {
    graphics_context_set_fill_color(ctx, GColorWhite);
    graphics_fill_rect(ctx, GRect(0, 20, W, 28), 0, GCornerNone);
    draw_counter(ctx, p, now, ring, GColorDarkGray);
    draw_marks(ctx, p, now, accent);
  }
}

static void draw_card(Layer *layer, GContext *ctx) {
  int32_t now = now_ms();
  GRect b = layer_get_bounds(layer);
  int bar = pose_at(P_BAR, now), tri = pose_at(P_TRI, now);
  int ring = value(&s_ring, now);
  // The card turns dark only once it is thin: its words are black.
  int dark = bar > 0 && b.size.h < 14 ? ONE : 0;
  graphics_context_set_antialiased(ctx, true);
  GColor fill = blend(blend(ring_color(PASTEL, ring), CORAL, tri).argb, blend(ring_color(ACCENT, ring), CORAL_DARK, tri).argb, dark);
  if (b.size.h < 10) {
    graphics_context_set_fill_color(ctx, fill);
    graphics_fill_rect(ctx, b, 1, GCornersAll);
  } else {
    int lean = b.size.h / 5 < 9 ? b.size.h / 5 : 9;
    draw_plate(ctx, 4, 7, b.size.w - 4, b.size.h - 7, lean, 2, GColorBlack);
    draw_plate(ctx, 0, 3, b.size.w - 5, b.size.h - 8, lean, 2, fill);
  }
  if (b.size.h < 14 || b.size.w < 60) return;
  int s = running(&s_card_swap, now) ? ease(progress(&s_card_swap, now)) : ONE;
  GFont f = fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD);
  graphics_context_set_text_color(ctx, GColorBlack);
  for (int i = 0; i < 2; i++) {  // 0 = old text leaving upwards, 1 = new text arriving from below
    if (i == 0 && s >= ONE) continue;
    const char *t = i ? s_card_new : s_card_old;
    if (!t[0]) continue;
    GRect box = GRect(8, 0, b.size.w - 26, 64);
    GSize sz = graphics_text_layout_get_content_size(t, f, box, GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter);
    int y = (b.size.h - sz.h) / 2 - 5 + (i ? b.size.h * (ONE - s) / ONE : -b.size.h * s / ONE);
    graphics_draw_text(ctx, t, f, GRect(10, y, b.size.w - 26, 66), GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
  }
}

// ---- poses ----

static void set(int16_t *o, int first, int count, const int16_t *v) {
  for (int i = 0; i < count; i++) o[first + i] = v[i];
}
#define SET(first, ...) do { const int16_t v_[] = {__VA_ARGS__}; set(o, first, ARRAY_LENGTH(v_), v_); } while (0)

static void pose_for(const SceneView *v, int16_t *o) {
  int bots = scene_bot_count();
  int away = 40;
  memset(o, 0, sizeof(int16_t) * P_COUNT);
  o[P_LX] = W;
  o[P_BODY] = BODY_AWAY;
  SET(P_MX, 18, 32, 0, 6, 16, 3);
  SET(P_KX, 20, 24);
  SET(P_PX, 0, 0, 29);
  switch (v->screen) {
    case UI_SCR_HOME:
    case UI_SCR_LIST:
      SET(P_BX, 84, 86, 38);
      o[P_BURST] = 60;
      SET(P_NX, 82, 133, 0, 126);
      SET(P_CX, 26, 176, 116, 42);
      o[P_UX] = o[P_DX] = bots > 1 ? 0 : away;
      o[P_SX] = v->icon == SCENE_ICON_NONE ? away : 0;
      if (bots < 1) { o[P_MX] = 82; o[P_MY] = 82; o[P_KY] = -30; }
      if (v->screen == UI_SCR_LIST) {
        o[P_LIST] = ONE;
        o[P_NMAX] = 118;
        o[P_BURST] = 0;
        SET(P_PX, 3, 194, 44);
        o[P_SX] = away;
        SET(P_CX, 14, LIST_Y + 25, 176, 4);
      }
      break;
    case UI_SCR_ANSWER:
      SET(P_BX, 24, 42, 15);
      SET(P_NX, 52, 25, ONE, v->pages > 9 ? 70 : v->pages > 1 ? 80 : 118);
      SET(P_CX, BAR_X, BAR_Y, BAR_W, 4);
      o[P_BAR] = ONE;
      SET(P_MX, BAR_X + 3, BAR_Y + 2, 0, 0, 4, 4);
      SET(P_KX, v->pages > 9 ? 124 : 133, v->pages > 1 ? 28 : -30);
      o[P_ARROW] = ONE;
      o[P_UX] = v->up ? 0 : away;
      o[P_DX] = v->down ? 0 : away;
      o[P_SX] = v->icon == SCENE_ICON_NONE ? away : 0;
      o[P_BODY] = 0;
      break;
    case UI_SCR_ERROR:
    case UI_SCR_SETUP:
      SET(P_BX, 90, 62, v->screen == UI_SCR_SETUP ? 25 : 30);
      o[v->screen == UI_SCR_SETUP ? P_LOCK : P_TRI] = ONE;
      SET(P_NX, 90, -40, 0, 146);
      SET(P_CX, 18, 178, 144, 42);
      o[P_BURST] = 42;
      SET(P_MX, 90, 66, 0, 0, 8, 4);
      SET(P_KX, 122, v->pages > 1 ? 24 : -30);
      o[P_ARROW] = ONE;
      o[P_UX] = v->up ? 0 : away;
      o[P_DX] = v->down ? 0 : away;
      o[P_SX] = v->icon == SCENE_ICON_NONE ? away : 0;
      o[P_BODY] = 0;
      break;
    default:  // sending / waiting
      SET(P_BX, 100, 54, 25);
      o[P_BURST] = 42;
      SET(P_NX, 100, 82, 0, 160);
      if (v->question) SET(P_CX, 6, 148, 188, 78);
      else SET(P_CX, 28, 174, 144, 42);
      SET(P_MX, 84, 141, 16, 0, 11, 8);
      SET(P_KX, 20, -30);
      o[P_UX] = o[P_DX] = o[P_SX] = away;
      if (v->question) o[P_LX] = 0;
      else SET(P_MX, 84, 142, 16, 0, 11, 8);
      break;
  }
}

void scene_apply(const SceneView *view) {
  if (!s_layer) return;
  int32_t now = now_ms();
  bool was_body = s_ready && has_body(s_view.screen);
  int16_t next[P_COUNT];
  pose_for(view, next);
  if (!s_ready) {  // opening: everything grows out of the middle
    memcpy(s_to, next, sizeof(next));
    s_to[P_BR] = 3;
    s_to[P_BY] = MID_Y;
    s_to[P_NY] = 240;
    s_to[P_CY] = 240;
    s_to[P_MX] = 100;
    s_to[P_MDX] = 0;
    s_pose = (Tween){.ms = 0};
    s_page = (Tween){.to = view->page * ONE};
    s_pages_t = (Tween){.to = view->pages};
    s_icon_new = view->icon;
    snprintf(s_card_new, sizeof(s_card_new), "%s", view->card ? view->card : "");
    snprintf(s_label_new, sizeof(s_label_new), "%s", view->label ? view->label : "");
  }
  if (memcmp(next, s_to, sizeof(next)) != 0) {
    for (int i = 0; i < P_COUNT; i++) s_from[i] = pose_at(i, now);
    memcpy(s_to, next, sizeof(next));
    s_pose = (Tween){.t0 = now, .ms = POSE_MS};
  }
  if (s_ready && s_view.screen != view->screen) {
    static const int8_t DEPTH[] = {0, 2, 2, 3, 3, 3, 1};  // Home, sending, waiting, answer, error, login, list
    s_slash_dir = DEPTH[view->screen] >= DEPTH[s_view.screen] ? 1 : -1;
    s_slash = (Tween){.t0 = now, .ms = SLASH_MS};
  }
  bool body = has_body(view->screen);  // elsewhere the page count means nothing: the bar shrinks from where it was
  if (body && view->page * ONE != s_page.to) {
    if (s_ready && s_view.screen == view->screen) go(&s_page, view->page * ONE, PAGE_MS, now);
    else s_page = (Tween){.to = view->page * ONE};
  }
  if (body && view->pages != s_pages_t.to) s_pages_t = (Tween){.to = view->pages};
  // Empty text means "nothing new": the old words stay while the card shrinks around them.
  if (view->card && view->card[0] && strncmp(view->card, s_card_new, sizeof(s_card_new) - 1) != 0) {
    if (pose_at(P_CH, now) < 14 || pose_at(P_CW, now) < 24) s_card_old[0] = '\0';  // it was a bar: no words to push out
    else memcpy(s_card_old, s_card_new, sizeof(s_card_old));
    snprintf(s_card_new, sizeof(s_card_new), "%s", view->card);
    s_card_swap = (Tween){.t0 = now, .ms = SWAP_MS};
  }
  if (view->label && view->label[0] && strncmp(view->label, s_label_new, sizeof(s_label_new) - 1) != 0) {
    memcpy(s_label_old, s_label_new, sizeof(s_label_old));
    snprintf(s_label_new, sizeof(s_label_new), "%s", view->label);
    if (s_view.screen == view->screen) s_label_swap = (Tween){.t0 = now, .ms = SWAP_MS};
  }
  if (view->icon != SCENE_ICON_NONE && view->icon != s_icon_new) {
    s_icon_old = s_icon_new;
    s_icon_new = view->icon;
    if (s_to[P_SX] == 0 && s_from[P_SX] == 0) s_icon_swap = (Tween){.t0 = now, .ms = SWAP_MS};
  }
  if (s_ready && was_body != has_body(view->screen)) {
    int total = was_body ? s_view.pages : scene_bot_count(), at = was_body ? s_view.page : wrap(s_ring.to / ONE, scene_bot_count());
    snprintf(s_count_old, sizeof(s_count_old), "%d/%d", at + 1, total);
    s_count_swap = (Tween){.t0 = now, .ms = POSE_MS};
  }
  s_view = *view;
  s_view.card = s_view.label = NULL;
  if (was_body && !has_body(view->screen)) s_body_out = true;
  if (has_body(view->screen)) s_body_out = false;
  s_ready = true;
  wake();
}

void scene_body_enter(void) {
  int32_t now = now_ms();
  for (int i = 0; i < P_COUNT; i++) s_from[i] = pose_at(i, now);
  s_from[P_BODY] = BODY_AWAY;
  s_pose = (Tween){.t0 = now, .ms = POSE_MS};
  s_body_out = false;
  scene_body_moved(BODY_AWAY);
  wake();
}

void scene_ring_to(int index, int direction) {
  int n = scene_bot_count();
  if (n < 1) return;
  int32_t now = now_ms();
  int at = s_ring.to / ONE, here = wrap(at, n);
  // Same Bots, small numbers: the list needs positions inside 0..n-1.
  int shift = (here - at) * ONE;
  s_ring.to += shift;
  s_ring.from += shift;
  int step = index - here;
  if (direction > 0 && step < 0) step += n;
  if (direction < 0 && step > 0) step -= n;
  if (step) go(&s_ring, (here + step) * ONE, RING_MS, now);
  wake();
}

void scene_ring_reset(int index) {
  s_ring = (Tween){.from = index * ONE, .to = index * ONE};
  if (s_layer) wake();
}

void scene_stop(void) {
  if (s_timer) {
    app_timer_cancel(s_timer);
    s_timer = NULL;
  }
}

// The screen has 4 levels per channel, so one step stronger is +33%: too much. Instead one or two pixels
// in every 2x2 block take the stronger colour, which the eye reads as about 10% more.
static void draw_ink(Layer *layer, GContext *ctx) {
  static const struct { uint8_t from, to, two; } INK[] = {
    {0xEB, 0xD7, 0},  // AAAAFF -> 5555FF
    {0xFD, 0xF9, 0},  // FFFF55 -> FFAA55
    {0xDE, 0xCD, 0},  // 55FFAA -> 00FF55
    {0xEF, 0xDF, 1},  // AAFFFF -> 55FFFF, the palest: twice as much
    {0xFA, 0xF5, 0},  // FFAAAA -> FF5555
  };
  uint8_t odd[256], even[256];
  for (int i = 0; i < 256; i++) odd[i] = even[i] = i;
  for (unsigned i = 0; i < ARRAY_LENGTH(INK); i++) {
    odd[INK[i].from] = INK[i].to;
    if (INK[i].two) even[INK[i].from] = INK[i].to;
  }
  GBitmap *fb = graphics_capture_frame_buffer(ctx);
  if (!fb) return;
  GRect b = gbitmap_get_bounds(fb);
  for (int y = STATUS_BAR_LAYER_HEIGHT; y < b.size.h; y++) {
    GBitmapDataRowInfo row = gbitmap_get_data_row_info(fb, y);
    const uint8_t *map = y & 1 ? odd : even;
    for (int x = row.min_x + ((row.min_x ^ y) & 1); x <= row.max_x; x += 2) row.data[x] = map[row.data[x]];
  }
  graphics_release_frame_buffer(ctx, fb);
}

Layer *scene_create_ink(GRect frame) {
  s_ink = layer_create(frame);
  layer_set_update_proc(s_ink, draw_ink);
  return s_ink;
}

// Diagonal bands that rush across, under everything, at each change of screen.
static void draw_back(Layer *layer, GContext *ctx) {
  int32_t now = now_ms();
  if (!running(&s_slash, now)) return;
  int p = progress(&s_slash, now), ring = value(&s_ring, now);
  static const struct { int8_t delay; int16_t w; int8_t color; } BAND[] = {{0, 12, -1}, {5, 52, 1}, {12, 8, -1}, {15, 70, 0}, {24, 26, 2}};
  graphics_context_set_antialiased(ctx, true);
  for (unsigned i = 0; i < ARRAY_LENGTH(BAND); i++) {
    int q = (p - BAND[i].delay * 10) * ONE / (ONE - 240);
    if (q <= 0 || q >= ONE) continue;
    int x = mix(W + 10, -BAND[i].w - 110, q);
    if (s_slash_dir < 0) x = W - BAND[i].w - 100 - x;
    GColor c = BAND[i].color < 0 ? GColorBlack : (GColor){.argb = ring_color(PASTEL, ring + BAND[i].color * ONE)};
    draw_plate(ctx, x, 0, BAND[i].w + 100, 228, 100, 0, c);
    if (BAND[i].color == 0) {  // halftone edge
      graphics_context_set_fill_color(ctx, c);
      for (int row = 0; row < 12; row++) {
        int y = 8 + row * 20, edge = s_slash_dir > 0 ? x + BAND[i].w + 100 - 100 * y / 228 : x + 100 - 100 * y / 228;
        for (int k = 0; k < 3; k++) graphics_fill_circle(ctx, GPoint(edge + s_slash_dir * (6 + k * 11), y + (k & 1) * 10), 5 - k);
      }
    }
  }
}

Layer *scene_create_back(GRect frame) {
  s_back = layer_create(frame);
  layer_set_update_proc(s_back, draw_back);
  return s_back;
}

Layer *scene_create(GRect frame) {
  s_epoch = time(NULL);
  s_ready = false;
  s_path = gpath_create(&s_path_info);
  s_layer = layer_create(frame);
  layer_set_update_proc(s_layer, draw);
  s_card = layer_create(GRect(0, 0, 1, 1));
  layer_set_update_proc(s_card, draw_card);
  layer_add_child(s_layer, s_card);
  return s_layer;
}

void scene_destroy(void) {
  scene_stop();
  if (s_card) layer_destroy(s_card);
  if (s_layer) layer_destroy(s_layer);
  if (s_back) layer_destroy(s_back);
  if (s_ink) layer_destroy(s_ink);
  s_back = s_ink = NULL;
  if (s_path) gpath_destroy(s_path);
  s_card = s_layer = NULL;
  s_path = NULL;
}
