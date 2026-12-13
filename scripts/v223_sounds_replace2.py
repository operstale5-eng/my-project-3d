#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v223_sounds_replace2.py — замена 5 звуков (2-я попытка).
Фикс 1: GitHub code search выдаёт .import/.meta (Godot/Unity метаданные) —
        БЕРЁМ РЕАЛЬНЫЙ ФАЙЛ: путь без .import/.meta (лежит рядом).
Фикс 2: сначала ЯВНЫЕ проверенные пути (как v221_sounds_fixed), потом поиск.
Фикс 3: для engine_loop/smoke_hiss — запросы по шире (steam/valve/pneumatic).
Конверт mono 32k OGG; длительность из ffprobe.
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

# ---------- 1. ЯВНЫЕ ПУТИ (проверенные на code search выше) ----------
EXPLICIT = {
    'rain': ('jafforgehq/last-bell', 'assets/audio/rain_loop.wav', 'main', 8.0, 30.0),
    'leaves': None, 'engine_start': None, 'engine_loop': None, 'smoke_hiss': None,
}

# ---------- 2. ПОИСК ----------
# (ключ, запросы, мин/макс длительность)
JOBS = [
    ('leaves', ['leaves rustling.wav', 'forest_ambience.wav', 'leaf rustle.wav',
                'wind through trees.wav', 'forest_ambience_loop.wav',
                'leaves rustling loop.wav', 'tree leaves wind.wav'],
     6.0, 30.0),
    ('engine_start', ['engine_start.wav', 'car_start.wav', 'engine start.ogg',
                      'diesel engine start.wav', 'truck engine start.wav'],
     1.5, 8.0),
    ('engine_loop', ['engine_loop.ogg', 'motor idle.wav', 'engine idle loop.ogg',
                     'car idle loop.wav', 'engine_loop.wav', 'diesel idle loop.wav',
                     'motor running loop.wav', 'engine running.wav'],
     3.0, 25.0),
    ('smoke_hiss', ['steam hiss.wav', 'valve hiss.wav', 'air release.wav',
                    'pneumatic hiss.wav', 'gas leak hiss.wav', 'smoke_hiss.ogg',
                    'steam release.wav', 'radiator hiss.wav'],
     1.5, 12.0),
]

BAD_PATH = ('.import', '.meta', 'test', 'demo', 'node_modules', 'spec', 'sample pack', '.pd')

def strip_import(path):
    if path.endswith('.import'): return path[:-7]
    if path.endswith('.meta'): return path[:-5]
    return path

done = {}

# rain — явный путь
key, (repo, path, ref, dmin, dmax) = 'rain', EXPLICIT['rain']
u = raw_url(repo, path, ref)
dest = f'{TMP}/rain_c'
print(f'=== rain (явный {repo}) ===')
if fetch_raw(u, dest):
    d = dur_of(dest)
    print(f'  dur={d:.1f}s (нужно {dmin}-{dmax})')
    if dmin <= d <= dmax:
        out = convert(dest, key)
        if out > 0.1:
            print(f'  [ok] rain → {out:.1f}s {os.path.getsize(OUT+"/rain.ogg")//1024}КБ')
            done['rain'] = repo + '/' + path

for key, queries, dmin, dmax in JOBS:
    if key in done: continue
    print(f'=== {key} ({dmin}-{dmax}с) ===')
    got = False
    for q in queries:
        if got: break
        items = code_search(q)
        print(f'  [{q}] → {len(items)}')
        for it in items:
            repo = it['repository']['full_name']
            path = strip_import(it['path'])
            low = path.lower()
            if any(x in low for x in BAD_PATH): continue
            u = raw_url(repo, path, 'HEAD')
            dest = f'{TMP}/{key}_c'
            if not fetch_raw(u, dest): continue
            d = dur_of(dest)
            if d < dmin or d > dmax: continue
            ss, to = None, None
            if d > 20: ss, to = 0.5, min(18.0, d)
            out = convert(dest, key, ss, to)
            if out > 0.1:
                print(f'  [ok] {key}: {repo}/{os.path.basename(path)} → {out:.1f}s')
                done[key] = repo + '/' + os.path.basename(path)
                got = True
                break
    if not got:
        print(f'  [--] {key}: не найдено, остаётся прежний')

print()
print('ИТОГ:', json.dumps(done, ensure_ascii=False, indent=1))
for k in ('rain', 'leaves', 'engine_start', 'engine_loop', 'smoke_hiss'):
    p = f'{OUT}/{k}.ogg'
    print(f'  {k}: {dur_of(p):.2f}с {os.path.getsize(p)//1024}КБ')
