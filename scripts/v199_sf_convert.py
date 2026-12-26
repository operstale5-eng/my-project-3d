#!/usr/bin/env python3
# v199: конвертация второй партии SF → игровые GLБ (Draco + embed)
# Деревьям — текстуры 2048 (качество крон!), мелочи — 1024.
import json, os, subprocess, shutil, tempfile
from PIL import Image

RAW = '/home/z/my-project/sf_raw'
OUT = '/home/z/my-project/public/models/nature'
os.makedirs(OUT, exist_ok=True)

JOBS = [
    # (ключ, исходник-набор, выход, макс-текстура)
    ('birch_proto',   'birch_proto_x',   'birch_sf.glb',      2048),
    ('oak_gameready', 'oak_gameready_x', 'oak_sf.glb',        2048),
    ('birch_pack',    'birch_pack_x',    'birch3_sf.glb',     2048),
    ('mushroom',      'mushroom_x',      'mushroom.glb',      1024),
    ('crow',          'crow_x',          'crow.glb',          1024),
]

def convert(key, src_dir, out_name, maxtex):
    src = os.path.join(RAW, src_dir)
    gltf_path = os.path.join(src, 'scene.gltf')
    if not os.path.exists(gltf_path):
        print(f'[skip] {key}: нет scene.gltf'); return
    j = json.load(open(gltf_path))
    tmp = tempfile.mkdtemp(prefix='sf2_')
    texdir = os.path.join(src, 'textures')
    for fn in os.listdir(texdir):
        im = Image.open(os.path.join(texdir, fn)).convert('RGBA' if fn.endswith('.png') else 'RGB')
        if max(im.size) > maxtex:
            k = maxtex / max(im.size)
            im = im.resize((max(1, int(im.size[0]*k)), max(1, int(im.size[1]*k))), Image.LANCZOS)
        im.save(os.path.join(tmp, fn.replace('.jpeg', '.png').replace('.jpg', '.png')))
    for img in j.get('images', []):
        base = os.path.basename(img.get('uri', ''))
        new = base.replace('.jpeg', '.png').replace('.jpg', '.png')
        if os.path.exists(os.path.join(tmp, new)): img['uri'] = new
    j2 = os.path.join(tmp, 'scene.gltf')
    json.dump(j, open(j2, 'w'))
    shutil.copy(os.path.join(src, 'scene.bin'), os.path.join(tmp, 'scene.bin'))
    out_glb = os.path.join(OUT, out_name)
    GT = '/home/z/my-project/node_modules/.bin/gltf-transform'
    r = subprocess.run([GT, 'copy', j2, out_glb], capture_output=True, text=True)
    if r.returncode != 0:
        print(f'[ERR] {key} copy: {r.stderr[:150]}'); return
    r2 = subprocess.run([GT, 'draco', out_glb, out_glb], capture_output=True, text=True)
    print(f'[ok] {out_name}: {os.path.getsize(out_glb)//1024}КБ {"draco" if r2.returncode==0 else "NO-draco"}')

for k, s, o, m in JOBS:
    convert(k, s, o, m)
print('конвертация 2-й партии завершена')
