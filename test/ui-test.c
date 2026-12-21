/* Host test for the pure UI command logic in watch/src/c/ui_logic.h (used by main.c). */
#include <stdio.h>
#include "ui_logic.h"

static int failures = 0, total = 0;
static void check(int ok, const char *name) {
  total++;
  printf("%s %s\n", ok ? "  ok  " : " FAIL ", name);
  if (!ok) failures++;
}
#define IS(a, b) check((a) == (b), #a " = " #b)

int main(void) {
  /* Home: UP/DOWN change Bot; SELECT speaks; list via «☰ Bot» or SELECT long. */
  IS(ui_tap_action(UI_SCR_HOME, 30, 40, 3), UI_ACT_MENU);      /* «☰ Bot» */
  IS(ui_tap_action(UI_SCR_HOME, 30, 40, 1), UI_ACT_MENU);      /* list reachable with one Bot */
  IS(ui_tap_action(UI_SCR_HOME, 30, 40, 0), UI_ACT_NONE);      /* no list without Bots */
  IS(ui_tap_action(UI_SCR_HOME, 83, 190, 3), UI_ACT_SPEAK);    /* Parla */
  IS(ui_tap_action(UI_SCR_HOME, 83, 168, 3), UI_ACT_SPEAK);    /* Parla target top y=168 */
  IS(ui_tap_action(UI_SCR_HOME, 83, 167, 3), UI_ACT_NONE);     /* gap between mascot and Parla */
  IS(ui_tap_action(UI_SCR_HOME, 83, 211, 3), UI_ACT_SPEAK);    /* Parla target bottom y=211 */
  IS(ui_tap_action(UI_SCR_HOME, 83, 212, 3), UI_ACT_NONE);     /* below Parla target */
  IS(ui_tap_action(UI_SCR_HOME, 30, 120, 3), UI_ACT_SPEAK);    /* mascot body x=27..138 y=64..162 */
  IS(ui_tap_action(UI_SCR_HOME, 83, 100, 3), UI_ACT_SPEAK);    /* mascot centre */
  IS(ui_tap_action(UI_SCR_HOME, 5, 100, 3), UI_ACT_NONE);      /* outside the mascot */
  IS(ui_tap_action(UI_SCR_HOME, 83, 162, 3), UI_ACT_SPEAK);    /* last row of mascot target y=64..162 */
  IS(ui_tap_action(UI_SCR_HOME, 83, 163, 3), UI_ACT_NONE);     /* below the mascot target */
  IS(ui_tap_action(UI_SCR_HOME, 170, 38, 3), UI_ACT_BOT_PREV); /* UP icon slot */
  IS(ui_tap_action(UI_SCR_HOME, 170, 114, 3), UI_ACT_SPEAK);   /* mic slot */
  IS(ui_tap_action(UI_SCR_HOME, 170, 190, 3), UI_ACT_BOT_NEXT);/* DOWN icon slot */
  IS(ui_select_action(UI_SCR_HOME), UI_ACT_SPEAK);
  IS(ui_long_action(UI_SCR_HOME), UI_ACT_MENU);
  IS(ui_move_action(UI_SCR_HOME, 0, 0), UI_ACT_BOT_PREV);
  IS(ui_move_action(UI_SCR_HOME, 1, 0), UI_ACT_BOT_NEXT);
  IS(ui_pan_action(UI_SCR_HOME, -30, 0, 0), UI_ACT_BOT_NEXT);
  IS(ui_pan_action(UI_SCR_HOME, 30, 0, 0), UI_ACT_BOT_PREV);
  IS(ui_pan_action(UI_SCR_HOME, 10, 100, 0), UI_ACT_NONE);
  IS(ui_pan_action(UI_SCR_HOME, 0, -400, 0), UI_ACT_NONE);     /* flick needs >= 12 px */
  IS(ui_pan_action(UI_SCR_HOME, -12, -400, 0), UI_ACT_BOT_NEXT);
  IS(ui_pan_action(UI_SCR_HOME, 12, 400, 0), UI_ACT_BOT_PREV);

  /* List: highlighted row centred at y=124, rows 56 px apart; it does not go round. */
  IS(ui_select_action(UI_SCR_LIST), UI_ACT_LIST_PICK);
  IS(ui_move_action(UI_SCR_LIST, 1, 0), UI_ACT_BOT_NEXT);
  IS(ui_long_action(UI_SCR_LIST), UI_ACT_NONE);
  IS(ui_tap_action(UI_SCR_LIST, 170, 114, 3), UI_ACT_NONE);
  IS(ui_list_row(1, 3, 124), 1);
  IS(ui_list_row(1, 3, 96), 1);
  IS(ui_list_row(1, 3, 95), 0);
  IS(ui_list_row(1, 3, 151), 1);
  IS(ui_list_row(1, 3, 152), 2);
  IS(ui_list_row(2, 3, 180), -1);
  IS(ui_list_row(0, 3, 70), -1);
  IS(ui_list_row(1, 3, 30), -1);
  IS(ui_list_drag(-24), 1);
  IS(ui_list_drag(-120), 2);
  IS(ui_list_drag(60), -1);

  /* Listen/Wait: only BACK (handled in main.c); no taps or double dictation. */
  IS(ui_tap_action(UI_SCR_LISTEN, 83, 196, 3), UI_ACT_NONE);
  IS(ui_tap_action(UI_SCR_LISTEN, 170, 114, 3), UI_ACT_NONE);  /* sending has no action bar */
  IS(ui_tap_action(UI_SCR_WAIT, 100, 196, 3), UI_ACT_NONE);
  IS(ui_select_action(UI_SCR_LISTEN), UI_ACT_NONE);
  IS(ui_select_action(UI_SCR_WAIT), UI_ACT_NONE);
  IS(ui_long_action(UI_SCR_WAIT), UI_ACT_NONE);
  IS(ui_move_action(UI_SCR_WAIT, 1, 0), UI_ACT_NONE);

  /* Answer: pages with UP/DOWN and swipes; mic slot 44 px, tap-only; scrolling never speaks. */
  IS(ui_tap_action(UI_SCR_ANSWER, 170, 38, 3), UI_ACT_PAGE_PREV);
  IS(ui_tap_action(UI_SCR_ANSWER, 170, 114, 3), UI_ACT_SPEAK);   /* mic target x=156..199 */
  IS(ui_tap_action(UI_SCR_ANSWER, 156, 100, 3), UI_ACT_SPEAK);   /* left edge of 44 px target */
  IS(ui_tap_action(UI_SCR_ANSWER, 199, 100, 3), UI_ACT_SPEAK);   /* right edge of 44 px target */
  IS(ui_tap_action(UI_SCR_ANSWER, 155, 100, 3), UI_ACT_NONE);    /* just outside */
  IS(ui_tap_action(UI_SCR_ANSWER, 170, 91, 3), UI_ACT_NONE);     /* above 44 px target */
  IS(ui_tap_action(UI_SCR_ANSWER, 170, 92, 3), UI_ACT_SPEAK);    /* top edge */
  IS(ui_tap_action(UI_SCR_ANSWER, 170, 135, 3), UI_ACT_SPEAK);   /* bottom edge */
  IS(ui_tap_action(UI_SCR_ANSWER, 170, 136, 3), UI_ACT_NONE);    /* below 44 px target */
  IS(ui_tap_action(UI_SCR_ANSWER, 170, 190, 3), UI_ACT_PAGE_NEXT);
  IS(ui_tap_action(UI_SCR_ANSWER, 20, 43, 3), UI_ACT_SPEAK);     /* 44x44 mascot avatar (0,21) */
  IS(ui_tap_action(UI_SCR_ANSWER, 43, 64, 3), UI_ACT_SPEAK);     /* bottom-right corner */
  IS(ui_tap_action(UI_SCR_ANSWER, 44, 43, 3), UI_ACT_NONE);      /* right of avatar target */
  IS(ui_tap_action(UI_SCR_ANSWER, 20, 65, 3), UI_ACT_NONE);      /* below avatar target */
  IS(ui_tap_action(UI_SCR_ANSWER, 80, 120, 3), UI_ACT_NONE);     /* reading text */
  IS(ui_tap_action(UI_SCR_ANSWER, 80, 205, 3), UI_ACT_NONE);     /* old bottom strip gone */
  IS(ui_select_action(UI_SCR_ANSWER), UI_ACT_SPEAK);
  IS(ui_long_action(UI_SCR_ANSWER), UI_ACT_NONE);  /* no resend from Answer */
  IS(ui_move_action(UI_SCR_ANSWER, 0, 1), UI_ACT_PAGE_PREV);
  IS(ui_move_action(UI_SCR_ANSWER, 1, 1), UI_ACT_PAGE_NEXT);
  IS(ui_pan_action(UI_SCR_ANSWER, -24, 0, 1), UI_ACT_PAGE_NEXT);
  IS(ui_pan_action(UI_SCR_ANSWER, 24, 0, 1), UI_ACT_PAGE_PREV);
  IS(ui_pan_action(UI_SCR_ANSWER, 23, 349, 1), UI_ACT_NONE);
  IS(ui_pan_action(UI_SCR_ANSWER, 0, -350, 1), UI_ACT_NONE);     /* flick needs >= 12 px */
  IS(ui_pan_action(UI_SCR_ANSWER, 11, -350, 1), UI_ACT_NONE);
  IS(ui_pan_action(UI_SCR_ANSWER, 12, -350, 1), UI_ACT_PAGE_NEXT);

  /* Error and login: label, central icon and Bot run the single action; long text pages with UP/DOWN. */
  IS(ui_tap_action(UI_SCR_ERROR, 80, 200, 3), UI_ACT_RETRY);
  IS(ui_tap_action(UI_SCR_ERROR, 170, 114, 3), UI_ACT_RETRY);
  IS(ui_tap_action(UI_SCR_ERROR, 80, 90, 3), UI_ACT_NONE);      /* warning icon is not a button */
  IS(ui_select_action(UI_SCR_ERROR), UI_ACT_RETRY);
  IS(ui_long_action(UI_SCR_ERROR), UI_ACT_NONE);
  IS(ui_move_action(UI_SCR_ERROR, 1, 0), UI_ACT_NONE);
  IS(ui_move_action(UI_SCR_ERROR, 1, 1), UI_ACT_PAGE_NEXT);
  IS(ui_pan_action(UI_SCR_ERROR, -30, 0, 1), UI_ACT_PAGE_NEXT);
  IS(ui_tap_action(UI_SCR_SETUP, 80, 200, 3), UI_ACT_RETRY);
  IS(ui_tap_action(UI_SCR_SETUP, 170, 114, 3), UI_ACT_RETRY);
  IS(ui_tap_action(UI_SCR_ERROR, 170, 38, 3), UI_ACT_PAGE_PREV);  /* paged error: bar arrows */
  IS(ui_tap_action(UI_SCR_ERROR, 170, 190, 3), UI_ACT_PAGE_NEXT);
  IS(ui_tap_action(UI_SCR_SETUP, 170, 38, 3), UI_ACT_PAGE_PREV);
  IS(ui_tap_action(UI_SCR_SETUP, 170, 190, 3), UI_ACT_PAGE_NEXT);
  IS(ui_tap_action(UI_SCR_SETUP, 80, 50, 3), UI_ACT_NONE);      /* lock icon is not a button */
  IS(ui_select_action(UI_SCR_SETUP), UI_ACT_RETRY);
  IS(ui_move_action(UI_SCR_SETUP, 0, 1), UI_ACT_PAGE_PREV);

  /* Declared thresholds and long press timings. */
  IS(UI_LONG_PRESS_MS, 700);
  IS(UI_LONG_MOVE_PX, 12);
  IS(UI_PAN_FAR_PX, 24);
  IS(UI_PAN_FLICK_PX_S, 350);

  printf(failures ? "\nUI: %d FALLITI\n" : "UI: %d/%d ok\n", failures ? failures : total, total);
  return failures ? 1 : 0;
}
