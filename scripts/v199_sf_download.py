#!/usr/bin/env python3
# v199: скачивание第二批 HQ-ассетов с Sketchfab
# 1) birch_proto — массовая берёза (1.7К трис, CC-BY) — заменяет мыльную birch_lod2
# 2) oak_gameready — дуб с объёмной кроной 12.7К
# 3) birch_pack — 3 берёзы (13К) — вариативность
# 4) mushroom — гриб Game Ready 2K PBR (672 трис) — лесной декор
# 5) crow — ворона (6К) — живые птицы над лесом
import urllib.request, json, os, zipfile, io, time

TOK = open('/tmp/sf_token').read().strip()
RAW = '/home/z/my-project/sf_raw'
os.makedirs(RAW, exist_ok=True)

MODELS = [
    ('birch_proto',   'f0203eb84beb4d638d148e2116f5dbf7'),
    ('oak_gameready', '2f4ae6b907fd4741abda5d1b71c83b10'),
    ('birch_pack',    'de6263e5400b4a52a795decf84f06575'),
    ('mushroom',      '0364f9ddc0834ddaa95e0ad9e0b25899'),
    ('crow',          '2e24c954890d4616adc990ba2fdf6c62'),
]

def api(url):
    req = urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'})
    return json.load(urllib.request.urlopen(req, timeout=30))

for name, uid in MODELS:
    out = f'{RAW}/{name}.glb'
    if os.path.exists(out) and os.path.getsize(out) > 10000:
        print(f'[skip] {name}'); continue
    try:
        d = api(f'https://api.sketchfab.com/v3/models/{uid}/download')
        url = d.get('gltf', {}).get('url')
        if not url: print(f'[ERR] {name}: нет gltf'); continue
        print(f'[dl] {name}...')
        data = urllib.request.urlopen(url, timeout=300).read()
        print(f'  zip {len(data)//1024}КБ')
        zf = zipfile.ZipFile(io.BytesIO(data))
        glbs = [n for n in zf.namelist() if n.lower().endswith('.glb')]
        if glbs:
            with open(out, 'wb') as f: f.write(zf.read(glbs[0]))
            print(f'  → {out} {os.path.getsize(out)//1024}КБ')
        else:
            zf.extractall(f'{RAW}/{name}_x')
            print(f'  распакован glTF-набор: {len(zf.namelist())} файлов')
        time.sleep(2)
    except Exception as e:
        print(f'[ERR] {name}: {e}')
print('готово')
