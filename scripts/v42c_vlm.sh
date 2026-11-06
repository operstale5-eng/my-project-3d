#!/bin/bash
# v42c_vlm.sh — VLM-дефектовка прицельных пересъёмов /tmp/v42c
for f in /tmp/v42c/*.jpg; do
  b=$(basename "$f" .jpg)
  if [ -s "/tmp/v42c/_vlm_$b.json" ]; then echo "=== $b === (кэш)"; continue; fi
  ok=0
  for attempt in 1 2 3 4; do
    z-ai vision -p "Кадр из 3D-шутера с видом от игрока (наземный ракурс). Найди ВСЕ визуальные дефекты и неестественности: объекты на дорогах, парящие/проваленные объекты, провода/столбы в земле или на асфальте, дороги в воде или в поле без продолжения, дыры в terrain, битые текстуры, меши сквозь меши. Формат: «ОК» если всё естественно, иначе по строке на дефект: «[сектор] тип — что и где». Конкретно и коротко." -i "$f" -o "/tmp/v42c/_vlm_$b.json" >/dev/null 2>&1
    if [ -s "/tmp/v42c/_vlm_$b.json" ]; then ok=1; break; fi
    sleep $((attempt * 8))
  done
  echo "=== $b ==="
  if [ $ok -eq 1 ]; then
    python3 -c "
import json
try:
  with open('/tmp/v42c/_vlm_$b.json') as fp:
    d = json.load(fp)
  print(d['choices'][0]['message']['content'][:700])
except Exception as e:
  print('VLM-ERROR', e)
"
  else
    echo "VLM-SKIP (429)"; rm -f "/tmp/v42c/_vlm_$b.json"
  fi
  sleep 2
done
