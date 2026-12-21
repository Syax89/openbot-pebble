#!/usr/bin/env bash
# Builds the PKJS bundle and the .pbw.
#   ./build.sh                      public build: contains no server key, Wink asks for it at sign-in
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
# On top: the libraries' notices, which must travel with every copy, and start.js.
banner=$(printf '/*\n%s\n*/\n' "$(cat "$root/THIRD_PARTY.txt")"; cat src/start.js)
./node_modules/.bin/esbuild src/index.js --bundle --platform=browser --format=iife --target=es2015 --minify --charset=ascii --supported:template-literal=false \
  --define:__AUTH_URL__="\"$auth\"" --define:__TEST_BUILD__="$test_build" --define:__HOST_WATCH_KEY__="\"$key\"" \
  --banner:js="$banner" \
  --outfile="$root/watch/src/pkjs/index.js" --log-level=error
# The Pebble SDK re-indents this file when it bundles it: a literal newline inside a string would change.
if grep -q '`' "$root/watch/src/pkjs/index.js"; then echo "bundle contains template literals" >&2; exit 1; fi
# A Pebble SDK kept inside the project (.tools) wins over the installed one.
if [ -d "$root/.tools/venv" ]; then
  export HOME="$root/.tools/home" PATH="$root/.tools/venv/bin:$PATH"
fi
(cd "$root/watch" && pebble build)
mkdir -p "$root/dist"
version=$(node -p 'require(process.argv[1]).version' "$root/watch/package.json")
name="Wink-$version"; [ -z "$key" ] || name="$name-personal"; [ "$test_build" = false ] || name="$name-test"
cp "$root/watch/build/watch.pbw" "$root/dist/$name.pbw"
echo "dist/$name.pbw"
