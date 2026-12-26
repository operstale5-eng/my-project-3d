// v254_voxel_test.mjs — проверка алгоритма voxelColliders на синтетических
// моделях (закрытый бокс с дверью + открытая «кронка на ногах»).
// Запуск: node scripts/v254_voxel_test.mjs (сначала esbuild-сборка
// src/lib/game/voxelcollider.ts → scripts/_voxel_bundle.mjs, external three)
import * as THREE from 'three'
import { voxelColliders } from './_voxel_bundle.mjs'

const mk = (parent, w, h, d, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d))
  m.position.set(x, y, z)
  parent.add(m)
}
const hit = (cols, x, y, z) => cols.filter((c) => Math.abs(x - c.cx) <= c.hx && Math.abs(z - c.cz) <= c.hz && y >= c.y0 && y < c.y1).length
const check = (name, ok) => console.log(`${ok ? 'ДА ' : 'НЕТ'} ${name}`)

// 1) закрытый дом 6×3×4, дверь на +x (w 1.6, h 2.2)
{
  const g = new THREE.Group()
  mk(g, 0.2, 3, 4, 3, 1.5, 0)
  mk(g, 0.2, 3, 4, -3, 1.5, 0)
  mk(g, 6, 3, 0.2, 0, 1.5, 2)
  mk(g, 6, 3, 0.2, 0, 1.5, -2)
  mk(g, 6, 0.2, 4, 0, 3, 0)
  const t0 = Date.now()
  const cols = voxelColliders(g, { door: { side: '+x', w: 1.6, h: 2.2 } })
  console.log(`дом: боксов ${cols.length}, ${Date.now() - t0} мс`)
  check('в дверном проёме свободно', hit(cols, 3, 1.0, 0) === 0)
  check('стена рядом с дверью блокирует', hit(cols, 3, 1.0, 1.5) > 0)
  check('внутри свободно', hit(cols, 0, 1.0, 0) === 0)
  check('боковая стена блокирует', hit(cols, 0, 1.0, 2) > 0)
  check('задняя стена блокирует', hit(cols, 0, 1.0, -2) > 0)
  check('под крышей свободно', hit(cols, 0, 2.4, 0) === 0)
  check('крыша блокирует сверху', hit(cols, 0, 3.0, 0) > 0)
  check('над дверью (2.4 м) блокирует', hit(cols, 3, 2.4, 0) > 0)
}
// 2) кронка на 4 ногах (АЗС): 8×0.3×6 на высоте 3.2, ноги 0.4×3.2×0.4
{
  const g = new THREE.Group()
  mk(g, 8, 0.3, 6, 0, 3.35, 0)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mk(g, 0.4, 3.2, 0.4, sx * 3.6, 1.6, sz * 2.6)
  const cols = voxelColliders(g)
  console.log(`кронка: боксов ${cols.length}`)
  check('под кронкой свободно', hit(cols, 0, 1.0, 0) === 0)
  check('между ногами свободно (вход)', hit(cols, 3.6, 1.0, 0) === 0)
  check('нога блокирует', hit(cols, 3.6, 1.0, 2.6) > 0)
  check('кронка блокирует сверху', hit(cols, 0, 3.4, 0) > 0)
}
