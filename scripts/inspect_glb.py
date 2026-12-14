#!/usr/bin/env python3
"""Инспекция GLB: встроены ли текстуры, какие расширения, размеры."""
import json, struct, sys, os

def inspect(path):
    size = os.path.getsize(path)
    with open(path, 'rb') as f:
        magic = f.read(4)
        if magic != b'glTF':
            print(f"{os.path.basename(path)}: НЕ GLB (magic={magic!r}), size={size//1024}KB")
            return
        ver, total = struct.unpack('<II', f.read(8))
        # первый чанк: JSON
        clen, ctype = struct.unpack('<II', f.read(8))
        jdata = f.read(clen)
        if ctype != 0x4E4F534A:
            print(f"{os.path.basename(path)}: первый чанк не JSON")
            return
        j = json.loads(jdata)
        imgs = j.get('images', [])
        mats = j.get('materials', [])
        meshes = j.get('meshes', [])
        exts = j.get('extensionsUsed', [])
        exts_req = j.get('extensionsRequired', [])
        # как хранятся изображения
        kinds = {}
        for im in imgs:
            if 'bufferView' in im:
                mime = im.get('mimeType', '?')
                kinds[mime] = kinds.get(mime, 0) + 1
            elif 'uri' in im:
                u = im['uri'][:20] + ('...' if len(im['uri']) > 20 else '')
                kinds['uri:' + (u if not u.startswith('data:') else 'data:')] = kinds.get('uri:' + (u if not u.startswith('data:') else 'data:'), 0) + 1
        # есть ли у материалов текстуры
        with_tex = sum(1 for m in mats if m.get('pbrMetallicRoughness', {}).get('baseColorTexture'))
        print(f"{os.path.basename(path)}: {size//1048576}MB, meshes={len(meshes)}, mats={len(mats)}, imgs={len(imgs)} {kinds}, "
              f"baseColorTex={with_tex}/{len(mats)}, exts={exts}, req={exts_req}")

base = '/home/z/my-project/public/models'
for d, files in [
    ('nature', ['oak_scan.glb', 'oak_group.glb', 'pine_scan.glb', 'birch_scan.glb', 'tree_scan.glb',
                'birch_twist.glb', 'oak_wind.glb', 'blossom_wind.glb', 'bush_scan.glb', 'grass_scan.glb',
                'grass_anim.glb', 'grass_yard.glb', 'node_oak_wind.glb', 'node_tree_wind.glb']),
    ('props', ['ferris_wheel.glb', 'window_wood.glb']),
    ('vehicles', ['pickup.glb', 'jeep.glb', 'boat.glb']),
]:
    print(f"--- {d} ---")
    for fn in files:
        p = os.path.join(base, d, fn)
        if os.path.exists(p):
            inspect(p)
        else:
            print(f"{fn}: ОТСУТСТВУЕТ")
