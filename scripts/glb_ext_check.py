#!/usr/bin/env python3
"""Диагностика: какие GLB сжаты (Draco/meshopt/WebP-расширения),
а какие — оригинальные несжатые. Использование:
python3 glb_ext_check.py файл1.glb файл2.glb ..."""
import json, struct, sys

def exts(path):
    data = open(path, 'rb').read()
    if data[:4] != b'glTF':
        return ['НЕ GLB']
    off = 12
    while off + 8 <= len(data):
        clen, ctype = struct.unpack('<II', data[off:off + 8])
        if ctype == 0x4E4F534A:
            js = json.loads(data[off + 8:off + 8 + clen])
            return js.get('extensionsUsed', [])
        off += 8 + clen
    return []

for p in sys.argv[1:]:
    e = exts(p)
    print(f"{p}: {','.join(e) if e else 'оригинал (несжатый)'}")
