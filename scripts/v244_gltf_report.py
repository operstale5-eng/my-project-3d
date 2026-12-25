#!/usr/bin/env python3
# v244_gltf_report.py <scene.gltf> — разбор структуры glTF (ненадёжные данные:
# только чтение JSON/BIN, пути передаются аргументом)
#   по каждому мешу: вершины, примитивы, габариты (м), плоский/объёмный, материалы
import json, os, struct, sys, urllib.parse

path = sys.argv[1]
g = json.load(open(path, encoding='utf-8'))
d = os.path.dirname(path)
bin_path = os.path.join(d, g['buffers'][0]['uri'])
buf = open(bin_path, 'rb').read()

CT = {5120: ('b', 1), 5121: ('B', 1), 5122: ('h', 2), 5123: ('H', 2), 5125: ('I', 4), 5126: ('f', 4)}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def acc(i):
    a = g['accessors'][i]
    bv = g['bufferViews'][a['bufferView']]
    fmt, sz = CT[a['componentType']]
    n = NC[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride') or sz * n
    out = []
    for k in range(a['count']):
        out.append(struct.unpack_from('<' + fmt * n, buf, off + k * stride))
    return out


print(f'узлов: {len(g.get("nodes", []))} | мешей: {len(g.get("meshes", []))} | материалов: {len(g.get("materials", []))} '
      f'| изображений: {len(g.get("images", []))}')

# иерархия: узел → мировая трансформация (только перенос/масштаб без поворота — для ориентации)
def walk(i, depth, seen):
    nd = g['nodes'][i]
    name = nd.get('name', f'node{i}')
    tr = nd.get('translation', [0, 0, 0]); sc = nd.get('scale', [1, 1, 1])
    mesh = nd.get('mesh')
    extra = ''
    if mesh is not None:
        m = g['meshes'][mesh]
        parts = []
        for p in m['primitives']:
            pa = g['accessors'][p['attributes']['POSITION']]
            mn, mx = pa['min'], pa['max']
            size = [round((mx[k] - mn[k]) * sc[k], 3) for k in range(3)]
            mat = g['materials'][p['material']]['name'] if 'material' in p else '-'
            alpha = g['materials'][p['material']].get('alphaMode', 'OPAQUE') if 'material' in p else '-'
            parts.append((pa['count'], size, mat, alpha, mn[1] * sc[1], mx[1] * sc[1]))
        vc = sum(p[0] for p in parts)
        size = [round(max(p[1][k] for p in parts), 3) for k in range(3)]
        # плоский: один из габаритов < 3% от максимального
        mn_ = min(size); mx_ = max(size)
        flat = mn_ < 0.03 * mx_ if mx_ > 0 else False
        ext = m.get('extras', {})
        extra = f' меш="{m.get("name")}" вершин={vc} габарит={size} {"ПЛОСКИЙ" if flat else "объёмный"} ' \
                f'y=[{round(min(p[4] for p in parts), 2)}..{round(max(p[5] for p in parts), 2)}] мат={[p[2] + ("" if p[3] == "OPAQUE" else "/" + p[3]) for p in parts]}' \
                + (f' extras={ext}' if ext else '')
    print('  ' * depth + f'- {name}' + extra)
    for c in nd.get('children', []):
        if c < len(g['nodes']):
            walk(c, depth + 1, seen)


scenes = g.get('scenes', [])
roots = scenes[g.get('scene', 0)]['nodes'] if scenes else range(len(g['nodes']))
for r in roots:
    walk(r, 0, set())

print('\nматериалы:')
for i, m in enumerate(g.get('materials', [])):
    pbr = m.get('pbrMetallicRoughness', {})
    print(f"  {i}: {m.get('name')} | baseColorFactor={pbr.get('baseColorFactor')} | metallic={pbr.get('metallicFactor')} "
          f"| roughness={pbr.get('roughnessFactor')} | alphaMode={m.get('alphaMode', 'OPAQUE')} | doubleSided={m.get('doubleSided', False)}")

print('\nанимации:', [a.get('name') for a in g.get('animations', [])])
print('скины:', len(g.get('skins', [])), '| морф-таргеты:',
      sum(1 for m in g.get('meshes', []) for p in m['primitives'] if p.get('targets')))

# --- атрибуты мешей и размеры изображений (PNG IHDR / WebP) ---
sets = {}
for m in g.get('meshes', []):
    for p in m['primitives']:
        k = ','.join(sorted(p['attributes'].keys()))
        sets[k] = sets.get(k, 0) + 1
print('\nнаборы атрибутов:', sets)
print('изображения:')
for im in g.get('images', []):
    uri = im.get('uri', '')
    fp = os.path.join(d, urllib.parse.unquote(uri)) if uri else ''
    sz = ''
    if uri and os.path.exists(fp):
        b = open(fp, 'rb').read(40)
        if b[:8] == b'\x89PNG\r\n\x1a\n':
            w, h = struct.unpack('>II', b[16:24]); sz = f'{w}x{h} PNG'
        elif b[:4] == b'RIFF' and b[8:12] == b'VP8X':
            w = 1 + (b[24] | b[25] << 8 | b[26] << 16); h = 1 + (b[27] | b[28] << 8 | b[29] << 16); sz = f'{w}x{h} WebP'
        else:
            sz = 'другой формат'
        sz += f' {os.path.getsize(fp)} байт'
    print(f"  {uri}: {sz}")
for i, m in enumerate(g.get('materials', [])):
    pbr = m.get('pbrMetallicRoughness', {})
    print(f"  мат {i}: {m.get('name')} baseColorFactor={pbr.get('baseColorFactor')} tex={'baseColorTexture' in pbr} "
          f"normal={'normalTexture' in m} emissiveFactor={m.get('emissiveFactor')}")
