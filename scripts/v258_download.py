#!/usr/bin/env python3
# v258_download.py — скачать 10 выбранных юзером моделей Sketchfab
# (ссылки из репорта) → public/models/{props,buildings}/
import json, os, sys, time, urllib.request, zipfile, io

ROOT = '/home/z/my-project'
TOKEN = open(os.path.join(ROOT, '.sftokenc')).read().strip()

MODELS = [
    # (ключ, uid, файл-имя, директория)
    ('swing',     '8712f53da0e04736802f1bc84ca7df97', 'swing_set.glb',       'props'),
    ('mailbox',   '549e5784e67f42e79024f9ecc8a421f4', 'mailbox_ru.glb',      'props'),
    ('towercrane','49851dc7a51b43bda6aea06856c26a85', 'tower_crane.glb',     'buildings'),
    ('cattail',   'c50630051edd4a7daa9708f6b31c021f', 'cattail.glb',         'props'),
    ('buoy',      'cdd198814e874379b6cd2c0cc06bc22d', 'buoy.glb',            'props'),
    ('lifepre',   'a8c806b7016a417081a4a71f16f1bedb', 'life_preserver.glb',  'props'),
    ('tanktrap',  '483a5b9634b541c18180936ef434a522', 'tank_trap.glb',       'props'),
    ('barbed',    '59cc9460a24a459eac7057443e6a4e72', 'barbed_spool.glb',    'props'),
    ('radiostation','c932a023509848a0ad284abdc2b1e047','rbm_radio.glb',      'buildings'),
    ('guardrail', '693dee3dc6a1495f90ab0ba1f8237cb4', 'guardrail.glb',       'props'),
]

def call(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'Authorization': 'Token ' + TOKEN})
            return urllib.request.urlopen(req, timeout=120).read()
        except Exception as e:
            if i == tries - 1:
                if hasattr(e, 'read'):
                    print('  ТЕЛО ОШИБКИ:', e.read().decode(errors='replace')[:200])
                raise
            print(f'  ретрай {i+1}: {e}')
            time.sleep(4)

os.makedirs(f'{ROOT}/_dl_v258', exist_ok=True)
ok = 0
for key, uid, fname, d in MODELS:
    dst = f'{ROOT}/public/models/{d}/{fname}'
    if os.path.exists(dst + '.done'):
        print(f'{key}: уже есть'); ok += 1; continue
    print(f'{key}: запрашиваю download…')
    try:
        dl = json.loads(call(f'https://api.sketchfab.com/v3/models/{uid}/download'))
        glb = dl.get('gltf', {})
        url = glb.get('url')
        if not url:
            print(f'  !! нет gltf: {list(dl.keys())}'); continue
        # S3-ссылка подписана AWS-подписью в query — заголовок SF-токена
        # ломает запрос («Only one auth mechanism allowed»)
        data = urllib.request.urlopen(urllib.request.Request(url), timeout=180).read()
        # архив glTF: распаковать ЦЕЛИКОМ в _dl_v258/<ключ>/
        dstdir = f'{ROOT}/_dl_v258/{key}'
        os.makedirs(dstdir, exist_ok=True)
        if data[:4] == b'glTF':
            open(f'{dstdir}/scene.glb', 'wb').write(data)
        else:
            z = zipfile.ZipFile(io.BytesIO(data))
            z.extractall(dstdir)
        nfiles = sum(len(fs) for _, _, fs in os.walk(dstdir))
        sz = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(dstdir) for f in fs)
        print(f'  распакован: {nfiles} файлов, {sz//1024} КБ')
        ok += 1
    except Exception as e:
        print(f'  !! ошибка: {e}')
print(f'ИТОГО: {ok}/{len(MODELS)}')
