import { FaunaSystem } from '../src/lib/game/fauna'
import { TOWNS_LAYOUT, terrainHeight } from '../src/lib/game/world'
const rand = (() => { let s = 12345; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 })()
const f = new FaunaSystem(new (require('three').Scene)(), rand)
for (const a of f.animals) {
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(a.pos.x - t.x, a.pos.z - t.z)
    if (d <= t.radius + 25) console.log(`${a.kind} @(${a.pos.x.toFixed(0)},${a.pos.z.toFixed(0)}) vs ${t.name} (${t.x},${t.z}) r=${t.radius}: d=${d.toFixed(1)}`)
  }
}
