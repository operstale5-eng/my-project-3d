#!/usr/bin/env python3
# v194 АУДИТ БЕЛИЗНЫ: что внутри nature-GLB — текстуры, COLOR_0,
# baseColorFactor. Белые деревья = packModel теряет цвет:
#  (а) у файла нет текстур и нет COLOR_0 → tint=std.color(белый)
#  (б) есть COLOR_0, но packModel ЗАТИРАЕТ его плоским белым
import json, struct, sys, os

NATURE_DIR = '/home/z/my-project/public/models/nature'
# соответствие ключей файлам из nature.ts NATURE_FILES
FILES = {
    'pine_lod2': 'pine_lod2.glb', 'oak_group_lod2': 'oak_group_lod2.glb',
    'birch_lod2': 'birch_lod2.glb', 'bush_lod3': 'bush_lod3.glb',
    'grass_lod': 'grass_lod.glb',
    'pine_lod': 'pine_scan_lod.glb', 'oak_group_lod': 'oak_group_lod.glb',
    'birch_lod': 'birch_scan_lod.glb', 'bush_lod2': 'bush_lod2.glb',
    'oak': 'oak_scan.glb', 'pine': 'pine_scan.glb', 'bush': 'bush_scan.glb',
    'oak_wind': 'oak_wind.glb', 'blossom_wind': 'blossom_wind.glb',
    'grass_anim': 'grass_anim.glb', 'grass_yard': 'grass_yard.glb',
    'node_oak_wind': 'node_oak_wind.glb', 'node_tree_wind': 'node_tree_wind.glb',
    'rock_moss': 'rock_moss_set.glb', 'stump': 'tree_stump.glb',
}

def parse(path):
    with open(path, 'rb') as f:
        data = f.read()
    if data[:4] != b'glTF':
        return None
    jlen = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20 + jlen])
    return j

print(f"{'ключ':<16}{'изобр':>6}{'текстур':>9}{'матер':>7}{'baseTex':>8}{'COLOR_0':>8}{'unlit':>6}  baseColorFactor")
for key, fn in FILES.items():
    p = os.path.join(NATURE_DIR, fn)
    if not os.path.exists(p):
        print(f"{key:<16}  НЕТ ФАЙЛА {fn}")
        continue
    try:
        j = parse(p)
    except Exception as e:
        print(f"{key:<16}  ОШИБКА {e}")
        continue
    images = j.get('images', [])
    textures = j.get('textures', [])
    materials = j.get('materials', [])
    meshes = j.get('meshes', [])
    base_tex = sum(1 for m in materials
                   if m.get('pbrMetallicRoughness', {}).get('baseColorTexture'))
    color0 = 0
    for m in meshes:
        for prim in m.get('primitives', []):
            if 'COLOR_0' in prim.get('attributes', {}):
                color0 += 1
    unlit = sum(1 for m in materials if 'KHR_materials_unlit' in m.get('extensions', {}))
    factors = set()
    for m in materials:
        f = m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])
        factors.add(tuple(round(x, 2) for x in f[:3]))
    fstr = ','.join(str(t) for t in list(factors)[:2])[:24]
    print(f"{key:<16}{len(images):>6}{len(textures):>9}{len(materials):>7}{base_tex:>8}{color0:>8}{unlit:>6}  {fstr}")
