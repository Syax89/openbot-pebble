// Pure UI command logic for OpenBot on Pebble Time 2 (no Pebble SDK dependency).
// main.c calls these functions, and test/ui-test.c checks them on the host.
// Design: design-v5/NOTE.md. Commands:
//   Home: UP/DOWN change Bot; SELECT speaks; SELECT long or tap «☰ Bot» opens the list.
//   Answer: UP/DOWN turn pages; SELECT speaks; SELECT long does nothing (no resend).
//   On Answer the mascot touch target is 44x44 at (0,21) and the mic target 44x44 at (156,92);
//   only a recognised tap on release acts; pan/swipe cancels the tap in main.c.
#pragma once

enum {
  UI_SCR_HOME = 0, UI_SCR_LISTEN, UI_SCR_WAIT, UI_SCR_ANSWER, UI_SCR_ERROR, UI_SCR_SETUP,
  UI_SCR_LIST
};

enum {
  UI_ACT_NONE = 0,
  UI_ACT_MENU,       // open the Bot list
  UI_ACT_SPEAK,      // start dictation (Parla / mic)
  UI_ACT_RETRY,      // error/login main action (Riprova, Torna al Bot, Scegli Bot or Ricontrolla)
  UI_ACT_BOT_PREV,
  UI_ACT_BOT_NEXT,
  UI_ACT_PAGE_PREV,
  UI_ACT_PAGE_NEXT,
  UI_ACT_LIST_PICK   // list: choose the highlighted Bot
};

// Bot list drawn by scene.c: the highlighted row is always centred here.
#define UI_LIST_Y 124
#define UI_LIST_STEP 56

#define UI_PAN_FAR_PX 24
#define UI_PAN_MIN_FLICK_PX 12
#define UI_PAN_FLICK_PX_S 350
#define UI_LONG_PRESS_MS 700
#define UI_LONG_MOVE_PX 12

// Answer mic touch target (Design Critic fix 3): 44 x 44 px starting at x=156, y=92.
// It overlaps the scrollbar track; main.c only acts on a recognised tap on release and
// cancels it on pan/swipe (tap_block_now in pan_handler).
#define UI_MIC_X 156
#define UI_MIC_W 44
#define UI_MIC_Y 92
#define UI_MIC_H 44

static inline int ui_mic_hit(int x, int y) {
  return x >= UI_MIC_X && x < UI_MIC_X + UI_MIC_W && y >= UI_MIC_Y && y < UI_MIC_Y + UI_MIC_H;
}

// Row under a tap, or -1. `row` is the highlighted one.
static inline int ui_list_row(int row, int count, int y) {
  int d = y - UI_LIST_Y + UI_LIST_STEP / 2;
  int step = d >= 0 ? d / UI_LIST_STEP : -((-d + UI_LIST_STEP - 1) / UI_LIST_STEP);
  int hit = row + step;
  return y >= 48 && hit >= 0 && hit < count ? hit : -1;
}

// Rows to move after a vertical drag of dy px (finger up = further down the list).
static inline int ui_list_drag(int dy) {
  int rows = (dy < 0 ? -dy : dy) / UI_LIST_STEP;
  if (rows < 1) rows = 1;
  return dy < 0 ? rows : -rows;
}

static inline int ui_screen_has_action_bar(int scr) {
  return scr == UI_SCR_HOME || scr == UI_SCR_ANSWER ||
         scr == UI_SCR_ERROR || scr == UI_SCR_SETUP;
}

static inline int ui_action_bar_slot(int x, int y) {
  if (x < 156) return -1;
  if (y >= 16 && y < 60) return 0;   // UP slot
  if (y >= 92 && y < 136) return 1;  // SELECT slot
  if (y >= 168 && y < 212) return 2; // DOWN slot
  return -1;
}

