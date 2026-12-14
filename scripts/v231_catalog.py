#!/usr/bin/env python3
# v231_catalog.py — каталог «что установлено» (v231): плееры из
# public/sounds (установленные в игру), таблица 28 GLB-моделей.
import base64, json, os, struct

def b64(p): return base64.b64encode(open(p,'rb').read()).decode()

NAMES = {
  'reload': 'Перезарядка', 'lmg_shot': 'Пулемёт', 'smg_shot': 'ПП',
  'sniper_shot': 'Снайперка', 'shotgun_shot': 'Дробовик', 'suppressed': 'Глушитель',
  'rocket_launch': 'Старт ракеты', 'engine_start': 'Заводка мотора', 'crash': 'Столкновение',
  'footstep_grass': 'Шаг/трава', 'water_lap': 'Плеск воды', 'death': 'Смерть (кряж)',
  'fishing_cast': 'Заброс удочки', 'eat': 'Еда (хруст)', 'win': 'Победа',
}
CHOSEN = {'reload':1,'lmg_shot':2,'smg_shot':2,'sniper_shot':1,'shotgun_shot':2,
          'suppressed':None,'rocket_launch':1,'engine_start':None,'crash':2,
          'footstep_grass':2,'water_lap':2,'death':None,'fishing_cast':None,'eat':None,'win':None}
TRIAL = {'crash','water_lap'}
import subprocess
def dur(p):
    r = subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',p],capture_output=True,text=True)
    try: return float(r.stdout.strip())
    except Exception: return 0.0
rows = []
for key, sel in CHOSEN.items():
    p = f'/home/z/my-project/public/sounds/{key}.ogg'
    if sel and os.path.exists(p):
        d = dur(p)
        mark = ' ✅ УСТАНОВЛЕН' + (' · ПРОБНЫЙ (скажи, оставить?)' if key in TRIAL else '')
        rows.append(f'''<div class="sndrow"><div class="sndname"><b>{NAMES[key]} — вариант {sel}</b><span class="meta">{d:.1f}с · Pixabay{mark}</span></div><audio controls preload="none" src="data:audio/ogg;base64,{b64(p)}"></audio></div>''')
def tex_count(p):
    try:
        data = open(p,'rb').read()
        ln = struct.unpack('<I', data[12:16])[0]
        return len(json.loads(data[20:20+ln]).get('images',[]))
    except Exception: return -1
items_dir = '/home/z/my-project/public/models/items'
item_rows, total = [], 0
for fn in sorted(os.listdir(items_dir)):
    if not fn.endswith('.glb'): continue
    mb = os.path.getsize(f'{items_dir}/{fn}')/1048576; total += mb
    item_rows.append(f'<tr><td>{fn[:-4]}</td><td>{mb:.1f}</td><td>{tex_count(f"{items_dir}/{fn}")}</td></tr>')
css = """body{margin:0;background:#0f141a;color:#e6e2d8;font:16px/1.5 system-ui,sans-serif;padding:clamp(8px,3vw,24px)}main{max-width:960px;margin:0 auto}h1{font-size:clamp(1.4rem,5vw,2.1rem);color:#e8a030;margin:.2em 0}h2{font-size:clamp(1.1rem,4vw,1.4rem);border-bottom:2px solid #2a3540;padding-bottom:.3em;margin-top:1.5em}.note,.meta{display:block;color:#8a95a0;font-size:.85em}.sndrow{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:10px;background:#171e26;border:1px solid #2a3540;border-radius:8px;margin-bottom:8px}.sndname{flex:1 1 240px;min-width:200px}audio{flex:0 1 320px;min-width:240px;width:100%;max-width:340px;height:36px}table{width:100%;border-collapse:collapse;background:#171e26}td,th{border:1px solid #2a3540;padding:6px 10px;text-align:left;font-size:.92em}th{background:#1d2630}.box{background:#171e26;border:1px solid #2a3540;border-left:4px solid #e8a030;border-radius:8px;padding:12px;margin:10px 0}@media(max-width:640px){.sndrow{flex-direction:column;align-items:stretch}audio{max-width:100%}}"""
html = f'''<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>v231 — что установлено</title><style>{css}</style></head><body><main>
<h1>v231 — что установлено по твоим цифрам</h1>
<p class="note">Категории 1-15 — тот же порядок, что в каталоге v230: 1 Перезарядка · 2 Пулемёт · 3 ПП · 4 Снайперка · 5 Дробовик · 6 Глушитель · 7 Старт ракеты · 8 Заводка мотора · 9 Столкновение · 10 Шаг/трава · 11 Смерть · 12 Заброс удочки · 13 Еда · 14 Победа · 15 Плеск воды</p>
<h2>1. Звуки — установлено в игру ✅</h2>
<p class="note">Твой выбор: <b>1.1, 2.2, 3.2, 4.1, 5.2, 6—, 7.1, 8—, 9.2 (пробный), 10.2, 11—14 —, 15.2 (пробный)</b>. Все — реальные записи Pixabay. Не выбранные — не менялись.</p>
{''.join(rows)}
<h2>2. Предметы — 28 GLB в исходном качестве</h2>
<div class="box">Причина «пиксельности» была ДВОЙНОЙ: (а) с HF-Objaverse я брал пережатые GLB (текстуры 512-1024), (б) загруженные GLB никогда не подменяли процедурные боксы в лежащем луте. v231: все 28 перекачаны с Sketchfab по твоему токену — gltf-архивы, текстуры 2048-4096; подмена подключена.</div>
<table><tr><th>модель</th><th>МБ</th><th>текстур</th></tr>{''.join(item_rows)}</table>
<p class="note">Итого {total:.0f} МБ / 28 моделей.</p>
<h2>3. Карта</h2>
<div class="box"><b>Узкоколейка-дуга к Маяку — УДАЛЕНА</b> (рельсы, эстакада, миникарта, лут-платформы). <b>4 северные шхеры остались.</b></div>
</main></body></html>'''
open('/home/z/my-project/download/v231_что_установлено.html','w').write(html)
print('каталог v231:', len(rows), 'плееров,', len(item_rows), 'моделей')
