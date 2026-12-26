#!/usr/bin/env python3
"""v247: вытащить встроенные картинки из GLB (bufferView без URI) в JPG/PNG
для осмотра. python -I scripts/v247_glb_images.py <file.glb> <outdir>"""
import io
import json
import struct
import sys

from PIL import Image


def main():
    path, outdir = sys.argv[1], sys.argv[2]
    with open(path, 'rb') as f:
        data = f.read()
    clen, ctype = struct.unpack('<II', data[12:20])
    js = json.loads(data[20:20 + clen])
    boff = 20 + clen
    blen, btype = struct.unpack('<II', data[boff:boff + 8])
    bin0 = boff + 8
    blob = data[bin0:bin0 + blen]
    for i, im in enumerate(js.get('images', [])):
        if 'bufferView' not in im:
            print(i, 'uri', im.get('uri'))
            continue
        bv = js['bufferViews'][im['bufferView']]
        raw = blob[bv.get('byteOffset', 0): bv.get('byteOffset', 0) + bv['byteLength']]
        pil = Image.open(io.BytesIO(raw))
        pil.load()
        name = f'{outdir}/img{i}_{pil.width}x{pil.height}.{im.get("mimeType", "bin").split("/")[-1]}'
        ext = 'PNG' if pil.format == 'PNG' else 'WEBP' if pil.format == 'WEBP' else None
        pil.save(name, **({'lossless': True} if ext == 'WEBP' else {}))
        g = pil.convert('L')
        h = g.histogram()
        tot = sum(h)
        mean = sum(k * v for k, v in enumerate(h)) / tot
        std = (sum((k - mean) ** 2 * v for k, v in enumerate(h)) / tot) ** 0.5
        p = [min(255, next(k for k in range(256) if sum(h[:k + 1]) >= q * tot)) for q in (0.01, 0.5, 0.99)]
        print(f'{i}: {pil.format} {pil.width}x{pil.height} mode={pil.mode} bytes={len(raw)} '
              f'L: mean={mean:.1f} std={std:.1f} p1/p50/p99={p} → {name}')


if __name__ == '__main__':
    main()
