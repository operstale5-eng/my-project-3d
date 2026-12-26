#!/usr/bin/env python3
"""Диагностика 'кривых' weapons/anim GLB: JSON-хвосты, images без bufferView/uri."""
import json, struct, sys

for path in sys.argv[1:]:
    data = open(path, 'rb').read()
    if data[:4] != b'glTF':
        print(f"{path}: НЕ GLB")
        continue
    total = struct.unpack('<I', data[16:20])[0]  # длина файла из заголовка
    jlen = struct.unpack('<I', data[12:16])[0]
    json_start = 20
    raw = data[json_start:json_start + jlen]
    # хвост после заявленного JSON (Extra data?)
    tail = data[json_start + jlen:]
    try:
        js = json.loads(raw.decode('utf-8'))
    except Exception as e:
        print(f"{path}: JSON битый ({e}); jlen={jlen}, filesize={len(data)}, hdr_total={total}")
        continue
    issues = []
    # корректный ли JSON (обрезан хвост?)
    # хвосты: после JSON-чанка идёт BIN-чанк (0x00_42494E) — норм
    tail_desc = ''
    if len(tail) >= 8:
        bchunk_len = struct.unpack('<I', tail[0:4])[0]
        bchunk_type = tail[4:8]
        if bchunk_type == b'BIN\x00':
            extra_after_bin = tail[8 + bchunk_len:]
            tail_desc = f"BIN {bchunk_len}B"
            if len(extra_after_bin) > 0:
                tail_desc += f" + МУСОР {len(extra_after_bin)}B после BIN"
        else:
            tail_desc = f"не-BIN хвост {len(tail)}B ({bchunk_type!r})"
    imgs = js.get('images', [])
    bad_imgs = 0
    for im in imgs:
        if 'bufferView' not in im and 'uri' not in im:
            bad_imgs += 1
    # bufferview-ы, ссылащиеся за пределы BIN
    bvs = js.get('bufferViews', [])
    print(f"{path}: jlen={jlen}, BIN-хвост: {tail_desc}, images={len(imgs)} (битых {bad_imgs}), "
          f"anims={len(js.get('animations', []))}, meshes={len(js.get('meshes', []))}")
