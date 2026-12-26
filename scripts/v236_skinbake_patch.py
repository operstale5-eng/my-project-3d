#!/usr/bin/env python3
# v236_skinbake_patch.py — возвращает запечку скиннинга bakeSkinIntoVertices
# в weapons3d.ts (убрана скриптом v236_bindpose_patch.py) с исправлением
# v236: веса скина в файлах v234 лежат как u8 normalized, читаются через
# getX/getY/getZ/getW (иначе 0..255 вместо 0..1). Шаг 0 bakeFpsGun снова:
# dequantize → запечка скина (то, что рисует рендер = то, что было в
# файлах до v234). Запуск: python3 scripts/v236_skinbake_patch.py
import subprocess
import sys

p = '/home/z/my-project/src/lib/game/weapons3d.ts'
lines = open(p, encoding='utf-8').read().split('\n')
if any(l.startswith('function bakeSkinIntoVertices(') for l in lines):
    print('уже применено'); sys.exit(0)
head = subprocess.run(['git', '-C', '/home/z/my-project', 'show', 'HEAD:src/lib/game/weapons3d.ts'],
                      capture_output=True, text=True, check=True).stdout.split('\n')
s = next(i for i, l in enumerate(head) if l.startswith('function bakeSkinIntoVertices('))
a = s
while not head[a].startswith('/**'):
    a -= 1
e = next(i for i, l in enumerate(head) if l.startswith('function bakeFpsGun('))
fn = head[a:e]
old_w = 'const w = sw.array[i * 4 + k]'
assert sum(old_w in l for l in fn) == 1
fn = [l.replace(old_w, 'const w = k === 0 ? sw.getX(i) : k === 1 ? sw.getY(i) : k === 2 ? sw.getZ(i) : sw.getW(i)') for l in fn]
doc_old = fn[0]
assert doc_old.startswith('/** v88: запечь скиннинг')
fn[0] = '/** v88: запечь скиннинг в вершины (поза скелета из файла — ровно то, что'
fn.insert(1, ' *  рисует рендер и что было в статических файлах до v234) — позиции')
fn.insert(2, ' *  деталей')
# шаг 0: от строки «// 0)» внутри bakeFpsGun до root.updateMatrixWorld(true)
k = next(i for i, l in enumerate(lines) if l.startswith('function bakeFpsGun('))
x = next(i for i in range(k, k + 12) if lines[i].lstrip().startswith('// 0)'))
y = next(i for i in range(x, x + 14) if lines[i].strip() == 'root.updateMatrixWorld(true)')
new = '''    // 0) v236: квантованные позиции и нормали → Float32
    // (dequantizeGeometry), затем запечка скиннинга — киты v234 снова
    // со скелетом (до v234 были статикой), собранная модель даёт только
    // скиннинг по матрицам костей из файла. Весы u8 normalized читаются
    // нормализованно. Без этого детали кита имеют разные масштабы
    // (масштаб квантования спрятан в inverse-bind матрицах скелета)
    root.traverse(o => {
      const sm = o as THREE.SkinnedMesh
      if (sm.isMesh) dequantizeGeometry(sm)
    })
    root.updateMatrixWorld(true)
    root.traverse(o => {
      const sm = o as THREE.SkinnedMesh
      if (sm.isSkinnedMesh && sm.skeleton && sm.geometry.attributes.skinIndex) bakeSkinIntoVertices(sm)
    })'''.split('\n')
lines[x:y] = new
f = next(i for i, l in enumerate(lines) if l.startswith('function bakeFpsGun('))
# функция ставится перед dequantizeGeometry (её doc-комментарарий начинается на «/** v236»)
d = next(i for i, l in enumerate(lines) if l.startswith('function dequantizeGeometry('))
dd = d
while not lines[dd].startswith('/**'):
    dd -= 1
lines[dd:dd] = fn
open(p, 'w', encoding='utf-8').write('\n'.join(lines))
print(f'функция восстановлена ({len(fn)} строк) перед dequantizeGeometry, шаг 0 переписан')
