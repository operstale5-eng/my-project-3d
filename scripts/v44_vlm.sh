#!/bin/bash
# v44_vlm.sh — VLM-дефектовка снимков облёта v44 (все 58)
#用法: bash scripts/v44_vlm.sh <список_файлов_через_пробел>
mkdir -p /tmp/v44
PROMPT='Ты — дефектовщик 3D-игровой карты (оффлайн-шутер на острове, вид от первого лица). Внимательно осмотри снимок. Найди НЕЕСТЕСТВЕННОЕ: 1) объекты, парящие в воздухе или проваленные в землю/склон; 2) дома/объекты, стоящие на асфальте или перегораживающие дорогу; 3) трава/кусты, растущие из асфальта; 4) ломаные/битые текстуры, дыры в рельефе, резкие обрывы меша; 5) заборы/стены поперёк дороги (ворота с балкой над дорогой — НОРМА); 6) объекты, слипшиеся друг с другом или воткнутые друг в друга; 7) неестественные цвета/пересветы. Отвечай кратко списком находок с местом на кадре; если всё в порядке — одна строка «ОК».'
for f in "$@"; do
  b=$(basename "$f" .jpg)
  if [ -s "/tmp/v44/_vlm_$b.json" ]; then echo "=== $b === (кэш)"; continue; fi
  ok=0
  for attempt in 1 2 3; do
    z-ai vision -p "$PROMPT" -i "$f" -o "/tmp/v44/_vlm_$b.json" >/dev/null 2>&1
    if [ -s "/tmp/v44/_vlm_$b.json" ]; then ok=1; break; fi
    sleep $((attempt * 6))
  done
  echo "=== $b ==="
  if [ $ok -eq 1 ]; then
    python3 -c "
import json
try:
  with open('/tmp/v44/_vlm_$b.json') as fp:
    d = json.load(fp)
  print(d['choices'][0]['message']['content'][:600])
except Exception as e:
  print('ERR', e)
"
  else
    echo "FAIL (нет ответа)"
  fi
done
