#!/usr/bin/env python3
# v185 «ФИКС КРИВЫХ weapons/anim GLB» — воссоздание утерянного
# fix_glb_v179.py: (1) JSON-хвосты «Extra data» обрезаем, (2) images
# без bufferView/uri получают 1×1 серый PNG как data-URI. BIN-чанк
# копируется БАЙТ-В-БАЙТ (индексы bufferViews не сдвигаются).
# Использование: python3 fix_anim_glb_v185.py файл.glb [...]
import json, struct, sys, base64

# 1×1 серый PNG (68 байт)
GRAY_PNG = base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ'
    'AAAAC0lEQVR42mP4z8AABQwGGvX/AElFTkSuQmCC'[:0] or ''  # placeholder
) if False else None
# строим корректный 1×1 серый PNG вручную:
import zlib
def make_gray_png() -> bytes:
    def chunk(typ: bytes, data: bytes) -> bytes:
        return struct.pack('>I', len(data)) + typ + data + struct.pack('>I', zlib.crc32(typ + data) & 0xFFFFFFFF)
    ihdr = struct.pack('>IIBBBBB', 1, 1, 8, 0, 0, 0, 0)  # 1×1, gray 8bit
    idat = zlib.compress(b'\x80')  # одна строка фильтра 0 + пиксель 0x80
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr)
            + chunk(b'IDAT', idat) + chunk(b'IEND', b''))

GRAY_URI = 'data:image/png;base64,' + base64.b64encode(make_gray_png()).decode()

def fix(path: str) -> bool:
    data = open(path, 'rb').read()
    if data[:4] != b'glTF':
        print(f'{path}: не GLB — пропуск'); return False
    jlen = struct.unpack('<I', data[12:16])[0]
    raw = data[20:20 + jlen]
    try:
        js, jend = json.JSONDecoder().raw_decode(raw.decode('utf-8', errors='replace'))
        garbage = jlen - jend
    except Exception as e:
        print(f'{path}: JSON не парсится ({e}) — пропуск'); return False
    changed = False
    if garbage > 0:
        print(f'{path}: обрезан JSON-хвост {garbage} байт')
        changed = True
    # битые images
    nfix = 0
    for im in js.get('images', []):
        if 'bufferView' not in im and 'uri' not in im:
            im['uri'] = GRAY_URI
            nfix += 1
            changed = True
    if nfix:
        print(f'{path}: {nfix} images получили серый PNG-заглышку')
    if not changed:
        print(f'{path}: чистый — не трогаем')
        return False
    # пере-упаковка: чистый JSON + исходный BIN байт-в-байт
    new_json = json.dumps(js, separators=(',', ':')).encode('utf-8')
    while len(new_json) % 4:
        new_json += b' '
    bin_hdr = data[20 + jlen:20 + jlen + 8]
    if len(bin_hdr) < 8 or bin_hdr[4:8] != b'BIN\x00':
        print(f'{path}: за JSON-чанком нет BIN — пропуск'); return False
    bin_len = struct.unpack('<I', bin_hdr[0:4])[0]
    bin_data = data[20 + jlen + 8:20 + jlen + 8 + bin_len]
    out = bytearray()
    out += b'glTF' + struct.pack('<II', 2, 12 + 8 + len(new_json) + 8 + len(bin_data))
    out += struct.pack('<II', len(new_json), 0x4E4F534A) + new_json
    out += struct.pack('<II', len(bin_data), 0x004E4942) + bin_data
    open(path, 'wb').write(bytes(out))
    print(f'{path}: переписан, {len(out)} байт (было {len(data)})')
    return True

ok = 0
for p in sys.argv[1:]:
    if fix(p):
        ok += 1
print(f'--- исправлено {ok}/{len(sys.argv) - 1}')
