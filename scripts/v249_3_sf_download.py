#!/usr/bin/env python3
"""v249_3_sf_download.py — докачка моделей выбора юзера (33.1, 33.7,
69.1, 73.1 + первый вариант каждой «.0»-категории; репорт после каталога
v249). ПАРАЛЛЕЛЬНО (6 потоков —(session последний, время дорого).
glTF-архив → .glb (крупнейший glb в zip, либо склейка рассыпного glTF).
Результат: sf_raw/v249_3/<key>.glb + manifest.json.
python -I scripts/v249_3_sf_download.py"""
import glob
import io
import json
import os
import shutil
import sys
import time
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed

sys.path.insert(0, '/home/z/my-project/scripts')

TOK = open('/home/z/my-project/.sftokenc').read().strip()
RAW = '/home/z/my-project/sf_raw/v249_3'
os.makedirs(RAW, exist_ok=True)

# key, uid  (номер каталога в комментарии)
MODELS = [
    ('bus_stop_soviet', 'fe4d132434c24e1c8447a6d1190e8c6d'),   # 33.1
    ('park_bench', '01a5b64427984632bb44242da3813bb1'),         # 33.7
    ('backpack_soviet', 'bb89dfa7ec13478e85645497dfeafdcd'),    # 69.1
    ('fishing_rod', '78991bf44cf54acb8660bef317d72c7a'),        # 73.1
    ('xmas_tree_decorated', '50cef26436b949198ab80e0664de15d4'),  # 2.1
    ('icicles', '79897b4d55654eac8347913f0bacfb73'),            # 4.1
    ('snow_pile', 'c321711a643744e0a5ccd57f25c22de5'),          # 5.1
    ('rock_snow', 'e37252871af442e2aeb3571d1d11e65a'),          # 6.1
    ('amanita', '8b804eac1165473fbf80a57caf82b8cb'),            # 10.1
    ('snow_bush', '24cd15da71ca4cdcb18956c2682bda34'),          # 11.1
    ('residential_old', 'dd400ed693cf416e940c5b8e3107205e'),    # 13.1
    ('fire_lookout', '10321bc65499492091b1df4e6b5737a4'),       # 17.1
    ('carousel_xmas', 'fa6e353954f8424f9f466571d8ae949e'),      # 21.1
    ('grain_elevator', '21c710f0406a4b109fd0c64bcf6abe1f'),     # 22.1
    ('observatory', '054888d178794b49b4c97e2e2a13489b'),        # 23.1
    ('gas_station_soviet', '76f8b45993f14303a5071e456b668290'),  # 27.1
    ('garages_soviet', 'fcf453872c2d4cfbad12197d072fbfc4'),     # 29.1
    ('old_pier', '3c21842960a74452a13609a584f38762'),           # 30.1
    ('substation_soviet', '687f2d25e1e24d1386b4cbd3f7986eb6'),  # 31.1
    ('shop_soviet', '8a7a854f35f74cf6aae9000d3a9c6ea4'),        # 34.1
    ('furniture_soviet', '6888ffe47ea4447ebffc6745a2a8296f'),   # 35.1
    ('industrial_set', 'e0b0d0342be24e6c923319991a2a4d3d'),     # 36.1
    ('farm_set', '0e91a96ca6ee44569cf94972e30b5be4'),           # 37.1
    ('meteo_station', 'ad8573d0135f4966951eac528f4c4d65'),      # 38.1
    ('dnepr_sidecar', 'e432ce10cdc948bc9398cc40e0bd3880'),      # 40.1
    ('fisher_boat', '385b039e95754dca8d8c045ed0c515cf'),        # 42.1
    ('an2', '1e89839f5a3a4299a776a8a4cd4a15f9'),                # 43.1
    ('paramotor', '0046f6ba03fa4920ae0111a653455913'),          # 44.1
    ('ski_gondola_station', 'a8fabd3e955643a2a9e9f09bd46635db'),  # 45.1
    ('raven', 'ec9c0ac738fd4495af334ea2092e8d89'),              # 48.1
    ('seagull', 'f3fa166ff6bd4ffe8133f6f6eed74d64'),            # 49.1
    ('fox_standing', '3278bddb17024f3287aa374cc1e9f6f6'),       # 52.1
    ('boar_anim', '12f708036ee4452b96c0352acb1c6fbf'),          # 54.1
    ('drone', 'ca8f0f70a1014e77a6777dc248e9bf5a'),              # 57.1
    ('snowman', '7d683ce4a9c54f158cc73d65a16a9a29'),            # 58.1
    ('traffic_cones', 'e03b1d2dfdc0416bb8324d15573ea60c'),      # 62.1
    ('f1_grenade', '7f43e31f5f764738b79c5e8757ef153e'),         # 63.1
    ('landmine', 'b087652da1b6446c856494df7804503c'),           # 64.1
    ('flashlight_soviet', '6e91c7000a8840e692ea3572aa612999'),   # 68.1
    ('radio_baofeng', '6911c8e2419242f69574bbc748a73793'),      # 70.1
    ('knife_hunting', '9ea4800e3e3d4d869d5685fb2aea0815'),       # 71.1
    ('vault_door', '20d25f3bae24417a9b6cc5ba690c62f5'),          # 74.1
]


