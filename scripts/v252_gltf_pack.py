#!/usr/bin/env python3
"""v252_gltf_pack.py — склеить рассыпной glTF (scene.gltf + scene.bin +
textures/) из sf_raw/v252/<key>_x в единый .glb: все URI (buffers,
images) вкладываются как bufferView с правильным mimeType.
python -I scripts/v252_gltf_pack.py"""
import json
import os
import struct
import sys

MIME = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
        '.webp': 'image/webp', '.bin': 'application/octet-stream'}


def pack(src_dir, out_path):
    # найти .gltf
    gltf = None
    for root, _dirs, files in os.walk(src_dir):
        for f in files:
            if f.lower().endswith('.gltf'):
                gltf = os.path.join(root, f)
                break
        if gltf:
            break
    if not gltf:
        print('нет .gltf в', src_dir)
        return False
    base = os.path.dirname(gltf)
    js = json.load(open(gltf, encoding='utf-8'))

    # все бинарные блобы: сначала существующие bufferView (JSON-only
    # glb их не имеет — но на случай data:), затем новые файлы
    blobs = []          # [(bytes, mimeType)] — новые bufferView

    def add_file(rel):
        p = os.path.normpath(os.path.join(base, rel))
        if not os.path.exists(p):
            # попробовать без папки (textures/x.png при rel texture/…)
            alt = os.path.join(base, os.path.basename(rel))
            if os.path.exists(alt):
                p = alt
            else:
                raise FileNotFoundError(rel)
        ext = os.path.splitext(p)[1].lower()
        with open(p, 'rb') as f:
            data = f.read()
        blobs.append((data, MIME.get(ext, 'application/octet-stream')))
        return len(blobs) - 1

    # buffers: все URI → нулевой общий BIN (каждый свой chunk нельзя,
    # у GLB один BIN) — собираем в один бинарь, запоминаем смещения
    bin_parts = []
    bin_len = 0
    for b in js.get('buffers', []):
        uri = b.get('uri', '')
        if uri.startswith('data:'):
            import base64
            data = base64.b64decode(uri.split(',', 1)[1])
        else:
            p = os.path.normpath(os.path.join(base, uri))
            if not os.path.exists(p):
                p = os.path.join(base, os.path.basename(uri))
            with open(p, 'rb') as f:
                data = f.read()
        b.pop('uri', None)
        # смещение запишем после: bufferView не обязаны идти по порядку
        b['__bin_offset'] = bin_len
        b['__bin_length'] = len(data)
        bin_parts.append(data)
        bin_len += len(data)
        if bin_len % 4:
            pad = 4 - (bin_len % 4)
            bin_parts.append(b'\x00' * pad)
            bin_len += pad

    # bufferViews с uri на файл → новые вложения (это редко; обычно
    # view ссылается на buffer 0). Обрабатываем только images.
    for img in js.get('images', []):
        uri = img.get('uri', '')
        if not uri or uri.startswith('data:'):
            continue
        idx = add_file(uri)
        img.pop('uri', None)
        img['bufferView'] = idx
        img['mimeType'] = blobs[idx][1]

    # bufferViews: смещения в общий BIN по их buffer
    for view in js.get('bufferViews', []):
        bi = view.get('buffer', 0)
        buf = js['buffers'][bi]
        off = view.get('byteOffset', 0)
        view['buffer'] = 0
        view['byteOffset'] = buf.pop('__bin_offset', 0) + off
        # byteLength остаётся

    # вычистить служебные поля буферов
    for b in js.get('buffers', []):
        b.pop('__bin_offset', None)
        b.pop('__bin_length', None)
    # один buffer 0 = BIN-чанк
    if js.get('buffers'):
        js['buffers'] = [{'byteLength': bin_len}]

    # перекладываем новые блобы (изображения) в bufferViews с
    # продолжением общего BIN (GLB: JSON-chunk + один BIN-chunk,
    # новые view добавляются в конец BIN)
    bin_tail = b''.join(bin_parts)
    # новые views (для картинок) — их данные в blobs, но в js они
    # ссылаются по индексу bufferView = позиция в blobs; добавим их
    # в js['bufferViews'] ПЕРЕД images-обработкой было неверно —
    # порядок: views добавляем сюда, индексы = len(старых views)+i
    n_old = len(js.get('bufferViews', []))
    for i, (data, _mt) in enumerate(blobs):
        pad = (4 - len(data) % 4) % 4
        js['bufferViews'].append({
            'buffer': 0,
            'byteOffset': len(bin_tail),
            'byteLength': len(data),
        })
        bin_tail += data + b'\x00' * pad
    # поправить ссылки images на новые индексы
    for img in js.get('images', []):
        if 'bufferView' in img and isinstance(img['bufferView'], int) and img['bufferView'] < len(blobs):
            pass  # уже индекс blobs — пересчитать
    # (индексы blobs уже = n_old + i при добавлении; но мы записали
    # их как позицию в blobs! исправим: img.bufferView был = i в blobs)
    for img in js.get('images', []):
        if 'bufferView' in img and img['bufferView'] < len(blobs) and img.get('mimeType', '').startswith('image'):
            img['bufferView'] = n_old + img['bufferView']

    js['buffers'] = [{'byteLength': len(bin_tail)}]

    js_text = json.dumps(js, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    if len(js_text) % 4:
        js_text += b' ' * (4 - len(js_text) % 4)
    glb = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js_text) + 8 + len(bin_tail))
    glb += struct.pack('<I', len(js_text)) + b'JSON' + js_text
    glb += struct.pack('<I', len(bin_tail)) + b'BIN\x00' + bin_tail
    with open(out_path, 'wb') as f:
        f.write(glb)
    print(f'[ok] {os.path.basename(out_path)}: {len(glb)/1e6:.1f} МБ')
    return True


if __name__ == '__main__':
    RAW = '/home/z/my-project/sf_raw/v252'
    for key in ('rural_house', 'tuas_lighthouse', 'mi8_heli', 'btr80'):
        src = f'{RAW}/{key}_x'
        out = f'{RAW}/{key}.glb'
        if not os.path.isdir(src):
            print(f'[skip] {key}: нет распакованного')
            continue
        if os.path.exists(out) and os.path.getsize(out) > 10000:
            print(f'[cached] {key}')
            continue
        try:
            pack(src, out)
        except Exception as e:  # noqa: BLE001
            print(f'[ERR] {key}: {type(e).__name__} {e}')
