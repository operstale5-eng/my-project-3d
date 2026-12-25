#!/usr/bin/env python3
"""menucmp.py — сравнение строк меню в бандлах v271 vs v276 (app.js из ASAR)."""
import re, sys

def load(p):
    return open(p, encoding='utf-8', errors='replace').read()

def find_ru(bundle, needle_ru, ctx=120):
    """ищем русский текст: как сырой юникод или как uXXXX-эскейпы"""
    esc = ''.join('\\u%04X' % ord(c) if ord(c) > 127 else c for c in needle_ru)
    out = []
    for pat in (needle_ru, esc):
        for m in re.finditer(re.escape(pat), bundle):
            s = max(0, m.start()-ctx); e = min(len(bundle), m.end()+ctx)
            frag = bundle[s:e]
            # декодируем эскейпы для читаемости
            frag = re.sub(r'\\u([0-9A-Fa-f]{4})', lambda m: chr(int(m.group(1),16)), frag)
            out.append(frag)
    return out

a271 = load('/tmp/menucmp/a271/resources/app.js')
a276 = load('/tmp/menucmp/a276/resources/app.js')

for label, needle in [
    ('шапка OFFLINE', 'OFFLINE BATTLE ROYALE'),
    ('кнопка НАЧАТЬ МАТЧ', 'НАЧАТЬ МАТЧ'),
    ('кнопка КО ОП (P2P)', 'КО ОП'),
    ('кнопка ОНЛАЙН', 'ОНЛАЙН'),
    ('панель АРСЕНАЛ', 'АРСЕНАЛ'),
    ('панель СТАТИСТИКА', 'СТАТИСТИКА'),
    ('панель МОДУЛИ', 'МОДУЛИ ОРУЖИЯ'),
    ('версия ЛОСЬ', 'ЛОСЬ'),
    ('кнопка ЗИМНИЙ МИР', 'ЗИМНИЙ МИР'),
    ('кнопка СВОБОДНЫЙ МИР', 'СВОБОДНЫЙ МИР'),
]:
    n1 = len(find_ru(a271, needle)); n2 = len(find_ru(a276, needle))
    print(f'{label:28s} v271: {n1:3d}  v276: {n2:3d}  {"!!!" if n1 != n2 else ""}')

print()
# версии в шапке
for name, b in (('v271', a271), ('v276', a276)):
    hits = find_ru(b, 'OFFLINE BATTLE ROYALE', ctx=40)
    for h in hits[:2]:
        print(name, 'шапка:', h.replace('\n',' ')[:160])
    print()
