# v254_apply_wheels.py — вставка нового блока колёс (scripts/v254_wheels_block.ts)
# в src/lib/game/vehicles3d.ts + правка buildVehicleModel. Повторный запуск
# безвреден только на исходном файле (маркеры обязательны).
import re, sys
P = '/home/z/my-project/src/lib/game/vehicles3d.ts'
s = open(P, encoding='utf-8').read()
blk = open('/home/z/my-project/scripts/v254_wheels_block.ts', encoding='utf-8').read()
# 1) убрать sliceGeometry (больше не используется)
if '/** v162: срезать геометрию по индексам вершин' in s:
    a = s.index('/** v162: срезать геометрию по индексам вершин')
    b = s.index('/** kind → GLB в public/models/vehicles')
    s = s[:a] + s[b:]
# 2) блок колёс
a = s.index('  // ---- 3) колёса ----\n')
b = s.index('  const rs = wheels.map(w => w.r).sort((a, b) => a - b)\n')
s = s[:a] + blk + s[b:]
# 3) buildVehicleModel: общее правило рулевых + радиус на группу
a = """    const isFront = ctr.z > front - 1.2 && ctr.z > -0.1
"""
b = """    // v254: рулевые — колёса передних осей в носовой половине (не
    // дальше 1.5 м от самой передней оси: у БТР-80 рулят 1-я и 2-я
    // оси — как у настоящей машины; прежнее «ближе 1.2 м к краю
    // кузова» оставляло БТР без рулевых вовсе)
    const isFront = ctr.z > frontAxleZ - 1.5 && ctr.z > 0.1
"""

if a in s: s = s.replace(a, b)
a = """  const front = bb.max.z
"""
b = """  const front = bb.max.z
  // v254: самая передняя ось — по z колёс
  let frontAxleZ = -Infinity
  for (const w of proto.wheels) if (w.ctr.z > frontAxleZ) frontAxleZ = w.ctr.z
"""

if a in s and 'frontAxleZ' not in s: s = s.replace(a, b)
a = """    wheelGroup.position.copy(ctr)
    if (isFront) {
"""
b = """    wheelGroup.position.copy(ctr)
    // v254: радиус этого колеса — физика ставит его на землю и крутит по нему
    wheelGroup.userData.wheelR = w.r
    if (isFront) {
"""

if a in s: s = s.replace(a, b)
open(P, 'w', encoding='utf-8').write(s)
print('ok', len(s.splitlines()), 'строк')
