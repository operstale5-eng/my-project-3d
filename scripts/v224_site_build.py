#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v224_site_build.py — СБОРКА СТАНДА ДЛЯ САЙТА-КАТАЛОГА (skill site-deploy).
«Сессия пропала не зря»: каталоги живут как публичный сайт — переживают
любые откатки песочницы; звуки и превью грузятся по HTTP (не base64),
страница лёгкая и открывается с телефона.
Структура dist/:
  index.html        — витрина: два каталога + статус релиза v224
  zvuki.html        — каталог звуков: <audio src="sounds/*.ogg"> (разделы А/Б/В)
  postroyki.html    — 20 построек Sketchfab (копия download-каталога)
  sounds/           — 36 текущих .ogg
  sounds/history/   — кандидаты из git-истории: door v221, metal_hit v221,
                      engine_start v223, 14 удалённых в v223
"""
import os, shutil, subprocess, sys

ROOT = '/home/z/my-project'
STAGE = f'{ROOT}/.zcode-site/stage'
DIST = f'{STAGE}/dist'
SND = f'{DIST}/sounds'
HIST = f'{SND}/history'

# ---------- чистый stage ----------
shutil.rmtree(STAGE, ignore_errors=True)
os.makedirs(HIST, exist_ok=True)

# ---------- 1) текущие звуки ----------
n_cur = 0
for f in sorted(os.listdir(f'{ROOT}/public/sounds')):
    if f.endswith('.ogg'):
        shutil.copy2(f'{ROOT}/public/sounds/{f}', f'{SND}/{f}')
        n_cur += 1

def from_git(commit, name, out_name):
    r = subprocess.run(['git', 'show', f'{commit}:public/sounds/{name}'],
                       capture_output=True, cwd=ROOT)
    if r.returncode == 0 and len(r.stdout) > 500:
        with open(f'{HIST}/{out_name}', 'wb') as fh: fh.write(r.stdout)
        return True
    return False

# ---------- 2) кандидаты из истории ----------
n_hist = 0
pairs = [
    ('fa134c5', 'door.ogg', 'door_v221.ogg'),          # дверь v221 (4.5с) vs v219 в игре
    ('fa134c5', 'metal_hit.ogg', 'metal_hit_v221.ogg'),# металл старый vs новый в игре
    ('61ba6c7', 'engine_start.ogg', 'engine_start_v223.ogg'),  # завод: вернуть?
]
for c, n, o in pairs:
    if from_git(c, n, o): n_hist += 1
    else: print(f'[--] история: {n} не извлёкся из {c}')

DELETED = ['smg_shot', 'sniper_shot', 'shotgun_shot', 'lmg_shot', 'suppressed',
           'footstep_grass', 'hum', 'water_lap', 'thunder', 'crash', 'reload',
           'eat', 'win', 'rocket_launch']
for k in DELETED:
    if from_git('fa134c5', f'{k}.ogg', f'{k}.ogg'): n_hist += 1
    else: print(f'[--] история: {k} нет в fa134c5')

# ---------- 3) zvuki.html (src-based, лёгкий) ----------
CSS = '''
  body{font-family:system-ui,sans-serif;background:#10141a;color:#d8dee9;margin:0;padding:16px}
  h1{font-size:20px;color:#9ad3ff;margin:8px 0 4px}
  h2{font-size:16px;color:#7fc47f;margin:22px 0 8px;border-bottom:1px solid #2a3140;padding-bottom:4px}
  .cnt{color:#56637d;font-size:13px}
  .note{color:#8899b4;font-size:13px;margin-bottom:12px;max-width:900px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
  .card{background:#171c26;border:1px solid #2a3140;border-radius:8px;padding:10px 12px}
  .card.dim{opacity:.75;border-style:dashed}
  .t{font-weight:700;font-size:14px}.k{color:#64748f;font-weight:400;font-size:11px;margin-left:6px}
  .w{color:#8899b4;font-size:12px;margin:3px 0 6px}
  .d{color:#56637d;font-size:11px;margin-top:4px}
  .no{color:#c98a5a;font-size:12px;font-style:italic}
  audio{width:100%;height:34px;margin:4px 0}
  .pair{background:#171c26;border:1px solid #2a3140;border-radius:8px;padding:12px;margin-bottom:12px}
  .pt{font-weight:800;color:#ffd84d;font-size:15px}
  .pn{color:#8899b4;font-size:12.5px;margin:4px 0 8px}
  .opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}
  .opt{background:#10141a;border-radius:6px;padding:8px}
  .ol{color:#9ad3ff;font-size:12px;font-weight:700;margin-bottom:3px}
  .top{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:6px}
  .top a{color:#9ad3ff;text-decoration:none;font-size:13px;border:1px solid #2a3140;border-radius:6px;padding:4px 10px}
  .top a:hover{border-color:#9ad3ff}
  @media(max-width:640px){.grid,.opts{grid-template-columns:1fr}body{padding:10px}}
'''

def card(name, key, where, src):
    au = f'<audio controls preload="none" src="{src}"></audio>' if src else '<div class="no">нет файла — синтез-фоллбэк</div>'
    return f'''<div class="card"><div class="t">{name} <span class="k">{key}</span></div><div class="w">{where}</div>{au}</div>'''

CURRENT = [
    ('rifle_shot', 'Выстрел винтовки', 'АК-М, М-16А2, М-416, АУГ, С-17, Л-1А1'),
    ('pistol_shot', 'Выстрел пистолета', 'П-92, «ВОРОН», МК-23, Г-17, П-250, «КОЛЬТ» — СТАРЫЕ СЕКУНДЫ 1.8с ВОЗВРАЩЕНЫ — v226'),
    ('bodyhit', 'Попадание в тело', 'пуля по игроку/боту — сжат 1.02→0.5с'),
    ('hitmarker', 'Хитмаркер', 'крестик попадания'),
    ('click', 'Клик интерфейса', 'меню, кнопки'),
    ('footstep_gravel', 'Шаг по гравию', 'гравий/щебень + чужие шаги'),
    ('footstep_metal', 'Шаг по металлу', 'мосты, лестницы, вагонетки'),
    ('footstep_wood', 'Шаг по дереву', 'полы домов, мостки'),
    ('footstep_dirt', 'Шаг по земле', 'грунтовки, поля'),
    ('footstep_concrete', 'Шаг по бетону', 'тротуары, площадки'),
    ('footstep_water', 'Шаг по воде', 'мелководье, лужи'),
    ('birds', 'Птицы', 'лес днём — сжат 20.3→8с, НОЧЬЮ МОЛЧАТ'),
    ('insects', 'Сверчки', 'вода днём / ВСЕ зоны ночью — сжат 36.6→12с'),
    ('wind', 'Ветер', 'высота, парашют'),
    ('waterfall', 'Водопад', 'река'),
    ('leaves', 'Шелест листвы', 'лес (день и ночь)'),
    ('rain', 'Дождь', 'ливень по погоде'),
    ('car_explosion', 'Взрыв машины', 'сжат 4.1→1.2с'),
    ('plane', 'Гул самолёта', 'десант'),
    ('pickup', 'Подбор', 'поднять лут'),
    ('death', 'Смерть', 'падение игрока'),
    ('hard_landing', 'Жёсткая посадка', 'с высоты'),
    ('parachute', 'Парашют', 'спуск'),
    ('fishing_cast', 'Заброс удочки', 'рыбалка'),
    ('elevator_run', 'Подъёмник', 'нория'),
    ('shell_whistle', 'Свист снаряда', 'арт-удар'),
    ('explosion', 'Взрыв', 'граната/арт'),
    ('flashbang', 'Слеповая', 'ВОЗВРАЩЕНО 4с — v225'),
    ('siren', 'Сирена', 'зона'),
    ('zone_warning', 'Предупреждение зоны', 'сужение'),
    ('molo_break', 'Коктейль Молотова', 'разбит'),
    ('fire_crackle', 'Треск огня', 'горение'),
    ('door', 'Дверь', 'открыть/закрыть — ВОЗВРАЩЁН v219 (0.5с)'),
    ('metal_hit', 'Удар по металлу', 'СТАРЫЙ v221 ВОЗВРАЩЁН (0.72с) — v225'),
    ('smoke_hiss', 'Дымовая шашка', 'шипение'),
    ('thunder', 'Гром', 'гроза — ВОЗВРАЩЁН v218 (8с, как v219-v220) — v225'),
]
A = ''.join(card(n, k, w, f'sounds/{k}.ogg') for k, n, w in CURRENT)

B = f'''<div class="pair"><div class="pt">ДВЕРЬ</div><div class="pn">Юзер: «добавил бы звук двери как в v219» — вернули. Сравни с v221 (4.5с, звучал как шаг).</div>
<div class="opts">
<div class="opt"><div class="ol">СЕЙЧАС — v219 (0.5с)</div><audio controls preload="none" src="sounds/door.ogg"></audio></div>
<div class="opt"><div class="ol">Альтернатива — v221 (4.5с)</div><audio controls preload="none" src="sounds/history/door_v221.ogg"></audio></div>
</div></div>
<div class="pair"><div class="pt">ВЫСТРЕЛ ПИСТОЛЕТА — СТАРЫЕ СЕКУНДЫ</div><div class="pn">Юзер: «верни старые секунды» (1.8→0.4с было сжато) — СДЕЛАНО: в игре снова 1.8 с, оригинал v221 (blastroyale ShotgunShot1).</div>
<div class="opts">
<div class="opt"><div class="ol">СЕЙЧАС — 1.8с (как было)</div><audio controls preload="none" src="sounds/pistol_shot.ogg"></audio></div>
</div></div>
<div class="pair"><div class="pt">МЕТАЛЛ ПРИ СТРЕЛЬБЕ</div><div class="pn">Юзер: «верни звук Старый v221 (история)» — СДЕЛАНО: старый (0.72с) теперь в игре.</div>
<div class="opts">
<div class="opt"><div class="ol">СЕЙЧАС — v221 старый (0.72с)</div><audio controls preload="none" src="sounds/metal_hit.ogg"></audio></div>
</div></div>
<div class="pair"><div class="pt">ГРОМ</div><div class="pn">Юзер: «верни гром вроде v219-v220» — СДЕЛАНО: в игре запись v218 (8с).</div>
<div class="opts">
<div class="opt"><div class="ol">СЕЙЧАС — v218 (8с)</div><audio controls preload="none" src="sounds/thunder.ogg"></audio></div>
</div></div>
<div class="pair"><div class="pt">ЗАВОД ТРАНСПОРТА</div><div class="pn">Юзер: «не хочу этот звук когда завожу транспорт» — удалён (синтез-фоллбэк). Если передумаешь:</div>
<div class="opts">
<div class="opt"><div class="ol">Удалён — в игре синтез</div><div class="no">нет файла</div></div>
<div class="opt"><div class="ol">Вернуть? — v223 запись (2.5с)</div><audio controls preload="none" src="sounds/history/engine_start_v223.ogg"></audio></div>
</div></div>'''

C = ''.join(card(k, k, f'удалён в v223 · вернуть: скажи «верни {k}»', f'sounds/history/{k}.ogg') for k in DELETED)

zvuki = f'''<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>v224 — каталог звуков</title><style>{CSS}</style></head><body>
<div class="top"><a href="index.html">← витрина</a><a href="postroyki.html">постройки →</a></div>
<h1>Каталог звуков v224</h1>
<div class="note">А — как звучит сейчас (после v224: дверь v219, новый металл, сжатые длинные,
синхронизация с днём/ночью). Б — кандидаты на замену: сравни пары. В — 14 удалённых тобой в v223.</div>
<h2>А. Сейчас в игре <span class="cnt">{n_cur} файлов</span></h2>
<div class="grid">{A}</div>
<h2>Б. Кандидаты на замену</h2>
{B}
<h2>В. Удалённые в v223 — вернуть?</h2>
<div class="grid">{C}</div>
</body></html>'''
with open(f'{DIST}/zvuki.html', 'w', encoding='utf-8') as fh: fh.write(zvuki)

# ---------- 4) postroyki.html (копия каталога построек) ----------
shutil.copy2(f'{ROOT}/download/v224_постройки_для_замены.html', f'{DIST}/postroyki.html')

# ---------- 5) index.html — витрина ----------
idx = f'''<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>СТАЛЬНОЙ РЕВЕРС — каталоги v224</title><style>
{CSS}
.hero{{max-width:900px;margin:30px auto 10px;padding:0 8px}}
.hero h1{{font-size:clamp(22px,6vw,34px)}}
.cards{{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;max-width:900px;margin:18px auto;padding:0 8px}}
.big{{display:block;background:#171c26;border:1px solid #2a3140;border-radius:12px;padding:18px;text-decoration:none;color:#d8dee9}}
.big:hover{{border-color:#9ad3ff}}
.big .bt{{font-size:18px;font-weight:800;color:#9ad3ff;margin-bottom:6px}}
.big .bd{{color:#8899b4;font-size:13.5px;line-height:1.5}}
.rel{{max-width:900px;margin:26px auto;padding:10px 8px;color:#7fc47f;font-size:13.5px;border:1px dashed #2a3140;border-radius:10px}}
</style></head><body>
<div class="hero"><h1>СТАЛЬНОЙ РЕВЕРС · v224</h1>
<div class="note">Выбор звуков и построек для замены. Открой каталог, послушай/посмотри
и скажи в чате, что оставить. Сайт живёт отдельно от игры и переживает сбои сессии.</div></div>
<div class="cards">
<a class="big" href="zvuki.html"><div class="bt">🔊 Звуки — {n_cur} текущих</div>
<div class="bd">Раздел А «сейчас в игре», Б «кандидаты на замену» (дверь v219 vs v221,
металл новый vs старый, завод синтез vs запись), В «14 удалённых в v223» с плеерами из истории.</div></a>
<a class="big" href="postroyki.html"><div class="bt">🏠 Постройки — 20 моделей</div>
<div class="bd">Sketchfab CC-BY, фотореал/фотоскан: деревенские 5, панельные 5,
промышленные 5, служебные 5. Превью прямо на карточках; подходит — скажи, какое заменить.</div></a>
</div>
<div class="rel">✔ Релизы: v224 · <a href="https://github.com/operstale5-eng/my-project-3d/releases/tag/v225">v225</a> (⚠️ зип содержал 14 удалённых звуков — собран до чистки) · <a href="https://github.com/operstale5-eng/my-project-3d/releases/tag/v227">v227 «ФАСАД-2»</a> · <a href="https://github.com/operstale5-eng/my-project-3d/releases/tag/v228">v228 «ПОЛЫ БЕЗ ЩЕЛЕЙ»</a> · <a href="https://github.com/operstale5-eng/my-project-3d/releases/tag/v229">v229 «КАТАЛОГ ВЫБОРА»</a> · <a href="https://github.com/operstale5-eng/my-project-3d/releases/tag/v230">v230 «28 ПРЕДМЕТОВ + ЗАПОЛЯРЬЕ»</a> (28 предметов в игре: 14 GLB + 14 копий; +4 шхеры; узкоколейка 1543 м с эстакадой; каталог прослушивания — 28 плееров Pixabay вшито).</div>
</body></html>'''
with open(f'{DIST}/index.html', 'w', encoding='utf-8') as fh: fh.write(idx)

# ---------- 6) start.sh + static-server.mjs ----------
shutil.copy2(f'{ROOT}/skills/site-deploy/templates/static-server.mjs', f'{STAGE}/static-server.mjs')
sh = open(f'{ROOT}/skills/site-deploy/templates/static.sh', encoding='utf-8').read()
sh = sh.replace('SITE_DIR=dist', 'SITE_DIR=dist').replace('SPA_FALLBACK=1', 'SPA_FALLBACK=0')
with open(f'{STAGE}/start.sh', 'w', encoding='utf-8') as fh: fh.write(sh)
os.chmod(f'{STAGE}/start.sh', 0o755)

total = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(STAGE) for f in fs)
files = sum(len(fs) for _, _, fs in os.walk(STAGE))
print(f'STAGE: {STAGE}')
print(f'звуки: {n_cur} текущих + {n_hist} исторических')
print(f'итого: {files} файлов, {total/1024/1024:.1f} МБ')
