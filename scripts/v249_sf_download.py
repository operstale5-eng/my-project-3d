#!/usr/bin/env python3
"""v249_sf_download.py — скачать 30 выбранных юзером моделей Sketchfab
(список ожидания v248) через download-API. glTF-архив → .glb (как
v199); анимированные (качалка/олень/заяц/бабочка) оставляем без
Draco — meshopt в v249_compress. Результат: sf_raw/v249/<key>.glb
python -I scripts/v249_sf_download.py"""
import io
import json
import os
import time
import urllib.request
import zipfile

TOK = open('/home/z/my-project/.sftokenc').read().strip()
RAW = '/home/z/my-project/sf_raw/v249'
os.makedirs(RAW, exist_ok=True)

# key, uid, анимированная ли (Draco нельзя — morph/skin)
MODELS = [
    ('fairy_lights', '82a67d28bc554f29b70c3300dc06bc3d', False),  # 3.1 гирлянда
    ('stump_winter', '0563fd3f162a437b8a5bf72986ca35cd', False),  # 7.1 пень
    ('fallen_trunk', 'f5ad948275cd4d13ba3ce2040b72ed47', False),  # 8.1 валежник
    ('moss_stone', 'd94fd04477a24410bf4d1b10fdc87393', False),    # 9.1 мох-камень
    ('soviet_dacha', 'b8d2194e53ea400493d3d91eaaa156de', False),  # 14.2 дача
    ('lighthouse', '3a479e4262384bbb95ff4058565fa6ea', False),    # 15.2 маяк
    ('water_tower', '69811beb5b2d4c31901b3c99e1fcf219', False),   # 16.1 водобашня
    ('radio_tower', 'f17b20e7e13546efac44aff1f097ef25', False),   # 18.1 радиовышка
    ('watch_tower', '042f327a0f4c4fc9bf458903666bb257', False),   # 19.1 караулка
    ('pumpjack', '7c5fdd845bf54d3e80d954bd4b08c5b5', True),       # 24.1 качалка (аним)
    ('harbor_crane', 'd4d582ebd707426f93f1f5a9cdd0ce03', False),   # 25.2 кран
    ('excavator', '5f195244108c46e495a1e78040f02f7e', False),     # 26.2 экскаватор
    ('hangar', 'a5b17ba2e3494873abd313f720097614', False),        # 28.1 ангар
    ('fence_po2', '44a71074b609419685d29f7c19100fee', False),     # 32.2 забор секция
    ('log_cabin', '2657189dbdff49fdb20ba33d6ebd5c52', False),     # 39.1 сруб
    ('snowmobile', '96eca5d1835441f39eae83cb67f80529', False),    # 41.1 снегоход
    ('handcar', '98e4e35e21444a32a3e63008cc975ac7', False),       # 46.4 дрезина
    ('container', '772f4be391a245f699c54e6cf157c58d', False),     # 47.1 контейнер
    ('butterfly', '80f8d9a6dadc411e89ca366cb0cfb0d9', True),      # 50.1 бабочка (аним)
    ('elk_anim', '787834f9caa2474d9f1814b807c072d7', True),       # 51.1 олень (53 аним)
    ('hare_anim', '948938cd237d49a9868662213fa05543', True),      # 53.1 заяц (аним)
    ('pike', '925bde79283242cf98b93d281259aa20', False),          # 55.1 щука
    ('crab', '6cf206cdd27c4b42a0fc439ffb2e7505', False),          # 56.1 краб
    ('oil_barrel', 'b973a95ff3bb478a941ccb06a70b14bb', False),    # 60.2 бочка
    ('firstaid_molle', '42afc71afb2943078c61b183898eca9d', False),# 65.1 аптечка Molle
    ('binoculars_b8', '063c8a88876040959c7d99bdf1ece98d', False), # 67.1 бинокль Б-8
    ('cartridges', '5bbe41ff8c7942899a24a6c8b33590ba', False),    # 72.1 патроны
    ('tent_military', 'e06d68ead08a4c44bfd5f826ecca4987', False), # 75.1 палатка
    ('beach_kit', '6e0e5cc33a1542679f8383e9e260eb90', False),     # 76.1 пляж-набор
    ('beach_umbrella', '1014ad7c8a4c4aa8ba5e88fc6151aa4f', False),# 76.2 зонт
]


def api(url):
    req = urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'})
    return json.load(urllib.request.urlopen(req, timeout=45))


