#!/usr/bin/env python3
# v298: убрать случайные скамейки/стулья у жилых домов по всей карте
# (репорт юзера: «почему скамейки разбросаны по всей карте где они не
# нужны»). v287 вешала до 60 лавок + 20 стульев на фасады домов во всех
# деревнях — теперь лавки остаются ТОЛЬКО в кураторских местах
# (променад санатория, парк «ЛУЧ», площадка купола, маяк, остановки),
# которые ставит world.ts через NEW_SPOTS + 4 точки bench_sf ниже.
import io

P = 'src/lib/game/game.ts'
src = io.open(P, encoding='utf-8').read().split('\n')

start = next(i for i, l in enumerate(src) if "worldPropReady('bench6_sf')" in l)
# конец блока: строка с sofa_sf 210 420 и закрывающая скобка
sofa2 = next(i for i, l in enumerate(src) if "putW('sofa_sf', 210, 420" in l)
close = sofa2 + 1
assert src[close].strip() == '}', src[close]

new = [
    '        // v298 «СКАМЕЙКИ ТОЛЬКО ПО МЕСТУ» (репорт юзера: «почему',
    '        // скамейки разбросаны по всей карте где они не нужны»):',
    '        // блок v287, вешавший до 60 лавок и 20 стульев на фасады',
    '        // домов во всех деревнях, СНЯТ. Лавки остаются только там,',
    '        // где они по смыслу: променад санатория, парк «ЛУЧ»,',
    '        // площадка купола, маяк, остановки (NEW_SPOTS + 4 bench_sf',
    '        // ниже). Диваны — свалка и гаражный двор (классика дворов).',
    "        putW('sofa_sf', -600, 96, 1.0, 0.4, { dry: true })",
    "        putW('sofa_sf', 210, 420, 1.0, 2.2, { dry: true })",
]
out = src[:start] + new + src[close + 1:]
io.open(P, 'w', encoding='utf-8').write('\n'.join(out))
print('removed', close - start + 1, 'lines (', start + 1, '-', close + 1, '), inserted', len(new))
for i in range(start - 3, start + len(new) + 3):
    print(i + 1, out[i])
