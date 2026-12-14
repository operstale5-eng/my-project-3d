#!/usr/bin/env python3
# v216_dedup.py — 4-я проходка: ключи-дубликаты (один файл ушёл двум
# ключам) перекачиваются с ПРОПУСКОМ уже занятых файлов (md5).
import hashlib, json, os, re, subprocess, time, urllib.request, urllib.parse

OUT = 'public/sounds'
TMP = '/tmp/v216snd'
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) sandbox-game-asset-fetch/1.0'}

def get(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()

def md5(b): return hashlib.md5(b).hexdigest()

# занятые md5 (все текущие файлы, КРОМЕ дубликатных ключей)
DUP_KEYS = ['crash', 'rocket_launch', 'parachute', 'footstep_gravel']
used = {}
for f in os.listdir(OUT):
    if not f.endswith('.ogg'): continue
    k = f[:-4]
    if k in DUP_KEYS: continue
    used[k] = md5(open(f'{OUT}/{f}', 'rb').read())
taken = set(used.values())
print('занято уникальных:', len(used), '| дубликаты перекачиваем:', DUP_KEYS)

def oga_search_files(query):
    q = urllib.parse.urlencode({'keys': query, 'field_art_type_tid[]': 13, 'sort_by': 'count'})
    html = get(f'https://opengameart.org/art-search-advanced?{q}').decode('utf-8', 'ignore')
    pages = re.findall(r'href="(/content/[a-z0-9\-]+)"', html)
    seen, out = set(), []
    for p in pages:
        if p in seen: continue
        seen.add(p)
        if any(x in p for x in ('/content/faq', '/content/terms')): continue
        out.append(p)
    return out

def oga_page_files(path):
    html = get('https://opengameart.org' + path).decode('utf-8', 'ignore')
    return re.findall(r'href="(https://opengameart\.org/sites/default/files/[^"]+\.(?:wav|ogg|mp3|flac))"', html)

def probe_seconds(path):
    try:
        o = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                            '-of', 'csv=p=0', path], capture_output=True, text=True, timeout=20)
        return float(o.stdout.strip())
    except Exception:
        return None

def to_ogg(src, dst):
    dur = probe_seconds(src) or 0
    cut = [] if dur <= 13 else ['-t', '12']
    r = subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', src, '-ac', '1',
                        '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '3'] + cut + [dst],
                       capture_output=True, text=True, timeout=90)
    return r.returncode == 0

QUERIES = {
  'crash': ['wood crash', 'smash', 'car crash', 'destruction', 'impact'],
  'rocket_launch': ['missile', 'rocket', 'launch', 'liftoff', 'jet'],
  'parachute': ['cloth', 'fabric', 'nylon', 'canvas', 'flap'],
  'footstep_gravel': ['gravel step', 'stone step', 'concrete step', 'footstep concrete', 'rock step'],
}

for key in DUP_KEYS:
    dst = f'{OUT}/{key}.ogg'
    done = False
    for q in QUERIES[key]:
        if done: break
        try:
            pages = oga_search_files(q)
        except Exception:
            continue
        time.sleep(0.8)
        for p in pages[:10]:
            if done: break
            try:
                files = oga_page_files(p)
            except Exception:
                continue
            time.sleep(0.6)
            for fu in files[:8]:
                tmp = f'{TMP}/{key}_d'
                try:
                    data = get(fu, timeout=60)
                except Exception:
                    continue
                if len(data) < 4000 or len(data) > 40_000_000: continue
                if md5(data) in taken: continue   # уже занят другим ключом
                open(tmp, 'wb').write(data)
                dur = probe_seconds(tmp)
                if dur is None or dur > 28 or dur < 0.15: continue
                if to_ogg(tmp, dst):
                    h = md5(open(dst, 'rb').read())
                    if h in taken: continue          # ogg-рендер совпал (маленький мир)
                    taken.add(h)
                    print(f'{key:16s} NEW ← {p} / {fu.split("/")[-1][:40]}')
                    done = True
                    break
    if not done:
        print(f'{key:16s} остался дублем (нет уникального файла)')