results = []
for key, uid, anim in MODELS:
    out = f'{RAW}/{key}.glb'
    if os.path.exists(out) and os.path.getsize(out) > 10000:
        print(f'[skip] {key}')
        results.append({'key': key, 'status': 'cached', 'mb': round(os.path.getsize(out) / 1048576, 1)})
        continue
    try:
        d = api(f'https://api.sketchfab.com/v3/models/{uid}/download')
        url = (d.get('gltf') or {}).get('url')
        if not url:
            print(f'[ERR] {key}: нет gltf (нет прав на модель?)')
            results.append({'key': key, 'status': 'no-gltf'})
            continue
        data = urllib.request.urlopen(url, timeout=420).read()
        zf = zipfile.ZipFile(io.BytesIO(data))
        glbs = [n for n in zf.namelist() if n.lower().endswith('.glb')]
        if glbs:
            # крупнейший glb в архиве
            best = max(glbs, key=lambda n: zf.getinfo(n).file_size)
            with open(out, 'wb') as f:
                f.write(zf.read(best))
        else:
            # рассыпной glTF: распаковать и склеить через pack_gltf
            src = f'{RAW}/{key}_x'
            if os.path.exists(src):
                import shutil
                shutil.rmtree(src)
            zf.extractall(src)
            import sys
            sys.path.insert(0, '/home/z/my-project/scripts')
            from v248_gltf_to_glb import pack_gltf  # noqa: E402
            entry = {'url': None, 'include': {}}
            # найти .gltf
            import glob
            g = sorted(glob.glob(f'{src}/**/*.gltf', recursive=True))[0]
            ok = pack_gltf_local(g, src, out)
            if not ok:
                print(f'[ERR] {key}: склейка glTF')
                results.append({'key': key, 'status': 'pack-fail'})
                continue
        mb = os.path.getsize(out) / 1048576
        print(f'[ok] {key:16} {mb:7.1f} МБ')
        results.append({'key': key, 'uid': uid, 'anim': anim, 'status': 'ok', 'mb': round(mb, 1)})
        time.sleep(1.5)
    except Exception as e:  # noqa: BLE001
        print(f'[ERR] {key}: {type(e).__name__} {str(e)[:90]}')
        results.append({'key': key, 'uid': uid, 'status': 'error', 'err': str(e)[:140]})
        time.sleep(2)

with open('/home/z/my-project/sf_raw/v249/manifest.json', 'w') as f:
    json.dump(results, f, ensure_ascii=False, indent=1)
ok = [r for r in results if r.get('status') in ('ok', 'cached')]
print(f'\nитог: {len(ok)}/{len(MODELS)} скачано, {sum(r.get("mb",0) for r in ok):.0f} МБ всего')


def pack_gltf_local(gltf_path, src_dir, out_path):
    """склеить рассыпной glTF (все uri — локальные файлы) в GLB"""
    import base64
    import struct
    js = json.load(open(gltf_path, encoding='utf-8'))
    base = os.path.dirname(gltf_path)

    def read_uri(uri):
        if uri.startswith('data:'):
            return base64.b64decode(uri.split(',', 1)[1])
        p = os.path.join(base, uri)
        return open(p, 'rb').read()

    bins = []
    for b in js.get('buffers', []):
        if 'uri' in b:
            bins.append(read_uri(b['uri']))
            b.pop('uri', None)
        else:
            bins.append(b'')
    blob = bytearray(bins[0] if bins else b'')
    new_views = []
    for img in js.get('images', []):
        uri = img.get('uri', '')
        raw = read_uri(uri) if uri else None
        if raw is None:
            continue
        ext = '.png' if raw[:8] == b'\x89PNG\r\n\x1a\n' else '.jpg'
        js.setdefault('bufferViews', []).append({'buffer': 0, 'byteOffset': 0, 'byteLength': len(raw)})
        img.pop('uri', None)
        img['bufferView'] = len(js['bufferViews']) - 1
        img['mimeType'] = 'image/png' if ext == '.png' else 'image/jpeg'
        new_views.append((len(js['bufferViews']) - 1, raw))
    for view_idx, raw in new_views:
        while len(blob) % 4:
            blob += b'\x00'
        js['bufferViews'][view_idx]['byteOffset'] = len(blob)
        js['bufferViews'][view_idx]['byteLength'] = len(raw)
        blob += raw
    if not js.get('buffers'):
        js['buffers'] = [{}]
    js['buffers'][0]['byteLength'] = len(blob)
    js_bytes = json.dumps(js, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    while len(js_bytes) % 4:
        js_bytes += b' '
    total = 12 + 8 + len(js_bytes) + 8 + len(blob)
    with open(out_path + '.part', 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, total))
        f.write(struct.pack('<I4s', len(js_bytes), b'JSON') + js_bytes)
        f.write(struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob))
    os.rename(out_path + '.part', out_path)
    import shutil
    shutil.rmtree(src, ignore_errors=True)
    return True
