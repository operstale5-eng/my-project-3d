#!/usr/bin/env python3
"""neu_extract.py — распаковать файлы из resources.neu (Neutralino.js).
Формат: 16 байт заголовка (4×LE32: 4, jsonLen, jsonLen-4, jsonLen-10),
затем JSON-манифест {"files": {...}} с ВЛОЖЕННЫМИ папками ("files" без "size").
Все offsets — от единой базы данных (конец манифеста + padding; база
подбирается по SHA256 первого файла из integrity-поля).

python3 -I scripts/neu_extract.py <resources.neu> <outdir> [подстрока-фильтр]"""
import json, os, sys, struct, hashlib

src, out = sys.argv[1], sys.argv[2]
filt = sys.argv[3] if len(sys.argv) > 3 else ''
os.makedirs(out, exist_ok=True)

fh = open(src, 'rb')
hdr = struct.unpack('<4I', fh.read(16))
assert hdr[0] == 4, 'неизвестный формат'
fh.seek(16)
txt = fh.read(hdr[1]).decode('utf-8', errors='replace')
meta = json.loads(txt[:txt.rfind('}') + 1])

# плоский список файлов из вложенных папок
flat = {}

def walk(node, prefix=''):
    for name, v in node.items():
        if 'files' in v and 'size' not in v:
            walk(v['files'], prefix + name + '/')
        else:
            flat[prefix + name] = v

walk(meta['files'])
items = sorted(flat.items(), key=lambda kv: int(kv[1]['offset']))

# база данных: перебор вокруг конца манифеста, сверка SHA256 первого файла
first = items[0][1]
want = first['integrity']['hash'] if 'integrity' in first else None
base = None
if want:
    for cand in range(16 + len(txt.encode('utf-8')) - 8, 16 + len(txt.encode('utf-8')) + 80):
        fh.seek(cand + int(first['offset']))
        if hashlib.sha256(fh.read(first['size'])).hexdigest() == want:
            base = cand
            break
assert base is not None, 'база данных не найдена по SHA256'
print(f'манифест: {len(flat)} файлов | база данных: {base}')

count = 0
for name, info in items:
    if filt and filt not in name:
        continue
    fh.seek(base + int(info['offset']))
    blob = fh.read(info['size'])
    rel = name.lstrip('/')
    dest = os.path.join(out, rel)
    os.makedirs(os.path.dirname(dest) or '.', exist_ok=True)
    with open(dest, 'wb') as o:
        o.write(blob)
    count += 1
    if count <= 8 or count % 250 == 0:
        print(f'{count}: {rel} ({info["size"]} байт)')
print('итого извлечено:', count)
