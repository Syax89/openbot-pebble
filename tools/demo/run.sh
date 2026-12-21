#!/usr/bin/env bash
# Runs Wink in the Pebble Time 2 emulator with a fake phone (phone.js): the quickest way to see the design.
# Dictation in the emulator:  pebble transcribe --emulator emery "Your sentence"
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -r "$root/watch" "$tmp/watch"; rm -rf "$tmp/watch/build"
cp "$root/tools/demo/phone.js" "$tmp/watch/src/pkjs/index.js"
cd "$tmp/watch" && pebble build && pebble install --emulator emery
