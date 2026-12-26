#!/usr/bin/env python3
"""v274_finalize.py — релиз v274 «СНАРЯЖЕНИЕ»:
README в зип → GitHub release → (коммит делает вызывающий bash)."""
import json, os, shutil, urllib.request, zipfile

ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v274.zip'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()
API = 'https://api.github.com/repos/operstale5-eng/my-project-3d'
UP = 'https://uploads.github.com/repos/operstale5-eng/my-project-3d/releases'

README = '''════════════════════════════════════════════════════
  СТАЛЬНОЙ РЕВЕРС — ОСТРОВ ГРОЗЫ  (v274, десктоп)
════════════════════════════════════════════════════

КАК ЗАПУСТИТЬ (Windows 10/11):
1. Распакуй папку ЦЕЛИКОМ в любое место (например, на Рабочий стол).
2. Запусти StalnoyRevers-win_x64.exe — откроется окно игры.
3. Всё: интернет не нужен, браузер не нужен, ничего ставить не нужно.

ЧТО НОВОГО В v274 — «СНАРЯЖЕНИЕ» (по репорту игрока)
 СКАЧАНЫ И ПОДКЛЮЧЕНЫ 7 МОДЕЛЕЙ (выбор игрока):
 - ПАРАШЮТ: Parachute Simple (CC-BY) — купол при десанте теперь
   СКАЧАННАЯ модель (размах 6.4 м, нормировка, стропы и стример
   на фазе «сосиска» — как прежде). До загрузки — прежний купол.
 - ШЛЕМЫ (3 уровня брони): ур.1 MICH 2001 · ур.2 K6-3 «Сфера» ·
   ур.3 CVC (лётный, Vietnam era) — надеваются НА ГОЛОВУ персонажа
   (крепление к кости Head рига), видно в 3-м лице [X] и в прыжке.
 - БРОНЕЖИЛЕТЫ (3 уровня): ур.1 Military Vest · ур.2 6Б5 «Улей» ·
   ур.3 Combat Vest — на груди (кость Spine1).
 - Замена по ходу: запрошенный «Military Helmet» (Standard) нельзя
   скачать по API (лицензия запрещает редистрибуцию) — заменён на
   CC-BY MICH 2001, внешний вид тот же класс.
 - Подбор шлема/жилета мгновенно меняет модель на теле (v274 хук).
 ТЕКСТУРЫ ФОТО-ЗДАНИЙ ВОЗВРАЩЕНЫ:
 - v191 (33 текстуры PolyHaven CC0, 29.4 МБ) потерялись при рецикле
   песочницы — восстановлены из релиза v272 байт-в-байт (87 файлов).
 - Билд научен не падать без каталога; зип снова полный (408 МБ).
 АНИМАЦИИ ПЕРСОНАЖА (уточнение игрока: «я говорил про анимацию
 персонажа, а не объектов»):
 - список ссылок для скачивания: download/v274_анимации_персонажа_
   ссылок.md — готовых CC-BY «плавание/открывание дверей/надевание»
   на Sketchfab почти нет (Standard закрывает API); честный путь —
   Mixamo (риг совпадает 1:1). Жду выбора игрока.

ЧТО НОВОГО В v273: провода ЛЭП 1/14; родной несущий винт Ми-8;
двери домов (вырез в локальных осях); мебель в зданиях; висящие
объекты → meshHeight; старые сняты (цистерны/вышки/дрезина);
АЗС на месте; радио меньше; отбойники из воды.

УПРАВЛЕНИЕ (кратко): WASD — движение, Shift — бег, C — присесть,
Z — лечь, F — взаимодействие, R — перезарядка, G — заправка/граната,
H — дым, J — молотов, K — светошум, B — мина, L — фонарик, N — ПНВ,
X — камера (3-е лицо — видно экипировку!), M — карта, Tab — инвентарь.

Приятной охоты. Остров ждёт.
'''

