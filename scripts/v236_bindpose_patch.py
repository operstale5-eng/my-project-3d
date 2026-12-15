#!/usr/bin/env python3
# v236_bindpose_patch.py — одноразовая правка weapons3d.ts: убрать запечку
# скиннинга bakeSkinIntoVertices (киты v234 стоят в кадре анимации, а не в
# bind-позе) и заменить шаг 0 в bakeFpsGun. Запуск: python3 scripts/v236_bindpose_patch.py
import sys

p = '/home/z/my-project/src/lib/game/weapons3d.ts'
lines = open(p, encoding='utf-8').read().split('\n')
if not any(l.startswith('function bakeSkinIntoVertices(') for l in lines):
    print('уже применено'); sys.exit(0)
f = next(i for i, l in enumerate(lines) if l.startswith('function bakeSkinIntoVertices('))
s = f
while not lines[s].startswith('/**'):
    s -= 1
e = next(i for i, l in enumerate(lines) if l.startswith('function bakeFpsGun('))
assert s < f < e, (s, f, e)
del lines[s:e]
# шаг 0 внутри bakeFpsGun: от строки с "// 0)" до строки root.updateMatrixWorld(true) после неё
k = next(i for i, l in enumerate(lines) if l.startswith('function bakeFpsGun('))
a = next(i for i in range(k, k + 12) if lines[i].lstrip().startswith('// 0)'))
b = next(i for i in range(a, a + 14) if lines[i].strip() == 'root.updateMatrixWorld(true)')
new = '''    // 0) v236 «BIND-ПОЗА»: скиннинг НЕ применяется. Киты v234 пришли
    // со скелетом, стоящим в случайном кадре анимации (у М416 магазин
    // оторван от ресивера, руки UZI разлетаются на километры), а
    // собранный ствол — это геометрия мешей как есть: запечка скина
    // по матрицам костей и разносила детали. Квантованные позиции и
    // нормали переводятся в Float32 (dequantizeGeometry)
    root.traverse(o => {
      const sm = o as THREE.SkinnedMesh
      if (sm.isMesh) dequantizeGeometry(sm)
    })'''.split('\n')
lines[a:b] = new
open(p, 'w', encoding='utf-8').write('\n'.join(lines))
print(f'удалены строки {s + 1}..{e}, шаг 0 переписан (строки {a + 1}..{a + len(new)})')
