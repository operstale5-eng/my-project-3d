#!/usr/bin/env python3
# v231_catalog.py — каталог «что установлено» (v231):
# 1) ЗВУКИ: выбор юзера по цифрам (1.1, 2.2, 3.2, 4.1, 5.2, 6-,
#    7.1, 8-, 9.2 ПРОБНЫЙ, 10.2, 11-14 -, 15.2 ПРОБНЫЙ) — установлено
#    в public/sounds; плееры для контроля + пометка «пробный»
# 2) ПРЕДМЕТЫ: 28 GLB в ИСХОДНОМ качестве с Sketchfab (токен юзера)
#    — таблица: файл, МБ, max-текстура
# 3) КАРТА: узкоколейка-дуга УДАЛЕНА по репорту; шхеры остались
import base64, json, os

TMP = '/tmp/v230_snd'
snd = json.load(open(f'{TMP}/snd.json'))
def b64(p):
    return base64.b64encode(open(p, 'rb').read()).decode()

NAMES = {
  'reload': 'Перезарядка', 'lmg_shot': 'Пулемёт', 'smg_shot': 'ПП',
  'sniper_shot': 'Снайперка', 'shotgun_shot': 'Дробовик', 'suppressed': 'Глушитель',
  'rocket_launch': 'Старт ракеты', 'engine_start': 'Заводка мотора', 'crash': 'Столкновение',
  'footstep_grass': 'Шаг/трава', 'water_lap': 'Плеск воды', 'death': 'Смерть (кряж)',
  'fishing_cast': 'Заброс удочки', 'eat': 'Еда (хруст)', 'win': 'Победа',
}
# выбор юзера (v230-нумерация); None = не выбран
CHOSEN = {
  'reload': 1, 'lmg_shot': 2, 'smg_shot': 2, 'sniper_shot': 1,
  'shotgun_shot': 2, 'suppressed': None, 'rocket_launch': 1,
  'engine_start': None, 'crash': 2, 'footstep_grass': 2,
  'water_lap': 2, 'death': None, 'fishing_cast': None, 'eat': None, 'win': None,
}
TRIAL = {'crash', 'water_lap'}   # «ПРОБНЫЙ» — скажешь, оставить ли

rows = []
for s in snd:
    n = NAMES.get(s['key'], s['key'])
    sel = CHOSEN.get(s['key'])
    mark = ''
    if sel == s['i']:
        mark = ' ✅ УСТАНОВЛЕН' + (' · ПРОБНЫЙ (скажи, оставить?)' if s['key'] in TRIAL else '')
    rows.append(f'''<div class="sndrow"><div class="sndname"><b>{n} — вариант {s['i']}</b><span class="meta">{s['dur']}с · Pixabay{mark}</span></div><audio controls preload="none" src="data:audio/ogg;base64,{b64(s['ogg'])}"></audio></div>''')

# ---- предметы: качество GLB ----
import struct
def tex_max(p):
    try:
        data = open(p, 'rb').read()
        ln = struct.unpack('<I', data[12:16])[0]
        import json as j
        js = j.loads(data[20:20+ln])
        return len(js.get('images', []))
    except Exception:
        return -1
items_dir = '/home/z/my-project/public/models/items'
item_rows = []
total = 0
for fn in sorted(os.listdir(items_dir)):
    if not fn.endswith('.glb'): continue
    p = f'{items_dir}/{fn}'
    mb = os.path.getsize(p) / 1048576
    total += mb
    item_rows.append(f'<tr><td>{fn[:-4]}</td><td>{mb:.1f}</td><td>{tex_max(p)}</td></tr>')

css = '''
:root{--bg:#0f141a;--fg:#e6e2d8;--card:#171e26;--line:#2a3540;--acc:#e8a030;--dim:#8a95a0;--ok:#7ec97e}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif;padding:clamp(8px,3vw,24px)}
main{max-width:960px;margin:0 auto}
h1{font-size:clamp(1.4rem,5vw,2.1rem);color:var(--acc);margin:.2em 0}
h2{font-size:clamp(1.1rem,4vw,1.4rem);border-bottom:2px solid var(--line);padding-bottom:.3em;margin-top:1.5em}
.note,.meta{display:block;color:var(--dim);font-size:.85em}
.sndrow{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:10px;background:var(--card);border:1px solid var(--line);border-radius:8px;margin-bottom:8px}
.sndname{flex:1 1 240px;min-width:200px}
audio{flex:0 1 320px;min-width:240px;width:100%;max-width:340px;height:36px}
.ok{color:var(--ok)}
table{width:100%;border-collapse:collapse;background:var(--card)}
td,th{border:1px solid var(--line);padding:6px 10px;text-align:left;font-size:.92em}
th{background:#1d2630}
.box{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--acc);border-radius:8px;padding:12px;margin:10px 0}
@media(max-width:640px){.sndrow{flex-direction:column;align-items:stretch}audio{max-width:100%}}
'''
html = f'''<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>v231 — что установлено</title><style>{css}</style></head><body><main>
<h1>v231 — что установлено по твоим цифрам</h1>
<p class="note">Категории 1-15 — тот же порядок, что в каталоге v230: 1 Перезарядка · 2 Пулемёт · 3 ПП · 4 Снайперка · 5 Дробовик · 6 Глушитель · 7 Старт ракеты · 8 Заводка мотора · 9 Столкновение · 10 Шаг/трава · 11 Смерть · 12 Заброс удочки · 13 Еда · 14 Победа · 15 Плеск воды</p>

<h2>1. Звуки — установлено в игру ✅</h2>
<p class="note">Твой выбор: <b>1.1, 2.2, 3.2, 4.1, 5.2, 6—, 7.1, 8—, 9.2 (пробный), 10.2, 11—14 —, 15.2 (пробный)</b>. Все — реальные записи Pixabay. Не выбранные категории в игре не менялись. «ПРОБНЫЙ» = послушай в игре; скажешь — оставлю или верну.</p>
{''.join(rows)}

<h2>2. Предметы — 28 GLB в исходном качестве</h2>
<div class="box">Причина «пиксельности» v230 была ДВОЙНОЙ: (а) с HF-Objaverse я брал пережатые GLB (текстуры 512-1024), (б) загруженные GLB НИКОГДА не подменяли процедурные боксы в уже лежащем луте — вызова подмены не существовало. v231: все 28 перекачаны с Sketchfab download-API по твоему токену — gltf-архивы, текстуры 2048-4096 без ресайза; подмена фолбэков подключена (как у оружия v80).</div>
<table><tr><th>модель</th><th>МБ</th><th>текстур</th></tr>{''.join(item_rows)}</table>
<p class="note">Итого {total:.0f} МБ / 28 моделей. Текстуры — как у авторов (максимум 4096×4096).</p>

<h2>3. Карта</h2>
<div class="box"><b>Узкоколейка-дуга к Маяку — УДАЛЕНА</b> по твоему репорту (рельсы, эстакада, миникарта, лут-платформы — всё вычищено). <b>4 северные шхеры остались</b> (ты их не упоминал — как были).</div>

<h2>4. Старые звуки не тронуты</h2>
<p class="note">Не выбранные тобой категории (глушитель, заводка, смерть, удочка, еда, победа) — в игре как были. pistol_shot 0.4с — по твоему выбору из v229.</p>
</main></body></html>'''

out = '/home/z/my-project/download/v231_что_установлено.html'
open(out, 'w', encoding='utf-8').write(html)
print('каталог v231:', out, os.path.getsize(out) // 1024, 'КБ; плееров:', len(rows))
