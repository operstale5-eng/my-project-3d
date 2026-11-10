// v65_probe.ts — разведка места под ВЫСОТКУ «ДОЛГОСТРОЙ» (31-я локация):
// нужен сухой карман ~r40 с изоляцией флаттенов (d - flat ≥ radius),
// вне дорог (ось ≥ 30 м), рельеф желательно 8-25 м (минимум surgery).
import { terrainHeight, TOWNS_LAYOUT, ROAD_AXES, isWater } from '../src/lib/game/world'

const W = (x: number, z: number) => terrainHeight(x, z)

function probe(name: string, x: number, z: number, r = 40) {
  let minH = Infinity, maxH = -Infinity, mean = 0, n = 0, wet = 0
  for (let a = 0; a < 24; a++) {
    for (const rr of [0, r * 0.5, r, r * 1.4]) {
      const px = x + Math.cos(a / 24 * Math.PI * 2) * rr
      const pz = z + Math.sin(a / 24 * Math.PI * 2) * rr
      const h = W(px, pz)
      minH = Math.min(minH, h); maxH = Math.max(maxH, h); mean += h; n++
      if (isWater(px, pz)) wet++
    }
  }
  mean /= n
  // изоляция: d − flat ≥ наш radius (и наш flat не режет их ядро)
  let worst = Infinity, worstName = ''
  for (const t of TOWNS_LAYOUT) {
    const d = Math.hypot(t.x - x, t.z - z)
    const gap = d - t.flat   // запас от края их флаттен-пояса до нашего центра
    if (gap < worst) { worst = gap; worstName = t.name }
  }
  let roadMin = Infinity
  for (const seg of ROAD_AXES) {
    const L2 = (seg.bx - seg.ax) ** 2 + (seg.bz - seg.az) ** 2 || 1e-9
    const t = Math.max(0, Math.min(1, ((x - seg.ax) * (seg.bx - seg.ax) + (z - seg.az) * (seg.bz - seg.az)) / L2))
    const d = Math.hypot(x - (seg.ax + (seg.bx - seg.ax) * t), z - (seg.az + (seg.bz - seg.az) * t))
    if (d < roadMin) roadMin = d
  }
  console.log(`${name} (${x},${z}): h ${minH.toFixed(1)}..${maxH.toFixed(1)} (mean ${mean.toFixed(1)}) water=${wet}/${n} | флаттен-запас ${worst.toFixed(0)} (${worstName}) | дорога ${roadMin.toFixed(0)} м`)
}

console.log('=== кандидаты ВЫСОТКИ ===')
probe('Д (ГЭС-Разъезд) А', -120, 300)
probe('Д (ГЭС-Разъезд) Б', -160, 320)
probe('Д (ГЭС-Разъезд) В', -140, 340)
probe('Д (ГЭС-Разъезд) Г', -160, 360)
probe('Д (ГЭС-Разъезд) Д', -200, 320)
probe('Ж-ск край', 440, 440)
probe('Ж-ск край 2', 460, 400)
console.log('\n=== рельеф трассы Р-23 кандидат: Порт(540,100)→(540,280) ===')
for (const z of [100, 140, 180, 220, 260, 280]) {
  console.log(`  (540,${z}) h=${W(540, z).toFixed(2)} water=${isWater(540, z)}`)
}
