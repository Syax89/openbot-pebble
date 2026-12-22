# Controls

What each button and gesture does. The logic is in `watch/src/c/ui_logic.h`, checked by `test/ui-test.c`.

## Buttons

| Screen | SELECT | Hold SELECT (700 ms) | UP / DOWN | BACK |
|---|---|---|---|---|
| Home | speak | open the list | previous / next Bot | leave |
| Sending, waiting | short buzz | – | – | leave (the request goes on) |
| Answer | speak again | – | page | Home |
| Error, sign-in | the action on the card | – | page, if the text is long | Home / leave |
| List | choose | – | move, keep pressed to go on | close |

## Touch

Areas are x, y, width, height in pixels.

| Screen | Tap | Drag up / down | Swipe right |
|---|---|---|---|
| Home | menu (0,20,68,44) opens the list; Bot (27,64,112,99) or card (0,168,156,44) speaks; right side: previous, speak, next | next / previous Bot | leave |
| Answer | microphone (156,92,44,44) or Bot (0,21,44,44) speaks; right side: page | page | Home |
| Error, sign-in | card (0,174,156,44) or SELECT shard: the action | page, if the text is long | Home / leave |
| List | a row chooses it. The highlighted one is centred at y = 124, one row every 56 px | one row every 56 px, at least one | close |

A long press on Home opens the list. The right side is x 156 to 199, at y 16–59, 92–135 and 168–211.

- A tap counts only when the finger lifts without having dragged, so scrolling never starts dictation.
- A drag counts from 24 px, or from 12 px at 350 px/s.

## Behaviour worth knowing

- **Changing Bot is local.** The phone is told once, 900 ms after the last change. It waits 600 ms more, makes one request, and writes to the watch only if there is a question or a new answer.
- **Every command names its Bot**, so a message cannot reach the wrong one.
- **Nothing is resent by itself.** If a message may have been lost, the watch says so and leaves the choice to you.
- **When a Bot is waiting for you**, dictation is off: answer in OpenBot.
- **A new answer** that came while Wink was closed is shown when you open it again.
- **An answer counts as seen only when the watch has received it.** Otherwise it is shown at the next start.
- **If the phone goes away for more than 8 seconds** during a wait, the watch says so. When the phone is back, it asks again how things are, without a press and without resending anything.
