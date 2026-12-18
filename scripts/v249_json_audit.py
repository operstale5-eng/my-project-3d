#!/usr/bin/env python3
# v249.2: аудит JSON-чанков GLB (raw_decode — быстрый, без перебора)
import struct, glob, json
dec = json.JSONDecoder()
bad=[]; good=0
for f in sorted(glob.glob('/home/z/my-project/public/models/*/*.glb')):
    d=open(f,'rb').read()
    if d[:4]!=b'glTF': continue
    cl=int.from_bytes(d[12:16],'little')
    try:
        s=d[20:20+cl].decode('utf-8')
    except Exception:
        bad.append((f,'не-utf8')); continue
    try:
        obj,end=dec.raw_decode(s)
        # после end допускаются только пробелы
        if s[end:].strip():
            bad.append((f.split('models/')[1], f'хвост {len(s[end:])}Б'))
        else:
            good+=1
    except Exception as e:
        bad.append((f.split('models/')[1], f'parse-fail'))
print('чистых:', good, '| с хвостом/кривых:', len(bad))
for b in bad: print(' ', b)
