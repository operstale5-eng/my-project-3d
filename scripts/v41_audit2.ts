// v41 аудит, часть 2: глубина дорожных выемок у зданий + сухая трава
import { generateTowns, terrainHeight, ROAD_LINKS, TOWNS_LAYOUT, DIRT_ROAD_PTS } from '../src/lib/game/world'

type Seg = { ax: number; az: number; bx: number; bz: number; name: string }
const roadSegs: Seg[] = ROAD_LINKS.map(([ai, bi], k) => ({
  ax: TOWNS_LAYOUT[ai].x, az: TOWNS_LAYOUT[ai].z,
  bx: TOWNS_LAYOUT[bi].x, bz: TOWNS_LAYOUT[bi].z,
  name: `Р-${k + 1}`,
}))

function distSeg(px: number, pz: number, s: Seg): number {
  const abx = s.bx - s.ax, abz = s.bz - s.az
  const L2 = abx * abx + abz * abz
  const t = Math.max(0, Math.min(1, ((px - s.ax) * abx + (pz - s.az) * abz) / L2))
  return Math.hypot(px - (s.ax + abx * t), pz - (s.az + abz * t))
}

const towns = generateTowns()
// здания на дорогах (как в v41_audit ч.1)
const flagged: { where: string; type: string; cx: number; cz: number; w: number; d: number; road: string }[] = []
for (const t of towns) {
  if (t.kind === 'airstrip' || t.kind === 'prison' || t.kind === 'radio') continue // заменяются вручную
  for (const b of t.buildings) {
    for (const s of roadSegs) {
      if (distSeg(b.cx, b.cz, s) < 3.5 + Math.max(b.w, b.d) / 2) {
        flagged.push({ where: t.name, type: b.type, cx: b.cx, cz: b.cz, w: b.w, d: b.d, road: s.name })
        break
      }
    }
  }
}
console.log('=== ГЛУБИНА «ПРОВАЛА»: здание на полотне — baseY против рельефа в 12-20 м (вне коридора) ===')
for (const f of flagged) {
  const baseY = terrainHeight(f.cx, f.cz)
  let far = -Infinity
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2
    const px = f.cx + Math.cos(ang) * 16
    const pz = f.cz + Math.sin(ang) * 16
    // только точки ВНЕ дорожного коридора (8.5 м) — «нетронутый» рельеф
    let onRoad = false
    for (const s of roadSegs) { if (distSeg(px, pz, s) < 9) { onRoad = true; break } }
    if (onRoad) continue
    far = Math.max(far, terrainHeight(px, pz))
  }
  if (far > baseY + 0.8) {
    console.log(`  ✗ ПРОВАЛЕН на ${far - baseY < 99 ? (far - baseY).toFixed(2) : '?'} м: ${f.where} [${f.type}] (${f.cx.toFixed(0)},${f.cz.toFixed(0)}) на ${f.road} — baseY=${baseY.toFixed(2)}, вокруг до ${far.toFixed(2)}`)
  }
}

// трава над асфальтом — только СУХИЕ участки
console.log('\n=== ТРАВА НАД АСФАЛЬТОМ (сухие участки, рельф у кромки 4.2 м выше полотна) ===')
let n = 0
for (const s of roadSegs) {
  const len = Math.hypot(s.bx - s.ax, s.bz - s.az)
  const ux = (s.bx - s.ax) / len, uz = (s.bz - s.az) / len
  for (let d = 20; d < len - 20; d += 8) {
    const cx = s.ax + ux * d, cz = s.az + uz * d
    const yRoad = terrainHeight(cx, cz)
    if (yRoad < 2.5) continue // вода/мост — не считается
    for (const side of [-1, 1]) {
      const gx = cx + (-uz) * side * 4.2, gz = cz + ux * side * 4.2
      const yg = terrainHeight(gx, gz)
      if (yg > 2.5 && yg - yRoad > 0.45) {
        n++
        if (n <= 20) console.log(`  ! ${s.name} d=${d.toFixed(0)} side=${side}: (${gx.toFixed(0)},${gz.toFixed(0)}) рельеф ${yg.toFixed(2)} против полотна ${yRoad.toFixed(2)} (+${(yg - yRoad).toFixed(2)})`)
      }
    }
  }
}
console.log(`  сухих точек «трава над асфальтом»: ${n}`)
