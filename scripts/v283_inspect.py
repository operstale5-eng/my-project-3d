#!/usr/bin/env python3
# v283_inspect.py — инспекция GLB: меши/скины/анимации/габариты/материалы.
# Для новых стволов из upload/ и свежескачанных моделей.
import struct, json, sys, os

def inspect(path):
    raw = open(path, 'rb').read()
    if raw[:4] != b'glTF':
        print(f'{os.path.basename(path)}: НЕ GLB'); return
    jl = struct.unpack('<I', raw[12:16])[0]
    txt = raw[20:20+jl].decode('utf-8', 'ignore')
    try:
        j = json.loads(txt)
    except Exception:
        j = json.JSONDecoder().raw_decode(txt)[0]
    anims = [a.get('name', '?') for a in j.get('animations', [])]
    skins = len(j.get('skins', []))
    meshes = len(j.get('meshes', []))
    mats = [m.get('name', '?') for m in j.get('materials', [])][:12]
    nodes = len(j.get('nodes', []))
    imgs = len(j.get('images', []))
    # габариты по accessors позиций (мин/макс из minMax)
    total_v = 0
    for acc in j.get('accessors', []):
        if acc.get('type') == 'VEC3' and acc.get('max') and len(acc.get('max', [])) == 3 and 'POSITION' in str(acc.get('name', '')):
            pass
    print(f'{os.path.basename(path)}: {os.path.getsize(path)//1024//1024} МБ | мешей {meshes} | узлов {nodes} | скинов {skins} | текстур {imgs}')
    print(f'  анимации ({len(anims)}): {[a[:34] for a in anims[:14]]}')
    print(f'  материалы: {mats[:10]}')

if __name__ == '__main__':
    for p in sys.argv[1:]:
        inspect(p)
