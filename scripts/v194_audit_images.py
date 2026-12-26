#!/usr/bin/env python3
# v194: что за картинки внутри nature-GLB — байты, mimeType, размеры.
# 1×1 серый PNG (~70 байт) от fix_glb_v179 = белые деревья!
import json, struct, os, sys

NATURE_DIR = '/home/z/my-project/public/models/nature'
FILES = {
    'pine_lod2': 'pine_lod2.glb', 'oak_group_lod2': 'oak_group_lod2.glb',
    'birch_lod2': 'birch_lod2.glb', 'bush_lod3': 'bush_lod3.glb',
    'grass_lod': 'grass_lod.glb',
    'pine_lod': 'pine_scan_lod.glb', 'oak_group_lod': 'oak_group_lod.glb',
    'birch_lod': 'birch_scan_lod.glb', 'bush_lod2': 'bush_lod2.glb',
    'oak': 'oak_scan.glb', 'pine': 'pine_scan.glb', 'bush': 'bush_scan.glb',
    'node_oak_wind': 'node_oak_wind.glb', 'node_tree_wind': 'node_tree_wind.glb',
    'oak_wind': 'oak_wind.glb', 'blossom_wind': 'blossom_wind.glb',
}

def img_size(data: bytes, mime: str):
    """габариты картинки по заголовкам PNG/JPEG/WebP"""
    if mime == 'image/png' and data[:8] == b'\x89PNG\r\n\x1a\n':
        w, h = struct.unpack('>II', data[16:24])
        return w, h
    if mime == 'image/jpeg' and data[:2] == b'\xff\xd8':
        i = 2
        while i < len(data) - 9:
            if data[i] != 0xFF: i += 1; continue
            m = data[i+1]
            if m in (0xC0, 0xC1, 0xC2, 0xC3):
                h, w = struct.unpack('>HH', data[i+5:i+9])
                return w, h
            ln = struct.unpack('>H', data[i+2:i+4])[0]
            i += 2 + ln
        return '?', '?'
    if mime == 'image/webp':
        if data[12:16] == b'VP8X':
            w = int.from_bytes(data[24:27], 'little') + 1
            h = int.from_bytes(data[27:30], 'little') + 1
            return w, h
        if data[12:16] in (b'VP8 ', b'VP8L'):
            # VP8L (lossless): биты ширины/высоты в 14-м байте
            if data[12:16] == b'VP8L':
                b = int.from_bytes(data[21:25], 'little')
                return (b & 0x3FFF) + 1, ((b >> 14) & 0x3FFF) + 1
            w = int.from_bytes(data[26:28], 'little') & 0x3FFF
            h = int.from_bytes(data[28:30], 'little') & 0x3FFF
            return w, h
        return 'webp?', '?'
    if mime == 'image/ktx2':
        return 'KTX2', '-'
    return '?', '?'

for key, fn in FILES.items():
    p = os.path.join(NATURE_DIR, fn)
    if not os.path.exists(p):
        print(f"{key}: НЕТ ФАЙЛА"); continue
    data = open(p, 'rb').read()
    jlen = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20+jlen])
    bvs = j.get('bufferViews', [])
    imgs = j.get('images', [])
    out = []
    for im in imgs:
        mime = im.get('mimeType', '?')
        if 'bufferView' in im:
            bv = bvs[im['bufferView']]
            off = 20 + jlen + bv.get('byteOffset', 0)
            ln = bv.get('byteLength', 0)
            raw = data[off:off+ln]
            w, h = img_size(raw, mime)
            out.append(f"{ln//1024}КБ {w}x{h} {mime.split('/')[-1]}")
        elif 'uri' in im:
            out.append(f"uri:{im['uri'][:20]}")
    print(f"{key}: {', '.join(out) if out else 'НЕТ КАРТИНОК'}")
