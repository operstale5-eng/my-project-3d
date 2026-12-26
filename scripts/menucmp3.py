#!/usr/bin/env python3
"""menucmp3.py — полный дифф русских UI-строк бандлов v271 vs v276."""
import re, sys

def strings(path):
    b = open(path, encoding='utf-8', errors='replace').read()
    # декодируем все \uXXXX эскейпы заранее
    b = re.sub(r'\\u([0-9A-Fa-f]{4})', lambda m: chr(int(m.group(1), 16)), b)
    # строки в двойных кавычках и одинарных, содержащие кириллицу, длина>=3
    out = set()
    for m in re.finditer(r'"([^"\\]{2,120})"', b):
        s = m.group(1)
        if re.search(r'[А-Яа-яЁё]', s): out.add(s)
    for m in re.finditer(r"'([^'\\]{2,120})'", b):
        s = m.group(1)
        if re.search(r'[А-Яа-яЁё]', s): out.add(s)
    return out

a = strings('/tmp/menucmp/a271/resources/app.js')
b = strings('/tmp/menucmp/a276/resources/app.js')

gone = sorted(a - b)
new = sorted(b - a)

print('======== ЕСТЬ в v271, НЕТ в v276 (пропало %d строк) ========' % len(gone))
for s in gone:
    print(' -', s)
print()
print('======== ЕСТЬ в v276, НЕТ в v271 (добавилось %d строк) ========' % len(new))
for s in new:
    print(' +', s)
