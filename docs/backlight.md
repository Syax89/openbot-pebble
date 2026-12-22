# Backlight

- **While waiting** the light stays on for the time chosen in the settings: automatic, 20 seconds, 1 minute (default) or 3 minutes. Below 20% battery, unless charging, Wink does not force it. If the watch had not switched the light on (daylight, or backlight off in its settings), Wink leaves it off.
- **When a wait ends** the watch's normal interaction time starts again (`light_done`). Calling `light_enable(false)` alone switches the screen off at once, even right after a button press.
- **Changing Bot** is not a wait: it only renews the interaction time.
- **When something else takes the screen**, or on leaving, the light goes back to the watch, which keeps its normal time.

The light is always white. The emulator shows only on and off: check the rest on a real watch.
