#!/usr/bin/env python3
"""gh_release_v279.py — релиз v279 «ВОЙДИ В ДОМ» на GitHub.
python3 -I scripts/gh_release_v279.py"""
import json, urllib.request

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v279.zip'
XLSX = '/home/z/my-project/download/v279_все_модели_ссылки.xlsx'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()

def call(method, url, data=None, hdrs=None):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if hdrs: h.update(hdrs)
    return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method=method), timeout=900).read()

BODY = '''# v279 «ВОЙДИ В ДОМ»

Репорт: «сделай так чтобы в новые дома здания можно было зайти как в наших остальных а то я не смог зайти... столбы нашей новой электролинии белые исправь... текстуры новых объектов таких как бронежилеты и шлемы не загрузились в исходном качестве на земле сделай то что сделал в прошлый раз... уменьши радио оно все еще большое... дай ссылки все то что ты скачал буквально все... оптимизация что нам нужно сделать».

## 1. Вход во все здания (главное)
Причина: у городских домов проход перекрывало дверное ПОЛОТНО с коллайдером (войти можно было только по [F]); у SF-дач/сруба/магазина — постоянный проём. Теперь **все жилые двери спавнятся РАСПАХНУТЫМИ**: заходишь свободно, как в дачу. Полотно осталось: [F] закрывает/открывает, боты открывают сами. Сараи/амбары/склады — walk-in как были. Каркасы-коллайдеры стен уже были (сегменты вокруг проёма) — обод не потребовался.

## 2. Столбы ЛЭП — не белые
Материалы pylon_sf перекрашены в тёмно-серый оцинкованный металл 0x4a4f52 (tint по текстурам, все ~29 опор трёх линий).

## 3. Бронежилеты и шлемы на земле — в исходном качестве
Ключи vest/helmet указывали на несуществующие файлы (404 → однотонный фолбэк). Подключены 6 текстурированных моделей v274 из equipment/ (теми же файлами, что надеваются на персонажа): жилет ур.1 армейский / ур.2 6Б5 / ур.3 Combat; шлемы MICH-2001 / К6-3 / CVC — по уровню предмета, с refresh-механизмом v235 (подмена в уже лежащем луте).

## 4. Радио — 2.0 м → 0.25 м
Модель РБМ — настольный радиоблок 44×33×25 см, теперь реального размера (было 3.2 → 2.9 → 2.0 → 0.25).

## 5. Ссылки на все модели (для удаления)
В ассетах релиза — **v279_все_модели_ссылки.xlsx**: лист «Все модели» (272 записи: путь, автор, лицензия, кликабельная ссылка Sketchfab/PolyHaven, размер) и лист «Что можно удалить» (39 кандидатов: fresh/ 342 МБ, draco_backup 49 МБ, тяжёлые single-файлы).

## 6. План оптимизации
1) KTX2/Basis-сжатие текстур (−40-60% зипа, −30% памяти GPU) — главный резерв;
2) удалить fresh/ и draco_backup из репо; 3) meshopt для мелочи; 4) ЛОД-силуэты
SF-зданий >300 м; 5) InstancedMesh для повторов (патроны, мебель v278);
6) cascade shadows; 7) wav → ogg для эмбиентов.

## Пруфы
- tsc src: 0 ошибок; зип zipfile → OK (4 файла); URL → 200.
- В бандле: vest_6b5/helmet_k6_3, пути models/equipment, версия v279.
'''


def main():
    try:
        resp = call('POST', f'{API}/releases', data=json.dumps({
            'tag_name': 'v279',
            'target_commitish': 'main',
            'name': 'v279 «ВОЙДИ В ДОМ»',
            'body': BODY,
            'prerelease': False,
        }).encode(), hdrs={'Content-Type': 'application/json'})
        rel = json.loads(resp)
        print('release создан:', rel['html_url'])
    except urllib.error.HTTPError as e:
        if e.code == 422:
            rels = json.loads(call('GET', f'{API}/releases'))
            rel = next(r for r in rels if r['tag_name'] == 'v279')
            call('PATCH', f"{API}/releases/{rel['id']}", data=json.dumps({'body': BODY}).encode(),
                 hdrs={'Content-Type': 'application/json'})
            print('release уже был (текст обновлён):', rel['html_url'])
        else:
            raise
    rid = rel['id']
    for a in rel.get('assets', []):
        call('DELETE', f"{API}/releases/assets/{a['id']}")
        print('старый asset удалён:', a['name'])
    data = open(ZIP, 'rb').read()
    print('загружаю зип', len(data) // 1048576, 'МБ ...')
    up = call('POST', f"{UP}/{rid}/assets?name=StalnoyRevers-win_x64_v279.zip",
              data=data, hdrs={'Content-Type': 'application/zip'})
    print('zip:', json.loads(up)['browser_download_url'])
    xd = open(XLSX, 'rb').read()
    up2 = call('POST', f"{UP}/{rid}/assets?name=v279_vse_modeli_ssylki.xlsx",
               data=xd, hdrs={'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
    print('xlsx:', json.loads(up2)['browser_download_url'])


if __name__ == '__main__':
    main()
