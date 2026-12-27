#!/usr/bin/env python3
"""v248_download_ph.py — выбранные юзером модели PolyHaven (CC0) по списку
из каталога v247: ёлка fir_tree_01 (33.1), гидрант fire_hydrant (35.1?),
дорожный бетонный барьер concrete_road_barrier (52.1?), камера
security_camera_01 (53.1), военный ящик wooden_military_crate (56.1),
припасы long_life_food (66.3-доп). Скачивает glTF 2k с включениями,
кладёт в public/models/{nature,props,items}/, печатает манифест с
размерами и триангуляцией. python -I scripts/v248_download_ph.py"""
import json
import os
import struct
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I убирает каталог скрипта

UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
API = 'https://api.polyhaven.com'
ROOT = '/home/z/my-project'
OUT = {
    'fir_tree_01': (ROOT + '/public/models/nature', 'fir_ph.glb'),
    'fire_hydrant': (ROOT + '/public/models/props', 'fire_hydrant_ph.glb'),
    'concrete_road_barrier': (ROOT + '/public/models/props', 'road_barrier_ph.glb'),
    'security_camera_01': (ROOT + '/public/models/props', 'security_camera_ph.glb'),
    'wooden_military_crate': (ROOT + '/public/models/items', 'military_crate_ph.glb'),
    'long_life_food': (ROOT + '/public/models/items', 'long_life_food_ph.glb'),
}


def fetch(url, dst):
    if os.path.exists(dst) and os.path.getsize(dst) > 0:
        return 'cached'
    r = subprocess.run(['curl', '-sL', '--max-time', '240', '-A', UA, '-o', dst + '.part', url], capture_output=True)
    if r.returncode == 0 and os.path.exists(dst + '.part') and os.path.getsize(dst + '.part') > 0:
        os.rename(dst + '.part', dst)
        return 'ok'
    if os.path.exists(dst + '.part'):
        os.remove(dst + '.part')
    return 'fail'


def files_of(slug):
    r = subprocess.run(['curl', '-s', '--max-time', '60', '-A', UA, f'{API}/files/{slug}'],
                       capture_output=True, text=True)
    return json.loads(r.stdout)


def glb_info(path):
    """треугольники + вершины + bbox из GLB (без распаковки текстур)"""
    with open(path, 'rb') as f:
        head = f.read(12)
        if head[:4] != b'glTF':
            return None
        import zipfile  # noqa: F401 — GLB не zip, просто заглушка
        data = open(path, 'rb').read()
    # JSON chunk
    ln, typ = struct.unpack('<I4s', data[12:20])
    js = json.loads(data[20:20 + ln])
    tris = verts = 0
    mins = [1e9] * 3
    maxs = [-1e9] * 3
    for m in js.get('meshes', []):
        for p in m.get('primitives', []):
            idx = p.get('indices')
            v = 0
            pos_acc = None
            for aname, acc_idx in (p.get('attributes') or {}).items():
                if aname == 'POSITION':
                    pos_acc = js['accessors'][acc_idx]
                    v = pos_acc.get('count', 0)
                    verts += v
                    mn, mx = pos_acc.get('min'), pos_acc.get('max')
                    if mn and mx:
                        for i in range(3):
                            mins[i] = min(mins[i], mn[i])
                            maxs[i] = max(maxs[i], mx[i])
            if idx is not None:
                tris += js['accessors'][idx].get('count', 0) // 3
            elif pos_acc:
                tris += v // 3
    return tris, verts, [round(maxs[i] - mins[i], 2) for i in range(3)]


manifest = []
for slug, (dirp, name) in OUT.items():
    os.makedirs(dirp, exist_ok=True)
    try:
        f = files_of(slug)
        entry = f['gltf']['2k']['gltf']
        # v248: PH отдаёт .gltf + include-файлы (текстуры) — качаем всё
        # в отдельную папку и склеиваем в единый .glb скриптом ниже
        if 'include' in entry:
            from v248_gltf_to_glb import pack_gltf
            dst = os.path.join(dirp, name)
            st = pack_gltf(slug, entry, dst, UA)
        else:
            dst = os.path.join(dirp, name)
            st = fetch(entry['url'], dst)
        if st == 'fail':
            print(f'[FAIL] {slug}')
            manifest.append({'slug': slug, 'status': 'fail'})
            continue
        info = glb_info(dst)
        sz = os.path.getsize(dst) / 1048576
        print(f'[{st:6}] {slug:26} -> {name:22} {sz:6.1f} МБ  tris={info[0]:>9,} verts={info[1]:>10,} size={info[2]}')
        manifest.append({'slug': slug, 'dst': dst.replace(ROOT + '/', ''), 'mb': round(sz, 1),
                         'tris': info[0], 'verts': info[1], 'bbox_m': info[2], 'status': st})
    except Exception as e:  # noqa: BLE001
        print(f'[ERR] {slug}: {type(e).__name__} {str(e)[:80]}')
        manifest.append({'slug': slug, 'status': 'error', 'err': str(e)[:120]})

with open(ROOT + '/public/assets/v248_ph_manifest.json', 'w') as f:
    json.dump(manifest, f, ensure_ascii=False, indent=1)
ok = [m for m in manifest if m.get('status') in ('ok', 'cached')]
print(f'\nитог: {len(ok)}/{len(OUT)} скачано, всего {sum(m["mb"] for m in ok):.1f} МБ')
