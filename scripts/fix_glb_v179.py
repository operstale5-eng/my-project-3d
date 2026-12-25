#!/usr/bin/env python3
"""v179-DEPLOY: чинилка кривых GLB + подготовка к сжатию.
Проблема: 13 weapons/anim GLB имеют images без bufferView/uri
(кривые исходники-миксы) и/или мусор после JSON — gltf-transform
падает «Missing resource URI or buffer view» даже на prune.
Игра (three.js) их грузит, поэтому ЧИНИМ, а не выбрасываем:
  1) images без данных → подставляем 1×1 серый PNG (все ссылки
     материалов остаются валидными, вид — как был);
  2) JSON с хвостом («Extra data») → парсим префикс до последней '}';
  3) пересборка: [JSON-чанк][BIN-чанк] по спецификации glTF 2.0.
Выход: <out> — валидный GLB, готовый к gltf-transform."""
import json, struct, sys, zlib

def parse_glb(path):
    data = open(path, 'rb').read()
    off = 12
    chunks = []
    while off + 8 <= len(data):
        clen, ctype = struct.unpack('<II', data[off:off+8])
        chunks.append((ctype, data[off+8:off+8+clen]))
        step = 8 + clen + (4 - clen % 4) % 4
        off += step
    return chunks

def parse_json_lenient(payload):
    """JSON с хвостом: обрезаем до парного '}' на верхнем уровне."""
    try:
        return json.loads(payload.decode('utf-8'))
    except json.JSONDecodeError:
        s = payload.decode('utf-8', errors='replace')
        depth, end = 0, -1
        in_str, esc = False, False
        for i, ch in enumerate(s):
            if esc: esc = False; continue
            if ch == '\\': esc = True; continue
            if ch == '"': in_str = not in_str; continue
            if in_str: continue
            if ch == '{': depth += 1
            elif ch == '}':
                depth -= 1
                if depth == 0: end = i
        if end > 0:
            return json.loads(s[:end+1])
        raise

def make_png_1px(rgb=(128, 128, 128)):
    """минимальный валидный PNG 1×1"""
    def chunk(tag, body):
        c = tag + body
        return struct.pack('>I', len(body)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', 1, 1, 8, 2, 0, 0, 0)  # 1x1, 8bit, truecolor
    raw = zlib.compress(bytes([0, rgb[0], rgb[1], rgb[2]]))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr)
            + chunk(b'IDAT', raw) + chunk(b'IEND', b''))

def fix_glb(src_path, dst_path):
    chunks = parse_glb(src_path)
    jchunk = next(p for t, p in chunks if t == 0x4E4F534A)
    bchunk = next((p for t, p in chunks if t == 0x004E4942), b'')
    js = parse_json_lenient(jchunk)
    bin_data = bytearray(bchunk)
    bviews = js.setdefault('bufferViews', [])
    buf_idx = 0  # glTF: первый buffer = BIN-чанк

    png = make_png_1px()
    fixed = 0
    for img in js.get('images', []):
        if img.get('uri') is None and img.get('bufferView') is None:
            # добавляем PNG в конец BIN (выравнивание 4)
            pad = (4 - len(bin_data) % 4) % 4
            bin_data += b'\x00' * pad
            offset = len(bin_data)
            bin_data += png
            bviews.append({'buffer': buf_idx, 'byteOffset': offset, 'byteLength': len(png)})
            img['bufferView'] = len(bviews) - 1
            img['mimeType'] = 'image/png'
            img.pop('uri', None)
            fixed += 1

    # сборка GLB
    js_bytes = json.dumps(js, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    js_pad = (4 - len(js_bytes) % 4) % 4
    js_bytes += b' ' * js_pad
    bin_pad = (4 - len(bin_data) % 4) % 4
    bin_out = bytes(bin_data) + b'\x00' * bin_pad
    total = 12 + 8 + len(js_bytes) + 8 + len(bin_out)
    out = struct.pack('<III', 0x46546C67, 2, total)
    out += struct.pack('<II', len(js_bytes), 0x4E4F534A) + js_bytes
    out += struct.pack('<II', len(bin_out), 0x004E4942) + bin_out
    open(dst_path, 'wb').write(out)
    return fixed, len(js.get('images', [])), len(out)

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    fixed, total_imgs, size = fix_glb(src, dst)
    print(f'{src}: починено images {fixed}/{total_imgs}, GLB {size/1048576:.1f} МБ')
