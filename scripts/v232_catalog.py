#!/usr/bin/env python3
# v232_catalog.py — каталог «ЧТО СКАЧАНО v232» со ссылками Sketchfab:
# 6 построек v224 + 15 природы v178, всё в ИСХОДНОМ качестве
# (gltf-архивы download-API, текстуры 1024-8192; сравнение с тем,
# что лежало в игре: v178-природа была пережата ≤2048, v224-башни
# были процедурными «КОЛЬЦО»-копиями).
import json, os

r = json.load(open('/tmp/v232_report.json'))
bl = {b['uid']: b['title'] for b in r['buildings']}
nt = {n['uid']: n['title'] for n in r['nature']}

def row(tag, uid, title, size, kind, group):
    mb = size / 1048576
    url = f'https://sketchfab.com/3d-models/{uid}'
    return f'''<tr><td><a href="{url}" target="_blank">{title[:52]}</a></td><td>{mb:.1f}</td><td>{kind}</td><td>{group}</td></tr>'''

rows = []
for x in r['report']:
    if x['tag'].startswith('b224_'):
        rows.append(row(x['tag'], x['uid'], bl.get(x['uid'], x['title']), x['size'], x['kind'], 'Постройки v224'))
for x in r['report']:
    if x['tag'].startswith('n178_'):
        rows.append(row(x['tag'], x['uid'], nt.get(x['uid'], x['title']), x['size'], x['kind'], 'Природа v178'))

css = '''body{margin:0;background:#0f141a;color:#e6e2d8;font:16px/1.5 system-ui,sans-serif;padding:clamp(8px,3vw,24px)}main{max-width:980px;margin:0 auto}
h1{font-size:clamp(1.4rem,5vw,2.1rem);color:#e8a030;margin:.2em 0}h2{font-size:clamp(1.1rem,4vw,1.4rem);border-bottom:2px solid #2a3540;padding-bottom:.3em;margin-top:1.5em}
.note{color:#8a95a0;font-size:.85em}
table{width:100%;border-collapse:collapse;background:#171e26;margin:10px 0}
td,th{border:1px solid #2a3540;padding:8px 10px;text-align:left;font-size:.92em}th{background:#1d2630}
a{color:#7ec97e;text-decoration:none}a:hover{text-decoration:underline}
.box{background:#171e26;border:1px solid #2a3540;border-left:4px solid #e8a030;border-radius:8px;padding:12px;margin:10px 0}
@media(max-width:640px){td,th{padding:6px 6px;font-size:.85em}}'''

html = f'''<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>v232 — что скачано со Sketchfab</title><style>{css}</style></head><body><main>
<h1>v232 — скачано по твоему SF-токену</h1>
<p class="note">Ты сказал «скачай всё что угодно, не хочу чтобы сессия пропала зря» — я закрыл два давних долга: постройки из каталога v224 (тогда токена не было) и природу v178 (ты жаловался «не в исходном качестве»). Всего 21 модель, все — gltf-архивы исходного качества с текстурами без ресайза.</p>

<h2>Что качалось и зачем</h2>
<div class="box"><b>6 построек v224</b> — кандидаты на замену круглой высотки «КОЛЬЦО»: три ереванских башни (тuff-тоуэрс, 74-80, Мамиконянц 47/1), бруталистская крепость-башня (73 МБ!), круглое здание, современный кирпичный дом. В игре тогда не было ни одной — теперь файлы лежат готовые к интеграции.<br><br>
<b>15 природных моделей v178</b> — те же самые деревья/травы/кусты, что стоят в игре, но в исходном качестве: скан-дерево <b>8192×8192</b> (в игре ≤2048), дуб Savernake и куст <b>4096</b>, изогнутая берёза <b>4096</b>, трава <b>4096</b>. Плюс катер (бонус v178).</div>

<table><tr><th>модель (ссылка на SF)</th><th>МБ</th><th>формат</th><th>группа</th></tr>
{''.join(rows)}
</table>
<p class="note">Все файлы: <code>public/models/fresh/*.glb</code> (префиксы b224_/n178_). Три ереванских башни без текстур (0) — это vertex-color модели, авторы их такими сделали: цвета заложены в вершинах, выглядят цельно и без текстур.</p>

<h2>Что дальше (не сделано в этот заход)</h2>
<div class="box">Файлы скачаны и лежат в игре, но <b>НЕ интегрированы</b>: замена высотки «КОЛЬЦО» на башню v224 и подмена природы v178 на исходники — отдельные заходы (рассадка природы требует перебалансировки атласа и draw calls, см. v179). Скажи, что интегрировать первым.</div>
</main></body></html>'''

out = '/home/z/my-project/download/v232_что_скачано.html'
open(out, 'w', encoding='utf-8').write(html)
print('каталог v232:', out, os.path.getsize(out)//1024, 'КБ, строк:', len(rows))
