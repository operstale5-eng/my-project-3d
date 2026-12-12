#!/usr/bin/env python3
# v216_sounds_fetch.py — скачивает реальные звуки по каталогу v216.
# Wikimedia Commons API: поиск аудиофайлов (ogg/wav/flac/mp3) с прямыми
# URL; лицензии Commons — свободные (CC0/BY/BY-SA/PD). Качаем, конвертим
# в OGG mono (ffmpeг есть в песочнице), складываем public/sounds/.
# Для ВСЕХ: качаем ЛУЧШЕЕ (первое подходящее по длительности <25с).
import json, subprocess, urllib.request, urllib.parse, os, sys, re

CAT = json.load(open('scripts/v216_catalog.json'))
OUT = 'public/sounds'
TMP = '/tmp/v216snd'
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)

UA = {'User-Agent': 'StalnoyRevers-game/1.0 (sandbox asset fetch; contact: dev@localhost)'}

def wm_search(query, limit=12):
    """Wikimedia Commons: аудиофайлы по запросу, вернул [{title,url,mime,size}]"""
    q = urllib.parse.urlencode({
        'action': 'query', 'list': 'search', 'srsearch': f'{query} filetype:audio',
        'srnamespace': 6, 'format': 'json', 'srlimit': str(limit)})
    url = f'https://commons.wikimedia.org/w/api.php?{q}'
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=25) as r:
        d = json.load(r)
    out = []
    for hit in d.get('query', {}).get('search', []):
        title = hit['title']
        # имя файла → URL спец-файла
        fq = urllib.parse.urlencode({
            'action': 'query', 'titles': title, 'prop': 'imageinfo',
            'iiprop': 'url|mime|size', 'format': 'json'})
        req2 = urllib.request.Request(f'https://commons.wikimedia.org/w/api.php?{fq}', headers=UA)
        try:
            with urllib.request.urlopen(req2, timeout=20) as r2:
                dd = json.load(r2)
            for p in dd.get('query', {}).get('pages', {}).values():
                for ii in p.get('imageinfo', []):
                    mime = ii.get('mime', '')
                    if mime in ('audio/ogg', 'audio/wav', 'audio/x-flac', 'audio/mpeg', 'audio/flac'):
                        out.append({'title': title, 'url': ii['url'], 'mime': mime,
                                    'size': ii.get('size', 0)})
        except Exception:
            continue
    return out

def wm_file(title):
    fq = urllib.parse.urlencode({
        'action': 'query', 'titles': title, 'prop': 'imageinfo',
        'iiprop': 'url|mime|size', 'format': 'json'})
    req = urllib.request.Request(f'https://commons.wikimedia.org/w/api.php?{fq}', headers=UA)
    with urllib.request.urlopen(req, timeout=20) as r:
        d = json.load(r)
    for p in d.get('query', {}).get('pages', {}).values():
        for ii in p.get('imageinfo', []):
            return ii
    return None

def download(url, dest):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    open(dest, 'wb').write(data)
    return len(data)

def probe_seconds(path):
    """длительность аудио через ffprobe"""
    try:
        o = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                            '-of', 'csv=p=0', path], capture_output=True, text=True, timeout=20)
        return float(o.stdout.strip())
    except Exception:
        return None

def to_ogg(src, dst, maxrate=10):
    """конверт в mono OGG; качество ~q4a, 44.1k→32k для коротких/длинных"""
    dur = probe_seconds(src) or 0
    # петли (rain/wind) не режем; одношумные — обрезаем до 12с
    cut = [] if dur <= 13 else ['-t', '12']
    r = subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', src, '-ac', '1',
                        '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '3'] + cut + [dst],
                       capture_output=True, text=True, timeout=90)
    return r.returncode == 0

manifest = {}
for entry in CAT:
    key = entry['key']
    dst = f'{OUT}/{key}.ogg'
    if os.path.exists(dst):
        manifest[key] = {'ok': True, 'src': 'cached'}
        continue
    # 1) Wikimedia
    got = None
    try:
        cands = wm_search(entry['wm'])
    except Exception as e:
        cands = []
        print(f'{key}: wm_search err {e}')
    # фильтр по длительности: пробуем скачать 3 первых, ffprobe, берём <25с
    for c in cands[:6]:
        tmp = f'{TMP}/{key}_raw'
        try:
            n = download(c['url'], tmp)
        except Exception:
            continue
        if n < 4000 or n > 24_000_000:
            continue
        dur = probe_seconds(tmp)
        if dur is None or dur > 28 or dur < 0.15:
            continue
        if to_ogg(tmp, dst):
            got = c['title']
            break
    if got:
        manifest[key] = {'ok': True, 'src': 'wikimedia', 'title': got}
        print(f'{key:16s} OK  ← {got[:60]}')
        continue
    manifest[key] = {'ok': False}
    print(f'{key:16s} —— не найден на Wikimedia')

json.dump(manifest, open('scripts/v216_manifest.json', 'w'), ensure_ascii=False, indent=1)
ok = sum(1 for v in manifest.values() if v['ok'])
print(f'\nскачано {ok}/{len(CAT)}')
