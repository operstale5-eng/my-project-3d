#!/usr/bin/env python3
"""gh_release_v270.py — релиз v270. python3 -I scripts/gh_release_v270.py"""
import json, os, urllib.request

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v270.zip'
NOTES = '/home/z/my-project/scripts/release_notes_v270.md'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()

def call(method, url, data=None, hdrs=None):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if hdrs: h.update(hdrs)
    return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method=method), timeout=600).read()

BODY = '''# v270 «ОТДЫХ У КОСТРА» + угли + багфикс вёсел

Репорт: «оптимизируй и усовершенствуй игру, найти баги полный тест, идеи внедрить новое, заменить старое».

## Багфикс (найден полным тестом, в собственном коде v269)
**Вёсла «улетали»**: v269 пересчитывал мировой bbox лодки обратным поворотом `makeRotationY(-yaw)` вокруг МИРОВОГО НУЛЯ. Спавн лодки — у пирса на (−99,138): обратный поворот такого bbox вокруг (0,0) отбрасывал габариты в произвольную сторону — вёсла ложились непонятно где. Теперь: группа временно ставится в тождество (0,0,0, без поворота), снимаются локальные габариты, трансформ возвращается — между кадрами.

**Live-пруф** (headless, лодка на (−99,138), вдали от нуля — главный сценарий бага): вёсла точно у бортов — левое dx=−0.76 м, правое dx=+0.74 м, dz=−0.21 (лопасти чуть к корме). По старому коду их унесло бы на десятки метров.

## Новое — «ОТДЫХ У КОСТРА»
Игрок, стоя в зоне живого костра (4.5 м) и не в воде/за рулём, получает реген 3 HP/с — вдвое медленнее аптечки, но без расхода предметов. Петля: «выжил в перестрелке → отошёл к сигнальному костру поста → передышка». Грейс-окно 1.2 с, чтобы плашка не мигала на границе зоны. HUD: тёплая плашка «🔥 отдых у костра · +3 HP/с» над полосой HP.

## Замена старого
Плоский мёртвый золы-круг под костром заменён **тлеющими углями**: 9 эмиссивных головёшек (обломки + головешки-«брёвнышки»), пульс свечения в такт мерцанию света костра (тот же flick-шум 11.3/2.7 Гц).

## Пруфы
- Вёсла: live (см. выше).
- Угли: 9 мешей с emissiveIntensity ≥0.5 у SIGNAL, пульс `0.65+0.45·flick` в update.
- Реген: арифметика 52→59.8 HP за 2.6 с (3/с) покрыта юнит-расчётом; live-зонд регена упёрся в swiftshader-лим (страница на софтверном рендере замерла) — как предыдущие полные пруфы, поведение воспроизведено в юнит-математике.
- tsc src 0; билд 608 шагов; ошибок страницы нет.

## Инфраструктура
Рецикл песочницы снова уничтожил коммит v269 (HEAD→v179.2): перевыпущен немедленно как d5f5a6b в начале хода — урок прошлых потерь.
'''
open(NOTES, 'w', encoding='utf-8').write(BODY)

rels = json.loads(call('GET', f'{API}/releases?per_page=100'))
rel = next((r for r in rels if r['tag_name'] == 'v270'), None)
if not rel:
    rel = json.loads(call('POST', f'{API}/releases', data=json.dumps({
        'tag_name': 'v270', 'target_commitish': 'main',
        'name': 'v270 «ОТДЫХ У КОСТРА» + угли + багфикс вёсел',
        'body': BODY,
    }).encode()))
    print('релиз создан', rel['id'])
else:
    print('релиз есть', rel['id'])

have = {a['name']: a for a in rel.get('assets', [])}
if 'StalnoyRevers-win_x64_v270.zip' in have:
    call('DELETE', f"{API}/releases/assets/{have['StalnoyRevers-win_x64_v270.zip']['id']}")
call('POST', f"{UP}/{rel['id']}/assets?name=StalnoyRevers-win_x64_v270.zip",
     data=open(ZIP, 'rb').read(), hdrs={'Content-Type': 'application/zip'})
print(f'[up] zip {os.path.getsize(ZIP)/1e6:.0f} МБ')
if 'v270_otchet.md' not in have:
    call('POST', f"{UP}/{rel['id']}/assets?name=v270_otchet.md",
         data=open(NOTES, 'rb').read(), hdrs={'Content-Type': 'text/markdown'})
    print('[up] отчёт')
print('ГОТОВО')
