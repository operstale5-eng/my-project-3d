#!/usr/bin/env python3
"""gh_release_v269.py — релиз v269. python3 -I scripts/gh_release_v269.py"""
import json, os, urllib.request

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v269.zip'
NOTES = '/home/z/my-project/scripts/release_notes_v269.md'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()

def call(method, url, data=None, hdrs=None):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if hdrs: h.update(hdrs)
    return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method=method), timeout=600).read()

BODY = '''# v269 «ЖИВОЙ КОСТЁР» + восстановление v268 после сбоя песочницы

Репорт: «оптимизируй и усовершенствуй игру, найти баги полный тест, идеи внедрить новое, заменить старое» (второй заход).

## Аварийное восстановление
Рецикл песочницы уничтожил git-историю v268 (HEAD откатился к v179.2, коммит ae24281 стал недостижим) и бандл. Все правки v268 ВОССТАНОВЛЕНЫ ПО ПАМЯТИ из сохранённого контекста сессии: ячейки природы 200 м, лимиты видимости 140/200, кусты-герои 1/240, ИКАР seatH 0.78, фоторежим [P] с preserveDrawingBuffer, вёсла.

## Багфиксы собственных багов v268 (найдены полным тестом)
- Б1: вёсла ГЛБ-лодки ставились по МИРОВОМУ bbox группы уже с поворотом yaw — при развёрнутой лодке уезжали от борта. Теперь: локальные boundingBox геометрий + обратный поворот на -yaw.
- Б2: древко вёсла было повёрнуто вдоль X (поперёк лодки) — вёсла торчали вбок. Теперь вдоль Z (нос +Z, лопасть к корме).

## Новое — «ЖИВОЙ КОСТЁР» (костёр дозорного, мыс SIGNAL)
Каменное кольцо + брёвна стояли со старта мира как мёртвая декорация. Новый модуль campfire.ts: мерцающий PointLight (двойной шум: треск 11.3 Гц + дыхание 2.7 Гц), 12 additive-спрайтов огня (стиль fireZone молотова), дымовой спрайт с всплытием/разбуханием, canvas-текстуры без файлов. Экономика: 1 свет + 13 спрайтов; на low — без света. Интеграция: game.ts (SIGNAL.x-2.5/+6.5, groundHeight), тик в update, полный dispose.

## Пруфы (live, headless swiftshader)
- Костёр: PointLight intensity 2.5, distance 18 м, 13 спрайтов у SIGNAL — ОК.
- Вёсла (юнит-пруф математики): после 3 с гребли y 0.66→0.980 (подъём +0.32), z-размах ±0.55, крен к борту — ОК.
- Матч стартует, фаза playing, ошибок страницы нет; tsc src 0.

## Технически
Зип 410 МБ. Рантайм Neutralino получен через `neu update` (бинарники выложены только на CDN npm-пакета, в релизах GH их нет).
'''
open(NOTES, 'w', encoding='utf-8').write(BODY)

rels = json.loads(call('GET', f'{API}/releases?per_page=100'))
rel = next((r for r in rels if r['tag_name'] == 'v269'), None)
if not rel:
    rel = json.loads(call('POST', f'{API}/releases', data=json.dumps({
        'tag_name': 'v269', 'target_commitish': 'main',
        'name': 'v269 «ЖИВОЙ КОСТЁР» + восстановление v268',
        'body': BODY,
    }).encode()))
    print('релиз создан', rel['id'])
else:
    print('релиз есть', rel['id'])

have = {a['name']: a for a in rel.get('assets', [])}
if 'StalnoyRevers-win_x64_v269.zip' in have:
    call('DELETE', f"{API}/releases/assets/{have['StalnoyRevers-win_x64_v269.zip']['id']}")
call('POST', f"{UP}/{rel['id']}/assets?name=StalnoyRevers-win_x64_v269.zip",
     data=open(ZIP, 'rb').read(), hdrs={'Content-Type': 'application/zip'})
print(f'[up] zip {os.path.getsize(ZIP)/1e6:.0f} МБ')
if 'v269_otchet.md' not in have:
    call('POST', f"{UP}/{rel['id']}/assets?name=v269_otchet.md",
         data=open(NOTES, 'rb').read(), hdrs={'Content-Type': 'text/markdown'})
    print('[up] отчёт')
print('ГОТОВО')
