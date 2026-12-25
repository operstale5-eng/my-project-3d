#!/usr/bin/env python3
"""gh_release_v281.py — публикация релиза v281 «ЧИСТКА И ФОТО-МАТЕРИАЛЫ»
(9 моделей удалены, 7 файлов природы восстановлены, HDRI неба, 25 из 36
diff-текстур PolyHaven в игре). Зип + HTML-каталог."""
import json
import os
import sys
import urllib.request

REPO = 'operstale5-eng/my-project-3d'
TAG = 'v281'
ROOT = '/home/z/my-project'
ZIP = f'{ROOT}/download/StalnoyRevers-win_x64_v281.zip'
HTML = f'{ROOT}/download/v281_все_ссылки.html'

BODY = """v281 «ЧИСТКА И ФОТО-МАТЕРИАЛЫ»

УДАЛЕНО по репорту (9 моделей, ~180 МБ исходников):
- элеватор, маяк lighthouse, подстанция, дверь-сейф (с карты сняты, код вычищен)
- кабан (фауна: вид, спавн, лут, следы)
- брутализм-башня, круглое здание, трава grass, берёза twisted-birch (исходники fresh/)

ВОССТАНОВЛЕНО после сброса песочницы (причина «я видел меньше половины»):
- 7 файлов кита природы (массовые кусты bush_lod2/3 — P0-приоритет!, скан куста, аним-трава, папоротник, сухие ветки, валежник) из релиза v279
- HDRI неба sky_day_2k (PolyHaven kloofendal) — в десктопе теперь настоящее отражение неба, не фолбэк

ФОТО-ТЕКСТУРЫ: 25 из 36 diff-карт PolyHaven в игре (было 11):
+ мешковина (мешки с песком), шпалы, линолеум (полы жилых домов), треснувший асфальт (второст. дороги), белый кирпич (таунхаусы), оцинковка (склады), рубероид (складские крыши), ржавый гофролист (руины), брезент (тенты ларьков), резина (гусеницы экскаватора), песок (парашютная мишень)
nor_gl/rough-карты не используются (движок Lambert) — можно удалить.

Каталог ассетов обновлён: 228 моделей (-9).
tsc src: 0 ошибок."""

def gh(url, data=None, method='GET', raw=None, ctype='application/json'):
    tok = open(f'{ROOT}/.ghtokenc').read().strip()
    headers = {'Authorization': 'Bearer ' + tok, 'User-Agent': 'rel281'}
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
                req = urllib.request.Request(a['url'], headers={'Authorization': 'Bearer ' + tok, 'User-Agent': 'rel281'}, method='DELETE')
                urllib.request.urlopen(req, timeout=60)
                print('старый asset удалён:', name)
        up = gh(f'https://uploads.github.com/repos/{REPO}/releases/{rel_id}/assets?name={name}', raw=open(path, 'rb').read(), method='POST', ctype='application/octet-stream')
        print(f'{label}: {up["browser_download_url"]}')

if __name__ == '__main__':
    main()
