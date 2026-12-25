#!/usr/bin/env python3
# v249.2 аудит 4К-текстур в GLB (точный парсинг glTF JSON → images → WEBP размеры)
import re, struct, glob, json, sys
tot=0; cnt=0; rows=[]
for f in sorted(glob.glob('/home/z/my-project/public/models/*/*.glb')):
    d=open(f,'rb').read()
    if d[:4]!=b'glTF': continue
    cl=struct.unpack('<I',d[12:16])[0]
    try:
        j=json.loads(d[20:20+cl].decode('utf-8'))
    except Exception:
        continue  # кривой JSON — не наш случай (новые модели чистые)
    bvs=j.get('bufferViews',[])
    for im in j.get('images',[]):
        bvi=im.get('bufferView')
        if bvi is None or bvi>=len(bvs): continue
        bv=bvs[bvi]
        off=28+cl+(bv.get('byteOffset',0))
        m=re.search(rb'WEBPVP8X', d[off:off+64]) or re.search(rb'WEBPVP8L', d[off:off+64])
        if not m: continue
        i=off+m.start()+8
        try:
            w=1+int.from_bytes(d[i+7:i+10],'little'); h=1+int.from_bytes(d[i+10:i+13],'little')
        except Exception: continue
        if max(w,h)>2048:
            mb=w*h*4*1.333/1048576
            tot+=mb; cnt+=1
            rows.append((f.split('models/')[1], w, h, round(mb,1)))
print('ТОЧНО: 4К-текстур', cnt, 'шт | GPU ≈', round(tot/1024,2), 'ГБ')
for r in sorted(rows,key=lambda x:-x[3])[:18]: print(' ', r)
