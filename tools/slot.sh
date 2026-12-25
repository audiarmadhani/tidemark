#!/bin/bash
# tools/slot.sh <command...>  Runs a command when nothing else runs: one test, type check or browser at a time, first come first served, to leave the machine free for other work.
cd "$(dirname "$0")/.."; d=/tmp/ridgeline-slots/1; q=/tmp/ridgeline-queue; mkdir -p /tmp/ridgeline-slots $q
me=$q/$(perl -MTime::HiRes=time -e 'printf "%.3f", time').$$; : > "$me"; trap 'rm -f "$me"' EXIT
first() { local f; for f in $q/*; do kill -0 "${f##*.}" 2>/dev/null && { [ "$f" = "$me" ]; return; }; rm -f "$f"; done; }
while :; do
  p=$(/bin/cat "$d/pid" 2>/dev/null); [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null && rm -rf "$d"
  if first && mkdir "$d" 2>/dev/null; then echo $$ > "$d/pid"; trap 'rm -rf "$d"; rm -f "$me"' EXIT; nice -n 5 "$@"; exit $?; fi
  sleep 1
done
