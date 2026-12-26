#!/bin/sh
# En brskalnik naenkrat. sh test/gpu.sh node test/x.mjs ...   Zaklep, starejši od 2 min, je zapuščen.
L="${TMPDIR:-/tmp}/xas4as-gpu.lock"
until mkdir "$L" 2>/dev/null; do [ -n "$(find "$L" -maxdepth 0 -mmin +2 2>/dev/null)" ] && rmdir "$L" 2>/dev/null; sleep 1; done
trap 'rmdir "$L" 2>/dev/null' EXIT INT TERM
timeout 85 "$@"
