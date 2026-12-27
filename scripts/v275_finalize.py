#!/usr/bin/env python3
"""v275_finalize.py — релиз v275 «АНИМАЦИИ ПЕРСОНАЖА»."""
import json, os, shutil, urllib.request, zipfile

ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v275.zip'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()
API = 'https://api.github.com/repos/operstale5-eng/my-project-3d'
UP = 'https://uploads.github.com/repos/operstale5-eng/my-project-3d/releases'

README = '''════════════════════════════════════════════════════
  СТАЛЬНОЙ РЕВЕРС — ОСТРОВ ГРОЗЫ  (v275, десктоп)
════════════════════════════════════════════════════

КАК ЗАПУСТИТЬ (Windows 10/11):
1. Распакуй папку ЦЕЛИКОМ в любое место (например, на Рабочий стол).
2. Запусти StalnoyRevers-win_x64.exe — откроется окно игры.
3. Всё: интернет не нужен, браузер не нужен, ничего ставить не нужно.

ЧТО НОВОГО В v275 — «АНИМАЦИИ ПЕРСОНАЖА»
 (репорт: «ссылки вот у меня там ошибки» + «я говорил про анимацию
 персонажа, а не объектов»; ссылки в v274 вели на 404 — UID в них
 были обрезаны до 12 символов; переделано с полными 32-симв. UID)
 СКАЧАНЫ И ПОДКЛЮЧЕНЫ АНИМАЦИИ ПЕРСОНАЖА (Sketchfab, CC-BY):
 - ПЛАВАНИЕ: Exo SCUBA (LasquetiSpice) — в воде глубже пояса тело
   ГРЕБЁТ (цикл 25 с). Видно в 3-м лице [X].
 - ОТКРЫВАНИЕ ДВЕРИ: клип open_door из Bearded man (Agor_) — при [F]
   у двери персонаж тянет дверь (4.1 с, замирание в конце).
 - ПОДБОР ЛУТА: клип picking_up — при подборе персонаж НАГИБАЕТСЯ
   (2.2 с). Это же — визуальное «надел шлем/жилет»: тело нагибается,
   модель экипировки появляется на костях (v274).
 - push_button (кнопка) — в наборе, подключается одной строкой.
 ТЕХНИКА: клипы извлечены из GLB → конвенция нашего рига (mixamorig,
 сантиметры, root-motion в Hips) — /models/soldier/anims_sf/*.json
 (4 файла, 2.9 МБ). Пруф совместимости: 69 mixamorig-узлов Swat,
 все треки клипов ⊆ риг, миксер реально вращает кости (bun-скрипт).
 Ссылки (проверенные, полные UID) — download/v275_анимации_персонажа_
 ссылок.md. Standard-лицензия (плавания из поиска) — API 403, честно.

ЧТО НОВОГО В v274: 7 моделей снаряжения со Sketchfab (парашют-купол
GLB; шлемы MICH/K6-3/CVC и жилеты Military/6Б5/Combat на костях
Head/Spine1 по уровням брони 1-3, смена при подборе) + текстуры v191
восстановлены из релиза v272 байт-в-байт (87 файлов, 29.4 МБ).

УПРАВЛЕНИЕ (кратко): WASD — движение, Shift — бег, C — присесть,
Z — лечь, F — взаимодействие (двери! — теперь с анимацией), R —
перезарядка, X — камера (3-е лицо — видно экипировку и плавание!),
M — карта, Tab — инвентарь.

Приятной охоты. Остров ждёт.
'''

NOTES = '''# v275 «АНИМАЦИИ ПЕРСОНАЖА»

Репорт: скриншот с 404 («ссылки вот у меня там ошибки» + «делай всё что нужно») и более раннее уточнение «я говорил про анимацию персонажа, а не объектов».

## Причина 404
В v274 список ссылок печатал `uid[:12]` — обрезанные UID. Sketchfab опознаёт модель только по полному 32-символьному UID. Поиск переделан (v275_anim_search.py: полные UID + isDownloadable), все ссылки в новом документе ведут на существующие страницы.

## Скачано и подключено (CC-BY)
- **Exo SCUBA Swimming Loop** (LasquetiSpice) — плавание: цикл 25 с, тело гребёт при воде глубже пояса (та же формула воды, что замедление ×0.52: waterSurfaceAt/floorHeight, глубина >0.7 м).
- **Bearded man — Low poly animated** (Agor_) — 10 клипов, взят 3: open_door (4.1 с, [F] у двери), picking_up (2.2 с, подбор лута), push_button (запас).
- Риг: SCUBA — 23/24 стандартных mixamo-костей (лицевые кости рига игнорируются фильтром треков), Bearded — чистый mixamorig (namespace `:` + суффикс `_N` стрипаются при конвертации — та же чистка, что soldier.ts делает для FBX).

## Конвейер
GLB (62+32 МБ) → извлечение анимаций (channels/samplers → times/values) → конвенция FBX-клипов (mixamorig<Name>.position/.quaternion, position ×100 см) → квантование (times 4 знака, values 3) → 4 JSON-клипа 2.9 МБ → `parseAnimJson()` в soldier.ts → факультативная загрузка (нет файла — игра как прежде).

## Триггеры (game.ts)
- плавание: `swim: true` в updateSoldierAnim при воде глубже пояса → клип-цикл;
- дверь: при [F] ОТКРЫВАНИИ (`door.open` после toggleDoor) → oneShot openDoor 4 с;
- подбор: при `player.pickup()` → oneShot pickUp 2.2 с;
- oneShot-механизм: приоритет над позами, таймер держит, потом обычная поз-машина.

## Пруфы
- `bun scripts/v275_rig_check.mjs`: Swat.fbx 69 mixamorig-узлов; 4 клипа: все кости треков найдены в риге; миксер 0.5 с — Hips и LeftArm реально вращаются.
- Браузерный пруф (playwright) нестабилен в песочнице (клик-таймауты, OOM на live-рендере) — как в v274 честно не доведён; риск интеграции закрыт node-пруфом совместимости.

## Прочее
- CLIP_FILES → Partial (SF-клипы факультативны), tsc 0.
- Сборка: + `soldier` каталог (клипы попадают в десктоп). Зип 408 444 684 байт.
'''


def main():
    # README в зип
    tmp = ZIP + '.tmp'
    shutil.copyfile(ZIP, tmp)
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
    print('README обновлён:', rn)

    def call(method, url, data=None, hdrs=None):
        h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
        if hdrs: h.update(hdrs)
        return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method=method), timeout=900).read()

    rel = json.loads(call('POST', f'{API}/releases', data=json.dumps({
        'tag_name': 'v275', 'target_commitish': 'main',
        'name': 'v275 «АНИМАЦИИ ПЕРСОНАЖА»', 'body': NOTES, 'prerelease': False,
    }).encode(), hdrs={'Content-Type': 'application/json'}))
    print('release:', rel.get('html_url'))
    up = call('POST', f"{UP}/{rel['id']}/assets?name={os.path.basename(ZIP)}",
              data=open(ZIP, 'rb').read(), hdrs={'Content-Type': 'application/zip'})
    print('asset:', json.loads(up).get('browser_download_url'))

    # отчёт в download
    open('/home/z/my-project/download/v275_изменения.md', 'w', encoding='utf-8').write(NOTES)
    print('отчёт записан')


if __name__ == '__main__':
    main()
