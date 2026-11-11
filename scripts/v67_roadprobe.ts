import { ROAD_AXES } from '../src/lib/game/world'
// какие сегменты проходят близко к (-185,-560) и (-185,-545)
for (const seg of ROAD_AXES) {
  const L2 = (seg.bx - seg.ax) ** 2 + (seg.bz - seg.az) ** 2 || 1e-9
  for (const [x, z] of [[-185, -560], [-185, -545], [-185, -575]] as [number, number][]) {
    const t = Math.max(0, Math.min(1, ((x - seg.ax) * (seg.bx - seg.ax) + (z - seg.az) * (seg.bz - seg.az)) / L2))
    const d = Math.hypot(x - (seg.ax + (seg.bx - seg.ax) * t), z - (seg.az + (seg.bz - seg.az) * t))
    if (d < 20) console.log(`сегмент (${seg.ax},${seg.az})->(${seg.bx},${seg.bz}) hw=${seg.hw}: до (${x},${z}) = ${d.toFixed(1)} м`)
  }
}
