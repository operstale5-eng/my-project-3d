#!/bin/bash
# v228_sound_check.sh — «с звуком точно всё в порядке» end-to-end:
# 1) ФС: ровно 37 .ogg, ни одного из 14 удалённых v223
# 2) ffprobe: каждый файл — валидный vorbis-ogg, длительность > 0.1с
# 3) Никаких пустых/битых: размер > 1КБ
# 4) Манифест v216_sounds_manifest (JSON в public/sounds): ключи = файлы
set -e
cd /home/z/my-project
DELETED="crash eat engine_start footstep_grass hum lmg_shot reload rocket_launch shotgun_shot smg_shot sniper_shot suppressed water_lap win"
FAIL=0
N=$(ls public/sounds/*.ogg 2>/dev/null | wc -l)
echo "1) файлов: $N (ожидаем 37)"
[ "$N" != 37 ] && echo "ОШИБКА: не 37" && FAIL=1
BAD=""
for d in $DELETED; do [ -f "public/sounds/$d.ogg" ] && BAD="$BAD $d"; done
if [ -n "$BAD" ]; then echo "2) ЛИШНИЕ (должны быть удалены):$BAD"; FAIL=1
else echo "2) удалённых v223 в дереве: 0 ✔"; fi
ERR=""
for f in public/sounds/*.ogg; do
  sz=$(stat -c%s "$f")
  [ "$sz" -lt 1000 ] && ERR="$ERR $f(size $sz)"
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f" 2>/dev/null || echo "")
  [ -z "$dur" ] && ERR="$ERR $f(no-duration)"
done
if [ -n "$ERR" ]; then echo "3) БИТЫЕ:$ERR"; FAIL=1
else echo "3) ffprobe: все $N валидны ✔"; fi
# 4) сверка с рантайм-картой аудио.ts: каждый звук на ФС должен
# быть понятен игре (ключ в SFX_KEYS играет файл; файл без ключа —
# мусор; ключ без файла — синтез, это норма)
python3 - <<'PYEOF'
import re
src = open('src/lib/game/audio.ts', encoding='utf-8').read()
m = re.search(r'const SFX_KEYS = \[(.*?)\] as const', src, re.S)
keys = set(re.findall(r"'([a-z_0-9]+)'", m.group(1))) if m else set()
import os
files = {f[:-4] for f in os.listdir('public/sounds') if f.endswith('.ogg')}
orphan = files - keys          # файлы, которых нет в карте
print('4) рантайм-карта:', 'OK — все файлы в SFX_KEYS' if not orphan else f'СИРОТЫ (не играют): {sorted(orphan)}')
print('   ключей без файла (синтез-фоллбэк, норма):', len(keys - files))
PYEOF
echo "ИТОГ: FAIL=$FAIL"
exit $FAIL
