#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v221_sounds_github.py — реальная запись звуков с GitHub (code search).
Репорт юзера: v219-синтез = «трансформатор, птицы и воды ужас».
37 из 51 файлов public/sounds — СИНТЕЗ; Wikimedia в 429-бане.
GitHub raw доступен (200). Ищем ПО ИМЕНИ ФАЙЛА (gunshot.wav, footstep_grass.wav,
birds.wav...), качаем raw, конвертим mono 32k OGG.
Отбор: длительность 0.15..30с, размер >2К, magic-байты аудио, БЕЗ midi.
"""
import json, subprocess, os, sys, time, urllib.parse

T = open('/home/z/my-project/.ghtokenc').read().strip()
HDR = ['-H', f'Authorization: token {T}', '-A', 'Mozilla/5.0 (X11; Linux x86_64)']
OUT = '/home/z/my-project/public/sounds'
TMP = '/tmp/v221snd'
os.makedirs(TMP, exist_ok=True)

def api(url):
    r = subprocess.run(['curl', '-s', '-H', 'Accept: application/vnd.github+json'] + HDR + [url], capture_output=True, text=True, timeout=40)
    try: return json.loads(r.stdout)
    except Exception: return {}

import time as _t
def code_search(query, per=20, tries=3):
    q = urllib.parse.quote(query, safe=':+')
    for i in range(tries):
        d = api(f'https://api.github.com/search/code?q={q}&per_page={per}')
        if d.get('items') is not None and d.get('items'):
            return d['items']
        msg = str(d.get('message') or '')
        if 'rate limit' in msg.lower():
            wait = 45 * (i + 1)
            print(f'    [rl] жду {wait}с…')
            _t.sleep(wait)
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

AUDIO_MAGIC = [b'RIFF', b'OggS', b'ID3', b'fLaC', b'\xff\xfb', b'\xff\xf3', b'\xff\xf4']
def looks_audio(path):
    with open(path, 'rb') as f: h = f.read(16)
    return any(h.startswith(m) for m in AUDIO_MAGIC)

def dur_of(path):
    r = subprocess.run(['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                       capture_output=True, text=True).stdout.strip()
    try: return float(r)
    except ValueError: return -1

def fetch_raw(url, dest):
    """v221.3: сначала raw.githubusercontent; если это LFS-указатель —
    тот же путь через media.githubusercontent.com/media/ (LFS-блобы):
    raw отдаёт 130-байтовые указатели, media — сами файлы (RIFF 200 OK)"""
    candidates = [url]
    # media-вариант: media.../media/REPO/REF/PATH (LFS-блобы; raw отдаёт указатели)
    m = url.replace('://raw.', '://media.')
    dom = 'https://media.githubusercontent.com/'
    if m.startswith(dom):
        rest = m[len(dom):]
        m = dom + 'media/' + rest
    candidates.append(m)
    for cu in candidates:
        # media.githubusercontent НЕ принимает Authorization (0 байт с токеном) —
        # запрос только с UA
        auth = [] if 'media.githubusercontent' in cu else HDR[:2]
        r = subprocess.run(['curl', '-sL'] + auth + ['-A', 'Mozilla/5.0', '--max-time', '90', '-o', dest, cu],
                           capture_output=True)
        if not (r.returncode == 0 and os.path.exists(dest)): continue
        sz = os.path.getsize(dest)
        if sz < 2000 or sz > 25_000_000: continue
        with open(dest, 'rb') as f:
            head = f.read(200)
        if b'git-lfs' in head or b'Not Found' in head: continue
        # v221.2: только НАСТОЯЩЕЕ аудио (HTML-заглушки Freesound отсекаются)
        if not any(head.startswith(m2) for m2 in (b'RIFF', b'OggS', b'ID3', b'fLaC', b'\xff\xfb', b'\xff\xf3', b'\xff\xf4', b'\x00\x00\x00\x20ftypM4A')):
            continue
        return True
    return False

def convert(src, name, ss=None, to=None):
    dst = f'{OUT}/{name}.ogg'
    args = ['ffmpeg', '-y', '-loglevel', 'error', '-i', src]
    if ss: args += ['-ss', str(ss)]
    if to: args += ['-to', str(to)]
    args += ['-af', 'loudnorm=I=-20:TP=-3', '-ac', '1', '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '4', dst]
    r = subprocess.run(args, capture_output=True, text=True, timeout=180)
    if r.returncode != 0: return None
    return dur_of(dst)

# Искомые: (ключ игры, поисковые запросы по имени, обрезка сек [ss,to] или None)
WANTED = [
    # (ключ, [поисковые термы]) — синтаксис code search: filename:WORD + extension:wav
    ('pistol_shot',    ['filename:gunshot+extension:wav', 'filename:gunshot+extension:ogg', 'filename:pistol+extension:wav']),
    ('smg_shot',       ['filename:machinegun+extension:wav', 'filename:machine_gun+extension:wav', 'filename:mp5+extension:wav']),
    ('sniper_shot',    ['filename:sniper+extension:wav', 'filename:awp+extension:wav']),
    ('lmg_shot',       ['filename:m60+extension:wav', 'filename:gun_burst+extension:wav', 'filename:fullauto+extension:wav']),
    ('suppressed',     ['filename:silenced+extension:wav', 'filename:suppressed+extension:wav', 'filename:silencer+extension:wav']),
    ('footstep_grass', ['filename:footstep+extension:wav', 'filename:footsteps+extension:wav', 'filename:step_grass+extension:wav']),
    ('footstep_wood',  ['filename:footstep_wood+extension:wav', 'filename:wood_step+extension:wav', 'filename:footsteps+extension:wav']),
    ('footstep_metal', ['filename:metal_footstep+extension:wav', 'filename:footstep_metal+extension:wav', 'filename:metal_step+extension:wav']),
    ('footstep_dirt',  ['filename:dirt_step+extension:wav', 'filename:footstep_dirt+extension:wav', 'filename:gravel_step+extension:wav']),
    ('footstep_concrete', ['filename:concrete_step+extension:wav', 'filename:footstep_concrete+extension:wav', 'filename:footsteps+extension:wav']),
    ('footstep_water', ['filename:water_step+extension:wav', 'filename:footstep_water+extension:wav', 'filename:puddle+extension:wav']),
    ('birds',          ['filename:birds+extension:ogg', 'filename:birdsong+extension:wav', 'filename:birds+extension:wav']),
    ('water_lap',      ['filename:water+extension:ogg', 'filename:river+extension:wav', 'filename:water+extension:wav']),
    ('insects',        ['filename:crickets+extension:ogg', 'filename:crickets+extension:wav', 'filename:insect+extension:wav']),
    ('hum',            ['filename:ambience+extension:wav', 'filename:city+extension:wav', 'filename:ambient+extension:wav']),
    ('car_explosion',  ['filename:explosion+extension:wav', 'filename:car+extension:wav', 'filename:boom+extension:wav']),
    ('door',           ['filename:door+extension:wav', 'filename:creak+extension:wav']),
    ('thunder',        ['filename:thunder+extension:wav', 'filename:thunderstrike+extension:wav']),
    ('wind',           ['filename:wind+extension:wav', 'filename:howling+extension:wav']),
    ('leaves',         ['filename:leaves+extension:wav', 'filename:foliage+extension:wav', 'filename:forest+extension:wav']),
    ('waterfall',      ['filename:waterfall+extension:wav', 'filename:stream+extension:wav']),
    ('crash',          ['filename:crash+extension:wav', 'filename:metal_crash+extension:wav']),
    ('bodyhit',        ['filename:bodyhit+extension:wav', 'filename:flesh+extension:wav', 'filename:impact+extension:wav']),
    ('reload',         ['filename:reload+extension:wav', 'filename:magazine+extension:wav']),
    ('explosion',      None),
]

SKIP_REAL = {  # v216-реальные — НЕ перезаписывать
    'rifle_shot','shotgun_shot','elevator_run','rain','engine_loop','fishing_cast','click',
    'hitmarker','metal_hit','explosion','shell_whistle','pickup','death','footstep_gravel'
}

def main():
    done = {}
    for key, queries in WANTED:
        _t.sleep(3)
        if queries is None: continue
        if key in SKIP_REAL:
            print(f'[skip] {key}: уже реальная v216')
            continue
        got = False
        for q in queries:
            if got: break
            items = code_search(q)
            for it in items[:30]:
                repo = it['repository']['full_name']
                path = it['path']
                # ref: нужен точный — ищем default_branch репо? code search не даёт ref,
                # берём HEAD (main/master) — raw поддерживает HEAD!
                u = raw_url(repo, path, 'HEAD')
                ext = os.path.splitext(path)[1].lower() or '.wav'
                if ext not in ('.wav', '.mp3', '.ogg', '.flac'): continue
                dest = f'{TMP}/{key}{ext}'
                if not fetch_raw(u, dest): continue
                if not looks_audio(dest): continue
                d = dur_of(dest)
                if d < 0.12 or d > 40: continue
                # вырезка: для выстрелов берём первый импульс (до 1.6с)
                ss_to = None
                if 'shot' in key and d > 2.2: ss_to = (None, min(1.8, d))
                if 'ambience' in q or 'loop' in q:
                    if d > 16: ss_to = (1.0, min(15.0, d))
                args = [dest, key]
                if ss_to:
                    if ss_to[0] is not None and ss_to[1] is not None:
                        args += [ss_to[0], ss_to[1]]
                    elif ss_to[1] is not None:
                        args += [None, ss_to[1]]
                out_d = convert(args[0], args[1], args[2] if len(args) > 2 else None, args[3] if len(args) > 3 else None)
                if out_d and out_d > 0.1:
                    print(f'[ok] {key}: {repo}/{os.path.basename(path)} → {out_d:.2f}s')
                    got = True
                    done[key] = f'{repo}/{os.path.basename(path)}'
                    break
            if not got:
                continue
        if not got:
            print(f'[--] {key}: не найдено на GitHub, остаётся прежний файл')
    json.dump(done, open('/tmp/v221_done.json', 'w'), ensure_ascii=False, indent=1)
    print(f'ИТОГ: заменено {len(done)} из {len(WANTED)-1}')

if __name__ == '__main__':
    main()
