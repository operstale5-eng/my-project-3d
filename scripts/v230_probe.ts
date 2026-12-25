// v230_probe.ts — зонд рельефа для УЗКОКОЛЕЙКИ-ДУГИ (вариант 5,
// выбор юзера): Разъезд «Полдень» (-60,430) → западная дуга →
// Маяк «Румб» (-768,-135). Ищем СУХОЙ путь (рельс не в воду),
// огибая: Каменку (юг), Старый Форт, Приморск, ГСК «Контур».
// Сэмплируем 3 варианта дуги; печатаем h по шагам 25 м + min/max.
import { terrainHeight, TOWNS_LAYOUT } from '../src/lib/game/world'

const A: [number, number] = [-60, 430]     // Разъезд «Полдень»
const B: [number, number] = [-768, -135]   // Маяк «Румб»

// контрольные точки вариантов (через залив НЕЛЬЗЯ — вода у запада)
// Вариант-A «южный» (через юг: Тюрьма-Каменка-Свалка):
const VIA_S: [number, number][] = [[-180, 420], [-350, 340], [-520, 240], [-640, 120], [-700, -20], [-740, -90]]
// Вариант-B «северный» (над Приморском/ГСК):
const VIA_N: [number, number][] = [[-140, 350], [-300, 260], [-430, 150], [-560, 60], [-680, -40], [-735, -95]]
// Вариант-C «приморский» (вдоль берега через ГСК):
const VIA_C: [number, number][] = [[-150, 330], [-330, 230], [-500, 120], [-614, -30], [-720, -80]]
// v230-D «сухопутная» (по рекомендации каталога: дуга 600 м к Маяку
// от РАЗЪЕЗДА по СУШУ — юг до Тюрьмы, запад мимо Свалки/ГСК):
const VIA_D: [number, number][] = [
  [-70, 560], [-120, 600], [-240, 560], [-360, 480], // юг: гребень над заливом
  [-480, 380], [-560, 260],                          // подъём к Свалке
  [-620, 120],                                       // Свалка (-610,95)
  [-645, -20],                                       // между ГСК/Карьером
  [-700, -95], [-760, -120],                         // выход к Маяку
]
// v230-E «сухопутная-2» (через Каменку на юге — берегом залива):
const VIA_E: [number, number][] = [
  [-100, 560], [-180, 610], [-260, 575], [-340, 500], // Каменка-юг, гребень
  [-430, 400], [-520, 300], [-580, 200],
  [-625, 100],                                       // Свалка
  [-650, -30], [-705, -95], [-755, -115],
]

function sample(via: [number, number][], label: string) {
  const pts: [number, number][] = [A, ...via, B]
  console.log(`--- ${label} ---`)
  let minH = 99, maxH = -99, wet = 0, total = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1]
    const L = Math.hypot(x2 - x1, z2 - z1)
    const steps = Math.ceil(L / 25)
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t
      const h = terrainHeight(x, z)
      total++
      if (h < 0.3) { wet++; if (wet <= 5) console.log(`  ВОДА ${x.toFixed(0)},${z.toFixed(0)} h=${h.toFixed(2)}`) }
      minH = Math.min(minH, h); maxH = Math.max(maxH, h)
      if (s % 4 === 0 && h < 0.3) console.log(`    t=${i}.${s} (${x.toFixed(0)},${z.toFixed(0)}) h=${h.toFixed(2)} ⚠`)
    }
  }
  console.log(`${label}: длина ${total * 25}м-шагов, h ${minH.toFixed(1)}..${maxH.toFixed(1)}, мокрых ${wet}`)
  return wet
}

const wA = sample(VIA_S, 'ЮЖНАЯ дуга (Тюрьма→Свалка)')
const wB = sample(VIA_N, 'СЕВЕРНАЯ дуга (над Приморском)')
const wC = sample(VIA_C, 'ПРИМОРСКАЯ (через ГСК)')
const wD = sample(VIA_D, 'СУХОПУТНАЯ (Тюрьма→Свалка→ГСК→Маяк)')
const wE = sample(VIA_E, 'СУХОПУТНАЯ-2 (Каменка→Свалка→ГСК→Маяк)')
console.log(`итог: юг=${wA} мокрых, север=${wB}, приморская=${wC}, сухопутная=${wD}, сухопутная2=${wE}`)

// заодно: шхеры v230 — изоляция от плато Маяка и друг от друга
console.log('--- шхеры v230: изоляция ---')
const isl = [
  ['КОРШУН', -742, -430, 12], ['СЕЛЬДЬ', -690, -560, 10],
  ['ПРИБОЙ', -590, -650, 14], ['ДВУХГОРБАЯ', -460, -690, 16],
] as [string, number, number, number][]
const ML = { x: -768, z: -135, flat: 55 }
for (const [n, x, z, r] of isl) {
  const dm = Math.hypot(x - ML.x, z - ML.z) - ML.flat - r
  console.log(`${n}: до плато Маяка ${Math.hypot(x - ML.x, z - ML.z).toFixed(0)}м (запас ${dm.toFixed(0)}м), h=${terrainHeight(x, z).toFixed(2)}`)
}
// попарно
for (let i = 0; i < isl.length; i++)
  for (let j = i + 1; j < isl.length; j++) {
    const d = Math.hypot(isl[i][1] - isl[j][1], isl[i][2] - isl[j][2])
    console.log(`${isl[i][0]}↔${isl[j][0]}: ${d.toFixed(0)}м`)
  }
// и от Румбовской (старая, z=-260)
console.log('КОРШУН↔Румбовская:', Math.hypot(-742 - -740, -430 - -260).toFixed(0), 'м')
