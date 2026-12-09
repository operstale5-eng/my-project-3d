#!/usr/bin/env python3
# v201: скачивание — лиса (30 аним), канатка, ветряк
import urllib.request, json, os, zipfile, io, time

TOK = open('/tmp/sf_token').read().strip()
RAW = '/home/z/my-project/sf_raw'
os.makedirs(RAW, exist_ok=True)

MODELS = [
    ('fox',   '39f97fe58f0b47980b6e02814001dd7'),  # Fox ♥325, 30 анимаций, 3.4К трис
    ('cablecar', '1621ec805f3b460faf50cd61f7bcb98f'),  # Cable Car ♥64, 33.5К трис
    ('windturbine', 'e0678e6615a74ed29c1376a591262159'),  # Animated Wind Turbine ♥196, 3.2К, аним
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
            print(f'  → {out} {os.path.getsize(out)//1024}КБ (GLB)')
        else:
            d2 = f'{RAW}/{name}_x'
            if os.path.exists(d2):
                import shutil; shutil.rmtree(d2)
            zf.extractall(d2)
            print(f'  распакован glTF: {len(zf.namelist())} файлов')
        time.sleep(2)
    except Exception as e:
        print(f'[ERR] {name}: {e}')
print('готово')
