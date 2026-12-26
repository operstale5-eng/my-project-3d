#!/usr/bin/env python3
"""v287_fetch_models.py — скачивание 8 выбранных юзером моделей
Sketchfab (каталог v284, выбор из сообщения):
  1.1 SK-5 Niva (комбайн)      e76e04dced84428babcab4b712f4d169
  1.3 ЛАЗ-695 (второй вариант)  ddfd0b9846c24a058874521e9d170bcb
  1.4 Товарный вагон           ca2084ce43a64a809be5ba0a0ec6cfa8
  1.5 Советская стенка         b02b16c2038440beb160d392d631d189
  1.6 Советский телевизор      1d95c634ec8f4a30ab43363b4de346a2
  1.7 Холодильник ЗИЛ Москва   ea1ea4d5847b4550bc58ef4107df6f94
  1.11 Mil Mi-8AMTSh           cde7d5bf30eb470688f268935561996f
  1.14 Старая водоколонка      fb52609f2b5a4ecbbc38482e7361560b
Лицензии CC-BY (авторы — в титры). Скачиваем glTF zip, распаковываем
в _dl_v287/<key>/, лог в scripts/.build/v287_fetch_log.json"""
import json
import os
import time
import urllib.request
import zipfile

TOKEN = open('/home/z/my-project/.sketchfabtokenc').read().strip()
API = 'https://api.sketchfab.com/v3'
OUT = '/home/z/my-project/_dl_v287'
HDRS = {'Authorization': 'Token ' + TOKEN, 'User-Agent': 'v287-fetch/1.0'}

MODELS = [
    ('niva_combine', 'e76e04dced84428babcab4b712f4d169', 'Vebis_V_stolb_GT'),
    ('laz695', 'ddfd0b9846c24a058874521e9d170bcb', 'Alt'),
    ('freight_car', 'ca2084ce43a64a809be5ba0a0ec6cfa8', 'Вячеслав'),
    ('wall_unit', 'b02b16c2038440beb160d392d631d189', 'Rakalyse'),
    ('soviet_tv', '1d95c634ec8f4a30ab43363b4de346a2', 'Ilia_S'),
    ('fridge_zil', 'ea1ea4d5847b4550bc58ef4107df6f94', 'crazyshroomz'),
    ('mi8_amtsh', 'cde7d5bf30eb470688f268935561996f', '42manako'),
    ('water_pump', 'fb52609f2b5a4ecbbc38482e7361560b', 'cyberreno'),
]


def api(path):
    req = urllib.request.Request(f'{API}{path}', headers=HDRS)
    return json.load(urllib.request.urlopen(req, timeout=60))


def fetch_model(key, uid, author):
    d = os.path.join(OUT, key)
    if os.path.exists(os.path.join(d, 'scene.gltf')) or os.path.exists(os.path.join(d, 'scene.glb')):
        return {'key': key, 'status': 'уже скачан'}
    # проверка лицензии
    try:
        info = api(f'/models/{uid}')
        lic = (info.get('license') or {}).get('label', '?')
        name = info.get('name', '?')
        tris = info.get('faceCount', 0)
    except urllib.error.HTTPError as e:
        return {'key': key, 'status': f'инфо не получено: {e}'}
    # запрос на скачивание
    req = urllib.request.Request(f'{API}/models/{uid}/download', headers=HDRS)
    try:
        dl = json.load(urllib.request.urlopen(req, timeout=60))
    except urllib.error.HTTPError as e:
        return {'key': key, 'status': f'download отказ: {e.code}', 'license': lic}
    gltf = dl.get('gltf') or dl.get('glb')
    if not gltf:
        return {'key': key, 'status': 'нет gltf-ссылки', 'license': lic}
    url = gltf['url']
    os.makedirs(d, exist_ok=True)
    zpath = os.path.join(d, 'model.zip')
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'v287-fetch/1.0'}), timeout=300) as r, open(zpath, 'wb') as f:
        while True:
            chunk = r.read(1 << 18)
            if not chunk:
                break
            f.write(chunk)
    # распаковка
    with zipfile.ZipFile(zpath) as z:
        z.extractall(d)
    os.remove(zpath)
    files = []
    for root, _dirs, fs in os.walk(d):
        for fn in fs:
            files.append(os.path.relpath(os.path.join(root, fn), d))
    return {'key': key, 'status': 'OK', 'name': name, 'author': author,
            'license': lic, 'tris': tris, 'files': len(files), 'size_kb': sum(os.path.getsize(os.path.join(r, f)) for r, _d, fs in os.walk(d) for f in fs) // 1024}


def main():
    os.makedirs(OUT, exist_ok=True)
    results = []
    for key, uid, author in MODELS:
        try:
            r = fetch_model(key, uid, author)
        except Exception as e:
            r = {'key': key, 'status': f'ошибка: {e}'}
        print(f"{key:16} {r['status']}" + (f" ({r.get('tris', 0)} трис, лицензия {r.get('license', '?')})" if r['status'] == 'OK' else ''))
        results.append(r)
        time.sleep(2)   # вежливый rate-limit
    os.makedirs('/home/z/my-project/scripts/.build', exist_ok=True)
    with open('/home/z/my-project/scripts/.build/v287_fetch_log.json', 'w') as f:
        json.dump(results, f, ensure_ascii=False, indent=1)
    ok = sum(1 for r in results if r['status'] in ('OK', 'уже скачан'))
    print(f'ИТОГ: {ok}/{len(MODELS)}')


if __name__ == '__main__':
    main()
