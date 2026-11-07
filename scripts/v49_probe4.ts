// v49: точки стад под вышками + итоговые параметры метеостанции
import { terrainHeight, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'

const W = (x: number, z: number) => terrainHeight(x, z)

function check(name: string, x: number, z: number) {
  const h = W(x, z)
  const slope = Math.abs(W(x + 4, z) - W(x - 4, z)) + Math.abs(W(x, z + 4) - W(x, z - 4))
  let tn = Infinity, tnm = ''
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(t.x - x, t.z - z) - t.flat
    if (d < tn) { tn = d; tnm = t.name }
  }
  let rd = Infinity
  for (const ax of ROAD_AXES) {
    const abx = ax.bx - ax.ax, abz = ax.bz - ax.az
    const L2 = abx * abx + abz * abz || 1e-9
    const t = Math.max(0, Math.min(1, ((x - ax.ax) * abx + (z - ax.az) * abz) / L2))
    const d = Math.hypot(x - (ax.ax + abx * t), z - (ax.az + abz * t)) - ax.hw
    if (d < rd) rd = d
  }
  // сухое окно ±12 м (стадо гуляет)
  let dry = true
  for (let a = 0; a < 8; a++) {
    if (W(x + Math.cos(a * 0.785) * 12, z + Math.sin(a * 0.785) * 12) < 1.5) { dry = false; break }
  }
  const ok = h >= 4 && h <= 22 && slope < 4 && tn > 5 && rd > 8 && dry
  console.log(`  ${name} (${x},${z}): h=${h.toFixed(1)} склон=${slope.toFixed(1)} флаттен=${tn.toFixed(0)}(${tnm}) дорога=${rd.toFixed(0)} сухо=${dry} ${ok ? '✓' : '⚠'}`)
}

console.log('— стада под вышками (60–130 м от вышки) —')
console.log('Вышка 1 (-150,-325):')
check('A (-100,-260)', -100, -260)
check('A2 (-180,-240)', -180, -240)
check('A3 (-90,-300)', -90, -300)
check('A4 (-160,-200)', -160, -200)
console.log('Вышка 2 (200,75):')
check('B (250,-10)', 250, -10)
check('B2 (160,10)', 160, 10)
check('B3 (255,-60)', 255, -60)
check('B4 (170,-40)', 170, -40)
console.log('Вышка 3 (0,500) — стадо (40,400) уже в 108 м:')
check('C (40,400)', 40, 400)

console.log('— кабан к вышке 1 —')
check('бор (-90,-350)', -90, -350)
check('бор2 (-130,-380)', -130, -380)
check('бор3 (-60,-330)', -60, -330)

console.log('— высота лестничного марша вышек (для справки) —')
for (const [sx, sz] of [[-150, -325], [200, 75], [0, 500]]) {
  console.log(`  вышка (${sx},${sz}): h=${W(sx, sz).toFixed(1)}`)
}
