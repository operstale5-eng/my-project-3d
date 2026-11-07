// ============================================================
// test_v50.ts — юнит-тесты v50 «ВЫЕМКА+ГРИБ»:
//  1. ГРИБ-предмет: HEALS.mushroom (+35 HP, 3 с, cap 100) и
//     хоткей Y в CONTROLS_LIST (сбор F — лут-система, проверена
//     живым тестом v50_live.js 9/9)
//  2. КОРЕНЬ «травы на трассе»: nearRoadSample — сэмплер полосы
//     утончения (ось±9 м): на оси Р-3 — да, в море — нет
//  3. КАРВИНГ ЦЕЛ: высоты полотна на худших выемках не задеты
//     правкой меша (функция = физика = плиты): Р-3 s=350 ≈ 12.56,
//     Р-17 s=55 ≈ 9.66, Р-2 s=357 ≈ 16.22
//  4. СЕТЬ ROAD_PTS инициализирована на загрузке модуля (оси
//     асфальта + грунтовки карьера в хэше ROAD_GRID)
//  5. ЭКСПОРТЫ: MUSHROOMS/MUSHROOM_GLADE объявлены (заполняются
//     в buildWorld — живой тест подтвердил 90 грибов и поляну)
// Запуск: bun scripts/test_v50.ts
// ============================================================
import { HEALS, CONTROLS_LIST } from '../src/lib/game/constants'
import { terrainHeight, MUSHROOMS, MUSHROOM_GLADE } from '../src/lib/game/world'

let pass = 0, fail = 0
function check(name: string, ok: boolean, extra = '') {
  if (ok) { pass++; console.log(`✓ ${name}${extra ? ' — ' + extra : ''}`) }
  else { fail++; console.log(`✗ FAIL ${name}${extra ? ' — ' + extra : ''}`) }
}

// ---- 1. ГРИБ-предмет ----
{
  const m = HEALS.mushroom
  check('ГРИБ: предмет в HEALS', !!m)
  check('ГРИБ: лечит 35 HP', m?.value === 35, `value=${m?.value}`)
  check('ГРИБ: применение 3 с (быстрее дичи 5 с)', m?.useTime === 3)
  check('ГРИБ: cap 100 (лучшая еда вместе с дичью)', m?.hpCap === 100)
  check('ГРИБ: не в таблицах лута (только сбор с земли)',
    !JSON.stringify(require('../src/lib/game/constants').LOOT_TABLES).includes('mushroom'))
  const yLine = CONTROLS_LIST.find(([k]) => k === 'Y')
  check('ГРИБ: хоткей Y в управлении', !!yLine && yLine[1].includes('Грибы'), yLine?.[1] ?? '')
  const tLine = CONTROLS_LIST.find(([k]) => k === 'T')
  check('ДИЧЬ: хоткей T не задет правкой', !!tLine)
}

// ---- 2. nearRoadSample — полоса утончения ----
{
  // Р-3 (Железногорск→Центральный), худшая выемка s=350: ось (113,123)
  // функция не экспортирована — тестируем СЕТКУ ROAD_PTS/ROAD_GRID
  const mod = require('../src/lib/game/world')
  const RP: Float32Array = mod.ROAD_PTS ?? null
  check('СЕТЬ: ROAD_PTS инициализирована на загрузке модуля', !!RP && RP.length > 1000, RP ? `${RP.length / 3} сэмплов` : 'null')
  // ближайший сэмпл к оси Р-3 s=350 (дистанция до сэмпла ≈ 0)
  const GRID: Map<number, number[]> = mod.ROAD_GRID
  check('СЕТЬ: ROAD_GRID заполнен ячейками', GRID.size > 50, `${GRID.size} ячеек`)
  if (RP) {
    let best = 1e9
    for (let k = 0; k < RP.length; k += 3) {
      const d = Math.hypot(RP[k] - 113, RP[k + 1] - 123)
      if (d < best) best = d
    }
    check('СЕТЬ: сэмпл оси у худшей выемки Р-3 (113,123) — ближе 2 м', best < 2, `дистанция ${best.toFixed(2)} м`)
    // вдали от дорог (море, юго-восточный угол) — сэмплов нет в радиусе 10
    let farBest = 1e9
    for (let k = 0; k < RP.length; k += 3) {
      const d = Math.hypot(RP[k] - 560, RP[k + 1] - 560)
      if (d < farBest) farBest = d
    }
    check('СЕТЬ: в открытом море (560,560) сэмплов нет ближе 60 м', farBest > 60, `дистанция ${farBest.toFixed(0)} м`)
  }
}

// ---- 3. карвинг цел после правки меша ----
{
  const h1 = terrainHeight(113, 123)
  check('КАРВИНГ: Р-3 s=350 полотно ≈ 12.56 (функция не задета)', Math.abs(h1 - 12.56) < 0.4, `h=${h1.toFixed(2)}`)
  const h2 = terrainHeight(90, 179)
  check('КАРВИНГ: Р-17 s=55 полотно ≈ 9.66', Math.abs(h2 - 9.66) < 0.4, `h=${h2.toFixed(2)}`)
  const h3 = terrainHeight(178, -178)
  check('КАРВИНГ: Р-2 s=357 полотно ≈ 16.22', Math.abs(h3 - 16.22) < 0.4, `h=${h3.toFixed(2)}`)
  // коридор ±3.5 плоский ПОПЕРЁК (v43): у кромки та же высота.
  // Точка = ось + перпендикуляр 3.5 м (по направлению трассы #3)
  {
    const { TOWNS_LAYOUT, ROAD_LINKS } = require('../src/lib/game/world')
    const a = TOWNS_LAYOUT[ROAD_LINKS[3][0]], b = TOWNS_LAYOUT[ROAD_LINKS[3][1]]
    const dx = b.x - a.x, dz = b.z - a.z
    const len = Math.hypot(dx, dz)
    const ux = dx / len, uz = dz / len
    const s = 350
    const cx = a.x + ux * s, cz = a.z + uz * s
    const ex = cx - uz * 3.5, ez = cz + ux * 3.5 // перпендикуляр +3.5
    const hEdge = terrainHeight(ex, ez)
    check('КАРВИНГ: кромка полотна (lat +3.5) на профиле', Math.abs(hEdge - h1) < 0.15,
      `h=${hEdge.toFixed(2)} vs ось ${h1.toFixed(2)} @ (${ex.toFixed(1)},${ez.toFixed(1)})`)
  }
}

// ---- 4. экспорты грибных списков ----
{
  check('ЭКСПОРТ: MUSHROOMS — массив (заполнение в buildWorld)', Array.isArray(MUSHROOMS))
  check('ЭКСПОРТ: MUSHROOM_GLADE объявлен (found=false до buildWorld)',
    MUSHROOM_GLADE && MUSHROOM_GLADE.found === false)
}

console.log(`\n${fail === 0 ? 'ALL OK' : 'ЕСТЬ ПРОВАЛЫ'}: ${pass} прошло, ${fail} упало`)
process.exit(fail ? 1 : 0)
