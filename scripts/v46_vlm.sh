#!/bin/bash
# v46_vlm.sh — пакетная VLM-дефектовка снимков аудита
#用法: bash scripts/v46_vlm.sh
mkdir -p /tmp/v46/vlm
for f in /tmp/v46/A_*.jpg /tmp/v46/B_*.jpg; do
  n=$(basename "$f" .jpg)
  z-ai vision -p "Ты — строгий аудитор 3D-игры. Найди НА СНИМКЕ визуальные дефекты мира: объекты в воздухе/под землёй, пересечения (предмет сквозь предмет), текстуры вдали от своего места, дыры/разрывы рельефа, нефизичные наклоны, дубли/артефакты. Отвечай ОДНОЙ строкой: «ОК» если заметного дефекта нет, или «ДЕФЕКТ: <что и где по кадру>»." -i "$f" -o "/tmp/v46/vlm/$n.json" >/dev/null 2>&1
done
python3 - << 'EOF'
import json, glob, os
for f in sorted(glob.glob('/tmp/v46/vlm/*.json')):
    try:
        with open(f) as fp: d = json.load(fp)
        c = d['choices'][0]['message']['content'].strip().replace('\n', ' ')
    except Exception as e:
        c = 'ERR ' + str(e)
    print(os.path.basename(f)[:-5] + ': ' + c[:220])
EOF
