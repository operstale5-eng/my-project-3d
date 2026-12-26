// v289_meadow_sim.mjs — симуляция бюджета травы «ЛУГА»:
// каждый спот сетки 9 м (≈5К точек после фильтров воды/городов)
// получает 1 + (nTufts-1) пучков в радиусе 3.2 м. Зоны:
// луг 3-4, опушка 2-3, поле/сухое 1-2, берег 2. Считаем бюджет
// против потолка 26000 инстансов и распределение по зонам.
const rand = (() => { let s = 1337; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 })()

// пропорции зон по карте (замер по фильтрам world.ts): ~5К спотов
const N = 5000
// распределение высот: 2.5-4 берег ~10%, 4-14 луг ~52%,
// 14-20 (сухое/поле) ~28%, >20 ~10% (lush=false)
let total = 0
const zones = { meadow: 0, forest: 0, dry: 0, shore: 0, other: 0 }
for (let i = 0; i < N; i++) {
  const r = rand()
  let lush, dry, nearForest, shore
  if (r < 0.10) { shore = true; lush = true; dry = false; nearForest = rand() < 0.15 }
  else if (r < 0.62) { lush = true; dry = false; shore = false; nearForest = rand() < 0.25 }
  else if (r < 0.90) { lush = true; dry = true; shore = false; nearForest = rand() < 0.15 }
  else { lush = false; dry = false; shore = false; nearForest = false }
  const meadow = lush && !dry && !nearForest
  const nTufts = !lush ? 0
    : dry ? 1 + Math.floor(rand() * 2)
    : nearForest ? 2 + Math.floor(rand() * 2)
    : meadow ? 3 + Math.floor(rand() * 2)
    : shore ? 2 : 2
  if (nTufts <= 0) { zones.other++; continue }
  if (meadow) zones.meadow++
  else if (nearForest) zones.forest++
  else if (dry) zones.dry++
  else if (shore) zones.shore++
  else zones.other++
  // первый пучок + окружение (8% окружения падает в воду/кромку)
  total += 1 + Math.max(0, Math.round((nTufts - 1) * 0.92))
}
console.log('спотов:', N)
console.log('зоны (спотов): луга', zones.meadow, '/ опушки', zones.forest, '/ сухие', zones.dry, '/ берег', zones.shore)
console.log('ИНСТАНСОВ:', total, '(потолок 26000:', total <= 26000 ? 'ОК' : 'ПЕРЕБОР +' + (total - 26000) + ')')
// плотность луга: спот каждые 81 м² × 3.5 пучка = пучок на ~23 м²
console.log('плотность луга: пучок на', (81 / 3.5).toFixed(0), 'м² (v288 кластеры: пучок на ~60-100 м²)')
