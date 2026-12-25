#!/usr/bin/env python3
"""v275_anim_dl.py — скачать 2 скачиваемые анимационные модели (CC-BY):
- Exo SCUBA Swimming Loop (плавание персонажа)
- Bearded man Low poly animated (10 анимаций)
Слить gltf-архив в GLB (как v274), вывести: кости (риг!), клипы, размеры.
Решающий вопрос: mixamorig-совместимость (наш риг Swat)."""
import base64, io, json, os, urllib.request, zipfile

TOK = open('/home/z/my-project/.sketchfabtokenc').read().strip()
OUT = '/home/z/my-project/public/models/soldier/anims_sf'
MODELS = [
    ('d7b3331308c446828666e36dc7e58fd6', 'swim_exo_scuba.glb'),
    ('5718a53d18a142f686b1d9f02a637773', 'bearded_man_pack.glb'),
]


def api(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'}), timeout=90)


def merge(zf):
    names = zf.namelist()
    gt = next(n for n in names if n.endswith('.gltf'))
    g = json.loads(zf.read(gt))
    bins = [n for n in names if n.endswith('.bin')]
    blobs = [zf.read(b) for b in bins]
    starts, off = [], 0
    for bl in blobs:
        starts.append(off); off += len(bl)
    blob = b''.join(blobs)
    bin_index = {n: i for i, n in enumerate(bins)}
    for buf in g.get('buffers', []):
        i = bin_index.get(buf.get('uri', ''))
        if i is not None:
            buf['uri'] = None
            bi = g['buffers'].index(buf)
            for bv in g.get('bufferViews', []):
                if bv.get('buffer') == bi:
                    bv['byteOffset'] = bv.get('byteOffset', 0) + starts[i]
                    bv['buffer'] = 0
    g['buffers'] = [{'byteLength': len(blob)}]
    for img in g.get('images', []):
        uri = img.get('uri', '')
        if uri and not uri.startswith('data:') and not img.get('bufferView') and uri in names:
            mime = 'image/png' if uri.lower().endswith('.png') else 'image/jpeg'
            img['uri'] = f'data:{mime};base64,' + base64.b64encode(zf.read(uri)).decode()
    js = json.dumps(g, ensure_ascii=False, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    pad = (4 - len(blob) % 4) % 4
    out = io.BytesIO()
    out.write(b'glTF' + (2).to_bytes(4, 'little'))
    total = 12 + 8 + len(js) + 8 + len(blob) + pad
    out.seek(4); out.write(total.to_bytes(4, 'little'))
    out.seek(0); out.write(b'glTF' + (2).to_bytes(4, 'little') + total.to_bytes(4, 'little'))
    out.write(len(js).to_bytes(4, 'little') + b'JSON' + js)
    out.write((len(blob) + pad).to_bytes(4, 'little') + b'BIN\x00' + blob + b'\x00' * pad)
    return out.getvalue()


def main():
    os.makedirs(OUT, exist_ok=True)
    for uid, fname in MODELS:
        dst = f'{OUT}/{fname}'
        if os.path.exists(dst) and os.path.getsize(dst) > 400:
            print(f'SKIP {fname}')
        else:
            dl = json.loads(api(f'https://api.sketchfab.com/v3/models/{uid}/download').read())
            url = (dl.get('gltf') or {}).get('url')
            arc = urllib.request.urlopen(urllib.request.Request(url), timeout=240).read()
            glb = merge(zipfile.ZipFile(io.BytesIO(arc)))
            open(dst, 'wb').write(glb)
            print(f'OK {fname}: {len(glb)//1024}КБ')
        # инспекция: кости/клипы
        import struct
        data = open(dst, 'rb').read()
        jl = struct.unpack('<I', data[12:16])[0]
        g = json.loads(data[20:20+jl])
        bones = [n.get('name', '?') for n in g.get('nodes', []) if n.get('name')]
        skel = [b for b in bones if not b.startswith('_')]
        anims = [(a.get('name', '?'), a.get('duration', 0)) for a in g.get('animations', [])]
        # скин-кости: узлы, на которые ссылаются skins.joints
        joints = set()
        for sk in g.get('skins', []):
            for j in sk.get('joints', []):
                if j is not None and j < len(g.get('nodes', [])):
                    joints.add(g['nodes'][j].get('name', '?'))
        mixamo = [j for j in joints if 'mixamorig' in j.lower()]
        print(f'  joints: {len(joints)} | mixamorig: {len(mixamo)} | анимации: {anims}')
        print(f'  примеры костей: {sorted(joints)[:10]}')
        channels = 0
        for a in g.get('animations', []):
            channels += len(a.get('channels', []))
        print(f'  всего каналов анимации: {channels}')


if __name__ == '__main__':
    main()
