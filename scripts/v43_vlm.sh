#!/bin/bash
# v43_vlm.sh — VLM-дефектовка ключевых снимков v43
mkdir -p /tmp/v43
for f in /tmp/v43/r3_gate_e_bridge.jpg /tmp/v43/r3_gate_e_close.jpg /tmp/v43/r3_gate_s.jpg /tmp/v43/r3_gate_s_inside.jpg /tmp/v43/road_clean_r9.jpg /tmp/v43/road_clean_r13.jpg /tmp/v43/road_clean_r3.jpg /tmp/v43/deer_graze_3.jpg /tmp/v43/hare_feed.jpg /tmp/v43/hare_flee.jpg /tmp/v43/deer_flee.jpg /tmp/v43/boar_root.jpg; do
  b=$(basename "$f" .jpg)
  if [ -s "/tmp/v43/_vlm_$b.json" ]; then echo "=== $b === (кэш)"; continue; fi
  ok=0
  for attempt in 1 2 3 4; do
    z-ai vision -p "Ты — дефектовщик 3D-игровой карты (оффлайн-шутер на острове). Опиени снимок. Вопросы: 1) Виден ли ЗАБОР/стена, перегораживающая АСФАЛЬТОВУЮ дорогу (блокируя проезд)? Если есть ворота/проём с балкой-КПП над дорогой — это НОРМА (не дефект). 2) Растёт ли трава/кусты ПОВЕРХ асфальта (торчит из полотна)? 3) Если на снимке животные (олени/кабан/заяц): позы естественные? ноги анимированы по-разному? тело не просвечивает? 4) Другие визуальные дефекты (парящие/проваленные объекты, битые текстуры). Отвечай кратко по пунктам; если всё в порядке — одна строка «ОК»." -i "$f" -o "/tmp/v43/_vlm_$b.json" >/dev/null 2>&1
    if [ -s "/tmp/v43/_vlm_$b.json" ]; then ok=1; break; fi
    sleep $((attempt * 8))
  done
  echo "=== $b ==="
  if [ $ok -eq 1 ]; then
    python3 -c "
import json
try:
  with open('/tmp/v43/_vlm_$b.json') as fp:
    d = json.load(fp)
  print(d['choices'][0]['message']['content'][:700])
except Exception as e:
  print('VLM-ERROR', e)
"
  else
    echo "VLM-SKIP (429)"
    rm -f "/tmp/v43/_vlm_$b.json"
  fi
  sleep 2
done
