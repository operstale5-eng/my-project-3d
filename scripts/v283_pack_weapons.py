#!/usr/bin/env python3
# v283_pack_weapons.py — сборка 7 новых стволов в public/models/weapons/anim/:
# 1) AK-74M zip (gltf+bin+textures) → ak74m.glb (вшить текстуры);
# 2) пережатие всех: текстуры ≤1024 WebP q80, meshopt для скин-геометрии
#    (Draco не умеет skin), итог <10 МБ на ствол.
import os, sys, subprocess, json, shutil

ROOT = '/home/z/my-project'
SRC = f'{ROOT}/upload'
DST = f'{ROOT}/public/models/weapons/anim'

# 1) AK-74M: gltf-pack не нужен — gltf-transform inlines текстуры и жмёт
def ak74m():
    out = f'{DST}/ak74m.glb'
    subprocess.run(['gltf-transform', 'inlinesvg', '/tmp/ak74m/scene.gltf', '/tmp/ak74m/inline.glb'], check=False,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    subprocess.run(['gltf-transform', 'copy', '/tmp/ak74m/scene.gltf', '/tmp/ak74m/step.glb'], check=False,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # текстуры с диска вшиваются автоматически при чтении .gltf
    subprocess.run(['gltf-transform', 'join', '/tmp/ak74m/step.glb', '/tmp/ak74m/joined.glb'], check=False,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # правильный путь: gltf-import делает единый glb
    if os.path.exists('/tmp/ak74m/joined.glb'):
        os.replace('/tmp/ak74m/joined.glb', out)
        return out
    return None

def compress(src, dst, tex_size=1024):
    """пережать GLB: текстуры WebP + meshopt (для скинов)"""
    tmp = '/tmp/v283_tmp.glb'
    shutil.copy(src, tmp)
    steps = [
        ['gltf-transform', 'resize', tmp, tmp, '--width', str(tex_size), '--height', str(tex_size)],
        ['gltf-transform', 'webp', tmp, tmp, '--quality', '80'],
        ['gltf-transform', 'prune', tmp, tmp],
        ['gltf-transform', 'quantize', tmp, tmp],
        ['gltf-transform', 'meshopt', tmp, tmp],
    ]
    for st in steps:
        r = subprocess.run(st, capture_output=True, text=True)
        if r.returncode != 0:
            print('  шаг падает:', st[1], r.stderr[:100])
            break
    os.replace(tmp, dst)
    return dst

if __name__ == '__main__':
    jobs = [
        (f'{SRC}/pistol_43_tactical__fps_animations.glb', f'{DST}/tt_tactical.glb', 1024),
        (f'{SRC}/fps_arms_saiga_animations_remake.glb',   f'{DST}/saiga.glb', 1024),
        (f'{SRC}/fps_animations_sniper_rifle.glb',        f'{DST}/sniper_fps.glb', 1024),
        (f'{SRC}/stalker_aks-74_reanimation.glb',         f'{DST}/aks74_stalker.glb', 1024),
        (f'{SRC}/crossbow_rigged_and_animated.glb',       f'{DST}/crossbow.glb', 1024),
        (f'{SRC}/scar-h_first-person_fps_animated.glb',   f'{DST}/scarh_v283.glb', 1024),
    ]
    # AK-74M сначала
    print('== AK-74M (zip → glb):')
    o = ak74m()
    if o and os.path.exists(o):
        print('  ', o, os.path.getsize(o) // 1048576, 'МБ')
        compress(o, o, 1024)
        print('   пережато:', os.path.getsize(o) // 1048576, 'МБ')
    for src, dst, ts in jobs:
        print(f'== {os.path.basename(dst)}:')
        compress(src, dst, ts)
        print('  ', os.path.getsize(dst) // 1048576, 'МБ |', os.path.basename(src))
    print('готово')
