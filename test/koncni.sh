#!/bin/sh
# končni preizkus na XAS4AS.html: zgodba po delih, smrti in shranjevanje, pošasti, avti, vmesnik. sh test/koncni.sh <mapa>
S="$1"; mkdir -p "$S"; r=0
for a in "0 3" "4 7" "8 11" "12 13"; do echo "== zgodba $a"; sh test/gpu.sh node test/story.mjs "$S" $a || r=1; done
echo "== smrti, peš, shranjevanje"; EXTRA=1 sh test/gpu.sh node test/story.mjs "$S" 13 13 || r=1
echo "== pošasti in avti"; sh test/gpu.sh node test/char-check.mjs "$S" || r=1
sh test/vse.sh "$S/ui" || r=1
echo "KONEC $r"
