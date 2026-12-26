#!/usr/bin/env python3
"""v249_4_compress.py — сжатие радиотелескопа «MM wave Solar» (сессия 2):
1.1 млн трис, 1 текстура 8К → simplify 10% + resize 1024 + draco/webp.
Выход: public/models/buildings/radio_telescope.glb (+.done маркер).
python -I scripts/v249_4_compress.py"""
import json
import os
import struct
import subprocess

G = '/home/z/my-project/node_modules/.bin/gltf-transform'
SRC = '/home/z/my-project/sf_raw/v249_4/radio_telescope.glb'
OUT = '/home/z/my-project/public/models/buildings/radio_telescope.glb'
TMP = '/tmp/v249_4c'
os.makedirs(TMP, exist_ok=True)

if os.path.exists(OUT + '.done'):
    print('[готово] уже сжат')
    raise SystemExit(0)

js_raw = open(SRC, 'rb').read()
jl = struct.unpack('<I', js_raw[12:16])[0]
js = json.loads(js_raw[20:20 + jl])
tris = 0
accs = js.get('accessors', [])
for m in js.get('meshes', []):
    for p in m.get('primitives', []):
        tris += (accs[p['indices']]['count'] if 'indices' in p else accs[p['attributes']['POSITION']]['count']) // 3
print(f'исходник: {len(js_raw)/1048576:.1f} МБ, {tris} трис, анимаций {len(js.get("animations", []))}, скинов {len(js.get("skins", []))}')

tmp = f'{TMP}/radio_telescope.glb'
open(tmp, 'wb').write(js_raw)
log = []


def run(*args):
    r = subprocess.run(args, capture_output=True, text=True)
    ok = r.returncode == 0
    if not ok:
        print('FAIL:', (r.stderr or r.stdout)[-400:])
    return ok


# 1) simplify до ~110К трис (0.1) — телескоп стоит далеко, деталь не видна
ok1 = run(G, 'simplify', tmp, tmp, '--ratio', '0.1', '--error', '0.001')
log.append('simplify 0.1' if ok1 else 'simplify FAIL')
# 2) текстуры ≤1024
ok2 = run(G, 'resize', tmp, tmp, '--width', '1024', '--height', '1024')
log.append('resize 1024' if ok2 else 'resize FAIL')
# 3) draco + webp (модель статичная)
ok3 = run(G, 'optimize', tmp, OUT, '--texture-compress', 'webp', '--compress', 'draco')
log.append('optimize draco+webp' if ok3 else 'optimize FAIL')
if not ok3:
    ok3 = run(G, 'optimize', tmp, OUT, '--texture-compress', 'webp')
    log.append('optimize webp (fallback)')

# проверка результата
b = open(OUT, 'rb').read()
jl2 = struct.unpack('<I', b[12:16])[0]
js2 = json.loads(b[20:20 + jl2])
tris2 = 0
for m in js2.get('meshes', []):
    for p in m.get('primitives', []):
        tris2 += (js2['accessors'][p['indices']]['count'] if 'indices' in p else js2['accessors'][p['attributes']['POSITION']]['count']) // 3
print('итог:', round(len(b) / 1048576, 1), 'МБ,', tris2, 'трис |', ', '.join(log))
if ok3 and tris2 > 0:
    with open(OUT + '.done', 'w') as f:
        f.write(f'simplify=0.1;resize=1024;draco;src=radio_telescope;v249.4;{len(b)//1024}KB;tris={tris2}\n')
    print('[done-маркер записан]')
