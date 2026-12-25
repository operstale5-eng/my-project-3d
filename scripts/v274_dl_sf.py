#!/usr/bin/env python3
"""v274_dl_sf.py — скачать 7 моделей по выбору юзера (сообщение 2026-12-22):
парашют + 3 шлема + 3 бронежилета. GET /v3/models/<uid>/download (Token),
забираем gltf-архив (URL живёт 300 с), склеиваем в один GLB:
все .bin конкатенируются в один blob (byteOffset сдвигается по кускам),
текстуры — data-URI. Выход: public/models/<dir>/<file>.glb
"""
import base64, io, json, os, urllib.request, zipfile

TOK = open('/home/z/my-project/.sketchfabtokenc').read().strip()
ROOT = '/home/z/my-project'
MODELS = [
    # (uid, файл на диске, папка)
    ('030a235d6f314a86bebc33f322c0e71c', 'parachute.glb',       'props'),
    ('94701874d8b949718708b018c8d4f61d', 'helmet_k6_3.glb',     'equipment'),
    ('ad5907514a5343e3aca5ae0357b485a3', 'helmet_mich2001.glb', 'equipment'),   # v274: Standard-шлем 403 → CC-BY замена MICH 2001
    ('c1516dc3d0ea420b9246334a94e5681e', 'helmet_cvc.glb',      'equipment'),
    ('71a15bcc77f848098fefdd6a739d5585', 'vest_6b5.glb',        'equipment'),
    ('ce92c014efd140deb6e918b3c59bf539', 'vest_combat.glb',     'equipment'),
    ('7759ea95ef6d49d59255bddc674d469e', 'vest_military.glb',   'equipment'),
]


def api(url):
    req = urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'})
    return urllib.request.urlopen(req, timeout=90)


def merge_gltf_archive(zf: zipfile.ZipFile) -> bytes:
    """архив scene.gltf + N×.bin + текстуры → один GLB (binary)"""
    names = zf.namelist()
    gt = next(n for n in names if n.endswith('.gltf'))
    g = json.loads(zf.read(gt))

    bins = [n for n in names if n.endswith('.bin')]
    blobs = [zf.read(b) for b in bins]
    starts = []
    off = 0
    for bl in blobs:
        starts.append(off)
        off += len(bl)
    blob = b''.join(blobs)

    # uri .bin-буферов → один общий буфер 0; bufferView-смещения — по кускам
    bin_index = {n: i for i, n in enumerate(bins)}
    for bv in g.get('bufferViews', []):
        bv.setdefault('buffer', 0)
    for buf in g.get('buffers', []):
        i = bin_index.get(buf.get('uri', ''))
        if i is not None:
            buf['uri'] = None
            # все bufferView этого буфера сдвинуть на его старт в общем blob
            bi = g['buffers'].index(buf)
            for bv in g['bufferViews']:
                if bv.get('buffer') == bi:
                    bv['byteOffset'] = bv.get('byteOffset', 0) + starts[i]
                    bv['buffer'] = 0
    g['buffers'] = [{'byteLength': len(blob)}]

    # текстуры-файлы → data-URI
    for img in g.get('images', []):
        uri = img.get('uri', '')
        if uri and not uri.startswith('data:') and not img.get('bufferView') and uri in names:
            mime = 'image/png' if uri.lower().endswith('.png') else 'image/jpeg'
            img['uri'] = f'data:{mime};base64,' + base64.b64encode(zf.read(uri)).decode()

    js = json.dumps(g, ensure_ascii=False, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    bin_pad = (4 - len(blob) % 4) % 4
    total = 12 + 8 + len(js) + 8 + len(blob) + bin_pad
    out = io.BytesIO()
    out.write(b'glTF' + (2).to_bytes(4, 'little') + total.to_bytes(4, 'little'))
    out.write(len(js).to_bytes(4, 'little') + b'JSON' + js)
    out.write((len(blob) + bin_pad).to_bytes(4, 'little') + b'BIN\x00' + blob + b'\x00' * bin_pad)
    return out.getvalue()


def main():
    os.makedirs(f'{ROOT}/public/models/equipment', exist_ok=True)
    ok, fail = [], []
    for uid, fname, folder in MODELS:
        dst = f'{ROOT}/public/models/{folder}/{fname}'
        if os.path.exists(dst) and os.path.getsize(dst) > 400:
            print(f'SKIP {fname} (уже есть)')
            ok.append((fname, os.path.getsize(dst)))
            continue
        try:
            meta = json.loads(api(f'https://api.sketchfab.com/v3/models/{uid}').read())
            dl = json.loads(api(f'https://api.sketchfab.com/v3/models/{uid}/download').read())
            url = (dl.get('gltf') or {}).get('url')
            if not url:
                raise RuntimeError('нет gltf.url')
            arc = urllib.request.urlopen(urllib.request.Request(url), timeout=240).read()
            glb = merge_gltf_archive(zipfile.ZipFile(io.BytesIO(arc)))
            with open(dst, 'wb') as f:
                f.write(glb)
            ok.append((fname, len(glb)))
            print(f'OK {fname}: {len(glb)//1024} КБ — {meta.get("name","?")[:50]}')
        except Exception as e:
            fail.append((fname, str(e)[:160]))
            print(f'FAIL {fname}: {str(e)[:160]}')
    print('---')
    print(f'успех: {len(ok)}/{len(MODELS)}' + (f'; ошибки: {fail}' if fail else ''))


if __name__ == '__main__':
    main()