static inline int ui_tap_action(int scr, int x, int y, int agent_count) {
  if (ui_screen_has_action_bar(scr) && x >= 156) {
    int slot = ui_action_bar_slot(x, y);
    if (slot == 0) {
      if (scr == UI_SCR_HOME) return UI_ACT_BOT_PREV;
      if (scr == UI_SCR_ANSWER || scr == UI_SCR_ERROR || scr == UI_SCR_SETUP) return UI_ACT_PAGE_PREV;
      return UI_ACT_NONE;
    }
    if (slot == 1) {
      if (scr == UI_SCR_ANSWER) return ui_mic_hit(x, y) ? UI_ACT_SPEAK : UI_ACT_NONE;
      if (scr == UI_SCR_HOME) return UI_ACT_SPEAK;
      if (scr == UI_SCR_ERROR || scr == UI_SCR_SETUP) return UI_ACT_RETRY;
      return UI_ACT_NONE;
    }
    if (slot == 2) {
      if (scr == UI_SCR_HOME) return UI_ACT_BOT_NEXT;
      if (scr == UI_SCR_ANSWER || scr == UI_SCR_ERROR || scr == UI_SCR_SETUP) return UI_ACT_PAGE_NEXT;
      return UI_ACT_NONE;
    }
    return UI_ACT_NONE;
  }
  switch (scr) {
    case UI_SCR_HOME:
      if (y >= 20 && y < 64 && x < 68 && agent_count >= 1) return UI_ACT_MENU;
      if (y >= 168 && y < 212) return UI_ACT_SPEAK;          // Parla touch target (0,168,156,44)
      if (x >= 27 && x < 139 && y >= 64 && y < 163) return UI_ACT_SPEAK;  // mascot (27,64,112,99)
      return UI_ACT_NONE;
    case UI_SCR_ANSWER:
      if (x < 44 && y >= 21 && y < 65) return UI_ACT_SPEAK;  // 44x44 mascot avatar (0,21)
      return UI_ACT_NONE;
    case UI_SCR_ERROR:
    case UI_SCR_SETUP:
      if (y >= 174 && y < 218) return UI_ACT_RETRY;          // bottom action (0,174,156,44)
      return UI_ACT_NONE;
    default:
      return UI_ACT_NONE;  // Invio / Attesa: no extra tap action
  }
}

// SELECT physical click twin.
static inline int ui_select_action(int scr) {
  switch (scr) {
    case UI_SCR_HOME:
    case UI_SCR_ANSWER:
      return UI_ACT_SPEAK;
    case UI_SCR_ERROR:
    case UI_SCR_SETUP:
      return UI_ACT_RETRY;
    case UI_SCR_LIST:
      return UI_ACT_LIST_PICK;
    default:
      return UI_ACT_NONE;  // Invio / Attesa: ignore a second dictation
  }
}

// SELECT long (700 ms) and touch long press twin.
static inline int ui_long_action(int scr) {
  if (scr == UI_SCR_HOME) return UI_ACT_MENU;
  return UI_ACT_NONE;  // no resend from Answer: avoids duplicate requests
}

// UP/DOWN physical click twins.
static inline int ui_move_action(int scr, int down, int scrollable) {
  if (scr == UI_SCR_HOME || scr == UI_SCR_LIST) return down ? UI_ACT_BOT_NEXT : UI_ACT_BOT_PREV;
  if (scr == UI_SCR_ANSWER) return down ? UI_ACT_PAGE_NEXT : UI_ACT_PAGE_PREV;
  if ((scr == UI_SCR_ERROR || scr == UI_SCR_SETUP) && scrollable)
    return down ? UI_ACT_PAGE_NEXT : UI_ACT_PAGE_PREV;
  return UI_ACT_NONE;
}

// Vertical pan / swipe twins, declared thresholds: 24 px far or 350 px/s flick.
static inline int ui_pan_action(int scr, int dy, int vy, int scrollable) {
  int ady = dy < 0 ? -dy : dy;
  int far = ady >= UI_PAN_FAR_PX;
  int flick = ady >= UI_PAN_MIN_FLICK_PX && (vy >= UI_PAN_FLICK_PX_S || vy <= -UI_PAN_FLICK_PX_S);
  if (!far && !flick) return UI_ACT_NONE;
  int up = dy < 0 || (!far && vy < 0);  // finger up = next item/page (DOWN twin)
  if (scr == UI_SCR_HOME || scr == UI_SCR_LIST) return up ? UI_ACT_BOT_NEXT : UI_ACT_BOT_PREV;
  if (scr == UI_SCR_ANSWER || ((scr == UI_SCR_ERROR || scr == UI_SCR_SETUP) && scrollable))
    return up ? UI_ACT_PAGE_NEXT : UI_ACT_PAGE_PREV;
  return UI_ACT_NONE;
}
