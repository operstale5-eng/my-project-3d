#!/usr/bin/env python3
# v249.2 аудит текстур GLB: все 3 формата WebP (VP8/VP8L/VP8X), точные размеры
import struct, glob, json
rows=[]; tot=0; cnt=0; big=0
for f in sorted(glob.glob('/home/z/my-project/public/models/*/*.glb')):
    d=open(f,'rb').read()
    if d[:4]!=b'glTF': continue
    cl=struct.unpack('<I',d[12:16])[0]
    try: j=json.loads(d[20:20+cl].decode('utf-8'))
    except Exception: continue
    bvs=j.get('bufferViews',[])
    for im in j.get('images',[]):
        bvi=im.get('bufferView')
        if bvi is None or bvi>=len(bvs): continue
        bv=bvs[bvi]
        off=28+cl+(bv.get('byteOffset',0))
        if d[off:off+4]!=b'RIFF': continue
        # RIFF(4) size(4) WEBP(4) chunk4CC(4)
        fourcc=d[off+12:off+16]
        p=off+20
        try:
            if fourcc==b'VP8X':
                # VP8X: size(3) flags(4) W(3) H(3)
                w=1+int.from_bytes(d[off+24:off+27],'little'); h=1+int.from_bytes(d[off+27:off+30],'little')
            elif fourcc==b'VP8L':
                b=struct.unpack('>I', d[p:p+4])[0]
                w=(b&0x3FFF)+1; h=((b>>14)&0x3FFF)+1
            elif fourcc==b'VP8 ':
                wh=struct.unpack('<H', d[p+6:p+8])[0]; hh=struct.unpack('<H', d[p+8:p+10])[0]
                w=wh&0x3fff; h=hh&0x3fff
            else: continue
        except Exception: continue
        cnt+=1
        mb=w*h*4*1.333/1048576
        tot+=mb
        if max(w,h)>2048:
            big+=1
            rows.append((f.split('models/')[1],w,h,round(mb)))
print(f'текстур всего: {cnt} | GPU ≈ {round(tot/1024,2)} ГБ')
print(f'БОЛЬШЕ 2048: {big} шт')
for r in sorted(rows,key=lambda x:-x[3]): print(' ',r)
