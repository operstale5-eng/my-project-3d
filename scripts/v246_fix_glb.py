#!/usr/bin/env python3
# v246_fix_glb.py — ПЕРЕСБОРКА небесных GLB с ПРАВИЛЬНОЙ вставкой
# текстуры. В v245 текстура клалась отдельным «buffer 1» — но в GLB
# BIN-чанк обслуживает ТОЛЬКО buffer 0 (спец. glTF 2.0: буферы с
# индексом >0 обязаны иметь uri — внешние файлы). Загрузчик не мог
# прочитать текстуру → луна рендерилась материалом-заглушкой, купол —
# без панорамы. Теперь: draco-bin + jpg ОДНИМ буфером, картинка —
# bufferView со смещением после геометрии (выравнивание по 4 байта).
import json, os, struct

def assemble(gltf_path, bin_path, jpg_path, out_path):
    d = json.load(open(gltf_path, encoding='utf-8'))
    bin_data = open(bin_path, 'rb').read()
    jpg = open(jpg_path, 'rb').read()
    assert len(bin_data) == d['buffers'][0]['byteLength'], 'bin не совпадает с json'
    # единый буфер: геометрия, выравнивание, текстура
    blob = bytearray(bin_data)
    while len(blob) % 4:
        blob.append(0)
    tex_off = len(blob)
    blob.extend(jpg)
    while len(blob) % 4:
        blob.append(0)
    # картинка — bufferView В БУФЕРЕ 0 (единственном)
    bvid = len(d['bufferViews'])
    d['bufferViews'].append({'buffer': 0, 'byteOffset': tex_off, 'byteLength': len(jpg)})
    d['images'] = [{'mimeType': 'image/jpeg', 'bufferView': bvid}]
    d['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(d, ensure_ascii=False).encode('utf-8')
    js += b' ' * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    out = struct.pack('<4sII', b'glTF', 2, total)
    out += struct.pack('<I4s', len(js), b'JSON') + js
    out += struct.pack('<I4s', len(blob), b'BIN\x00') + bytes(blob)
    open(out_path, 'wb').write(out)
    print(f'{os.path.basename(out_path)}: {total} байт | текстура @ {tex_off} ({len(jpg)} байт)')

assemble('/tmp/w246/moon_ld.gltf', '/tmp/w246/moon_low.bin', '/tmp/w246/moon_2k.jpg',
         '/home/z/my-project/public/models/sky/moon.glb')
assemble('/tmp/w246/milky_draco.gltf', '/tmp/w246/milky_bin.bin', '/tmp/w246/milky_2k.jpg',
         '/home/z/my-project/public/models/sky/milkyway.glb')
