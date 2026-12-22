# Battery

What costs power in Wink, from the most to the least, and what it does about it.

| What | What Wink does |
|---|---|
| Backlight | Held on only while waiting, for the time chosen in the settings, and only if the watch had already switched it on. In daylight, or with the backlight off in the watch's settings, it stays off. Details: [backlight.md](backlight.md). |
| Drawing | Nothing is drawn while nothing moves. A wait is lively for 20 seconds or while the light is on, then it takes one small step a second. When something else has the screen, no frames at all. |
| Radio | Changing Bot sends one message, when the scrolling stops. A long wait sends one short message every 30 seconds. |
| Phone | Looks at OpenBot every 2.5 seconds at first, then every 4.5, 9 and 15. After an answer it looks less and less often, and stops after 90 seconds. |

Measured in the emulator, waiting for an answer: about 900 frames a minute before 5.7.2, about 60 now after the first 20 seconds. On Home and on an answer: none. The emulator cannot measure power: days of battery need a real watch.
