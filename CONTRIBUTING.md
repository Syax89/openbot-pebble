# Contributing

Thank you for helping. Small, focused changes are the easiest to review.

1. **Open an issue first** for anything bigger than a fix.
2. **Try it:** `tools/demo/run.sh` runs Wink in the emulator with a fake phone. No account needed.
3. **Test it:** see below.
4. **Show it:** a pull request that changes the screen needs a GIF or a screenshot of the emulator.

The design has rules: read [design/system.md](design/system.md) before touching the screen. AI agents, and people using them, also follow [AGENTS.md](AGENTS.md).

## Tests

```bash
git clone --depth 1 https://github.com/openbot-hub/openbot upstream/openbot
(cd phone && npm ci)
test/run.sh             # protocol against OpenBot's own code, changing Bot, watch commands

# Automatic server key, against OpenBot's real Signal server on your machine. Needs bun.
(cd upstream/openbot && bun install --ignore-scripts)
test/signal-key.sh
```

## Licence of your work

By contributing you agree to share your work under this project's [licence](LICENSE): free for any noncommercial use. Only send work that is yours to share.

## Releases (owner only)

1. Raise `version` in `watch/package.json` and `phone/package.json`: the store never takes the same number twice.
2. Merge to `main`, then open *Actions > Publish > Run workflow*.
3. `check` builds and tests the connection, `draft` uploads without showing it, `publish` makes it live at once.
