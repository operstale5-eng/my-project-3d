#!/usr/bin/env python3
"""v249_3_texmem_props.py — бюджет текстур (декодированные RGBA + мипы)
всех мировых моделей из WORLD_PROP_DEFS (props.ts): ищет «тяжеловесов»,
из-за которых переполняется видеопамять («выкидывает из игры»).
python -I scripts/v249_3_texmem.py — то же для новых моделей v249.3."""
import glob
import os
import re
import sys

R = '/home/z/my-project'
src_tm = open(f'{R}/scripts/v249_3_texmem.py', encoding='utf-8').read()
ns = {}
exec(src_tm[:src_tm.index('files = sys.argv[1:]')], ns)   # только функции разбора GLB
audit = ns['audit']
src = open(f'{R}/src/lib/game/props.ts', encoding='utf-8').read()
defs = re.findall(r"\[\s*'([a-z0-9_]+)',\s*'([^']+\.glb)',\s*'([^']+)'", src)
BIG2048 = []
rows = []
for key, file, d in defs:
    f = glob.glob(f'{R}/public/models/{d}/{file}')
    if not f:
        continue
    n, px, tex = audit(f[0])
    rows.append((px * 4 * 1.33 / 1048576, n, key, file, tex))
    if any(max(map(int, t.split('x'))) > 1024 for t in tex): BIG2048.append((key, file, d))
rows.sort(reverse=True)
tot = sum(r[0] for r in rows)
for mb, n, key, file, tex in rows:
    if mb >= 40 or '-v' in sys.argv:
        print(f'{mb:7.0f} МБ  {n:3d} текстур  {key:20} {file}  {" ".join(sorted(set(tex))[:5])}')
print(f'ИТОГО: {tot:.0f} МБ на {len(rows)} моделей; >300 МБ: {sum(r[0] for r in rows if r[0] > 300):.0f} МБ ({sum(1 for r in rows if r[0] > 300)} шт)')
print('СТАРЫЕ С 2048+:', ' '.join(f'{k}:{d}:{f}' for k, f, d in BIG2048 if k not in ('shop_sf','carousel_sf','residential_sf','gasstation_sf','garages_sf')))
