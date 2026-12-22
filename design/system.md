# Design system

Screen: 200 × 228 pixels, 64 colours (each channel is 00, 55, AA or FF). The code is `watch/src/c/scene.c`.

## Principles

1. **One scene.** There are no pages to swap. Every element has a place on every screen and travels there.
2. **White ground, flat colour, hard black.** No gradients, no outlines around everything, no grey boxes.
3. **Slanted, never crooked.** Plates lean right by 7 to 9 px. Text itself is always straight.
4. **Reading comes first.** Slashes pass *under* text and shapes. Answers are black on white, with nothing behind them.
5. **Still when nothing happens.** No idle animation, except while waiting.

## Colour

| Use | Pastel | Middle | Dark |
|---|---|---|---|
| Bot 0 | `#AAAAFF` | `#AA00FF` | `#5500AA` |
| Bot 1 | `#FFFF55` | `#FFAA00` | `#AA5500` |
| Bot 2 | `#55FFAA` | `#00AA55` | `#005500` |
| Bot 3 | `#AAFFFF` | `#00AAFF` | `#0055AA` |
| Error | `#FFAAAA` | – | `#AA0055` |

- Text is black, `#555555`, or white on black. Pastels never carry white text.
- The shard behind a Bot has the colour of the *next* Bot.
- When the Bot changes, its colour passes through white. Blending violet and yellow directly gives grey.

**Ink.** The real screen is much paler than the codes say: `#FFFF55` is cream there, `#AAAAFF` grey-blue. So the code draws with the pastels above, and `draw_ink`, the last layer, turns each of them into 2 x 2 cells of stronger colours:

| Pastel | On the screen | About what you see |
|---|---|---|
| Bot 0 | 3 `#AA55FF`, 1 `#AAAAFF` | violet `#9994D8` |
| Bot 1 | `#FFFF00` | yellow `#FFEEAB` |
| Bot 2 | `#00FF55` | green `#8EE69E` |
| Bot 3 | 3 `#00FFFF`, 1 `#00AAFF` | sky `#76E5EB` |
| Error | 3 `#FF5555`, 1 `#FFAAAA` | coral `#E88381` |

Choose colours by how they look on the watch, never by their code. The emulator's `pebble screenshot` imitates the real screen; its window does not. The pictures here use the same table (`tools/real-colours.json`).

For print and web, where all colours exist: violet `#B48CFF`, yellow `#FFE94F`, mint `#5CF08A`, sky `#62E6FF`, coral `#FF8F95`, black, white.

## Shapes

- Each shape is 48 radii around a centre, so any shape can turn into any other. Add new ones in `tools/make-shapes.py`.
- In an error a Bot folds into a triangle and shows «!», at sign-in into a padlock with its keyhole.
- The shard has eight straight spikes of uneven length. Even spikes look like a flower.
- Shadows are solid black, 3 to 4 px down and right.

## Bots

Five styles, chosen in the settings: Origami (the first), Initials, Cyclops, Emblems, Orbits. Each has four figures, one per colour.

- Every figure is a short list of flat facets in `tools/make-figures.py`, the only source for the watch, the settings page and the pictures here. Change it there and run it.
- Use the three tones of the Bot, black and white. No gradients, no outlines, at most 24 points per facet.
- The first facet is the whole outline and casts the shadow. A figure must still read at 12 px of radius.
- To change style or to become something else, a Bot **folds**: every corner slides to its place in the other shape. The places are worked out by the tool, because the watch is too slow for that.
- Life comes only from movement: the cyclops looks where the Bots are going and blinks while waiting, the satellites turn.
- **Never two eyes on a plain rounded shape:** that is how OpenBot draws its own characters.
- The letters of Initials are strokes drawn for Wink, not a font.

## Type

System fonts only: Gothic 24 Bold for names, Gothic 24 for answers, Gothic 18 Bold for cards and counters, Gothic 18 for the state line. In print: Inter, heavy and italic on black plates.

## Where things live

| Element | Home | List | Waiting | Answer | Error / sign-in |
|---|---|---|---|---|---|
| Bot | large, on a shard | on the black row | top, shard turning | small, in the header | becomes triangle / padlock |
| Neighbours | by UP and DOWN | rows | off the edge | become page arrows | arrows, if needed |
| Name | black plate | plate becomes the row | black plate | header | leaves through the top |
| Card | "Talk" | line under the row | the question | reading bar | the action |
| Three marks | menu | menu | hopping | into the bar | behind the Bot |
| Counter | Bot 1/4 | Bot 1/4 | off the edge | page 1/3 | page, if needed |
| SELECT shard | microphone | off the edge | off the edge | microphone | retry / back / list |

## Motion

| What | Time | Curve |
|---|---|---|
| Change of screen | 600 ms | overshoots a little and snaps back; groups start one after the other |
| Change of Bot | 420 ms | ease out |
| Change of style | 520 ms | folds into a disc, opens as the new figure |
| Page | 380 ms | ease in and out, the text scrolls the whole way |
| Words in a card | 420 ms | the old ones leave upwards, the new ones follow |
| Slashes | 620 ms | five bands, from the right going deeper, from the left coming back |

- A new command never waits: motion restarts from wherever things are.
- Only positions overshoot. Sizes and text never do.
- The timer stops when nothing moves. While waiting it ticks every 66 ms.
