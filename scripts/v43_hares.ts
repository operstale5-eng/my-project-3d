// проверка спавна зайцев
import * as THREE from 'three'
import { terrainHeight, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'
import { FaunaSystem } from '../src/lib/game/fauna'

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(4242)
const scene = new THREE.Scene()
const fauna = new FaunaSystem(scene, rand)
const hares = fauna.animals.filter(a => a.kind === 'hare')
console.log(`зайцев: ${hares.length}`)
function distToAxis(x: number, z: number, r: { ax: number; az: number; bx: number; bz: number }) {
  const abx = r.bx - r.ax, abz = r.bz - r.az
  const L2 = abx * abx + abz * abz || 1e-9
  const t = Math.max(0, Math.min(1, ((x - r.ax) * abx + (z - r.az) * abz) / L2))
  return Math.hypot(x - (r.ax + abx * t), z - (r.az + abz * t))
}
for (const h of hares) {
  const th = terrainHeight(h.pos.x, h.pos.z)
  let town = ''
  for (const t of TOWNS_LAYOUT) {
    if (Math.hypot(h.pos.x - t.x, h.pos.z - t.z) < t.radius + 25) { town = t.name; break }
  }
  let road = 99
  for (const r of ROAD_AXES) road = Math.min(road, distToAxis(h.pos.x, h.pos.z, r))
  console.log(`  (${h.pos.x.toFixed(0)},${h.pos.z.toFixed(0)}) h=${th.toFixed(1)} город=${town || '—'} дорога=${road.toFixed(1)} ${th < 2 ? '⇐ СУША FAIL' : ''}${town ? ' ⇐ ГОРОД FAIL' : ''}${road < 7 ? ' ⇐ ДОРОГА FAIL' : ''}`)
}
