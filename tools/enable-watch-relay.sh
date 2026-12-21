#!/usr/bin/env bash
# Rarely needed since Wink 5.4: signing in makes the server open its watch channel by itself.
# DO NOT RUN without the user's yes: it changes the OpenBot server settings and needs a restart.
#
# Why: OpenBot's host only keeps its "watch" channel to Signal open after someone has called
# GET /v1/watch/setup (the OpenBot phone app does it when an Apple Watch / Wear OS watch pairs).
# On this server nobody ever did, so file openbot-watch-relay-v1.json does not exist and a watch
# request answers "host_offline". This writes the same file the host would write itself
# ({"version":1,"wantedUntil":<ms>}); the host reads it at start, so it needs a restart of
# openbot.service, which is NOT done here.
set -euo pipefail
dir="${OPENBOT_DATA_DIR:-$HOME/.config/OpenBot}"
file="$dir/openbot-watch-relay-v1.json"
[ -d "$dir" ] || { echo "OpenBot data folder not found: $dir" >&2; exit 1; }
if [ -e "$file" ]; then echo "already exists: $file"; exit 0; fi
until=$(( ($(date +%s) + 365*24*3600) * 1000 ))
umask 077
printf '{"version":1,"wantedUntil":%s}\n' "$until" > "$file.tmp"
mv "$file.tmp" "$file"
echo "written: $file (valid one year; every watch request renews it)"
echo "Now restart OpenBot yourself:  sudo systemctl restart openbot.service"
