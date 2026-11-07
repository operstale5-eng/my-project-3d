#!/bin/bash
# v48_vlm.sh — VLM-дефектовка снимков v48 «ФАРВАТЕР»
mkdir -p /tmp/v48
PROMPT='Ты — дефектовщик 3D-игровой карты (оффлайн-шутер на острове в море, вид от первого лица). Снимок: морские шхеры/островки и катер. Внимательно осмотри кадр. Найди НЕЕСТЕСТВЕННОЕ: 1) объекты, парящие в воздухе или проваленные в камни/воду; 2) островок с обрывом/дырой в рельефе, «срезанный» меш; 3) остров, «склеенный» с водой без склона (крутая стена из воды); 4) деревья/камни/лодка, воткнутые друг в друга; 5) катер: корпус под/над водой неестественно, воткнут в сваи; 6) ломаные текстуры, пересветы; 7) для вида с катера: нос катера и консоль видны от первого лица, остров впереди. Отвечай кратко списком находок с местом на кадре; если всё в порядке — одна строка «ОК».'
for f in "$@"; do
  b=$(basename "$f" .jpg)
  if [ -s "/tmp/v48/_vlm_$b.json" ]; then echo "=== $b === (кэш)"; cat "/tmp/v48/_vlm_$b.json" | python3 -c "
import json,sys
try:
  d = json.load(sys.stdin)
  print(d['choices'][0]['message']['content'][:700])
except Exception as e:
  print('ERR', e)
"; continue; fi
  ok=0
  for attempt in 1 2 3; do
    z-ai vision -p "$PROMPT" -i "$f" -o "/tmp/v48/_vlm_$b.json" >/dev/null 2>&1
    if [ -s "/tmp/v48/_vlm_$b.json" ]; then ok=1; break; fi
    sleep $((attempt * 6))
  done
  echo "=== $b ==="
  if [ $ok -eq 1 ]; then
    cat "/tmp/v48/_vlm_$b.json" | python3 -c "
import json,sys
try:
  d = json.load(sys.stdin)
  print(d['choices'][0]['message']['content'][:700])
except Exception as e:
  print('ERR', e)
"
  else
    echo "VLM недоступен"
  fi
done
