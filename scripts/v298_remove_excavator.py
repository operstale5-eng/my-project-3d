#!/usr/bin/env python3
# v298: удалить старый процедурный экскаватор из карьера (world.ts).
# Блок 8893..8969 (по репорту юзера «удали старый экскаватор»):
# визуальная группа + коллайдеры убраны, лут-спот сохранён.
import io, sys

P = 'src/lib/game/world.ts'
src = io.open(P, encoding='utf-8').read().split('\n')

start = next(i for i, l in enumerate(src) if '3. ЭКСКАВАТОР на уступе 1' in l)
end = next(i for i, l in enumerate(src) if '4. КОНВЕЙЕР: уступ 1' in l)
# конец блока — строка "      }" перед комментарием конвейера
assert src[end - 2].strip() == '}', src[end - 2]
assert src[end - 1].strip() == '', src[end - 1]
block_end = end - 2  # включительно

new = [
    '      // ---- 3. ЭКСКАВАТОР — v298: старая процедурная машина (v24:',
    '      // гусеницы/дом/стрела/ковш из боксов) СНЯТА по репорту юзера',
    '      // («удали старый экскаватор»). На уступе остаётся новая',
    '      // GLB-модель excavator_sf (v26.2, ставит game.ts). Лут-спот',
    '      // у уступа сохранён — геймплей не меняется.',
    '      lootSpots.push({ x: -430.4, z: 4.7, y: terrainHeight(-430.4, 4.7) + 0.25, tier: \'mid\', inside: false })',
]
out = src[:start] + new + src[block_end + 1:]
io.open(P, 'w', encoding='utf-8').write('\n'.join(out))
print('removed lines', start + 1, '-', block_end + 1, '=', block_end - start + 1, 'lines; inserted', len(new))
print('context:')
for i in range(start - 2, start + len(new) + 3):
    print(i + 1, out[i])
