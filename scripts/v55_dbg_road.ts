import { ROAD_AXES, RESERVOIR, GES, terrainHeight } from '../src/lib/game/world'
for (let k = 0; k < ROAD_AXES.length; k++) {
  const r = ROAD_AXES[k]
  const L = Math.hypot(r.bx - r.ax, r.bz - r.az)
  const N = Math.max(2, Math.ceil(L / 8))
  for (let i = 0; i <= N; i++) {
    const x = r.ax + (r.bx - r.ax) * i / N
    const z = r.az + (r.bz - r.az) * i / N
    const dEll = Math.hypot((x - RESERVOIR.cx) / RESERVOIR.rx, (z - RESERVOIR.cz) / RESERVOIR.rz)
    if (dEll < 1.2) console.log(`ДОРОГА #${k} (${r.ax},${r.az})->(${r.bx},${r.bz}) sample (${x.toFixed(0)},${z.toFixed(0)}) dEll=${dEll.toFixed(2)} h=${terrainHeight(x, z).toFixed(1)}`)
    if (x > GES.x0 - 12 && x < GES.x1 + 12 && z > GES.axisZ - 8 && z < GES.axisZ + 8) console.log(`ДОРОГА #${k} в прямоугольнике плотины: (${x.toFixed(0)},${z.toFixed(0)})`)
  }
}
