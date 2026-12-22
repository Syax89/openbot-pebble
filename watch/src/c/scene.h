// The one continuous picture of the app (design/system.md). Nothing is swapped between screens:
// every element has a place on every screen and travels there. main.c says what to show.
#pragma once
#include <pebble.h>

// Same numbers as UI_SCR_* in ui_logic.h.
enum { SCENE_ICON_NONE = 0, SCENE_ICON_MIC, SCENE_ICON_RETRY, SCENE_ICON_BACK, SCENE_ICON_LIST };

typedef struct {
  int screen;          // UI_SCR_*
  int icon;            // SCENE_ICON_* on the SELECT bump
  bool up, down;       // pages before / after (Answer, Error, Login)
  int page, pages;
  const char *card;    // text in the card: action, link status or the question just asked
  bool question;       // the card holds the question (large card while waiting)
  const char *label;   // state line while waiting
  bool working;        // dots bounce
} SceneView;

// Supplied by main.c.
const char *scene_bot_name(int index);
int scene_bot_shape(int index);
int scene_bot_count(void);
void scene_body_moved(int dy);      // place the page text dy px below its rest position
void scene_body_gone(void);         // the page text has left the screen

Layer *scene_create_back(GRect frame);  // goes under the page text; scene_destroy frees it too
Layer *scene_create(GRect frame);
Layer *scene_create_ink(GRect frame);   // goes on top of everything: deepens the pastels
void scene_destroy(void);
void scene_apply(const SceneView *view);
void scene_body_enter(void);        // new page text: bring it in from below
void scene_ring_to(int index, int direction);  // direction -1/+1 = that way round, 0 = shortest
void scene_ring_reset(int index);   // the list itself changed: no motion
void scene_style(int style, bool animate);  // STYLE_* in figures.h
void scene_awake(void);             // the light came on: what moves while waiting picks up again
void scene_pause(bool pause);       // no frames while something else has the screen
void scene_stop(void);