def api(url, tries=10):
    """API-запрос с отступом при 429 (Sketchfab лимитирует частоту
    запросов к /download: после 429 ждём 20+10·n секунд)"""
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'})
            return json.load(urllib.request.urlopen(req, timeout=60))
        except urllib.error.HTTPError as e:
            if e.code == 429 and i < tries - 1:
                w = 20 + 10 * i
                print(f'   [429] ждём {w} с', flush=True)
                time.sleep(w)
                continue
            raise
    return None


def pack_gltf_local(gltf_path, src_dir, out_path):
    """склеить рассыпной glTF (все uri — локальные файлы) в GLB"""
    import base64
    import struct
    js = json.load(open(gltf_path, encoding='utf-8'))
    base = os.path.dirname(gltf_path)

    def read_uri(uri):
        if uri.startswith('data:'):
            return base64.b64decode(uri.split(',', 1)[1])
        p = os.path.join(base, urllib.request.url2pathname(uri))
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
        if not uri:
            continue
        raw = read_uri(uri)
        while len(blob) % 4:
            blob.append(0)
        off = len(blob)
        blob.extend(raw)
        new_views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(raw)})
        img.pop('uri', None)
        img['bufferView'] = len(js.get('bufferViews', [])) + len(new_views) - 1
        ext = raw[:4]
        img['mimeType'] = 'image/png' if ext == b'\x89PNG' else (
            'image/jpeg' if ext[:2] == b'\xff\xd8' else 'image/webp')
    js.setdefault('bufferViews', []).extend(new_views)
    if js.get('buffers'):
        js['buffers'][0]['byteLength'] = len(blob)
    js_data = json.dumps(js, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    while len(js_data) % 4:
        js_data += b' '
    while len(blob) % 4:
        blob.append(0)
    total = 12 + 8 + len(js_data) + (8 + len(blob) if blob else 0)
    out = bytearray()
    out += b'glTF' + struct.pack('<II', 2, total)
    out += struct.pack('<I', len(js_data)) + b'JSON' + js_data
    if blob:
        out += struct.pack('<I', len(blob)) + b'BIN\x00' + blob
    open(out_path, 'wb').write(out)
    return len(blob) > 0


def dl(item):
    key, uid = item
    out = f'{RAW}/{key}.glb'
    if os.path.exists(out) and os.path.getsize(out) > 10000:
        return {'key': key, 'uid': uid, 'status': 'cached', 'mb': round(os.path.getsize(out) / 1048576, 1)}
    try:
        time.sleep(2.5)
        d = api(f'https://api.sketchfab.com/v3/models/{uid}/download')
        fmt = (d.get('gltf') or {}).get('url') or (d.get('glb') or {}).get('url')
        if not fmt:
            return {'key': key, 'uid': uid, 'status': 'no-gltf', 'detail': str(d)[:120]}
        data = urllib.request.urlopen(fmt, timeout=900).read()
        zf = zipfile.ZipFile(io.BytesIO(data))
        glbs = [n for n in zf.namelist() if n.lower().endswith('.glb')]
        if glbs:
            best = max(glbs, key=lambda n: zf.getinfo(n).file_size)
            with open(out, 'wb') as f:
                f.write(zf.read(best))
        else:
            src = f'{RAW}/{key}_x'
            if os.path.exists(src):
                shutil.rmtree(src)
            zf.extractall(src)
            g = sorted(glob.glob(f'{src}/**/*.gltf', recursive=True))
            if not g:
                return {'key': key, 'uid': uid, 'status': 'no-gltf-file'}
            if not pack_gltf_local(g[0], os.path.dirname(g[0]), out):
                return {'key': key, 'uid': uid, 'status': 'pack-fail'}
            shutil.rmtree(src, ignore_errors=True)
        mb = os.path.getsize(out) / 1048576
        print(f'[ok] {key:22} {mb:7.1f} МБ', flush=True)
        return {'key': key, 'uid': uid, 'status': 'ok', 'mb': round(mb, 1)}
    except Exception as e:  # noqa: BLE001
        print(f'[ERR] {key}: {type(e).__name__} {str(e)[:90]}', flush=True)
        return {'key': key, 'uid': uid, 'status': 'error', 'err': f'{type(e).__name__}: {str(e)[:140]}'}


results = []
t0 = time.time()
with ThreadPoolExecutor(max_workers=1) as ex:
    futs = {ex.submit(dl, m): m for m in MODELS}
    for fu in as_completed(futs):
        r = fu.result()
        results.append(r)
        if r['status'] not in ('ok', 'cached'):
            print('   ', r, flush=True)
        with open(f'{RAW}/manifest.json', 'w') as f:
            json.dump(sorted(results, key=lambda x: x['key']), f, ensure_ascii=False, indent=1)
ok = [r for r in results if r['status'] in ('ok', 'cached')]
print(f'\nитог: {len(ok)}/{len(MODELS)} скачано, {sum(r.get("mb", 0) for r in ok):.0f} МБ, '
      f'{time.time() - t0:.0f} с', flush=True)
