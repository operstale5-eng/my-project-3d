#!/usr/bin/env python3
"""Конвертация GLB: KHR_materials_pbrSpecularGlossiness → стандартный
metallic-roughness. three.js r186 не поддерживает это устаревшее
расширение — деревья Node_Art рендерились БЕЛЫМИ (текстуры лились в
старый слот diffuseTexture, а не в baseColorTexture).
Стратегия для листвы/коры (точный глянец не важен):
  - diffuseTexture → baseColorTexture (как есть)
  - diffuseFactor → baseColorFactor
  - specularGlossinessTexture отбрасываем
  - roughnessFactor=0.85, metallicFactor=0
"""
import json, struct, sys, os

def read_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    assert data[:4] == b'glTF', 'не GLB'
    off = 12
    chunks = []
    while off < len(data):
        clen, ctype = struct.unpack('<II', data[off:off+8])
        chunks.append((ctype, data[off+8:off+8+clen]))
        off += 8 + clen
    jchunk = next(c for t, c in chunks if t == 0x4E4F534A)
    bchunk = next(c for t, c in chunks if t == 0x004E4942)
    return json.loads(jchunk), bytearray(bchunk)

def write_glb(path, j, buf):
    jdata = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    jdata += b' ' * ((4 - len(jdata) % 4) % 4)          # pad пробелами
    buf_p = bytes(buf) + b'\x00' * ((4 - len(buf) % 4) % 4)
    total = 12 + 8 + len(jdata) + 8 + len(buf_p)
    out = struct.pack('<III', 0x46546C67, 2, total)
    out += struct.pack('<II', len(jdata), 0x4E4F534A) + jdata
    out += struct.pack('<II', len(buf_p), 0x004E4942) + buf_p
    with open(path, 'wb') as f:
        f.write(out)

EXT = 'KHR_materials_pbrSpecularGlossiness'

def convert(path):
    j, buf = read_glb(path)
    used = j.get('extensionsUsed', [])
    req = j.get('extensionsRequired', [])
    if EXT not in used and EXT not in req:
        print(f"{os.path.basename(path)}: расширения нет, пропуск")
        return
    n = 0
    for m in j.get('materials', []):
        ext = (m.get('extensions') or {}).get(EXT) or m.get(EXT)
        if not ext:
            continue
        pbr = m.setdefault('pbrMetallicRoughness', {})
        if 'diffuseTexture' in ext:
            pbr['baseColorTexture'] = dict(ext['diffuseTexture'])
        if 'diffuseFactor' in ext:
            pbr['baseColorFactor'] = ext['diffuseFactor']
        pbr['roughnessFactor'] = 0.85
        pbr['metallicFactor'] = 0.0
        if 'extensions' in m:
            m['extensions'].pop(EXT, None)
            if not m['extensions']:
                del m['extensions']
        m.pop(EXT, None)
        n += 1
    for lst_name in ('extensionsUsed', 'extensionsRequired'):
        lst = j.get(lst_name, [])
        if EXT in lst:
            lst.remove(EXT)
            if lst:
                j[lst_name] = lst
            else:
                j.pop(lst_name, None)
        elif not lst:
            j.pop(lst_name, None)
    write_glb(path, j, buf)
    print(f"{os.path.basename(path)}: {n} материалов сконвертировано "
          f"({os.path.getsize(path)//1048576}MB)")

if __name__ == '__main__':
    base = '/home/z/my-project/public/models/nature'
    for fn in sys.argv[1:]:
        convert(os.path.join(base, fn))
