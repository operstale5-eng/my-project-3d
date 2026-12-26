#!/usr/bin/env python3
# v216_oga_fetch.py — скачивает реальные звуки с OpenGameArt (лицензии
# CC0/BY/BY-SA — свободные; у каждого ассета страница с прямыми файлами).
# Схема: search-страница → /content/<name> → парсим .wav/.ogg файлы
# (sites/default/files/...) → качаем → конверт OGG mono 32k → public/sounds.
import json, subprocess, urllib.request, urllib.parse, os, re, time, sys

CAT = json.load(open('scripts/v216_catalog.json'))
OUT = 'public/sounds'
TMP = '/tmp/v216snd'
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) sandbox-game-asset-fetch/1.0'}

def get(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()

def oga_search_files(query):
    """search-страницы OGA по аудио (type 13), вернуть списки file-URL"""
    q = urllib.parse.urlencode({'keys': query, 'field_art_type_tid[]': 13, 'sort_by': 'count'})
    html = get(f'https://opengameart.org/art-search-advanced?{q}').decode('utf-8', 'ignore')
    pages = re.findall(r'href="(/content/[a-z0-9\-]+)"', html)
    # дедуп, исключая служебные
    seen, out = set(), []
    for p in pages:
        if p in seen: continue
        seen.add(p)
        if any(x in p for x in ('/content/faq', '/content/terms')): continue
        out.append(p)
    return out

def oga_page_files(path):
    html = get('https://opengameart.org' + path).decode('utf-8', 'ignore')
    files = re.findall(r'href="(https://opengameart\.org/sites/default/files/[^"]+\.(?:wav|ogg|mp3|flac))"', html)
    return files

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

manifest = json.load(open('scripts/v216_manifest.json')) if os.path.exists('scripts/v216_manifest.json') else {}
# merge: уже скачанные файлы = ok
import glob
for f in glob.glob(f'{OUT}/*.ogg'):
    k = os.path.basename(f)[:-4]
    manifest.setdefault(k, {'ok': True, 'src': 'file'})
def dump_manifest():
    json.dump(manifest, open('scripts/v216_manifest.json', 'w'), ensure_ascii=False, indent=1)

dump_manifest()
search_cache = {}

for entry in CAT:
    key = entry['key']
    dst = f'{OUT}/{key}.ogg'
    if os.path.exists(dst):
        manifest[key] = {'ok': True, 'src': 'cached'}
        continue
    query = entry['oga']
    if query not in search_cache:
        try:
            search_cache[query] = oga_search_files(query)
        except Exception as e:
            search_cache[query] = []
        time.sleep(0.8)
    pages = search_cache.get(query, [])
    done = False
    tried = 0
    for p in pages[:12]:
        if tried >= 6: break
        try:
            files = oga_page_files(p)
        except Exception:
            continue
        time.sleep(0.6)
        tried += 1
        for fu in files[:8]:
            tmp = f'{TMP}/{key}_raw'
            try:
                data = get(fu, timeout=60)
            except Exception:
                continue
            if len(data) < 4000 or len(data) > 40_000_000: continue
            open(tmp, 'wb').write(data)
            dur = probe_seconds(tmp)
            if dur is None or dur > 28 or dur < 0.15: continue
            if to_ogg(tmp, dst):
                manifest[key] = {'ok': True, 'src': 'oga', 'page': p, 'file': fu.split('/')[-1]}
                print(f'{key:16s} OK  ← {p} / {fu.split("/")[-1][:40]}')
                done = True
                break
        if done: break
    dump_manifest()
    if not done:
        if key not in manifest or not manifest.get(key, {}).get('ok'):
            manifest.setdefault(key, {'ok': False})
        print(f'{key:16s} —— нет на OGA')

def dump_manifest():
    json.dump(manifest, open('scripts/v216_manifest.json', 'w'), ensure_ascii=False, indent=1)
dump_manifest()
ok = sum(1 for v in manifest.values() if v.get('ok'))
print(f'\nитого {ok}/{len(CAT)}')
