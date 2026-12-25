#!/usr/bin/env python3
"""gh_release_v271.py — релиз v271 «ВЕРНИ ДОМ» на GitHub.
python3 -I scripts/gh_release_v271.py"""
import json, os, urllib.request

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v271.zip'
NOTES = '/home/z/my-project/scripts/release_notes_v271.md'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()

def call(method, url, data=None, hdrs=None):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if hdrs: h.update(hdrs)
    return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method=method), timeout=600).read()

BODY = '''# v271 «ВЕРНИ ДОМ»

Репорт: «помнишь как то я говорил удалить объекты на скриншоте теперь надо вернуть посмотри я дал тебе отчет v266 ## 2. Скрины 2-3: "удали объекты на скриншоте" верни их».

## Что было удалено в v266 (по отчёту)
Скрины 2-3 были опознаны по HUD «МЕСТО ·»: скрин 2 = ФЕРМА «ЗАРЕЧЬЕ», скрин 3 = ВЫСОТКА «КОЛЬЦО». Удалялся один объект: кирпичный дом с сараем (rural_house, Sketchfab Vitalii.Sandula CC-BY) на ферме — на скрине он врос в камни неровным фундаментом (правый край зарывался в склон). «Красный бак» и вышка на скале тогда были признаны нормальными и НЕ удалялись — возвращать их не нужно.

## Что сделано в v271
Дом ВОЗВРАЩЁН на то же место (66, 200) — с исправлением причины, по которой его удалили:
- **Посадка по максимуму рельефа**: подошва дома ставится по МАКСИМУМУ высоты рельефа в 5 точках опорного прямоугольника (центр + 4 угла), а не по центру. На склоне правый край земли выше центра — старая схема v252 занижала дом, и край «зарывался» в камень.
- **Каменный цоколь (baseSlab)**: коробка тёмного камня от подошвы вниз до самого низкого края рельефа (шириной bbox+0.4 м, высотой до 2.2 м). Дом больше не висит над склоном с щелью — цоколь закрывает перепад, как настоящий фундамент.
- **Коллайдер**: как и прежде по реальной геометрии (VOXEL «войти в модель», дверной проём +Z 1.6×2.2 м).

## Headless-ПРУФ (голый three.js + DRACO, без игрового бандла — в стиле PROOF v179/v266)
Декод rural_house.glb (Draco): 3 меша, габарит 8.49×2.62×8.39, репивот — низ ровно на 0. Склон фермы (перепад 0.64 м под домом):
- СТАРАЯ посадка v252: врастание **0.79 м** (камень выше подошвы — ровно то, что было видно на скрине «врос в камни»);
- НОВАЯ v271: врастание **0** — подошва 18.39 по максимуму рельефа, дом выше земли на низком краю 1.27 м, цоколь высотой 1.27 м закрывает щель целиком (низ = земле 17.11, верх = подошве 18.39).
Итог: decodes=true, noBury=true, closesGap=true, wallsAbove=true — ПРУФ ПРОЙДЕН.

## Технически
- tsc src: 0 ошибок; билд 608.
- props.ts: rural_house_sf добавлен в lite=6-список headless-зондов (иначе пруф грузит все 70 моделей и падает по OOM в песочнице).
- game.ts: PutOpt.baseSlab + цоколь в putW; вызов дома (66,200,4.2,yaw 0.25) с y=Math.max(5 точек рельефа), sink 0.
'''


def main():
    # release
    resp = call('POST', f'{API}/releases', data=json.dumps({
        'tag_name': 'v271',
        'target_commitish': 'main',
        'name': 'v271 «ВЕРНИ ДОМ»',
        'body': open(NOTES, encoding='utf-8').read() if os.path.exists(NOTES) else BODY,
        'prerelease': False,
    }).encode(), hdrs={'Content-Type': 'application/json'})
    rel = json.loads(resp)
    rid = rel['id']
    print('release id=', rid, rel.get('html_url'))
    # asset (удалить существующий)
    for a in json.loads(call('GET', f'{API}/releases/{rid}/assets')):
        if a['name'] == os.path.basename(ZIP):
            call('DELETE', f"{API}/releases/assets/{a['id']}")
            print('старый ассет удалён')
    up = call('POST', f"{UP}/{rid}/assets?name={os.path.basename(ZIP)}",
              data=open(ZIP, 'rb').read(), hdrs={'Content-Type': 'application/zip'})
    print('asset:', json.loads(up).get('browser_download_url'))


if __name__ == '__main__':
    main()
