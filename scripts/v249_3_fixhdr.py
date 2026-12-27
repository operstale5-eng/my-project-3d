#!/usr/bin/env python3
"""v249_3_fixhdr.py — ремонт GLB, склеенных упаковщиком v249_3 с двойным
заголовком (12 лишних байт «glTF» перед настоящим заголовком) и
пересчёт длины в заголовке. python -I scripts/v249_3_fixhdr.py <каталог>"""
import os
import struct
import sys

RAW = sys.argv[1] if len(sys.argv) > 1 else '/home/z/my-project/sf_raw/v249_3'
fixed = 0
for f in sorted(os.listdir(RAW)):
    if not f.endswith('.glb'):
        continue
    p = os.path.join(RAW, f)
    d = open(p, 'rb').read()
    if d[:4] != b'glTF':
        print('[не GLB?]', f, d[:8])
        continue
    # баг упаковщика: [hdr 12 байт][длина 4 байта][НАСТОЯЩИЙ GLB с 16-го байта]
    if d[16:20] == b'glTF':
        d = d[16:]
        fixed += 1
    elif d[12:16] == b'glTF':
        d = d[12:]
        fixed += 1
    d = bytearray(d)
    struct.pack_into('<I', d, 8, len(d))
    open(p, 'wb').write(d)
print('исправлено заголовков:', fixed)
