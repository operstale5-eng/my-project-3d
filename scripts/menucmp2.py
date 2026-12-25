#!/usr/bin/env python3
"""menucmp2.py — детальный контекст пропавших кнопок v271."""
import re

def load(p):
    return open(p, encoding='utf-8', errors='replace').read()

def frag(b, needle, ctx=600, limit=3):
    esc = ''.join('\\u%04X' % ord(c) if ord(c) > 127 else c for c in needle)
    out = []
    for pat in (needle, esc):
        for m in re.finditer(re.escape(pat), b):
            s = max(0, m.start()-ctx); e = min(len(b), m.end()+ctx)
            f = b[s:e]
            f = re.sub(r'\\u([0-9A-Fa-f]{4})', lambda m: chr(int(m.group(1),16)), f)
            f = f.replace('\n', ' ')
            out.append(f)
            if len(out) >= limit: return out
    return out

a271 = load('/tmp/menucmp/a271/resources/app.js')
a276 = load('/tmp/menucmp/a276/resources/app.js')

print('======== v271: ОНЛАЙН ========')
for f in frag(a271, 'ОНЛАЙН'):
    print('---'); print(f)
print()
print('======== v271: КООП / КО-ОП / кооп ========')
for n in ('КООП', 'КО-ОП', 'кооп', 'КООПЕРАТИВ'):
    for f in frag(a271, n, limit=2):
        print(f'--- ({n})'); print(f)
print()
print('======== v271: вторая НАЧАТЬ МАТЧ ========')
for i, f in enumerate(frag(a271, 'НАЧАТЬ МАТЧ')):
    print(f'--- #{i}'); print(f)
