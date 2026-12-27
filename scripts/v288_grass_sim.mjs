// v288_grass_sim.mjs — симуляция бюджета рассадки травы v288:
// воспроизводит фильтры game.ts (GRASS_SPOTS сетка 9м, вода/города/
// высота) на заглушке и считает итоговое число инстансов против
// потолка 26000. Данные GRASS_SPOTS — из мира (buildWorld), тут
// считаем по статистике: замер v284 был 15021 при pCluster 0.35 и
// n=6-14; v288: pCluster 0.45, n=10-22, dry 0.3 — считаем честно.
const rand = (() => { let s = 42; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 })()

// статистика из кода: ~3.8К «хороших» точек после фильтров (замер
// v284 в комментарии: 15021 пучок при старых параметрах).
// Выведем доли: lush внутри «хороших» ≈ 0.78 (высота 2.5-20),
// dry (y>14) ≈ 0.22 из lush-зоны...
// Проще: смоделируем 3800 точек с распределением как в игре
const N_SPOTS = 3800
let total = 0, clusters = 0, dryC = 0, greenC = 0
let dwarfs = 0, mids = 0, giants = 0, byModel = {}
for (let i = 0; i < N_SPOTS; i++) {
  // высота точки: ~78% lush, ~22% за пределами (тогда только сухая одиночка или ничего)
  const lush = rand() < 0.78
  const dry = lush && rand() < 0.25
  // одиночка
  total++
  const bk = dry && rand() < 0.5 ? 'grass_dry' : 'grass_lod'
  byModel[bk] = (byModel[bk] || 0) + 1
  const h1 = rand(); if (h1 < 0.2) dwarfs++; else if (h1 > 0.84) giants++; else mids++
  // кластер
  const pCluster = dry ? 0.3 : (lush ? 0.45 : 0)
  if (lush && rand() < pCluster) {
    clusters++
    if (dry) dryC++; else greenC++
    const n = 10 + Math.floor(rand() * 13)
    const mix = dry ? ['grass_dry', 'grass_lod'] : ['grass_lod', 'grass_ph', 'grass_lod', 'grass_dry']
    let prev = ''
    for (let k = 0; k < n; k++) {
      // 8% кластера теряется на воду/край (замер v284 по коду)
      if (rand() < 0.08) continue
      total++
      const pool = mix.filter(m => m !== prev)
      const key = pool[Math.floor(rand() * pool.length)]
      prev = key
      byModel[key] = (byModel[key] || 0) + 1
      const h = rand(); if (h < 0.2) dwarfs++; else if (h > 0.84) giants++; else mids++
    }
  }
}
console.log('инстансов ИТОГ:', total, '(потолок 26000:', total <= 26000 ? 'ОК' : 'ПЕРЕБОР −' + (total - 26000) + ')')
console.log('кластеров:', clusters, '(зелёных', greenC, '/ сухих', dryC + ')')
console.log('масштабы: карлики', (100 * dwarfs / total).toFixed(0) + '%, средние', (100 * mids / total).toFixed(0) + '%, буйные', (100 * giants / total).toFixed(0) + '%')
console.log('по моделям:', JSON.stringify(byModel))
