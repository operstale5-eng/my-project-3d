#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v229_sounds_prep.py — материалы для каталога «есть ли еще звуки»:
А) 14 удалённых в v223 (по выбору юзера тогда) — извлечь из истории
   61ba6c7^ с длительностями (юзер послушает — вдруг вернуть)
Б) внешние источники для прослушивания (Pixabay/FreeSound/Mixkit —
   прямые ссылки на поиск, юзер выбирает по смыслу)
В) синтез-превью НЕ делаем: алгоритмы в audio.ts слышны в игре —
   в каталоге честно помечаем «сейчас синтез».
Выход: /tmp/v229/sounds_cat.json
"""
import json, subprocess, os

REV = '61ba6c7^'   # v223^ = последнее состояние ПЕРЕД удалением
OUT = '/tmp/v229'
os.makedirs(OUT, exist_ok=True)

REMOVED = ['crash', 'eat', 'footstep_grass', 'hum', 'lmg_shot', 'reload',
           'rocket_launch', 'shotgun_shot', 'smg_shot', 'sniper_shot',
           'suppressed', 'water_lap', 'win']
# door/metal_hit/thunder тоже удалены в v223, но позже возвращены в v224:
# door 0.5с (выбор юзера v219), metal_hit — новая запись, thunder — 8с.
# Их в «возврат» не включаем — они уже в игре.

cats = []
os.makedirs(f'{OUT}/snd_removed', exist_ok=True)
for name in REMOVED:
    p = f'public/sounds/{name}.ogg'
    blob = subprocess.run(['git', 'show', f'{REV}:{p}'], capture_output=True).stdout
    if not blob: continue
    local = f'{OUT}/snd_removed/{name}.ogg'
    open(local, 'wb').write(blob)
    d = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                        '-of', 'csv=p=0', local], capture_output=True, text=True).stdout.strip()
    cats.append({'key': name, 'dur': d, 'local': local, 'size': len(blob)})
    print(f'{name:15s} {d}с  {len(blob):6d} б')

# Б: внешние каталоги — прямые ссылки на поиск по событию
EXT = {
    'eat':           'https://pixabay.com/sound-effects/search/eating/',
    'reload':        'https://pixabay.com/sound-effects/search/gun%20reload/',
    'lmg_shot':      'https://pixabay.com/sound-effects/search/machine%20gun/',
    'smg_shot':      'https://pixabay.com/sound-effects/search/machine%20gun%20short/',
    'sniper_shot':   'https://pixabay.com/sound-effects/search/sniper%20shot/',
    'shotgun_shot':  'https://pixabay.com/sound-effects/search/shotgun/',
    'suppressed':    'https://pixabay.com/sound-effects/search/silenced%20gun/',
    'rocket_launch': 'https://pixabay.com/sound-effects/search/rocket%20launch/',
    'engine_start':  'https://pixabay.com/sound-effects/search/engine%20start/',
    'crash':         'https://pixabay.com/sound-effects/search/metal%20crash/',
    'footstep_grass':'https://pixabay.com/sound-effects/search/footstep/',
    'hum':           'https://pixabay.com/sound-effects/search/electric%20hum/',
    'water_lap':     'https://pixabay.com/sound-effects/search/water%20lapping/',
    'win':           'https://pixabay.com/sound-effects/search/win/',
    'death':         'https://pixabay.com/sound-effects/search/pain%20grunt/',
    'fishing_cast':  'https://pixabay.com/sound-effects/search/fishing%20reel/',
}
json.dump({'removed': cats, 'ext': EXT}, open(f'{OUT}/sounds_cat.json', 'w'), ensure_ascii=False, indent=1)
print('извлечено из истории:', len(cats))
