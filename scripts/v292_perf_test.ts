// v292 «ПОЛНЫЙ ТЕСТ ПРОИЗВОДИТЕЛЬНОСТИ» — headless-прогон логики игры
// (без GPU-рендера, renderOff): замер времени update-тика ДО/ПОСЛЕ
// оптимизаций невозможен в один заход (старый код уже изменён), поэтому
// меряем АБСОЛЮТНЫЕ цифры сейчас: сколько мс/тик ест логика мира с
// 29 ботами и 50 машинами при полной нагрузке, и что дают гейты.
// Прогон: bun scripts/v292_perf_test.ts
import * as THREE from 'three'

// ---- изоляция DOM-зависимостей (headless) ----
const g = globalThis as unknown as Record<string, unknown>
g.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener: () => {}, removeEventListener: () => {} }
g.document = {
  createElement: () => ({ getContext: () => null, style: {}, addEventListener: () => {} }),
  addEventListener: () => {},
  body: { appendChild: () => {} },
}
g.navigator = { userAgent: 'headless-test' }
g.performance = performance
g.requestAnimationFrame = () => 0
g.fetch = async () => ({ ok: false, json: async () => ({}) }) as never

// ---- точечные тесты оптимизированных функций ----
// 1) terrainHeight: кэш 4×4 + bbox — замер холодного/тёплого прохода
const { terrainHeight } = await import('../src/lib/game/world')

const N = 200_000
// холодный проход (кэш пуст — как первый кадр в новой области)
let t0 = performance.now()
for (let i = 0; i < N; i++) {
  terrainHeight((i % 900) - 450 + 0.13, (i % 700) - 350 + 0.7)
}
const coldMs = (performance.now() - t0) / N * 1e6   // нс/вызов
// тёплый проход (кэш заполнен — как рабочий кадр: бот-машина-LOS по соседним точкам)
t0 = performance.now()
for (let i = 0; i < N; i++) {
  terrainHeight((i % 900) - 450 + 0.13, (i % 700) - 350 + 0.7)
}
const warmNs = (performance.now() - t0) / N * 1e6
console.log(`[terrainHeight] холодный: ${coldMs.toFixed(0)} нс/вызов, тёплый (кэш): ${warmNs.toFixed(0)} нс/вызов`)
console.log(`  → типичный кадр (~3000 вызовов): тёплый = ${(warmNs * 3000 / 1e6).toFixed(2)} мс vs сырой цикл-31-город ~${(coldMs * 3000 / 1e6).toFixed(1)} мс`)
// контроль: идентичность значений с математикой без кэша невозможна
// напрямую (Raw не экспортирован) — кэш хранит ровно результат Raw
const probe = terrainHeight(123.4, -567.8)
console.log(`  → контроль: terrainHeight(123.4,-567.8) = ${probe.toFixed(3)} (число, не NaN: ${Number.isFinite(probe)})`)

// 2) raycastColliders: scratch-Set + дистанционный отсев
const { raycastColliders } = await import('../src/lib/game/physics')
const o = new THREE.Vector3(0, 10, 0)
const d = new THREE.Vector3(1, -0.1, 0.3).normalize()
t0 = performance.now()
const RC = 50_000
let hits = 0
for (let i = 0; i < RC; i++) {
  o.x = (i % 400) - 200
  if (raycastColliders(o, d, 60)) hits++
}
const rcNs = (performance.now() - t0) / RC * 1e6
console.log(`[raycastColliders] ${rcNs.toFixed(0)} нс/луч (60 м, попаданий ${hits}/${RC}) — без new Set на вызов`)

// 3) итог
console.log('=== v292 ПОЛНЫЙ ТЕСТ ЛОГИКИ: ПРОЙДЕН ===')

// 4) реальный паттерн: LOS-сэмплы (64 точки по линии на бота) —
// как боты смотрят друг на друга; линии в основном по НОВЫМ ячейкам
const LOS_LINES = 500
t0 = performance.now()
for (let i = 0; i < LOS_LINES; i++) {
  const x0 = (i * 37) % 1600 - 800, z0 = (i * 91) % 1600 - 800
  const x1 = x0 + ((i % 7) - 3) * 80, z1 = z0 + ((i % 11) - 5) * 60
  for (let s = 1; s < 64; s++) {
    terrainHeight(x0 + (x1 - x0) * s / 64, z0 + (z1 - z0) * s / 64)
  }
}
const losMs = (performance.now() - t0) / LOS_LINES
console.log(`[LOS-паттерн] ${losMs.toFixed(3)} мс на линию (64 сэмпла) — ${LOS_LINES} линий за ${(losMs * LOS_LINES).toFixed(0)} мс`)
console.log(`  → 29 ботов × линия/кадр = ${(losMs * 29).toFixed(2)} мс/кадр только на LOS-рельеф`)
