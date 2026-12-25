#!/usr/bin/env python3
"""gh_release_v281.py — публикация релиза v281 «ЧИСТКА И ФОТО-МАТЕРИАЛЫ»
(9 моделей удалены, 7 файлов природы восстановлены, HDRI неба, 25 из 36
diff-текстур PolyHaven в игре). Зип + HTML-каталог."""
import json
import os
import sys
import urllib.request

REPO = 'operstale5-eng/my-project-3d'
TAG = 'v282'
ROOT = '/home/z/my-project'
ZIP = f'{ROOT}/download/StalnoyRevers-win_x64_v282.zip'
HTML = f'{ROOT}/download/v282_все_ссылки.html'

BODY = """v282 «ЖИВОЕ ОРУЖИЕ И ЧИСТКА»

ГЛАВНОЕ — ЖИВЫЕ АНИМАЦИИ ОРУЖИЯ (15/15 китов):
- прошлый пайплайн запекал FPS-киты в статику (анимации выбрасывались, руки автора скрывались)
- теперь скиннинг живой, клипы играют микшером, РУКИ АВТОРА в кадре
- кривые GLB (JSON-хвост) чинятся в рантайме, таймлайны нормализованы с t=0
- масштаб нормируется (АКМ 1.1 м, УЗИ 0.33 м); пруф Node: 15/15 живых, кости двигаются

«НЕ ВИДЕЛ» (19 моделей): большинство уже были в китах; реально добавлены:
- военная палатка: в лут + 5 на карте (пионерлагерь «ВЁСНА», база «ЩИТ»)
- сосёнка-сеянец (PolyHaven): кит природы, до 40 у опушек

УДАЛЕНЫ 9 моделей: снегоход-декор (Polaris 850 остался), парамотор, деревянные окна (мёртвый код), промзона сет, ферма low-poly, канатка cable-car (вагонетка на тросе — ДРУГАЯ модель, не тронута), сугроб, зимний куст, камень со снегом.

ТОЛЬКО ЗИМОЙ: пожарная вышка (опущена глубже — ноги в снегу), радиотелескоп.

Кирпичный дом на ферме: увеличен 4.2→5.4 м, дверь 2.2×2.4 — вход свободный.

Каталог: 241 модель. tsc src 0. Зип 420 МБ (живые киты тяжелее статики +52 МБ)."""

def gh(url, data=None, method='GET', raw=None, ctype='application/json'):
    tok = open(f'{ROOT}/.ghtokenc').read().strip()
    headers = {'Authorization': 'Bearer ' + tok, 'User-Agent': 'rel282'}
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
                req = urllib.request.Request(a['url'], headers={'Authorization': 'Bearer ' + tok, 'User-Agent': 'rel282'}, method='DELETE')
                urllib.request.urlopen(req, timeout=60)
                print('старый asset удалён:', name)
        up = gh(f'https://uploads.github.com/repos/{REPO}/releases/{rel_id}/assets?name={name}', raw=open(path, 'rb').read(), method='POST', ctype='application/octet-stream')
        print(f'{label}: {up["browser_download_url"]}')

if __name__ == '__main__':
    main()
