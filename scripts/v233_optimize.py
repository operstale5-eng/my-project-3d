#!/usr/bin/env python3
# v233_optimize.py — ОПТИМИЗАЦИЯ МОДЕЛЕЙ «СТАЛЬНОЙ РЕВЕРС» (v2).
# Порядок критичен: gltf-transform webp ДЕКОДИРУЕТ Draco в сырую
# геометрию («Decoded KHR_draco_mesh_compression. Further
# compression will be lossy») — поэтому после webp обязателен
# ПОВТОРНЫЙ draco-проход для файлов, где он был.
#   1) webp: PNG-текстуры → WebP (все игровые glb, кроме fresh/)
#   2) draco: items (28 новых моделей v231, сжатия не было) и
#      повторно — всем, у кого Draco был до webp-прохода
# fresh/ НЕ трогаем: исходники-долги v224/v178, не интегрированы.
import json
import os
import struct
import subprocess

ROOT = '/home/z/my-project'
GT = ['npx', 'gltf-transform']
DIRS = ['items', 'nature', 'weapons', 'wrecks', 'vehicles', 'props', 'fauna', 'anims']


def parse(fp):
    data = open(fp, 'rb').read()
    ln = struct.unpack('<I', data[12:16])[0]
    js = json.loads(data[20:20 + ln])
    has_png = any(i.get('mimeType') == 'image/png' and 'bufferView' in i
                  for i in js.get('images', []))
    has_draco = 'KHR_draco_mesh_compression' in js.get('extensionsUsed', [])
    return has_png, has_draco


def run(*args):
    return subprocess.run(GT + list(args), capture_output=True, text=True, cwd=ROOT)


report = []
for d in DIRS:
    p = f'{ROOT}/public/models/{d}'
    if not os.path.isdir(p):
        continue
    glbs = [f for f in sorted(os.listdir(p)) if f.endswith('.glb')]
    if not glbs:
        continue
    s0 = sum(os.path.getsize(os.path.join(p, f)) for f in glbs)
    n_webp = n_draco = n_err = 0
    for fn in glbs:
        fp = os.path.join(p, fn)
        has_png, has_draco = parse(fp)
        need_redraco = has_draco
        if has_png:
            r = run('webp', fp, fp)
            if r.returncode != 0:
                print(f'  [webp ERR] {d}/{fn}')
                n_err += 1
                continue
            n_webp += 1
        # draco: предметам (не было) + повторно всем draco-файлам
        # после webp (декодирование) — НО draco ломает skin/morph,
        # поэтому пропускаем файлы с анимациями (gltf-transform
        # сам откажется с ошибкой — тогда оставляем как есть)
        data = open(fp, 'rb').read()
        ln = struct.unpack('<I', data[12:16])[0]
        js = json.loads(data[20:20 + ln])
        if js.get('animations') or js.get('skins'):
            continue
        _, draco_now = parse(fp)
        if d == 'items' or (need_redraco and not draco_now) or (need_redraco and not has_png):
            r = run('draco', fp, fp)
            if r.returncode == 0:
                n_draco += 1
            # ошибки draco (skin/morph) — не критично, файл остаётся webp
    s1 = sum(os.path.getsize(os.path.join(p, f)) for f in glbs)
    report.append({'dir': d, 'models': len(glbs), 'size_before': s0,
                   'size_after': s1, 'webp': n_webp, 'draco': n_draco, 'err': n_err})
    print(f'{d:9s} {len(glbs):3d} glb | {s0//1048576:4d}МБ → {s1//1048576:4d}МБ | '
          f'webp {n_webp} | draco {n_draco} | err {n_err}')

tb = sum(r['size_before'] for r in report)
ta = sum(r['size_after'] for r in report)
print(f'\nИТОГО игровые glb: {tb//1048576}МБ → {ta//1048576}МБ '
      f'(−{(tb-ta)//1048576}МБ, −{100*(tb-ta)//tb}%)')
json.dump(report, open('/tmp/v233_opt_report.json', 'w'), indent=1)
