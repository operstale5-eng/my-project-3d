#!/usr/bin/env python3
"""gh_release_v277.py — релиз v277 «ВЕРНИ МЕНЮ v271» на GitHub.
python3 -I scripts/gh_release_v277.py"""
import json, os, urllib.request

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v277.zip'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()

def call(method, url, data=None, hdrs=None):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if hdrs: h.update(hdrs)
    return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method=method), timeout=900).read()

BODY = '''# v277 «ВЕРНИ МЕНЮ v271»

Репорт: «вот этого нет посмотри на скриншоте как можно изменить то что ты создал это было в v271 если что верни так как на скриншоте» (скрины: меню v271 и пауза v276).

## Что пропало из меню между v271 и v276
Сравнение распакованных бандлов (ASAR → app.js) двух релизов с GitHub: 52 пропавшие UI-строки. Состав пропаж и что из них состояло из живого кода:

- **Кнопки КООП (P2P) и ОНЛАЙН** в нижнем ряду меню (было 4 кнопки: УПРАВЛЕНИЕ / НАСТРОЙКИ / КООП / ОНЛАЙН — осталось 2). Компонент `CoopTab.tsx` (P2P-лобби PeerJS: хост/гости/чат/код лобби, до 8 игроков) оставался в исходниках, но вызов из `MainMenu` выпал; панель **«ОНЛАЙН · НОВОСТИ И КАРТА»** (новости + локации острова из `/api/online`, офлайн-фолбэк) исчезла целиком — восстановлена по декомпилированному коду из бандла v271.
- **Экран загрузки** (v196): «ИГРАТЬ СЕЙЧАС (без ожидания)», живой прогресс (арсенал 20 стволов + высадка леса 9 моделей — считается из движка, не таймер), советы, автовход при готовности. `LoadingScreen.tsx` был цел, но потерялся импорт в `GameShell` — кнопки меню запускали матч сразу, без прогрева.
- **Панель «ПРЯМОЙ ЭФИР»** (v250): FPS/мс CPU+GPU/вызовы рисования/треугольники, при «ПОЛНЫЙ» — память/геометрия/текстуры/программы, раскладка кадра «Кадр по частям», вердикт железа и **ИИ-диагностика** узкого места каждый кадр («тормозит ВИДЕОКАРТА», «тормозит ПРОЦЕССОР», «N вызовов рисования», «память N МБ»...). Поле `perfOverlay` в настройках жило, рендер панели в HUD и ползунки включения (в паузе и в НАСТРОЙКАХ меню — как на скрине №2) выпали.
- **Шапка меню**: была захардкожена «v16.0 «ЗАПРАВКА»» (протухла после ~200 релизов) — теперь динамическая `GAME_VERSION` из constants.ts, сейчас «v277 «ВЕРНИ МЕНЮ v271»». Экран загрузки тоже показывает её вместо «v196».

## Пруфы
- **Бандл**: 24/24 восстановленных строк найдено в app.js зипа (кнопки, обе панели, экран загрузки, ИИ-диагностика, советы, шапка).
- **Headless SMOKE-OK** (Playwright + собранный бандл на локальном сервере): кнопки КООП/ОНЛАЙН найдены → вкладка ОНЛАЙН открылась (фолбэк «Нет связи с сервером новостей — игра полностью работает офлайн», ожидаемо в headless без API) → вкладка КООП открылась («КООП · P2P МУЛЬТИПЛЕЕР», «ОТКРЫТЬ ЛОББИ»/«ВОЙТИ ПО КОДУ») → «НАЧАТЬ МАТЧ» показал экран загрузки с «ИГРАТЬ СЕЙЧАС» и живыми советами. Ошибок JS: 0.
- **VLM-проверка полного скрина меню**: все 4 кнопки нижнего ряда (КООП зелёная, ОНЛАЙН оранжевая), НАЧАТЬ МАТЧ/СВОБОДНЫЙ МИР/ЗИМНИЙ МИР, панели НОВОБРАНЕЦ/СТАТИСТИКА/АРСЕНАЛ/МОДУЛИ ОРУЖИЯ, шапка «OFFLINE BATTLE ROYALE · v277 «ВЕРНИ МЕНЮ v271»» — всё на месте.
- tsc src: 0 ошибок.

## Замечание
Кнопка «ЗИМНИЙ МИР» (v276) никуда не делась — она добавлена в общий список кнопок запуска, конфликтов с возвращёнными элементами нет.
'''


def main():
    # release (если тег уже есть — удалить черновик-дубль)
    try:
        resp = call('POST', f'{API}/releases', data=json.dumps({
            'tag_name': 'v277',
            'target_commitish': 'main',
            'name': 'v277 «ВЕРНИ МЕНЮ v271»',
            'body': BODY,
            'prerelease': False,
        }).encode(), hdrs={'Content-Type': 'application/json'})
        rel = json.loads(resp)
    except urllib.error.HTTPError as e:
        # релиз с таким тегом уже есть — берём его
        rel = json.loads(call('GET', f'{API}/releases/tags/v277'))
        print('релиз уже существует, использую его')
    rid = rel['id']
    print('release id=', rid, rel.get('html_url'))
    # asset (удалить существующий с тем же именем)
    for a in json.loads(call('GET', f'{API}/releases/{rid}/assets')):
        if a['name'] == os.path.basename(ZIP):
            call('DELETE', f"{API}/releases/assets/{a['id']}")
            print('старый ассет удалён')
    up = call('POST', f"{UP}/{rid}/assets?name={os.path.basename(ZIP)}",
              data=open(ZIP, 'rb').read(), hdrs={'Content-Type': 'application/zip'})
    print('asset:', json.loads(up).get('browser_download_url'))


if __name__ == '__main__':
    main()
