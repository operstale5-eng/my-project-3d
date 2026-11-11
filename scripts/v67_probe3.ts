// v67_probe3.ts — финальная валидация трасс: клиренс по участкам
// (t 0.02..0.95, исключая зоны старта/финиша), вода, финальные точки
import { terrainHeight, isWater } from '../src/lib/game/world'
const W = terrainHeight
const LINES = [
  { name: 'L1 СТРЕЛА', ax: -252.1, ay: 33.25, az: -283.7, bx: -152, by: 17.7, bz: -188, sag: 1.4 },
  { name: 'L2 ВЁСНА', ax: -255.2, ay: 33.25, az: -283.2, bx: -306, by: 23.7, bz: -190, sag: 1.4 },
  { name: 'L3 МАГИСТРАЛЬ', ax: 488.3, ay: 102.3, az: 421.4, bx: 384, by: 13.2, bz: 42, sag: 3.5 },
  { name: 'L4 ФАКЕЛ', ax: 498.4, ay: 26.7, az: -235.2, bx: 555, by: 13.7, bz: -130, sag: 1.6 },
  { name: 'L5 СЕВЕР (нов. B)', ax: 36.7, ay: 41.2, az: -548, bx: -185, by: 13.7, bz: -560, sag: 2.2 },
]
for (const L of LINES) {
  const dLen = Math.hypot(L.bx - L.ax, L.bz - L.az)
  const cab = (t: number) => L.ay + (L.by - L.ay) * t - L.sag * Math.sin(Math.PI * t)
  let minClr = Infinity, minAt = 0
  for (let i = 0; i <= 240; i++) {
    const t = i / 240
    if (t < 0.02 || t > 0.95) continue
    const x = L.ax + (L.bx - L.ax) * t, z = L.az + (L.bz - L.az) * t
    const clr = cab(t) - W(x, z)
    if (clr < minClr) { minClr = clr; minAt = t }
  }
  // клиренс в зоне финиша 0.95..0.99 (столбы/брус)
  let tailClr = Infinity
  for (let i = 0; i <= 20; i++) {
    const t = 0.95 + i / 20 * 0.04
    const x = L.ax + (L.bx - L.ax) * t, z = L.az + (L.bz - L.az) * t
    tailClr = Math.min(tailClr, cab(t) - W(x, z))
  }
  const xAt = L.ax + (L.bx - L.ax) * minAt, zAt = L.az + (L.bz - L.az) * minAt
  console.log(`${L.name}: L=${dLen.toFixed(0)} м | клиренс трассы min ${minClr.toFixed(1)} м @t=${minAt.toFixed(2)} (${Math.round(xAt)},${Math.round(zAt)}) | хвост ${tailClr.toFixed(1)} м`)
}
// вода под L3 (для справки — сегменты)
{
  const L = LINES[2]
  let spans = ''
  let inW = false
  for (let i = 0; i <= 100; i++) {
    const t = i / 100
    const x = L.ax + (L.bx - L.ax) * t, z = L.az + (L.bz - L.az) * t
    const w = isWater(x, z)
    if (w && !inW) { spans += `t${t.toFixed(2)}-`; inW = true }
    if (!w && inW) { spans += `${t.toFixed(2)} `; inW = false }
  }
  console.log('L3 вода:', spans)
}
