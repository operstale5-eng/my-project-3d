#!/usr/bin/env python3
# v201 «ОПТИМИЗАЦИЯ»: сжатие nature-GLB — текстуры (80-95% веса)
# → JPEG q82 ≤1024 (альфа → PNG ≤1024). РУЧНАЯ пересборка bin:
# все view по порядку индексов, картинки — сжатые, byteOffset
# пересчитаны, мёртвые PNG-байты уходят. Без gltf-transform.
import os, struct, json, io
from PIL import Image

ROOT = '/home/z/my-project/public/models/nature'
MAXTEX = 1024

def read_glb(p):
    d = open(p, 'rb').read()
    if d[:4] != b'glTF': raise ValueError('не GLB')
    jl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20+jl])
    bin_start = 12 + 8 + jl + 8
    return j, d[bin_start:]

def write_glb(p, j, bin_data):
    js = json.dumps(j, separators=(',', ':')).encode('utf-8')
    while len(js) % 4: js += b' '
    bin_pad = bytes(bin_data)
    while len(bin_pad) % 4: bin_pad += b'\x00'
    total = 12 + 8 + len(js) + 8 + len(bin_pad)
    glb = b''.join([
        b'glTF', struct.pack('<II', 2, total),
        struct.pack('<II', len(js), 0x4E4F534A), js,
        struct.pack('<II', len(bin_pad), 0x004E4942), bin_pad,
    ])
    while len(glb) % 4: glb += b'\x00'
    open(p, 'wb').write(glb)

def pad4(buf):
    while len(buf) % 4: buf += b'\x00'

def compress_img(im, kind):
    if max(im.size) > MAXTEX:
        k = MAXTEX / max(im.size)
        im = im.resize((max(1,int(im.size[0]*k)), max(1,int(im.size[1]*k))), Image.LANCZOS)
    if kind == 'alpha':
        im = im.convert('RGBA')
        # v201: палитра-256 с альфой (PNG8): ×10-25 сжатие; только
        # если полупрозрачных пикселей <3% (мягкие края листвы — ок,
        # туманные градиенты — остаются полными RGBA)
        q = im.quantize(colors=256)
        a0 = im.getchannel('A'); a1 = q.convert('RGBA').getchannel('A')
        bad = sum(1 for x, y in zip(a0.getdata(), a1.getdata()) if abs(x - y) > 8)
        if bad < im.size[0] * im.size[1] * 0.03:
            b = io.BytesIO(); q.save(b, 'PNG', optimize=True)
            return b.getvalue(), 'image/png'
        b = io.BytesIO(); im.save(b, 'PNG', optimize=True)
        return b.getvalue(), 'image/png'
    im = im.convert('RGB')
    b = io.BytesIO(); im.save(b, 'JPEG', quality=82)
    return b.getvalue(), 'image/jpeg'

def img_kind(im):
    if im.mode in ('RGBA', 'LA'):
        a = im.getchannel('A')
        mn, _ = a.getextrema()
        return 'alpha' if mn < 250 else 'opaque'
    return 'opaque'

total_b = total_a = 0
changed = []
for f in sorted(os.listdir(ROOT)):
    if not f.endswith('.glb'): continue
    p = os.path.join(ROOT, f)
    if '_sf' in f: continue          # SF-деревья удаляются отдельно
    if os.path.getsize(p) < 1_400_000: continue
    j, bin_data = read_glb(p)
    bufs = j.get('bufferViews', [])
    imgs = j.get('images', [])
    img_view_set = {img['bufferView'] for img in imgs if isinstance(img.get('bufferView'), int)}
    if not img_view_set: continue

    # сжать каждую картинку (по одному разу на view)
    plans = {}   # view_idx → (new_bytes, mime)
    for img in imgs:
        bv = img.get('bufferView')
        if not isinstance(bv, int) or bv in plans: continue
        v = bufs[bv]
        off, ln = v.get('byteOffset', 0), v['byteLength']
        raw = bytes(bin_data[off:off+ln])
        try:
            im = Image.open(io.BytesIO(raw)); im.load()
        except Exception:
            continue
        nb, mime = compress_img(im, img_kind(im))
        if len(nb) >= ln * 0.9 and max(im.size) <= MAXTEX:
            nb, mime = raw, img.get('mimeType', 'image/png')   # выгоды нет
        plans[bv] = (nb, mime)

    # пересобрать bin по порядку view (картинки — уже сжатые)
    new_bin = bytearray()
    new_map = {}
    for vi, v in enumerate(bufs):
        off, ln = v.get('byteOffset', 0), v['byteLength']
        data = plans[vi][0] if vi in plans else bytes(bin_data[off:off+ln])
        pad4(new_bin)
        new_map[vi] = (len(new_bin), len(data))
        new_bin += data
    for vi, v in enumerate(bufs):
        v['byteOffset'], v['byteLength'] = new_map[vi]
    for img in imgs:
        bv = img.get('bufferView')
        if isinstance(bv, int) and bv in plans:
            img['mimeType'] = plans[bv][1]
    j['buffers'][0]['byteLength'] = len(new_bin)

    sz0 = os.path.getsize(p)
    write_glb(p, j, new_bin)
    sz1 = os.path.getsize(p)
    if sz1 < sz0 * 0.85:
        total_b += sz0; total_a += sz1
        changed.append(f)
        print(f'{f:24} {sz0//1024:6}КБ → {sz1//1024:6}КБ (-{(1-sz1/sz0)*100:.0f}%)')
    else:
        print(f'{f:24} {sz0//1024:6}КБ → {sz1//1024:6}КБ (оставлено)')

print(f'ИТОГО: {total_b//1048576}МБ → {total_a//1048576}МБ, сжато файлов: {len(changed)}')
