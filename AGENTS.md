# Rules for AI agents

Wink is a Pebble Time 2 app (C) with a phone part (JavaScript) for the agents of openbot.run. It is not for the other project called OpenBot.

## Before you start

- Read [design/brief.md](design/brief.md) and [design/system.md](design/system.md) for anything visible, [docs/security.md](docs/security.md) for anything in `phone/src`.
- Ignore `design/history`: it is an archive.
- Do what was asked and nothing more. If a request conflicts with these rules, say so and ask.

## Map

| To change | Go to |
|---|---|
| Drawing, positions, motion | `watch/src/c/scene.c` |
| The Bots, in any style | `tools/make-figures.py` |
| State, buttons, touch, messages | `watch/src/c/main.c` |
| Which button or tap does what | `watch/src/c/ui_logic.h`, then `test/ui-test.c` and `docs/controls.md` |
| Conversation, texts from the phone | `phone/src/index.js` |
| Account, relay, encryption | `phone/src/client.js`, `host-key.js`, `crypto.js`, `vault.js` |
| Settings page | `phone/src/config-page.js` |

Generated, never edit by hand: `watch/src/pkjs/index.js` (`phone/build.sh`), `watch/src/c/figures.h` and `phone/src/figures.js` (`tools/make-figures.py`), `watch/src/c/shapes.h` (`tools/make-shapes.py`), `menu-icon.png` (`tools/make-icon.py`), `THIRD_PARTY.txt` (`tools/make-notices.js`, after any change of dependencies).

## Design rules

- Data moves, it does not disappear. A new element needs a place on **every** screen in `pose_for`.
- White ground. Only the colours in the design system. Nothing behind the text of an answer.
- Original drawings only, and never two eyes on a plain rounded shape. No characters, logos or artwork from games, brands or OpenBot.
- Every touch gesture has a button that does the same.

## Code rules

- Every text exists in five languages, in this order: `T(it, en, de, fr, es)` in C, `t(it, en, de, fr, es)` in JavaScript, `[it, en, de, fr, es]` in the settings page. `test/package-test.js` checks it. On the watch use only Latin-1 letters (no œ), and look at long words in the emulator: `tools/demo/run.sh de`. The `STATUS` words sent to the watch are codes: do not translate them.
- Keep the enums and message keys of `main.c`, `index.js` and `watch/package.json` in step.
- PebbleKit JS on iOS has no `crypto`, `TextEncoder` or `Buffer`. Write plain ES5-style code, with no template literals.
- Changing Bot stays local: no request while someone is scrolling, and every command carries the Bot's `ID`.
- Never resend a message by itself. It could repeat an action.
- End a wait with `light_done()`, never with `light_enable(false)` alone.
- No new dependency without a reason in the pull request.

## Security rules

- Never commit keys, tokens, emails, server names or personal packages (`*-personal.pbw`). The public build contains no server key.
- The session goes through `phone/src/vault.js` only. Never store it, or the watch's key, on the phone in clear.
- Never log messages, emails, codes, tokens or keys.
- Do not weaken a check on the server's identity, on keys or on relay addresses, and do not write your own cryptography.
- Never sign in, send messages or call `openbot.run` in tests. Use the fake phone or a local server.

## Before you finish

1. `phone/build.sh`, `test/run.sh`, and `test/signal-key.sh` if you touched `phone/src`.
2. Look at the change in the emulator (`tools/demo/run.sh`), also halfway through a transition.
3. Check all five styles (`tools/demo/run.sh en 3`), one Bot, two Bots, a long name and an answer of many pages.
4. Update the documents that the change makes untrue.
5. Report plainly what you tested and what you did not. The emulator is not the watch: colour, smoothness, battery and touch need a real one.

Do not publish to the appstore, start or change `.github/workflows/publish.yml`, change the licence, merge to `main` or rewrite history unless the owner asks.
