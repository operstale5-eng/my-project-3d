#!/usr/bin/env python3
"""v249_6_compress.py — сжатие 6 PolyHaven-моделей → public/models.
fir_tree_01: 7М трис/465МБ → simplify 3% (~210К) + текстуры 512 + draco
  (ель массовая, дальше ужмёт InstancedMesh-атлас), остальные как есть
  с webp 1024 + draco.
python -I scripts/v249_6_compress.py"""
import json
import os
import struct
import subprocess

G = '/home/z/my-project/node_modules/.bin/gltf-transform'
SRC = '/home/z/my-project/sf_raw/v249_6'
M = '/home/z/my-project/public/models'
TMP = '/tmp/v249_6c'
os.makedirs(TMP, exist_ok=True)

# key: (каталог, simplify-коэффициент или 'no', max-текстура)
SPEC = {
    'fir_tree_01': ('nature', '0.03', 1024),
    'fire_hydrant': ('props', '0.35', 1024),
    'concrete_road_barrier': ('props', '0.35', 1024),
    'security_camera_01': ('props', 'no', 1024),
    'old_military_crate': ('items', 'no', 1024),
    'long_life_food': ('items', 'no', 1024),
}


def run(*args):
    r = subprocess.run(args, capture_output=True, text=True)
    if r.returncode != 0:
        print('  FAIL:', (r.stderr or r.stdout)[-250:])
    return r.returncode == 0


for key, (cat, simp, tex) in SPEC.items():
    out = f'{M}/{cat}/{key}.glb'
    if os.path.exists(out + '.done'):
        print(f'[готово] {key}')
        continue
    src = f'{SRC}/{key}.glb'
    tmp = f'{TMP}/{key}.glb'
    # копируем через жёсткую ссылку нет нельзя (draco пишет в tmp) — копия
    subprocess.run(['cp', src, tmp], check=True)
    os.makedirs(f'{M}/{cat}', exist_ok=True)
    log = []
    if simp != 'no':
        ok = run(G, 'simplify', tmp, tmp, '--ratio', simp, '--error', '0.001')
        log.append(f'simplify {simp}' if ok else 'SIMPLIFY FAIL')
        if not ok:
            os.remove(tmp)
            subprocess.run(['cp', src, tmp], check=True)
    ok = run(G, 'resize', tmp, tmp, '--width', str(tex), '--height', str(tex))
    log.append(f'resize {tex}' if ok else 'RESIZE FAIL')
    ok = run(G, 'optimize', tmp, out, '--texture-compress', 'webp', '--compress', 'draco')
    if not ok:
        ok = run(G, 'optimize', tmp, out, '--texture-compress', 'webp')
        log.append('optimize webp-fallback' if ok else 'OPTIMIZE FAIL')
    else:
        log.append('draco+webp')
    # статистика
    b = open(out, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    js = json.loads(b[20:20 + jl])
    tris = 0
    for m in js.get('meshes', []):
        for p in m.get('primitives', []):
            tris += (js['accessors'][p['indices']]['count'] if 'indices' in p
                     else js['accessors'][p['attributes']['POSITION']]['count']) // 3
    print(f'[ok] {key:24} {len(b)/1048576:6.1f} МБ, {tris:,} трис | {", ".join(log)}')
    with open(out + '.done', 'w') as f:
        f.write(f'polyhaven;{", ".join(log)};{len(b)//1024}KB;tris={tris}\n')
    os.remove(tmp)
