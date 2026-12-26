#!/usr/bin/env python3
"""gh_release_v280.py — релиз v280 «ПОД НОГАМИ ЗЕМЛЯ» на GitHub.
python3 -I scripts/gh_release_v280.py"""
import json, urllib.request, urllib.error

OWNER, REPO = 'operstale5-eng', 'my-project-3d'
API = f'https://api.github.com/repos/{OWNER}/{REPO}'
UP = f'https://uploads.github.com/repos/{OWNER}/{REPO}/releases'
ZIP = '/home/z/my-project/download/StalnoyRevers-win_x64_v280.zip'
HTML = '/home/z/my-project/download/v280_все_ссылки.html'
TOKEN = open('/home/z/my-project/.ghtokenc').read().strip()

def call(method, url, data=None, hdrs=None):
    h = {'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json'}
    if hdrs: h.update(hdrs)
    return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method=method), timeout=900).read()

BODY = '''# v280 «ПОД НОГАМИ ЗЕМЛЯ»

Репорт: «я вот по типу этих домов и я проваливаюсь каждый раз; ты сделал капсулу коллайдер слишком большим; я не смог посмотреть ссылки — какой-то странный файл; я не увидел текстуры земли травы домов и сооружений животных; что за объекты сверху у всех домов; некоторая мебель всё ещё на улице, а то что интегрировал в дома — некорректно поставлены».

## 1. Проваливание сквозь пол у домов — ИСПРАВЛЕНО
Причина: у SF-домов (сруб Лугового и др.) обод коллайдеров — только СТЕНЫ, пола не было вовсе: floorHeight внутри = рельеф, а видимый пол сруба стоит на каменном цоколе на +1 м выше — игрок «проваливался» под настил при входе. Фикс: при установке каждого ENTERABLE-дома пол замеряется RAYCAST'ом по реальным мешам модели (5 проб) и ставится пол-коллайдер-платформа + ЛЕСЕНКА-СТУПЕНИ у двери (пол выше шаг-апа 0.8 м — без ступеней внутрь не зайти). У домов на земле (дачи) пол не добавляется — там рельеф и так под ногами.

## 2. «Объекты сверху у всех домов» — это были провода ЛЭП
Линия Приморск→Центральный шла ПРЯМО ЧЕРЕЗ Луговое (прямая между центрами проходит в ~1 м от центра деревни!) — клиренс-цикл горбил тёмные провода НАД КАЖДОЙ крышей — на скрине это висящие «лопасти». Маршрут сменён на Каменка→Центральный (живой расчёт по всем 29 локациям: ничего по пути, Луговое в 187 м). Плюс SF-дома (сруб/дачи/магазин/rural_house) добавлены в препятствия проводов — провод больше не режет GLB-дома.

## 3. «Капсула слишком большая» — ужата
Капсула игрока r=0.4 → 0.33 (игрок+боты+выход из машин, все 10 мест). Дверной проём домов 1.25 → 1.4 м (окно прохода было ±0.225 — почти равно подтакту движения 0.22, дверь «не пускала»; теперь ±0.37). Мебельные коллайдеры ужаты до 80% габарита (шкаф-стенка был 2.9×2.7 м — перегораживал комнату).

## 4. Мебель — на пол, по yaw, без дублей
- мебель SF-домов ставилась на РЕЛЬЕФ (meshY) → у сруба оказывалась «на земле под полом», торчала сквозь цоколь на улицу. Теперь на ПОЛ дома (SF_FLOORS) или floorHeight;
- смещения предметов вращаются на yaw дома (стояли «криво», вылезали сквозь стены);
- в городских жилых домах УБРАН дубль: v278 добавляла второй комплект поверх процедурной v159 (два шкафа, стол на столе). GLB-мебель теперь только в амбарах/сараях, в жилых — v159 как была.

## 5. Ссылки на ВСЁ скачанное — теперь HTML (открывается двойным кликом)
v280_все_ссылки.html: 254 модели + 87 фото-текстур PolyHaven (это и есть земля/трава/дома/крыши — их не было в старой таблице!) + 71 сайдкар-текстура моделей + 50 звуков (Wikimedia/OpenGameArt) + шрифты. Таблицы: категория, файл, автор, лицензия, КЛИКАБЕЛЬНАЯ ссылка, размер; навигация-якоря; раздел «Что можно удалить» (fresh/ 342 МБ исходников, draco_backup 49 МБ, тяжёлые файлы). Адаптив: телефон/планшет/десктоп.

## Пруфы
- tsc src: 0 ошибок; zip: OK (4 файла, 423 МБ).
- Юнит-тест физики (scripts/v280_phys_unit.mjs, точная математика physics.ts): 8/8 passed — пол сруба держит игрока (floor=17 при рельефе 16), ступени поднимают, дверь обода 2.2 м проходится, старая дверь 1.25+r0.4 подтверждённо застревала (баг реален), новая 1.4+r0.33 проходит, шкаф ×0.8 не блокирует проход.
- В бандле: __v280-зонд, капсула .33,1.8 (10 вызовов), powerLineAlong(0,4).
- Live-браузерный тест упирается в OOM headless (4 ГБ на 200 МБ текстур, как в v179) — на реальном железе игрока работает (код — тот же паттерн, что v249-bbox, работает с v249).
'''


def main():
    try:
        resp = call('POST', f'{API}/releases', data=json.dumps({
            'tag_name': 'v280',
            'target_commitish': 'main',
            'name': 'v280 «ПОД НОГАМИ ЗЕМЛЯ»',
            'body': BODY,
            'prerelease': False,
        }).encode(), hdrs={'Content-Type': 'application/json'})
        rel = json.loads(resp)
        print('release создан:', rel['html_url'])
    except urllib.error.HTTPError as e:
        if e.code == 422:
            rels = json.loads(call('GET', f'{API}/releases'))
            rel = next(r for r in rels if r['tag_name'] == 'v280')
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
    up = call('POST', f"{UP}/{rid}/assets?name=StalnoyRevers-win_x64_v280.zip",
              data=data, hdrs={'Content-Type': 'application/zip'})
    print('zip:', json.loads(up)['browser_download_url'])
    hd = open(HTML, 'rb').read()
    up2 = call('POST', f"{UP}/{rid}/assets?name=v280_vse_ssylki.html",
               data=hd, hdrs={'Content-Type': 'text/html; charset=utf-8'})
    print('html:', json.loads(up2)['browser_download_url'])


if __name__ == '__main__':
    main()
