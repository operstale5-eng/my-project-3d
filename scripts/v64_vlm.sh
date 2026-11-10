#!/bin/bash
# v64_vlm.sh — VLM-дефектовка зданий v64 «ФАСАД» (жалоба: «двери и
# балконы кривые»). Фокус: проёмы/полотна/крыльца/перила/ставни/пропорции
mkdir -p /tmp/v64
for f in v64_house_door v64_townhouse_new v64_townhouse_front v64_two_north v64_two_south v64_twostory_door v64_window_close v64_chapel_front v64_bell v64_safe v64_lugovoe_overview v64_town_overview; do
  src="/home/z/my-project/download/v64/$f.jpg"
  [ -s "/tmp/v64/_vlm_$f.json" ] && { echo "=== $f === (кэш)"; continue; }
  ok=0
  for attempt in 1 2 3; do
    z-ai vision -p "Ты — дефектовщик 3D-моделирования зданий в оффлайн-шутере. Снимок — фасад/вид здания. Проверь ГЕОМЕТРИЮ: 1) ДВЕРИ: полотно должно закрывать проём по высоте человека (не гигантские ворота и не лаз), ровно в проёме, с наличниками; 2) БАЛКОНЫ: плита ровно под проёмом, перила стоят НА плите (не парят), колонны крыльца доходят до плиты балкона; 3) КРЫЛЬЦА: платформа на земле, козырёк над дверью с уклоном наружу, без зазоров; 4) ОКНА: рамы ровные, переплёты-импосты крестом, ставни не наезжают на стекло, подоконник снизу; 5) пропорции и симметрия фасада, элементы не провалены в стену и не парят в воздухе; 6) артефакты мешей (дыры, склейки, инверсия). Отвечай СТРОГО: если дефектов нет — одна строка «ОК». Иначе каждая строка: «[сектор: лево/центр/право] объект — что именно криво». Пустословие запрещено." -i "$src" -o "/tmp/v64/_vlm_$f.json" >/dev/null 2>&1
    [ -s "/tmp/v64/_vlm_$f.json" ] && { ok=1; break; }
    sleep $((attempt * 8))
  done
  echo "=== $f ==="
  if [ $ok -eq 1 ]; then
    python3 -c "
import json
try:
  with open('/tmp/v64/_vlm_$f.json') as fp:
    d = json.load(fp)
  print(d['choices'][0]['message']['content'][:600])
except Exception as e:
  print('PARSE ERR', e)
"
  else
    echo "VLM FAIL (после 3 попыток)"
  fi
done
