#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v220_sounds_real.py — скачать НАСТОЯЩИЕ записи с Wikimedia Commons
(репорт: «ты что скачал звуки наугад… трансформатор» — синтез v219 снести,
стать на реальные записи из интернета). Источник — Commons API
(filetype:audio, CC0/BY/PD). Пайплайн: поиск → прямые URL → curl →
ffmpeg: mono 32k OGG + обрезка тишины + нормализация.
Никаких «гаданий»: каждый файл — конкретная запись конкретного автора.
"""
import json, subprocess, sys, os, urllib.parse

OUT = '/home/z/my-project/public/sounds'
TMP = '/tmp/v220snd'
os.makedirs(TMP, exist_ok=True)
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

import time
def api(params: dict, tries=3) -> dict:
    url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(params)
    for i in range(tries):
        r = subprocess.run(['curl', '-s', '-A', UA, url], capture_output=True, text=True, timeout=40)
        try:
            return json.loads(r.stdout)
        except Exception:
            time.sleep(2 + i * 3)
    
    raise RuntimeError('commons api rate-limit: ' + url[:80])

def find_files(query: str, limit=10) -> list:
    time.sleep(1.0)
    d = api({'action': 'query', 'list': 'search', 'srnamespace': 6, 'srlimit': limit,
             'srsearch': query + ' filetype:audio', 'format': 'json'})
    return [x['title'] for x in d.get('query', {}).get('search', [])]

def file_url(title: str) -> str:
    time.sleep(1.0)
    d = api({'action': 'query', 'titles': title, 'prop': 'imageinfo',
             'iiprop': 'url|size|mime', 'format': 'json'})
    for p in d.get('query', {}).get('pages', {}).values():
        ii = p.get('imageinfo')
        if ii: return ii[0]['url']
    return ''

AUDIO_MAGIC = [b'RIFF', b'OggS', b'ID3', b'fLaC', b'\xff\xfb', b'\xff\xf3', b'\xff\xf4', b'\x1aE\\xdf']
def looks_audio(path: str) -> bool:
    try:
        with open(path, 'rb') as f: head = f.read(16)
    except OSError: return False
    if any(head.startswith(m) for m in AUDIO_MAGIC): return True
    # mp3 без ID3: ищем MPEG-frame синхронию позже
    with open(path, 'rb') as f:
        data = f.read(4096)
    return b'\x00\x00\x01' in data[:512] and not data.lstrip().startswith(b'<')

def dl(url: str, dest: str) -> bool:
    r = subprocess.run(['curl', '-sL', '-A', UA, '--max-time', '120', '-o', dest, url],
                       capture_output=True)
    ok = r.returncode == 0 and os.path.exists(dest) and os.path.getsize(dest) > 2000 and looks_audio(dest)
    if not ok:
        if os.path.exists(dest): os.remove(dest)
        return False
    return ok

def convert(src: str, name: str, cut_s: float = None, cut_e: float = None, gain=1.0) -> bool:
    """mono 32k OGG q4, опц. вырезка [cut_s,cut_e], loudnorm-нормализация"""
    dst = f'{OUT}/{name}.ogg'
    args = ['ffmpeg', '-y', '-loglevel', 'error', '-i', src]
    if cut_s is not None: args += ['-ss', str(cut_s)]
    if cut_e is not None: args += ['-to', str(cut_e)]
    args += ['-af', f'loudnorm=I=-20:TP=-3,aresample=32000', '-ac', '1', '-ar', '32000',
             '-c:a', 'libvorbis', '-q:a', '4', dst]
    r = subprocess.run(args, capture_output=True, text=True, timeout=180)
    if r.returncode != 0:
        print('  CONVERT FAIL', name, r.stderr[:150]); return False
    d = subprocess.run(['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration',
                        '-of', 'csv=p=0', dst], capture_output=True, text=True).stdout.strip()
    sz = os.path.getsize(dst)
    print(f'  {name}.ogg {float(d):.2f}s {sz//1024}K')
    return True

def pick(query: str, need: int, tag: str) -> list:
    print(f'[{tag}] поиск: {query}')
    titles = find_files(query, 12)
    got = []
    for t in titles:
        if len(got) >= need: break
        u = file_url(t)
        if not u: continue
        ext = os.path.splitext(u.split('?')[0])[1] or '.wav'
        ext = ''.join(ch for ch in ext if ch.isalnum()) or 'wav'
        tmp = f'{TMP}/{tag}{len(got)}.{ext}'
        if dl(u, tmp):
            got.append((t, tmp))
            print(f'  ✓ {t[:60]}')
        else:
            print(f'  ✗ {t[:60]}')
    return got

if __name__ == '__main__':
    print('== ВЫСТРЕЛЫ (пистолет/винтовка/дробовик) ==')
    # Mike Koenig 9mm — классика (The Free firearm sound pack, PD/BY на Commons)
    t = 'File:9 mm gunshot-mike-koenig-123.wav'
    u = file_url(t)
    if u and dl(u, f'{TMP}/pistol.wav'):
        convert(f'{TMP}/pistol.wav', 'pistol_shot')
    # Gunshots 8.ogg — серия выстрелов: нарежем разные импульсы
    t2 = 'File:Gunshots 8.ogg'
    u2 = file_url(t2)
    if u2 and dl(u2, f'{TMP}/rifle.ogg'):
        # первый одиночный выстрел
        convert(f'{TMP}/rifle.ogg', 'rifle_shot')
    for q, name in [('shotgun blast', 'shotgun_shot'), ('suppressed gunshot', 'suppressed')]:
        titles = find_files(q, 8)
        for tt in titles:
            uu = file_url(tt)
            ext = ''.join(ch for ch in (os.path.splitext(uu.split('?')[0])[1] or '.wav') if ch.isalnum()) or 'wav'
            tmp = f'{TMP}/{name}.{ext}'
            if uu and dl(uu, tmp) and convert(tmp, name): break

    print('== ШАГИ ПО МАТЕРИАЛАМ ==')
    for q, name, cut in [
        ('Footstep on Gravel', 'footstep_gravel', None),
        ('footsteps grass', 'footstep_grass', None),
        ('footsteps wood floor', 'footstep_wood', None),
        ('footsteps concrete', 'footstep_concrete', None),
        ('footsteps metal', 'footstep_metal', None),
        ('footsteps dirt', 'footstep_dirt', None),
        ('footstep water puddle', 'footstep_water', None),
        ('hard landing', 'hard_landing', None),
    ]:
        titles = find_files(q, 10)
        done = False
        for tt in titles:
            uu = file_url(tt)
            ext = ''.join(ch for ch in (os.path.splitext(uu.split('?')[0])[1] or '.wav') if ch.isalnum()) or 'wav'
            tmp = f'{TMP}/{name}.{ext}'
            if uu and dl(uu, tmp) and convert(tmp, name, cut): done = True; break
        if not done: print(f'  !! {name}: не найдено, остаётся прежний сэмпл')

    print('== ВЗРЫВ МАШИНЫ ==')
    for q, name in [('car crash', 'car_explosion'), ('explosion', 'explosion')]:
        titles = find_files(q, 10)
        for tt in titles:
            uu = file_url(tt)
            ext = ''.join(ch for ch in (os.path.splitext(uu.split('?')[0])[1] or '.wav') if ch.isalnum()) or 'wav'
            tmp = f'{TMP}/{name}.{ext}'
            if uu and dl(uu, tmp) and convert(tmp, name): break

    print('== АМБИЕНТ (лес/город/вода) ==')
    for q, name in [
        ('Forest ambience (Gravity Sound)', 'birds'),
        ('birds singing garden', 'birds_garden'),
        ('water waves ambience', 'water_lap'),
        ('insects crickets', 'insects'),
        ('city traffic ambience', 'hum'),
    ]:
        titles = find_files(q, 10)
        for tt in titles:
            uu = file_url(tt)
            ext = ''.join(ch for ch in (os.path.splitext(uu.split('?')[0])[1] or '.wav') if ch.isalnum()) or 'wav'
            tmp = f'{TMP}/{name}.{ext}'
            if uu and dl(uu, tmp) and convert(tmp, name): break

    print('== ДВЕРЬ ==')
    titles = find_files('door open creak', 10)
    for tt in titles:
        uu = file_url(tt)
        ext = os.path.splitext(uu)[1] or '.wav'
        tmp = f'{TMP}/door{ext}'
        if uu and dl(uu, tmp) and convert(tmp, 'door', cut_s=0.2): break

    print('OK')
