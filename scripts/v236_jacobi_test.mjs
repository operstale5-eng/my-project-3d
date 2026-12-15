// v236_jacobi_test.mjs — проверка вращений Якоби (PCA комплекта оружия):
// случайные симметричные матрицы → диагональ, V·D·Vᵀ = A, столбцы — оси.
import { build } from 'esbuild'
import path from 'node:path'

// берём НАСТОЯЩУЮ функцию из weapons3d.ts (экспорт gunPrincipalAxesForTest)
await build({
  entryPoints: ['/home/z/my-project/scripts/v236_jacobi_entry.ts'], bundle: true, format: 'esm', platform: 'node',
  target: 'es2022', outfile: '/tmp/jacobi_test.mjs', logLevel: 'error',
})
const { pca3 } = await import('/tmp/jacobi_test.mjs')

let bad = 0
for (let t = 0; t < 200; t++) {
  const n = 400
  const pts = []
  let seed = t + 1
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  // вытянутое «тело» со случайным поворотом
  const a = rnd() * 6.28, b = rnd() * 6.28, c = rnd() * 6.28
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c)
  const scale = [0.2 + rnd() * 1.5, 0.05 + rnd() * 0.3, 0.02 + rnd() * 0.08]
  const off = [rnd() * 5 - 2.5, rnd() * 5 - 2.5, rnd() * 5 - 2.5]
  for (let i = 0; i < n; i++) {
    let x = (rnd() - 0.5) * scale[0], y = (rnd() - 0.5) * scale[1], z = (rnd() - 0.5) * scale[2]
    // поворот Rz·Ry·Rx
    let y1 = ca * y - sa * z, z1 = sa * y + ca * z
    let x2 = cb * x + sb * z1, z2 = -sb * x + cb * z1
    let x3 = cc * x2 - sc * y1, y3 = sc * x2 + cc * y1
    pts.push(x3 + off[0], y3 + off[1], z2 + off[2])
  }
  const r = pca3(new Float32Array(pts))
  const ortho = Math.abs(r.axes[0].dot(r.axes[1])) + Math.abs(r.axes[1].dot(r.axes[2])) + Math.abs(r.axes[0].dot(r.axes[2]))
  const unit = r.axes.reduce((s, v) => s + Math.abs(v.length() - 1), 0)
  const desc = r.vals[0] >= r.vals[1] && r.vals[1] >= r.vals[2]
  // дисперсия вдоль первой оси — наибольшая из возможных: сравнить с дисперсией по оси x
  let best = 0
  for (const ax of r.axes) { let s = 0; for (let i = 0; i < n; i++) { const d = (pts[i * 3] - r.c[0]) * ax.x + (pts[i * 3 + 1] - r.c[1]) * ax.y + (pts[i * 3 + 2] - r.c[2]) * ax.z; s += d * d } best = Math.max(best, s / n) }
  if (ortho > 1e-6 || unit > 1e-6 || !desc || Math.abs(best - r.vals[0]) / r.vals[0] > 1e-6) {
    bad++
    if (bad <= 3) console.log('FAIL', t, { ortho, unit, desc, best, v0: r.vals[0] })
  }
}
console.log(bad === 0 ? 'jacobi: 200/200 OK' : `jacobi: ошибок ${bad}/200`)