NOTES = '''# v274 «СНАРЯЖЕНИЕ»

Репорт игрока: скачать 7 моделей (парашют, шлема, бронежилеты) + «я говорил про анимацию персонажа, а не объектов».

## Скачивание (Sketchfab API)
- Токен: файл был битый (31 байт, обрезан) — починен по значению из сообщения; рабочая схема: `Authorization: Token <32 символа>`, GET `/v3/models/<uid>/download` (раньше пробовали POST — 405).
- 7/7 скачаны и слиты в GLB (архив gltf → один бинарный чанк, текстуры data-URI).
- `Military Helmet` (uid c52020773606417c…) — **Standard, isDownloadable:False** → 403 честный (лицензия запрещает). Замена: CC-BY **MICH 2001** (1071v) — тот же класс, лёгкий.
- Сжатие (gltf-transform, Draco+WebP): CVC 75М→0.5М, Combat Vest 123М→0.5М, 6Б5 32М→2.4М, парашют 430К→44К. Итог: все 7 < 3М.

## Интеграция
- **Парашют** (game.ts): GLB-купол подменяет процедурный при загрузке (фолбэк остаётся); нормировка к размаху 6.4 м, репивот низ-на-0, DoubleSide, тени. Стропы/стример/фазы snivel-inflate-flying — без изменений.
- **Экипировка** (game.ts): 6 GLB крепятся к костям рига (mixamorigHead / mixamorigSpine1), нормировка к 0.26 м (шлем) / 0.46 м (жилет), репивот низ-на-0. Уровни: шлем 1 MICH · 2 K6-3 · 3 CVC; жилет 1 Military · 2 6Б5 · 3 Combat. `updatePlayerGear()` вызывается при подборе (хук в pickup) и после загрузки моделей.
- **Билд**: каталог `equipment` добавлен в копируемые (скрипт сборки).

## Анимации персонажа (уточнение юзера)
Список для выбора: download/v274_анимации_персонажа_ссылки.md. Вывод: на Sketchfab готовых CC-BY анимаций «плавание/двери/надевание» под mixamorig-риг почти нет (Standard закрывает API-скачивание). Честный путь — Mixamo.com (бесплатно, риг совпадает 1:1, FBX): Swimming, Door Open, Picking Up. Жду выбора игрока — подключу без конвертации.

## Текстуры v191
- Потеряны при рецикле (в git не были — лимит размера). Восстановлены из resources.neu релиза v272: формат neutralino (12-байт заголовок + JSON-дерево files{size,offset} + данные; вложенный resources 444М).
- Итог: 87 файлов, 29 358 680 байт — байт-в-байт; v187/v190 в v272 отсутствовали (маппинг textures.ts ведёт v187→v190→v191, реальных файлов только v191).

## Технически
- tsc src: 0. Зип 408 069 373 байт (v273 был 371М — вернулись текстуры + оборудование).
- Headless-пруфы: браузерный evaluate на пределе памяти (страница 480М бандла) — переходил на console-пробу (как v179); финальная проверка рендера — скриншот.
'''


def main():
    tmp = ZIP + '.tmp'
    with open(ZIP, 'rb') as src, open(tmp, 'wb') as dst:
        shutil.copyfileobj(src, dst)
    zin = zipfile.ZipFile(tmp, 'r')
    rn = next((n for n in zin.namelist() if 'README' in n), None)
    zout = zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED)
    for item in zin.infolist():
        data = zin.read(item.filename)
        if item.filename == rn:
            info = zipfile.ZipInfo(item.filename)
            info.flag_bits |= 0x800
            zout.writestr(info, README.encode('utf-8'))
        else:
            zout.writestr(item, data)
    zout.close(); zin.close(); os.remove(tmp)
    print('README в зипе обновлён:', rn)

    def call(method, url, data=None, hdrs=None):
        h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
        if hdrs: h.update(hdrs)
        return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method=method), timeout=900).read()

    rel = json.loads(call('POST', f'{API}/releases', data=json.dumps({
        'tag_name': 'v274', 'target_commitish': 'main',
        'name': 'v274 «СНАРЯЖЕНИЕ»', 'body': NOTES, 'prerelease': False,
    }).encode(), hdrs={'Content-Type': 'application/json'}))
    print('release id=', rel['id'], rel.get('html_url'))
    up = call('POST', f"{UP}/{rel['id']}/assets?name={os.path.basename(ZIP)}",
              data=open(ZIP, 'rb').read(), hdrs={'Content-Type': 'application/zip'})
    print('asset:', json.loads(up).get('browser_download_url'))


if __name__ == '__main__':
    main()
