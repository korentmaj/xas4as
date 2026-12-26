#!/bin/sh
# štirje deli drug za drugim, vedno en sam brskalnik. sh test/vse.sh <mapa>   (HTML=pot druge datoteke)
mkdir -p "$1"; r=0
for i in 1 2 3 4; do s=$(date +%s); sh test/gpu.sh node test/play.mjs "$1" $i > "$1/log$i.txt" 2>&1 || r=1; echo "== del $i: $(($(date +%s)-s)) s (z čakanjem na grafiko)"; head -40 "$1/log$i.txt" | cut -c1-500; done; exit $r
