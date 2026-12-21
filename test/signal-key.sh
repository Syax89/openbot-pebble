#!/usr/bin/env bash
# The automatic server key, against OpenBot's real Signal server started on this machine.
# Needs bun and upstream/openbot (see README) with its packages: (cd upstream/openbot && bun install --ignore-scripts)
set -euo pipefail
cd "$(dirname "$0")"
up=${OPENBOT_DIR:-$(cd .. && pwd)/upstream/openbot}
out=$(mktemp -d)
script="$up/scripts/_wink-signal-key.ts"
trap 'rm -rf "$out" "$script"' EXIT
../phone/node_modules/.bin/esbuild ../phone/src/client.js --bundle --platform=browser --format=iife --target=es2015 --minify --banner:js="$(cat ../phone/src/start.js)" --global-name=OB --log-level=error \
  '--define:__AUTH_URL__="http://account.test"' --define:__TEST_BUILD__=true '--define:__HOST_WATCH_KEY__=""' --outfile="$out/client.js"
# Right after the first "Signal is ready" the test takes over and exits.
awk -v f="$PWD/signal-key.ts" '{print} /await waitForReady\(/ && !d {while ((getline line < f) > 0) print line; d=1}' "$up/scripts/signal-security-e2e.ts" > "$script"
cd "$up" && WINK_CLIENT="$out/client.js" bun "$script" 2>&1 | grep -E "WINK|error:" | tee "$out/log"
grep -q "WINK all green" "$out/log"
