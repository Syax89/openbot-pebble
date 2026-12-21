#!/usr/bin/env bash
# Runs Wink in the Pebble Time 2 emulator with a fake phone (phone.js): the quickest way to see the design.
# Another language for the watch texts:  tools/demo/run.sh de   (en, it, de, fr, es)
# Another style of Bots (0-4):              tools/demo/run.sh en 3
# Dictation in the emulator:  pebble transcribe --emulator emery "Your sentence"
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -r "$root/watch" "$tmp/watch"; rm -rf "$tmp/watch/build"
cp "$root/tools/demo/phone.js" "$tmp/watch/src/pkjs/index.js"
case "${1:-en}" in en) l=0;; it) l=1;; de) l=2;; fr) l=3;; es) l=4;; *) echo "en, it, de, fr or es" >&2; exit 1;; esac
sed -i "s#LANG:0/\*lang\*/#LANG:$l#; s#STYLE:0/\*style\*/#STYLE:${2:-0}#" "$tmp/watch/src/pkjs/index.js"
cd "$tmp/watch" && pebble build && pebble install --emulator emery
