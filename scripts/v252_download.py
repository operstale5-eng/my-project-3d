#!/usr/bin/env python3
"""v252_download.py — скачать 4 модели юзера v252 через download-API:
домик фермы (Rural Brick House), Tuas Lighthouse (маяк), Ми-8 (вертолёт),
БТР-80. glTF-архив → .glb. Результат: sf_raw/v252/<key>.glb
python -I scripts/v252_download.py"""
import io
import json
import os
import time
import urllib.request
import zipfile

TOK = open('/home/z/my-project/.sftokenc').read().strip()
RAW = '/home/z/my-project/sf_raw/v252'
os.makedirs(RAW, exist_ok=True)

# key, uid, анимированная ли (морфы/скин — Draco нельзя; у Ми-8/БТР
# анимации винтов/колёс скорее всего нет — анимацию делаем свою)
MODELS = [
    ('rural_house', '4708a315b2ff42d08c55c6f5d5ca7c21', False),  # домик на ферму (НОВЫЙ, не замена)
    ('tuas_lighthouse', '049983441f5f439d8a190e2f4ff501f4', False),  # Tuas Lighthouse (замена маяка)
    ('mi8_heli', 'aaa58674609e40feafe816909de65ff9', False),     # вертолёт Ми-8 (НОВЫЙ транспорт)
    ('btr80', '32145d6303e5487e9d92097b9845ef02', False),        # БТР-80 (НОВЫЙ транспорт)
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
            print(f'[ERR] {key}: нет gltf (нет прав?)')
            results.append({'key': key, 'status': 'no-gltf'})
            continue
        data = urllib.request.urlopen(url, timeout=420).read()
        zf = zipfile.ZipFile(io.BytesIO(data))
        glbs = [n for n in zf.namelist() if n.lower().endswith('.glb')]
        if glbs:
            best = max(glbs, key=lambda n: zf.getinfo(n).file_size)
            with open(out, 'wb') as f:
                f.write(zf.read(best))
        else:
            # рассыпной glTF: собрать в GLB через gltf-transform (есть в npm)
            src = f'{RAW}/{key}_x'
            if os.path.exists(src):
                import shutil
                shutil.rmtree(src)
            os.makedirs(src, exist_ok=True)
            zf.extractall(src)
            import glob
            import subprocess
            g = sorted(glob.glob(f'{src}/**/*.gltf', recursive=True))[0]
            r = subprocess.run(['node', '/home/z/my-project/node_modules/@gltf-transform/cli/dist/cli.min.js',
                                'copy', g, out], capture_output=True, text=True, timeout=180)
            if r.returncode != 0 or not os.path.exists(out):
                print(f'[ERR] {key}: gltf-transform {r.stderr[:80]}')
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

with open(f'{RAW}/manifest.json', 'w') as f:
    json.dump(results, f, ensure_ascii=False, indent=1)
ok = [r for r in results if r.get('status') in ('ok', 'cached')]
print(f'\nитог: {len(ok)}/{len(MODELS)} моделей в {RAW}')
