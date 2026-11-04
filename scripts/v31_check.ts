// v31: проверка новой позиции тюрьмы (-60,620) и трассы Р-20.
import { terrainHeight, isWater, TOWNS_LAYOUT } from '../src/lib/game/world'
import { detectBridges } from '../src/lib/game/bridges'

detectBridges()

const px = -60, pz = 620
// 1. периметр + запас: сухо ли в квадрате ±38×±32?
let wet = 0, n = 0, hmin = 99, hmax = -99
for (let dx = -38; dx <= 38; dx += 4) {
  for (let dz = -32; dz <= 32; dz += 4) {
    const h = terrainHeight(px + dx, pz + dz)
    hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); n++
    if (isWater(px + dx, pz + dz)) wet++
  }
}
console.log(`площадка: h ${hmin.toFixed(1)}..${hmax.toFixed(1)} (до флаттена), мокрых=${wet}/${n}`)

// 2. дорога Р-20: (-60,430) → (-60,620): вода по пути?
let roadWet = 0, hA = terrainHeight(-60, 430), hB = terrainHeight(-60, 620)
for (let s = 0; s <= 190; s += 5) {
  if (isWater(-60, 430 + s)) roadWet++
}
console.log(`Р-20: вода на трассе=${roadWet}, h конца А=${hA.toFixed(1)}, B=${hB.toFixed(1)}`)

// 3. зазор flat-дисков: разъезд (95) vs тюрьма (92)
const raz = TOWNS_LAYOUT[14]
const d = Math.hypot(raz.x - px, raz.z - pz)
console.log(`разъезд-тюрьма: ${d.toFixed(0)} м (flat 95+92=187 ${d >= 187 ? 'OK — не пересекаются' : 'ПЕРЕСЕКАЮТСЯ!'})`)

// 4. запас от flat-дисков всех локаций до периметра тюрьмы
for (const t of TOWNS_LAYOUT) {
  const dd = Math.hypot(t.x - px, t.z - pz) - t.flat
  if (dd < 40) console.log(`  близко: ${t.name} — запас ${dd.toFixed(0)} м`)
}

// 5. бленд плато: радиальные лучи из центра, шаг 2 м
let worst = 0
for (let i = 0; i < 16; i++) {
  const dx = Math.cos(i / 16 * Math.PI * 2), dz = Math.sin(i / 16 * Math.PI * 2)
  let prev = terrainHeight(px, pz)
  for (let r = 2; r <= 110; r += 2) {
    const h = terrainHeight(px + dx * r, pz + dz * r)
    if (h < 0.5 || prev < 0.5) { prev = h; continue }
    worst = Math.max(worst, Math.abs(h - prev))
    prev = h
  }
}
console.log(`бленд плато: макс. шаг |Δh|=${worst.toFixed(2)} (допуск ≤ 2.0)`)
