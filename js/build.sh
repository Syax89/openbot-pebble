#!/usr/bin/env bash
# Builds the PKJS bundle and the .pbw.
#   ./build.sh                      public build: each user types their server's key in the settings
#   OPENBOT_KEY_FILE=... ./build.sh  personal build with that server's public key already inside
#   ./build.sh test <port> <key>    emulator build against the local mock server
# Only the "publicKey" field is read; it is public by design.
set -euo pipefail
cd "$(dirname "$0")"
root=$(cd .. && pwd)
if [ "${1:-}" = "test" ]; then
  auth="http://127.0.0.1:$2"; test_build=true; key="$3"
else
  auth="https://api.openbot.run"; test_build=false
  key=""
  if [ -n "${OPENBOT_KEY_FILE:-}" ]; then
    key=$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["publicKey"])' "$OPENBOT_KEY_FILE")
  fi
fi
[[ -z "$key" || "$key" =~ ^B[A-Za-z0-9_-]{86}$ ]] || { echo "invalid host watch key" >&2; exit 1; }
./node_modules/.bin/esbuild src/index.js --bundle --platform=browser --format=iife --target=es2015 --minify --charset=ascii --supported:template-literal=false \
  --define:__AUTH_URL__="\"$auth\"" --define:__TEST_BUILD__="$test_build" --define:__HOST_WATCH_KEY__="\"$key\"" \
  --outfile="$root/app/src/pkjs/index.js" --log-level=error
# The Pebble SDK re-indents this file when it bundles it: a literal newline inside a string would change.
if grep -q '`' "$root/app/src/pkjs/index.js"; then echo "bundle contains template literals" >&2; exit 1; fi
export HOME="$root/.tools/home"
export PATH="$root/.tools/venv/bin:$PATH"
(cd "$root/app" && pebble build)
