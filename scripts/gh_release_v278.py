#!/usr/bin/env python3
"""gh_release_v278.py — релиз v278 «МЕБЕЛЬ ПО ВСЕМ ДОМАМ» на GitHub.
python3 -I scripts/gh_release_v278.py"""
import json, urllib.request

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v278.zip'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()

def call(method, url, data=None, hdrs=None):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if hdrs: h.update(hdrs)
    return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method=method), timeout=900).read()

BODY = '''# v278 «МЕБЕЛЬ ПО ВСЕМ ДОМАМ + ЧИСТОЕ НЕБО»

Репорт: «что за летающие объекты в небе исправь и еще мебели и все остальное я не увидел зданиях только на улицах и посмотри в 4 файл там мне меню больше нравится сделай также это в версии v268 ... и удали эти анимации которые ты сделал это никуда не годится».

## 1. Мебель во всех зданиях (главное)
В v273 мебель стояла только в 7 зданиях-моделях — вы заходили в обычные дома городов и видели пустые комнаты. Теперь **авто-рассадка по всем городским зданиям** (`generateTowns`):

- **95 зданий** получают интерьер (389 предметов): жилые дома — кровать в дальнем углу, шкаф-стенка, стол со стулом, комод; амбары — стол, стул, стеллаж; сараи — стеллаж.
- Шаблонная рассадка в локальных осях фасада (дверь фиксирована, вдоль фасада — зеркалирование): **0 пересечений предметов, 0 выходов за стены, дверные проёмы свободны** (симуляция scripts/v278_furn_sim.ts на реальных данных generateTowns).
- Габариты предметов вытащены из GLB напрямую (scripts/v278_furn_sizes.py): шкаф-стенка 2.6×2.81, кровать 0.82×1.75, стол 0.47×1.31, комод 0.32×0.87, стеллаж 1.0×1.77, стул 0.54.
- **БАГФИКС «кровать-плита»**: в v273 «кровать» распаковывалась как тонкий матрас-плоскость, растянутая нормировкой до 6.8×14 М (!) в 7 зданиях. Теперь берётся каркас с изголовьем и нормируется по длине 1.75 м — настоящая кровать.
- Фикс скрытого бага v273: коллайдеры мебели, поставленной ПОСЛЕ догрузки GLB, терялись — теперь идут в физическую сетку напрямую.
- Склады и руины — без мебели (лут-точки как было), малые бытовки (<3.4 м) пропускаются.

## 2. «Летающие объекты в небе» — сняты
VLM-разбор ваших скринов: «тёмные прямоугольные плиты на разной высоте» — статичные стаи-«плиты» v17 (слитые меши чайк без анимации крыльев). Сняты стаи v17 (3 «плиты» над Портом/мостом/проливом) и дублирующая стая ветропарка v276. Живые птицы (BirdSystem v272: 5 стай, садятся на воду, разлетаются от выстрелов) остались.

## 3. Меню как в v268 (скрин №4)
Кнопка зимнего режима: «❄ ЗИМА · ЗАМЁРЗШИЙ ОСТРОВ» — текст и подпись сверены с распакованным бандлом v268.

## 4. Анимации персонажа v275 — удалены
SF-клипы (swim/openDoor/pickUp/pushButton) сняты по репорту «это никуда не годится». Словарь пуст, загрузки .anim.json больше нет.

## Пруфы
- tsc src: 0 ошибок; симуляция рассадки: 389 предметов, 0 пересечений/0 выходов/0 у двери.
- Код v278 в бандле: лог-строки «[props] v278 мебель в зданиях городов» и «[props] v278 коллайдеры мебели».
'''


def main():
    # release
    try:
        resp = call('POST', f'{API}/releases', data=json.dumps({
            'tag_name': 'v278',
            'target_commitish': 'main',
            'name': 'v278 «МЕБЕЛЬ ПО ВСЕМ ДОМАМ»',
            'body': BODY,
            'prerelease': False,
        }).encode(), hdrs={'Content-Type': 'application/json'})
        rel = json.loads(resp)
        print('release создан:', rel['html_url'])
    except urllib.error.HTTPError as e:
        if e.code == 422:  # тег уже есть — берём существующий + обновляем текст
            rels = json.loads(call('GET', f'{API}/releases'))
            rel = next(r for r in rels if r['tag_name'] == 'v278')
            print('release уже был:', rel['html_url'])
            call('PATCH', f"{API}/releases/{rel['id']}", data=json.dumps({'body': BODY}).encode(),
                 hdrs={'Content-Type': 'application/json'})
            print('текст релиза обновлён (багфикс-ревизия)')
        else:
            raise
    rid = rel['id']
    # asset (перезалить, если уже есть)
    for a in rel.get('assets', []):
        if a['name'] == 'StalnoyRevers-win_x64_v278.zip':
            call('DELETE', f"{API}/releases/assets/{a['id']}")
            print('старый asset удалён')
    data = open(ZIP, 'rb').read()
    print('загружаю зип', len(data) // 1048576, 'МБ ...')
    up = call('POST', f"{UP}/{rid}/assets?name=StalnoyRevers-win_x64_v278.zip",
              data=data, hdrs={'Content-Type': 'application/zip'})
    print('asset:', json.loads(up)['browser_download_url'])


if __name__ == '__main__':
    main()
