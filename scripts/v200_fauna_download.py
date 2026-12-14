#!/usr/bin/env python3
# v200: скачивание HQ-животных (CC-BY, как деревья проекта)
# 1) elk — Realistic Animated Elk ♥473, 7.9К трис, 53 АНИМАЦИИ (!)
# 2) boar — Low Poly Wild Boar ♥14, 2.3К трис
# 3) hare — Animated Holland Lop ♥26, 812 трис (Blockbench, анимир.)
import urllib.request, json, os, zipfile, io, time

TOK = open('/tmp/sf_token').read().strip()
RAW = '/home/z/my-project/sf_raw'
os.makedirs(RAW, exist_ok=True)

MODELS = [
    ('elk',  '787834f9caa2474d9f1814b807c072d7'),
    ('boar', 'c629c82f34754fd09230b2c9563296ac'),
    ('hare', '7ee252b816f54bd1bfd0ab11f5ab60c0'),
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
