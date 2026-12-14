#!/usr/bin/env python3
# v231_install_sounds.py — скачать mp3-кандидатов Pixabay, выбрать
# ВЫБРАННОЕ ЮЗЕРОМ (по цифрам v230-каталога), установить в игру:
#   1.1 reload-в1, 2.2 lmg-в2, 3.2 smg-в2, 4.1 sniper-в1,
#   5.2 shotgun-в2, 7.1 rocket-в1, 9.2 crash-в2 (ПРОБНЫЙ),
#   10.2 footstep_grass-в2, 15.2 water_lap-в2 (ПРОБНЫЙ)
# не выбраны: 6 suppressed (глушитель как был), 8 engine_start,
#   11 death, 12 fishing_cast, 13 eat, 14 win
# Выход: public/sounds/<key>.ogg (перезапись) + бэкап старых в
#   /tmp/v231_backup + каталог v231 с той же нумерацией категорий.
import json, os, subprocess

UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
TMP = '/tmp/v230_snd'
BAK = '/tmp/v231_backup'
os.makedirs(BAK, exist_ok=True)

# собрать пулы
pools = {}
f = json.load(open(f'{TMP}/found.json'))
for k, links in f.items():
    pools[k] = [l for l in links if l.endswith('.mp3')]
# доп. запросы
for name, fname in [('eat', 'chewing_q.json'), ('reload', 'reload_q.json')]:
    p = f'{TMP}/{fname}'
    if os.path.exists(p):
        pools[name] = json.load(open(p))
# старый выбор v230 для сопоставления номеров вариантов:
# скачиваем по 2 mp3 на событие и нумеруем как в v230 (в1, в2)

def fetch(url, dst):
    subprocess.run(['curl', '-s', '-m', '40', '-A', UA, '-o', dst, url], capture_output=True)
    return os.path.exists(dst) and os.path.getsize(dst) > 3000

def ogg(src, dst):
    r = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-c:a', 'libvorbis', '-q:a', '4', '-ar', '32000', '-ac', '1', dst], capture_output=True)
    return os.path.exists(dst) and os.path.getsize(dst) > 2000

def dur(f_):
    p = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f_], capture_output=True, text=True)
    try: return float(p.stdout.strip())
    except Exception: return 0.0

CHOSEN = {   # key → вариант (1|2)
  'reload': 1, 'lmg_shot': 2, 'smg_shot': 2, 'sniper_shot': 1,
  'shotgun_shot': 2, 'rocket_launch': 1, 'crash': 2,
  'footstep_grass': 2, 'water_lap': 2,
}
# порядок категорий каталога (для v231 — тот же, что v230)
ORDER = ['reload', 'lmg_shot', 'smg_shot', 'sniper_shot', 'shotgun_shot',
         'suppressed', 'rocket_launch', 'engine_start', 'crash',
         'footstep_grass', 'water_lap', 'death', 'fishing_cast', 'eat', 'win']

catalog = []
installed = []
for key in ORDER:
    links = pools.get(key, [])
    cands = []
    for u in links:
        if len(cands) >= 2: break
        mp3 = f'{TMP}/{key}_{len(cands)+1}.mp3'
        if fetch(u, mp3):
            d = dur(mp3)
            if 0.12 <= d <= 15:
                cands.append((len(cands) + 1, mp3, d, u))
    for i, mp3, d, u in cands:
        o = f'{TMP}/{key}_{i}.ogg'
        if not ogg(mp3, o): continue
        catalog.append({'key': key, 'i': i, 'dur': round(d, 2), 'ogg': o, 'src': u[:70]})
    # установка выбранного
    want = CHOSEN.get(key)
    if want:
        hit = next((c for c in catalog if c['key'] == key and c['i'] == want), None)
        if hit:
            game = f'/home/z/my-project/public/sounds/{key}.ogg'
            if os.path.exists(game):
                subprocess.run(['cp', game, f'{BAK}/{key}.ogg'])
            subprocess.run(['cp', hit['ogg'], game])
            installed.append((key, want, hit['dur']))
            print(f'[SET] {key}: вариант {want} ({hit['dur']}с) → public/sounds')
        else:
            print(f'[!!] {key}: вариант {want} не добыт (нет кандидата)')

json.dump(catalog, open(f'{TMP}/snd.json', 'w'), ensure_ascii=False, indent=1)
print('установлено:', len(installed), 'из', len(CHOSEN))
for k, v, d in installed: print(f'  {k} ← вар.{v} {d}с')
