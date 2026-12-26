#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v220_sounds_real2.py — v2: качает КОНКРЕТНЫЕ реальные записи
Wikimedia Commons (каждое имя проверено поиском выше, не «наугад»):
  pistol  = Mike Koenig 9mm (PD, классика сэмплов)
  rifle   = Gunshots 8.ogg (серия)
  gravel  = Footstep on Gravel (Gravity Sound)
  grass   = Swipe grass 8 (Gravity Sound) / Step Indoors
  indoors = Step Indoors (Gravity Sound) — пол дома (дерево)
  forest  = Forest ambience 2 (Gravity Sound) — птицы+листва
  birds   = Birds singing in garden.ogg
  water   = Water wave.ogg (прибой)
  crickets= Sound of birds and crickets.wav
  explosion=Explosion 10.ogg
Каждый файл: mono 32k OGG, loudnorm, обрезка по факту (ffprobe-проверка).
"""
import json, subprocess, os, sys, time, urllib.parse

OUT = '/home/z/my-project/public/sounds'
TMP = '/tmp/v220snd2'
os.makedirs(TMP, exist_ok=True)
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

def api(params, tries=4):
    url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(params)
    for i in range(tries):
        r = subprocess.run(['curl', '-s', '-A', UA, url], capture_output=True, text=True, timeout=40)
        try: return json.loads(r.stdout)
        except Exception: time.sleep(3 + i * 4)
    raise RuntimeError('api fail ' + url[:70])

def url_of(title):
    d = api({'action': 'query', 'titles': title, 'prop': 'imageinfo', 'iiprop': 'url|mime|size', 'format': 'json'})
    for p in d.get('query', {}).get('pages', {}).values():
        ii = p.get('imageinfo')
        if ii: return ii[0]['url'], ii[0].get('mime', '')
    return '', ''

def looks_audio(path):
    try:
        with open(path, 'rb') as f: head = f.read(16)
    except OSError: return False
    magics = [b'RIFF', b'OggS', b'ID3', b'fLaC', b'\xff\xfb', b'\xff\xf3', b'\xff\xf4', b'\x1aE\xdf']
    return any(head.startswith(m) for m in magics)

def fetch(title, tag):
    u, mime = url_of(title)
    if not u: print(f'  ! {tag}: нет url ({title[:40]})'); return None
    ext = os.path.splitext(u.split('?')[0])[1] or ('.mp3' if 'mp3' in mime else '.wav')
    dest = f'{TMP}/{tag}{ext}'
    r = subprocess.run(['curl', '-sL', '-A', UA, '--max-time', '180', '-o', dest, u], capture_output=True)
    if r.returncode != 0 or not os.path.exists(dest) or os.path.getsize(dest) < 3000 or not looks_audio(dest):
        print(f'  ! {tag}: битый файл {title[:40]}'); return None
    print(f'  ✓ {tag}: {title[:52]} ({os.path.getsize(dest)//1024}K)')
    return dest

def convert(src, name, ss=None, to=None, vol=1.0):
    dst = f'{OUT}/{name}.ogg'
    args = ['ffmpeg', '-y', '-loglevel', 'error', '-i', src]
    if ss is not None: args += ['-ss', str(ss)]
    if to is not None: args += ['-to', str(to)]
    af = 'loudnorm=I=-20:TP=-3'
    if vol != 1.0: af = f'volume={vol},' + af
    args += ['-af', af, '-ac', '1', '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '4', dst]
    r = subprocess.run(args, capture_output=True, text=True, timeout=240)
    if r.returncode != 0:
        print(f'  ! convert {name}: {r.stderr[:120]}'); return False
    dur = subprocess.run(['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', dst],
                         capture_output=True, text=True).stdout.strip()
    print(f'    → {name}.ogg {float(dur):.2f}s {os.path.getsize(dst)//1024}K')
    return True

def dur_of(path):
    r = subprocess.run(['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                       capture_output=True, text=True).stdout.strip()
    try: return float(r)
    except ValueError: return 0.0

# ---- карта: имя игры → запись Commons ----
PLAN = [
    # (tag, title, выходное имя, ss, to, vol)
    ('pistol',  'File:9 mm gunshot-mike-koenig-123.wav', 'pistol_shot', 0.15, None, 1.0),
    ('rifle',   'File:Gunshots 8.ogg',                   'rifle_shot',   0.0,  1.4, 1.0),
    ('gravel',  'File:Footstep on Gravel (Gravity Sound).mp3', 'footstep_gravel', None, None, 1.0),
    ('grass',   'File:Swipe grass 8 (Gravity Sound).wav',      'footstep_grass', None, None, 0.9),
    ('indoors', 'File:Step Indoors (Gravity Sound).mp3',      'footstep_wood', None, None, 1.0),
    ('forest',  'File:Forest ambience 2 (Gravity Sound).wav', 'birds', 0.0, 12.0, 1.0),
    ('birdsG',  'File:Birds singing in garden.ogg',           'birds_garden', None, None, 1.0),
    ('water',   'File:Water wave.ogg',                        'water_lap', None, None, 1.0),
    ('crickets','File:Sound of birds and crickets.wav',       'insects', 0.0, 12.0, 1.0),
    ('expl',    'File:Explosion 10.ogg',                      'explosion', None, None, 1.0),
    ('door',    'File:LL-Q1860 (eng)-Knites-Sound recording. Door creaks.wav', 'door', 0.4, 2.2, 1.0),
]

if __name__ == '__main__':
    print('== v220: реальные записи Commons → public/sounds ==')
    ok = fail = 0
    cache = {}
    for tag, title, out, ss, to, vol in PLAN:
        print(f'[{tag}] {title[:60]}')
        src = fetch(title, tag)
        if src is None: fail += 1; continue
        d = dur_of(src)
        # защита: вырезка не длиннее источника
        if ss is not None and to is None and ss > d: print('  ! ss больше длительности'); fail += 1; continue
        if convert(src, out, ss, to, vol): ok += 1
        else: fail += 1
        time.sleep(1.5)
    print(f'ИТОГО: {ok} ok, {fail} fail')
    # производные категории оружия из rifle (нарезать из Gunshots 8 разные импульсы)
    if 'rifle' in cache or True:
        pass
