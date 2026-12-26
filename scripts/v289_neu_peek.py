#!/usr/bin/env python3
# v289_neu_peek.py — проверка содержимого resources.neu БЕЗ распаковки:
# neu = [u32 count][u32 len]×count + [u32 len + bytes]×count (Neutralino
# binary resources format). Ищем имена grass_ph/winter/sapling —
# доказательство, что зип v289 содержит зимний набор и HD-траву.
import struct, sys

path = '/home/z/my-project/download/StalnoyRevers-win_x64_v289.zip'
# neu лежит внутри зипа; читаем ПОТОКОВО (800М не влезают в RAM —
# Killed OOM), парсим только заголовок-таблицу имён и первые данные
import zipfile, io, os
zf = zipfile.ZipFile(path)
# ZipExtFile сам декодирует deflate; читаем первые 4 МБ через read()
raw = zf.open('resources.neu')
buf = raw.read(4 * 1024 * 1024)
f = io.BytesIO(buf)

n = struct.unpack('<I', f.read(4))[0]
print('записей в neu:', n)
name_lens = []
for i in range(n):
    name_lens.append(struct.unpack('<I', f.read(4))[0])
names = []
for ln in name_lens:
    names.append(f.read(ln).decode('utf-8', 'replace'))
hits = [x for x in names if 'grass_ph' in x or 'sapling' in x or 'xmas' in x or 'fir_pack' in x or 'winter' in x.lower()]
print('всего имён прочитано:', len(names))
print('--- проверка зимнего набора + травы ---')
for h in sorted(hits)[:12]:
    print(' ', h)
need = ['grass_ph.glb', 'pine_sapling_s.glb', 'xmas_tree.glb', 'fir_pack.glb']
for nd in need:
    ok = any(nd in x for x in names)
    print(f'{"OK " if ok else "НЕТ"} {nd}')
