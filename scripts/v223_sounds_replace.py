#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v223_sounds_replace.py — замена 5 звуков по выбору юзера (каталог v222).
МОДИФИЦИРОВАТЬ: rain, leaves, engine_start, engine_loop, smoke_hiss.
Через GitHub code search (raw + media-LFS), как v221.
Отбор: длительность в диапазоне, размер >2К, magic-байты.
Конверт: mono 32k OGG, как весь пакет.
"""
import json, subprocess, os, sys, time, urllib.parse

T = open('/home/z/my-project/.ghtokenc').read().strip()
HDR = ['-H', f'Authorization: token {T}', '-A', 'Mozilla/5.0 (X11; Linux x86_64)']
OUT = '/home/z/my-project/public/sounds'
TMP = '/tmp/v223snd'
os.makedirs(TMP, exist_ok=True)

def api(url):
    r = subprocess.run(['curl', '-s', '-H', 'Accept: application/vnd.github+json'] + HDR + [url], capture_output=True, text=True, timeout=40)
    try: return json.loads(r.stdout)
    except Exception: return {}

def code_search(query, per=15, tries=3):
    q = urllib.parse.quote(query, safe=':+')
    for i in range(tries):
        d = api(f'https://api.github.com/search/code?q={q}&per_page={per}')
        if d.get('items') is not None and d.get('items'):
            return d['items']
        msg = str(d.get('message') or '')
        if 'rate limit' in msg.lower():
            wait = 45 * (i + 1)
            print(f'    [rl] жду {wait}с…')
            time.sleep(wait)
        else:
            return []
    return []

_branch_cache = {}
def default_branch(repo):
    if repo in _branch_cache: return _branch_cache[repo]
    d = api(f'https://api.github.com/repos/{repo}')
    b = d.get('default_branch') or 'main'
    _branch_cache[repo] = b
    return b

def raw_url(repo, path, ref):
    if ref == 'HEAD': ref = default_branch(repo)
    return f'https://raw.githubusercontent.com/{repo}/{ref}/{urllib.parse.quote(path)}'

def fetch_raw(u, dest):
    r = subprocess.run(['curl', '-sL', '-o', dest, u] + HDR, capture_output=True, timeout=90)
    if r.returncode != 0: return False
    if not os.path.exists(dest) or os.path.getsize(dest) < 2048: return False
    with open(dest, 'rb') as f: head = f.read(16)
    # LFS-указатель? → media
    if head.startswith(b'version https://git-lfs'):
        rr = subprocess.run(['curl', '-sL', '-o', dest,
            u.replace('raw.githubusercontent.com', 'media.githubusercontent.com/media')] + HDR,
            capture_output=True, timeout=120)
        if rr.returncode != 0: return False
        with open(dest, 'rb') as f: head = f.read(16)
    ok_magic = head.startswith(b'RIFF') or head.startswith(b'OggS') or head.startswith(b'ID3') \
        or (head[:1] == b'\xff' and (head[1] & 0xE0) == 0xE0) or head.startswith(b'fLaC')
    return ok_magic

def dur_of(path):
    r = subprocess.run(['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration',
                        '-of', 'csv=p=0', path], capture_output=True, text=True)
    try: return float(r.stdout.strip())
    except Exception: return -1.0

def convert(src, key, ss=None, to=None):
    """mono 32k OGG; отрезок [ss,to]; возврат готовой длительности"""
    dst = f'{OUT}/{key}.ogg'
    vf = []
    if ss is not None: vf += ['-ss', str(ss)]
    if to is not None: vf += ['-t', str(to - (ss or 0))]
    r = subprocess.run(['ffmpeg', '-y', '-v', 'quiet', '-i', src] + vf +
        ['-ac', '1', '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '4', dst],
        capture_output=True, timeout=120)
    if r.returncode != 0 or not os.path.exists(dst): return -1.0
    d = dur_of(dst)
    return d if d > 0.05 else -1.0

# ---- цель: 5 звуков, КОНКРЕТНЫЕ поисковые запросы ----
# rain: настоящий ливень-петля >=8с (не «дождь-в-контакте» 1с)
# leaves: ЛИСТВА (не сверчки! старый файл = crickets-обрезка)
# engine_start: заводка со стартером (стук-стук-вжух)
# engine_loop: ровный мотор >=3с (не 0.9с огрызок)
# smoke_hiss: шипение >=2с
JOBS = [
    ('rain', ['rain_loop.wav', 'rain loop.wav', 'rain_loop.ogg', 'heavy_rain.wav',
              'amb_rain.wav', 'rainstorm.wav', 'rain ambience.wav'],
     8.0, 30.0, None),
    ('leaves', ['leaves.wav', 'leaves_rustle.wav', 'forest_leaves.wav', 'leaf rustling.wav',
                'leaves rustling.wav', 'forest_ambience.wav', 'wind_leaves.wav'],
     6.0, 30.0, None),
    ('engine_start', ['engine_start.wav', 'engine start.wav', 'car_start.wav', 'engine_start.ogg',
                      'car engine start.wav', 'ignition.wav', 'engine ignition.wav'],
     1.5, 8.0, None),
    ('engine_loop', ['engine_loop.wav', 'engine idle loop.wav', 'engine_idle.wav',
                     'car_engine_loop.wav', 'engine loop.ogg', 'idle_loop.wav'],
     3.0, 25.0, None),
    ('smoke_hiss', ['smoke_hiss.wav', 'hiss loop.wav', 'gas_hiss.wav', 'steam_hiss.wav',
                    'smoke hiss.wav', 'smoke grenade.wav', 'hiss.wav'],
     1.5, 12.0, None),
]

done = {}
for key, queries, dmin, dmax, cut in JOBS:
    print(f'=== {key} (нужна длительность {dmin}-{dmax}с) ===')
    got = False
    for q in queries:
        if got: break
        items = code_search(q)
        print(f'  [{q}] → {len(items)} репо')
        for it in items:
            repo = it['repository']['full_name']
            path = it['path']
            # фильтр мусорных путей
            low = path.lower()
            if any(x in low for x in ('test', 'demo', 'sample pack', 'node_modules', 'spec')): continue
            u = raw_url(repo, path, 'HEAD')
            dest = f'{TMP}/{key}_c'
            if not fetch_raw(u, dest):
                continue
            d = dur_of(dest)
            if d < dmin or d > dmax:
                continue
            # авто-обрезка длинных
            ss, to = None, None
            if d > 20: ss, to = 0.5, min(18.0, d)
            out = convert(dest, key, ss, to)
            if out > 0.1:
                sz = os.path.getsize(f'{OUT}/{key}.ogg')
                print(f'  [ok] {key}: {repo}/{os.path.basename(path)} → {out:.1f}s {sz//1024}КБ')
                done[key] = f'{repo}/{os.path.basename(path)}'
                got = True
                break
    if not got:
        print(f'  [--] {key}: НЕ НАЙДЕНО, остаётся прежний файл')

print()
print('ИТОГ:', json.dumps(done, ensure_ascii=False, indent=1))
print('ПРОВЕРКА:')
for key in ('rain', 'leaves', 'engine_start', 'engine_loop', 'smoke_hiss'):
    p = f'{OUT}/{key}.ogg'
    if os.path.exists(p):
        print(f'  {key}: {dur_of(p):.2f}с {os.path.getsize(p)//1024}КБ')
