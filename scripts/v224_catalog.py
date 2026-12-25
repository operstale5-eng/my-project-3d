#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v224_catalog.py — каталог ВСЕХ звуков игры (текущее состояние после
v224) + КАНДИДАТЫ НА ЗАМЕНУ с плеерами (как просил юзер: «покажи как
прошлый раз чтобы я мог выбрать звуки... одновременно показал звук
для замены потом я посмотрю какой нравится»).
Секции: (А) в игре сейчас — 34 файла с плеерами; (Б) кандидаты:
  - дверь v219 (сейчас в игре) vs АЛЬТЕРНАТИВА (v221 4.5с, из истории)
  - metal_hit (новый 0.31с V0IDDR0ID) vs синтез (нет файла)
  - engine_start (юзер удалил) — вернуть? плеер из истории v223
  - 16 удалённых в v223 — плееры из истории v222 (fa134c5), вдруг
    какие-то захочет вернуть.
"""
import base64, os, json, subprocess

SRC = '/home/z/my-project/public/sounds'
OUT = '/home/z/my-project/download/v224_каталог_звуков.html'
TMP = '/tmp/v224cat'
os.makedirs(TMP, exist_ok=True)

def b64(p):
    if not os.path.exists(p): return None
    with open(p, 'rb') as f: return base64.b64encode(f.read()).decode()

def audio_tag(p, label=''):
    d = b64(p)
    if not d: return f'<div class="no">нет файла — синтез</div>'
    return f'<audio controls preload="none" src="data:audio/ogg;base64,{d}"></audio>'

def dur(p):
    if not os.path.exists(p): return '—'
    r = subprocess.run(['ffprobe','-v','quiet','-show_entries','format=duration','-of','csv=p=0',p],capture_output=True,text=True)
    try: return f'{float(r.stdout.strip()):.2f}с'
    except Exception: return '—'

# исторические файлы для кандидатов (из коммитов)
def from_git(commit, fname):
    r = subprocess.run(['git','show',f'{commit}:public/sounds/{fname}'], capture_output=True, cwd='/home/z/my-project')
    if r.returncode != 0 or len(r.stdout) < 500: return None
    p = f'{TMP}/{commit[:7]}_{fname}'
    with open(p,'wb') as f: f.write(r.stdout)
    return p

# ---------- (А) текущие ----------
CURRENT = [
    # (ключ, название, где звучит)
    ('rifle_shot', 'Выстрел винтовки', 'АК-М, М-16А2, М-416, АУГ, С-17, Л-1А1'),
    ('pistol_shot', 'Выстрел пистолета', 'П-92, «ВОРОН», МК-23, Г-17, П-250, «КОЛЬТ» — ВОЗВРАЩЕНЫ СТАРЫЕ СЕКУНДЫ 1.8с (оригинал v221: blastroyale ShotgunShot1) — v226'),
    ('bodyhit', 'Попадание в тело', 'пуля по игроку/боту'),
    ('hitmarker', 'Хитмаркер', 'крестик попадания'),
    ('click', 'Клик интерфейса', 'меню, кнопки'),
    ('footstep_gravel', 'Шаг по гравию', 'гравий/щебень + чужие шаги'),
    ('footstep_metal', 'Шаг по металлу', 'мосты, лестницы, вагонетки'),
    ('footstep_wood', 'Шаг по дереву', 'полы домов, мостки'),
    ('footstep_dirt', 'Шаг по земле', 'грунтовки, поля'),
    ('footstep_concrete', 'Шаг по бетону', 'тротуары, площадки'),
    ('footstep_water', 'Шаг по воде', 'мелководье, лужи'),
    ('birds', 'Птицы', 'лес днём, НОЧЬЮ МОЛЧАТ'),
    ('insects', 'Сверчики', 'вода днём / ВСЕ зоны ночью'),
    ('wind', 'Ветер', 'высота, парашют'),
    ('waterfall', 'Водопад', 'река'),
    ('leaves', 'Шелест листвы', 'лес (день и ночь)'),
    ('rain', 'Дождь', 'ливень по погоде'),
    ('car_explosion', 'Взрыв машины', 'сгоревшая машина'),
    ('plane', 'Гул самолёта', 'десант'),
    ('pickup', 'Подбор', 'поднять лут'),
    ('death', 'Смерть', 'падение игрока'),
    ('hard_landing', 'Жёсткая посадка', 'с высоты'),
    ('parachute', 'Парашют', 'спуск'),
    ('fishing_cast', 'Заброс удочки', 'рыбалка'),
    ('elevator_run', 'Подъёмник', 'нория'),
    ('shell_whistle', 'Свист снаряда', 'арт-удар'),
    ('explosion', 'Взрыв', 'граната/арт'),
    ('flashbang', 'Слеповая', 'ВОЗВРАЩЕНО 4с (было сжато 1.5с) — v225'),
    ('siren', 'Сирена', 'зона'),
    ('zone_warning', 'Предупреждение зоны', 'сужение'),
    ('molo_break', 'Коктейль Молотова', 'разбит'),
    ('fire_crackle', 'Треск огня', 'горение'),
    ('door', 'Дверь', 'открыть/закрыть — ВОЗВРАЩЁН v219 (0.5с)'),
    ('metal_hit', 'Удар по металлу', 'стрельба по бочке/корпусу — СТАРЫЙ v221 ВОЗВРАЩЁН (0.72с) — v225'),
    ('smoke_hiss', 'Дымовая шашка', 'шипение'),
    ('thunder', 'Гром', 'гроза — ВОЗВРАЩЁН v218 (8с, как в v219-v220) — v225'),
]

rows_cur = ''
for k, name, where in CURRENT:
    p = f'{SRC}/{k}.ogg'
    have = os.path.exists(p)
    rows_cur += f'''<div class="card">
  <div class="t">{name} <span class="k">{k}</span></div>
  <div class="w">{where}</div>
  {audio_tag(p) if have else '<div class="no">нет файла — синтез-фоллбэк</div>'}
  <div class="d">{'длительность ' + dur(p) if have else '—'}</div>
</div>
'''

# ---------- (Б) кандидаты ----------
# 1. дверь: v219 (в игре) vs v221 (4.5с footstep-дверь, история)
door_v219 = f'{SRC}/door.ogg'
door_v221 = from_git('fa134c5', 'door.ogg')
# 2. metal_hit: новый (в игре) vs v216-v Wikimedia (история)
mh_new = f'{SRC}/metal_hit.ogg'
mh_old = from_git('fa134c5', 'metal_hit.ogg')
# 3. engine_start: юзер удалил — плеер из v223 (61ba6c7)
es_v223 = from_git('61ba6c7', 'engine_start.ogg')
# 4. 16 удалённых в v223 — из fa134c5 (v221.2: все реальные записи)
DELETED = ['smg_shot','sniper_shot','shotgun_shot','lmg_shot','suppressed',
           'footstep_grass','hum','water_lap','crash','reload',
           'eat','win','rocket_launch']
rows_cand = ''
pairs = [
    ('ДВЕРЬ', 'Юзер: «добавил бы звук двери как в v219» — вернули. Сравни с v221 (4.5с, звучал как шаг).',
     [('СЕЙЧАС — v219 (0.5с)', door_v219), ('Альтернатива — v221 (4.5с)', door_v221)]),
    ('МЕТАЛЛ ПРИ СТРЕЛЬБЕ', 'Юзер: «верни звук Старый v221 (история)» — СДЕЛАНО. Старый (0.72с) теперь в игре; новый v224 (0.31с) — в истории.',
     [('СЕЙЧАС — v221 старый (0.72с)', mh_old), ('Был новый v224 (0.31с, история)', mh_new)]),
    ('ГРОМ', 'Юзер: «верни гром вроде v219-v220» — СДЕЛАНО: в игре запись v218 (8с, жила в v219-v220). Сжатая v221.2/v223 (5.9с) — рядом.',
     [('СЕЙЧАС — v218 (8с)', f'{SRC}/thunder.ogg'), ('Сжатая v221-v223 (5.9с, история)', from_git('fa134c5','thunder.ogg'))]),
    ('ЗАВОД ТРАНСПОРТА', 'Юзер: «не хочу этот звук когда завожу транспорт» — удалён (синтез-фоллбэк). Если передумаешь:',
     [('Удалён — в игре синтез', None), ('Вернуть? — v223 запись (2.5с)', es_v223)]),
]
for title, note, opts in pairs:
    opts_html = ''
    for label, p in opts:
        opts_html += f'<div class="opt"><div class="ol">{label}</div>{audio_tag(p) if p else "<div class=no>нет файла — синтез</div>"}<div class="d">{dur(p) if p else "—"}</div></div>'
    rows_cand += f'<div class="pair"><div class="pt">{title}</div><div class="pn">{note}</div><div class="opts">{opts_html}</div></div>\n'

# 5. 14 удалённых v223 — таблица с плеерами из истории
rows_del = ''
for k in DELETED:
    p = from_git('fa134c5', f'{k}.ogg')
    if not p:
        try:
            p = from_git('61ba6c7', f'{k}.ogg')
        except Exception:
            p = None
    rows_del += f'''<div class="card dim">
  <div class="t">{k}</div>
  {audio_tag(p) if p else '<div class="no">нет в истории</div>'}
  <div class="d">{dur(p) if p else '—'} · вернуть: скажи «верни {k}»</div>
</div>
'''

html = f'''<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>v224 — каталог звуков: текущие + кандидаты</title>
<style>
  body {{ font-family: system-ui, sans-serif; background: #10141a; color: #d8dee9; margin: 0; padding: 16px; }}
  h1 {{ font-size: 20px; color: #9ad3ff; margin: 8px 0 4px; }}
  h2 {{ font-size: 16px; color: #7fc47f; margin: 22px 0 8px; border-bottom: 1px solid #2a3140; padding-bottom: 4px; }}
  .note {{ color: #8899b4; font-size: 13px; margin-bottom: 12px; max-width: 900px; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }}
  .card {{ background: #171c26; border: 1px solid #2a3140; border-radius: 8px; padding: 10px 12px; }}
  .card.dim {{ opacity: 0.75; border-style: dashed; }}
  .t {{ font-weight: 700; font-size: 14px; }}
  .k {{ color: #64748f; font-weight: 400; font-size: 11px; margin-left: 6px; }}
  .w {{ color: #8899b4; font-size: 12px; margin: 3px 0 6px; }}
  .d {{ color: #56637d; font-size: 11px; margin-top: 4px; }}
  .no {{ color: #c98a5a; font-size: 12px; font-style: italic; }}
  audio {{ width: 100%; height: 34px; margin: 4px 0; }}
  .pair {{ background: #171c26; border: 1px solid #2a3140; border-radius: 8px; padding: 12px; margin-bottom: 12px; }}
  .pt {{ font-weight: 800; color: #ffd84d; font-size: 15px; }}
  .pn {{ color: #8899b4; font-size: 12.5px; margin: 4px 0 8px; }}
  .opts {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 10px; }}
  .opt {{ background: #10141a; border-radius: 6px; padding: 8px; }}
  .ol {{ color: #9ad3ff; font-size: 12px; font-weight: 700; margin-bottom: 3px; }}
  @media (max-width: 640px) {{ .grid, .opts {{ grid-template-columns: 1fr; }} body {{ padding: 10px; }} }}
</style>
</head>
<body>
<h1>СТАЛЬНОЙ РЕВЕРС — v224: звуки — текущие + выбор на замену</h1>
<div class="note">Раздел А — как звучит СЕЙЧАС (после v224: дверь v219, новый металл, сжатые длинные,
синхронизация с днём/ночью). Раздел Б — КАНДИДАТЫ: сравни пары плееров и скажи, какой оставить.
Раздел В — 14 звуков, удалённых тобой в v223 (плееры из истории; вернуть — просто скажи).</div>

<h2>А. Сейчас в игре ({len([k for k,_,_ in CURRENT if os.path.exists(f'{SRC}/{k}.ogg')])} файлов)</h2>
<div class="grid">{rows_cur}</div>

<h2>Б. Кандидаты на замену — сравни и выбери</h2>
{rows_cand}

<h2>В. Удалённые в v223 — вернуть?</h2>
<div class="note">Ты удалил их в прошлом отчёте. Если послушав захочешь какой-то вернуть — назови его.</div>
<div class="grid">{rows_del}</div>
</body>
</html>'''

with open(OUT, 'w', encoding='utf-8') as f:
    f.write(html)
print('OK:', OUT, os.path.getsize(OUT)//1024, 'КБ')
print('текущих файлов:', len([k for k,_,_ in CURRENT if os.path.exists(f'{SRC}/{k}.ogg')]), 'из', len(CURRENT))
