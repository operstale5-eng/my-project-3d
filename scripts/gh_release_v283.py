#!/usr/bin/env python3
"""gh_release_v281.py — публикация релиза v281 «ЧИСТКА И ФОТО-МАТЕРИАЛЫ»
(9 моделей удалены, 7 файлов природы восстановлены, HDRI неба, 25 из 36
diff-текстур PolyHaven в игре). Зип + HTML-каталог."""
import json
import os
import sys
import urllib.request

REPO = 'operstale5-eng/my-project-3d'
TAG = 'v283'
ROOT = '/home/z/my-project'
ZIP = f'{ROOT}/download/StalnoyRevers-win_x64_v283.zip'
HTML = f'{ROOT}/download/v283_все_ссылки.html'

BODY = """v283 «БЕЗ РУК И РАЗНОТРАВЬЕ»

ОРУЖИЕ (репорт: «руки не видел [не хочу] + только стрельба/перезарядка»):
- руки автора СКРЫТЫ (меши invisible, скелет жив — анимация оружия работает)
- клипы walk/run/jump/inspect/draw выброшены — только fire/reload
- матчинг починен: явный Shot/Fire в приоритете, Repose-позы отсеяны

НОВЫЕ 6 СТВОЛОВ (upload/, все живые 21/21):
АКС-74 «СТАЛКЕР» / АК-74М / САЙГА-12 (облик «ВИХРЯ») / СВ-99 «СНАЙПЕР» / ТТ-43 «ТАКТИК» / АРБАЛЕТ (облик «ЕГЕРЯ»)
Пережаты 103→8 МБ, в военном луте.

ЖИВАЯ КАРТА: 2 новых вида травы от юзера (дёрн-кочки + сухая степная) — микс 3 видов по всей карте.

ВОДА: глубокий цвет, амплитуды выше, SSS-свечение гребней, пена-барашки, френель сильнее.

КОЛОДЕЦ: новые GLB (деревянный/каменный) вместо процедурных — все деревни/фермы.

МЕБЕЛЬ НА УЛИЦАХ: лавки СССР у многоэтажек, скан-лавки во дворах, стулья на крыльцах, диваны у свалки/гаражей.

tsc 0. Каталог 243 модели."""

def gh(url, data=None, method='GET', raw=None, ctype='application/json'):
    tok = open(f'{ROOT}/.ghtokenc').read().strip()
    headers = {'Authorization': 'Bearer ' + tok, 'User-Agent': 'rel283'}
    if ctype: headers['Content-Type'] = ctype
    req = urllib.request.Request(url, data=(raw if raw is not None else json.dumps(data).encode() if data else None), headers=headers, method=method)
    return json.loads(urllib.request.urlopen(req, timeout=120).read())

def main():
    api = f'https://api.github.com/repos/{REPO}/releases'
    try:
        rel = gh(f'{api}/tags/{TAG}')
        print('release уже был (текст обновлён):', rel['html_url'])
        rel_id = rel['id']
        gh(f'{api}/{rel_id}', {'tag_name': TAG, 'name': TAG + ' «ЧИСТКА И ФОТО-МАТЕРИАЛЫ»', 'body': BODY}, 'PATCH')
    except urllib.error.HTTPError:
        rel = gh(api, {'tag_name': TAG, 'name': TAG + ' «ЧИСТКА И ФОТО-МАТЕРИАЛЫ»', 'body': BODY}, 'POST')
        print('release создан:', rel['html_url'])
        rel_id = rel['id']

    for path, name, label in [(ZIP, 'StalnoyRevers-win_x64_v281.zip', 'зип'),
                              (HTML, 'v281_vse_ssylki.html', 'html')]:
        if not os.path.exists(path):
            print(f'нет файла: {path}'); sys.exit(1)
        # удалить старый asset с тем же именем
        for a in gh(f'{api}/{rel_id}/assets'):
            if a['name'] == name:
                tok = open(f'{ROOT}/.ghtokenc').read().strip()
                req = urllib.request.Request(a['url'], headers={'Authorization': 'Bearer ' + tok, 'User-Agent': 'rel283'}, method='DELETE')
                urllib.request.urlopen(req, timeout=60)
                print('старый asset удалён:', name)
        up = gh(f'https://uploads.github.com/repos/{REPO}/releases/{rel_id}/assets?name={name}', raw=open(path, 'rb').read(), method='POST', ctype='application/octet-stream')
        print(f'{label}: {up["browser_download_url"]}')

if __name__ == '__main__':
    main()
