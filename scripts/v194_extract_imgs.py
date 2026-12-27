#!/usr/bin/env python3
# v194: извлечь webp-картинки из 2 GLB и проверить валидность (PIL).
# Если битые — вот и белые деревья. Если живые — проблема в рантайме.
import json, struct, os, sys

NATURE = '/home/z/my-project/public/models/nature'
OUT = '/tmp/render/v194_imgs'
os.makedirs(OUT, exist_ok=True)

for fn in ['pine_lod2.glb', 'oak_group_lod.glb', 'birch_scan_lod.glb']:
    p = os.path.join(NATURE, fn)
    data = open(p, 'rb').read()
    jlen = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20 + jlen])
    bvs = j.get('bufferViews', [])
    for i, im in enumerate(j.get('images', [])):
        mime = im.get('mimeType', '?').split('/')[-1]
        if 'bufferView' not in im:
            print(f"{fn}[{i}]: uri без bufferView: {im.get('uri','')[:30]}")
            continue
        bv = bvs[im['bufferView']]
        # GLB: 12 заголовок + 8 json-chunk + jlen + 8 bin-chunk заголовок
        off = 12 + 8 + jlen + 8 + bv.get('byteOffset', 0)
        raw = data[off:off + bv['byteLength']]
        out = f"{OUT}/{fn[:-4]}_{i}.{mime}"
        open(out, 'wb').write(raw)
        try:
            from PIL import Image
            img = Image.open(out)
            img.load()
            # средний цвет
            small = img.convert('RGB').resize((8, 8))
            px = list(small.getdata())
            avg = tuple(sum(c[k] for c in px) // len(px) for k in range(3))
            print(f"{fn}[{i}]: {mime} {img.size} ВАЛИДНА, средний RGB={avg}")
        except Exception as e:
            print(f"{fn}[{i}]: {mime} БИТАЯ: {e}")
