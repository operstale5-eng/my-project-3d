#!/usr/bin/env python3
"""cmp_menus.py — сравнить декодированные UI-строки бандлов v268 и v277.
python3 -I scripts/cmp_menus.py"""
import codecs, re, subprocess, sys

def load(path):
    s = open(path, encoding='utf-8', errors='replace').read()
    # декодируем \uXXXX в символы
    try:
        s = codecs.decode(s, 'unicode_escape')
        # unicode_escape портит не-ASCII байты; лучше точечная замена
    except Exception:
        pass
    return s

def load2(path):
    s = open(path, encoding='utf-8', errors='replace').read()
    return re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), s)

# v277: собираем из текущего бандла? Бандл ещё не собран — возьмём исходник MainMenu.tsx
v268 = load2('/home/z/my-project/_cmp/v268x/resources/app.js')
v277 = open('/home/z/my-project/src/components/game/MainMenu.tsx', encoding='utf-8').read()

def strings(js):
    """все строковые литералы с кириллицей"""
    out = set()
    for m in re.finditer(r'"([^""]*[\u0400-\u04FF][^""]*)"', js):
        t = m.group(1)
        if len(t) >= 3 and any('А' <= c <= 'я' or c == ' ' for c in t):
            out.add(t.strip())
    return out

s268 = strings(v268)
s277 = strings(v277)
print('=== строк с кириллицей: v268 =', len(s268), '| v277-исходник =', len(s277))
print()
print('=== ЕСТЬ в v268, НЕТ в v277 (пропало из меню):')
for t in sorted(s268 - s277):
    print('  -', t)
print()
print('=== ЕСТЬ в v277, НЕТ в v268 (новое):')
for t in sorted(s277 - s268):
    print('  +', t)
