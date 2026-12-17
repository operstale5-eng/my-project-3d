#!/usr/bin/env python3
# v245_moon_decimate.py — децимация луны НАПРЯМУЮ из scene.bin.
# gltf-transform simplify падает на 32-мешевой сцене (memory access
# out of bounds в wasm meshoptimizer), поэтому делаем сами: в каждом
# меше равномерно выбрасываем (1-KEEP) треугольников, для оставшихся
# строим новые буферы позиций/нормалей/UV, пересобираем gltf.
# Кратеры НЕсут текстура и нормали — редкая сетка формы не портит.
# Итог: /tmp/w245/moon/moon_low.gltf (+ moon_low.bin), ~52К трис.
import json, os, struct

SRC = '/tmp/w246/moon'
KEEP = 0.05

d = json.load(open(os.path.join(SRC, 'scene.gltf'), encoding='utf-8'))
bin0 = open(os.path.join(SRC, 'scene.bin'), 'rb').read()

CT = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}
SZ = {'b': 1, 'B': 1, 'h': 2, 'H': 2, 'I': 4, 'f': 4}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read_acc(acc):
    """Читать аксессор. Скачиваемый glTF Sketchfab кладёт индексы
    в float-буфер (componentType 5125), но по факту значения — целые;
    читаем по declared componentType и flattеним в список чисел."""
    bv = d['bufferViews'][acc['bufferView']]
    off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
    ncomp = NCOMP[acc['type']]
    fmt = CT[acc['componentType']]
    stride = bv.get('byteStride') or ncomp * SZ[fmt]
    out = []
    for i in range(acc['count']):
        base = off + i * stride
        out.append(struct.unpack_from('<' + fmt * ncomp, bin0, base))
    return out


out_bin = bytearray()
new_accessors: list = []
new_views: list = []


def pad():
    while len(out_bin) % 4:
        out_bin.append(0)


def add_blob(data: bytes, acc_type: str, comp: int, count: int) -> int:
    pad()
    off = len(out_bin)
    out_bin.extend(data)
    vi = len(new_views)
    new_views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(data)})
    ai = len(new_accessors)
    new_accessors.append({'bufferView': vi, 'componentType': comp, 'count': count, 'type': acc_type})
    return ai


total_in = total_out = 0
for m in d['meshes']:
    for p in m['primitives']:
        idx = read_acc(d['accessors'][p['indices']])
        pos = read_acc(d['accessors'][p['attributes']['POSITION']])
        nrm = read_acc(d['accessors'][p['attributes'].get('NORMAL')]) if 'NORMAL' in p['attributes'] else None
        uv = read_acc(d['accessors'][p['attributes'].get('TEXCOORD_0')]) if 'TEXCOORD_0' in p['attributes'] else None
        tri_n = len(idx) // 3
        total_in += tri_n
        keep_n = max(1, round(tri_n * KEEP))
        step = tri_n / keep_n
        new_idx: list = []
        for k in range(keep_n):
            t = int(k * step) * 3
            tri = [int(v[0]) for v in idx[t:t + 3]]
            new_idx.extend(tri)
        used = sorted(set(new_idx))
        remap = {v: i for i, v in enumerate(used)}
        # позиции
        pos_bytes = b''.join(struct.pack('<3f', *pos[v]) for v in used)
        p['attributes']['POSITION'] = add_blob(pos_bytes, 'VEC3', 5126, len(used))
        if nrm:
            nrm_bytes = b''.join(struct.pack('<3f', *nrm[v]) for v in used)
            p['attributes']['NORMAL'] = add_blob(nrm_bytes, 'VEC3', 5126, len(used))
        if uv:
            uv_bytes = b''.join(struct.pack('<2f', *uv[v]) for v in used)
            p['attributes']['TEXCOORD_0'] = add_blob(uv_bytes, 'VEC2', 5126, len(used))
        # индексы
        idx_bytes = b''.join(struct.pack('<H', remap[i]) for i in new_idx)
        p['indices'] = add_blob(idx_bytes, 'SCALAR', 5123, len(new_idx))
        total_out += keep_n

d['buffers'] = [{'byteLength': len(out_bin)}]
d['bufferViews'] = new_views
d['accessors'] = new_accessors
d['images'][0]['uri'] = 'moon_2k.jpg'
json.dump(d, open(os.path.join(SRC, 'moon_low.gltf'), 'w', encoding='utf-8'), ensure_ascii=False)
open(os.path.join(SRC, 'moon_low.bin'), 'wb').write(out_bin)
print(f'трис: {total_in} → {total_out} (KEEP={KEEP}) | bin {len(out_bin)/1e6:.1f} МБ')
