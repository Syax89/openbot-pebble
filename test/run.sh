#!/usr/bin/env bash
# Runs the protocol tests against OpenBot's official contract code (needs ../upstream/openbot)
# (skipped with --quick, which needs no other repository)
# and the host UI command tests (watch/src/c/ui_logic.h, the same logic main.c calls).
set -euo pipefail
cd "$(dirname "$0")"
out=$(mktemp -d)
trap 'rm -rf "$out"; rm -f ./.client-test.mjs' EXIT
if [ "${1:-}" != "--quick" ]; then
../phone/node_modules/.bin/esbuild client-test.ts --bundle --platform=node --format=esm --packages=external --external:../phone/node_modules/esbuild/lib/main.js --outfile="$out/test.mjs" --log-level=error
cp "$out/test.mjs" ./.client-test.mjs
node ./.client-test.mjs
echo
fi
node ./select-test.js
echo
node ./package-test.js
echo
node ./broken-test.js
echo
node ./stress-test.js
echo
"${CC:-gcc}" -std=c99 -Wall -Wextra -Werror -I ../watch/src/c ui-test.c -o "$out/ui-test"
"$out/ui-test"
