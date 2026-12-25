#!/usr/bin/env python3
"""v244_glb_images.py — что реально лежит в images[] GLB: заявленный mimeType,
сигнатура байтов (RIFF/WEBP, PNG, JPEG) и реальные размеры.
Запуск: python3 -I scripts/v244_glb_images.py <file.glb> [...]"""
import json
import struct
import sys


def webp_size(b):
    if b[12:16] == b'VP8 ':
        w, h = struct.unpack('<HH', b[26:30])
        return w & 0x3FFF, h & 0x3FFF
    if b[12:16] == b'VP8L':
        bits = struct.unpack('<I', b[21:25])[0]
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    if b[12:16] == b'VP8X':
        w = 1 + (b[24] | b[25] << 8 | b[26] << 16)
        h = 1 + (b[27] | b[28] << 8 | b[29] << 16)
        return w, h
    return None


for path in sys.argv[1:]:
    raw = open(path, 'rb').read()
    magic, ver, length = struct.unpack('<III', raw[:12])
    off = 12
    js = None
    bin_ = b''
    while off < length:
        clen, ctype = struct.unpack('<II', raw[off:off + 8])
        chunk = raw[off + 8:off + 8 + clen]
        if ctype == 0x4E4F534A:
            js = json.loads(chunk)
        else:
            bin_ = chunk
        off += 8 + clen
    print('==', path, 'glb' if magic == 0x46546C67 else 'НЕ GLB', 'версия', ver, 'байт', length)
    print('  extensionsUsed', js.get('extensionsUsed'), 'required', js.get('extensionsRequired'))
    for i, im in enumerate(js.get('images', [])):
        bv = js['bufferViews'][im['bufferView']]
        b = bin_[bv['byteOffset']:bv['byteOffset'] + bv['byteLength']]
        sig = b[:4]
        if sig == b'RIFF':
            kind = 'WEBP' if b[8:12] == b'WEBP' else 'RIFF?'
            size = webp_size(b)
        elif sig == b'\x89PNG':
            kind = 'PNG'
            size = struct.unpack('>II', b[16:24])
        elif b[:2] == b'\xff\xd8':
            kind = 'JPEG'
            size = '?'
        else:
            kind, size = repr(sig), None
        print(f'  image {i}: mimeType={im.get("mimeType", "-")} факт={kind} {size} {len(b)} байт')
    for i, s in enumerate(js.get('scenes', [])):
        print('  scene', i, s.get('name'), 'узлов:', len(s['nodes']))
    for m in js.get('materials', []):
        e = m.get('emissiveFactor')
        if e or 'KHR_materials_emissive_strength' in m.get('extensions', {}):
            print('  material', m.get('name'), 'emissive', e, 'strength', m.get('extensions', {}).get('KHR_materials_emissive_strength'))
