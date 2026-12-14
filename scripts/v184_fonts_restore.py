#!/usr/bin/env python3
# v184_fonts_restore.py — восстановление /tmp/geist после сброса песочницы.
# next/font брал Geist из Google CDN; десктоп-бандл v184_build_web.mjs ждёт
# в /tmp/geist короткие имена: g1-g5.ttf (Geist 600/700/400/500/300) +
# gm1/gm2.ttf (Geist Mono 400/500). Источник — Google Fonts CSS2 API с UA,
# которому отдаются статические TTF по весам.
import re, urllib.request, os, sys

# v235: шрифты лежат ВНУТРИ проекта (cache/geist) — /tmp/geist стирается
# при каждом перезапуске песочницы; v184_build_web.mjs ищет там же.
OUT = '/home/z/my-project/cache/geist'
os.makedirs(OUT, exist_ok=True)

CSS_URL = ('https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500;600;700'
           '&family=Geist+Mono:wght@400;500&display=swap')
UA = 'Mozilla/4.0'  # старый UA → Google отдаёт ttf, не woff2

req = urllib.request.Request(CSS_URL, headers={'User-Agent': UA})
# v217: если 7 шрифтов уже скачаны в /tmp/geist (сеть песочницы
# отваливается) — пропускаем загрузку, выходим сразу OK
import glob as _g
_have = len(_g.glob(os.path.join(OUT, '*.ttf')))
if _have >= 7:
    print(f'OK: {_have}/7 шрифтов уже в {OUT} (сеть не нужна)')
    sys.exit(0)
css = urllib.request.urlopen(req, timeout=60).read().decode('utf-8')

# парс @font-face блоков
blocks = re.findall(r'@font-face\s*\{(.*?)\}', css, re.S)
faces = []
for b in blocks:
    fam = re.search(r"font-family:\s*'([^']+)'", b)
    wgt = re.search(r'font-weight:\s*(\d+)', b)
    url = re.search(r'url\((https://fonts\.gstatic\.com/[^)]+\.ttf)\)', b)
    if fam and wgt and url:
        faces.append((fam.group(1), int(wgt.group(1)), url.group(1)))

# имя файла в /tmp/geist: FONT_MAP из v184_build_web.mjs (инвертирована)
NAME = {('Geist', 300): 'g5.ttf', ('Geist', 400): 'g3.ttf', ('Geist', 500): 'g4.ttf',
        ('Geist', 600): 'g1.ttf', ('Geist', 700): 'g2.ttf',
        ('Geist Mono', 400): 'gm1.ttf', ('Geist Mono', 500): 'gm2.ttf'}

need = set(NAME)
got = set()
for fam, wgt, url in faces:
    key = (fam, wgt)
    if key not in need:
        continue
    dest = os.path.join(OUT, NAME[key])
    urllib.request.urlretrieve(url, dest)
    sz = os.path.getsize(dest)
    print(f'{fam} {wgt} -> {NAME[key]}  {sz//1024} КБ  (gstatic ok)')
    got.add(key)

missing = need - got
if missing:
    print('НЕТ ШРИФТОВ:', missing)
    sys.exit(1)
print(f'OK: {len(got)}/7 шрифтов в {OUT}')
