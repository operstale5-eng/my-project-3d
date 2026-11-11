// v55 «ПРИЛИВ»: юнит-тесты геометрии ГЭС — чашка, канал, площадка,
// водная логика, изоляция, локация
import { terrainHeight, waterSurfaceAt, isWater, TOWNS_LAYOUT, ROAD_AXES, RESERVOIR, GES } from '../src/lib/game/world'
import { ensureBridgesDetected } from '../src/lib/game/bridges'
ensureBridgesDetected()   // v56: bridgeAt в тестах иначе всегда null

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}

// ---- 1. чашка водохранилища ----
// v56 «КЛЁВ»: в центре чаши — ОСТРОВ «КАРАСЬ» (ядро 9.2 над
// зеркалом): ложье проверяем ВНЕ острова (к востоку от него),
// а сам центр — сухой (это и есть остров)
const bedC = terrainHeight(RESERVOIR.cx + 12, RESERVOIR.cz - 12)
check('ложье чаши вне острова ~2.5', Math.abs(bedC - RESERVOIR.bed) < 0.3, bedC.toFixed(2))
// v56: центр — остров (суша ВЫШЕ зеркала)
check('в центре — остров «КАРАСЬ» (суша выше зеркала)', waterSurfaceAt(RESERVOIR.cx, RESERVOIR.cz) === null && terrainHeight(RESERVOIR.cx, RESERVOIR.cz) > RESERVOIR.water + 1.5, terrainHeight(RESERVOIR.cx, RESERVOIR.cz).toFixed(2))
// кромка: d=1.05 — бленд выше rim
const edgeX = RESERVOIR.cx + RESERVOIR.rx * 1.05
check('за кромкой (d 1.05) вода кончилась', waterSurfaceAt(edgeX, RESERVOIR.cz) === null || terrainHeight(edgeX, RESERVOIR.cz) > RESERVOIR.water - 0.15)
// северный берег — суша, выше воды
const north = terrainHeight(RESERVOIR.cx, RESERVOIR.cz - RESERVOIR.rz - 10)
check('северный берег выше зеркала', north > RESERVOIR.water, north.toFixed(1))

// ---- 2. водолиния: кольцо d≈0.83 — пологий спуск (без обрыва >3 м) ----
let maxStep = 0
for (let a = 0; a < Math.PI * 2; a += Math.PI / 18) {
  const h1 = terrainHeight(RESERVOIR.cx + Math.cos(a) * RESERVOIR.rx * 0.83, RESERVOIR.cz + Math.sin(a) * RESERVOIR.rz * 0.83)
  const h2 = terrainHeight(RESERVOIR.cx + Math.cos(a) * RESERVOIR.rx * 0.9, RESERVOIR.cz + Math.sin(a) * RESERVOIR.rz * 0.9)
  maxStep = Math.max(maxStep, Math.abs(h2 - h1))
}
check('берег пологий (шаг 0.83→0.9 ≤ 2.2 м)', maxStep <= 2.2, maxStep.toFixed(2))

// ---- 3. подходный канал: вода до грани плотины ----
const chMid = waterSurfaceAt((GES.chX0 + GES.chX1) / 2, GES.chZ1 - 3)
check('канал у грани плотины — вода 6.5', chMid === RESERVOIR.water, String(chMid))
const chBed = terrainHeight((GES.chX0 + GES.chX1) / 2, GES.chZ1 - 3)
check('ложье канала ниже зеркала', chBed < RESERVOIR.water - 0.5, chBed.toFixed(2))

// ---- 4. ось плотины: рельеф НИЖЕ гребня по всей длине ----
// (кроме восточных 6 м — там тело врезано в холм ~11 м: сход
// с гребня на гору без ступеньки)
let worst = -Infinity, worstX = 0
for (let x = GES.x0 + 2; x <= GES.x1 - 6; x += 2) {
  const h = terrainHeight(x, GES.axisZ)
  if (h > worst) { worst = h; worstX = x }
}
check('рельеф под плотиной ниже гребня 10.4', worst < GES.crest + 0.4, `макс ${worst.toFixed(1)} @ x=${worstX}`)
const tieIn = terrainHeight(GES.x1, GES.axisZ)
check('восточный конец врезан в гору (сход без ступени)', tieIn > GES.crest + 0.2, tieIn.toFixed(1))

// ---- 5. площадка машинного зала ----
const hallY = terrainHeight(GES.hallCx, GES.hallCz)
check('пол зала ~1.2', Math.abs(hallY - GES.hallFloor) < 0.3, hallY.toFixed(2))
check('у зала нет воды', waterSurfaceAt(GES.hallCx, GES.hallCz) === null)

// ---- 6. море/озеро/суша: waterSurfaceAt согласован ----
check('море → 0', waterSurfaceAt(-700, 0) === 0)
check('суша (центр) → null', waterSurfaceAt(0, 0) === null)
check('isWater(море) = true', isWater(-700, 0) === true)
// v56: центр — остров; воду проверяем в ГЛУБОКОЙ части (к востоку)
check('isWater(озеро) = true', isWater(RESERVOIR.cx + 20, RESERVOIR.cz + 20) === true)
check('isWater(суша) = false', isWater(0, 0) === false)

// ---- 7. изоляция ЯДРА чашки от флаттенов городов ----
// (бленд-кольцо может пересекать чужой флаттен — карвинг чашки
// выполняется ПОСЛЕ флаттенов, ядро d<1 перекрывает всё)
let overlapCore = false, overlapName = ''
for (const t of TOWNS_LAYOUT) {
  if (t.kind === 'ges') continue
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
    for (const dd of [0.6, 0.85, 0.99]) {
      const x = RESERVOIR.cx + Math.cos(a) * RESERVOIR.rx * dd
      const z = RESERVOIR.cz + Math.sin(a) * RESERVOIR.rz * dd
      if (Math.hypot(x - t.x, z - t.z) < t.flat * 0.92) { overlapCore = true; overlapName = t.name }
    }
  }
}
check('ядро чашки не на чужом флаттене', !overlapCore, overlapName)

// ---- 8. дорога не через ВОДУ чашки/тело плотины ----
// v56 «КЛЁВ»: подъездная грунтовка к пирсу заходит на СУХОЙ
// пляж ВНУТРИ эллипса чаши (к пирсу иначе не добраться) —
// проверяем, что полотна не пересекают ГЛУБОКУЮ ВОДУ
// (waterSurfaceAt; мосты — исключены: там полотно над водой)
// и тело плотины; эллипс сам по себе больше не запрет
import { bridgeAt } from '../src/lib/game/world'
let minRoad = Infinity
for (const r of ROAD_AXES) {
  // сэмплы по отрезку
  const L = Math.hypot(r.bx - r.ax, r.bz - r.az)
  const N = Math.max(2, Math.ceil(L / 4))
  for (let i = 0; i <= N; i++) {
    const x = r.ax + (r.bx - r.ax) * i / N
    const z = r.az + (r.bz - r.az) * i / N
    if (bridgeAt(x, z)) continue
    if (waterSurfaceAt(x, z) === RESERVOIR.water && terrainHeight(x, z) < RESERVOIR.water - 0.5) minRoad = Math.min(minRoad, -1) // ось в ГЛУБОКОЙ воде «ТИХОГО»
    if (waterSurfaceAt(x, z) === 0 && terrainHeight(x, z) < -0.5) minRoad = Math.min(minRoad, -1.5) // ось в глубоком море без моста
    if (x > GES.x0 - 12 && x < GES.x1 + 12 && z > GES.axisZ - 8 && z < GES.axisZ + 8) minRoad = Math.min(minRoad, -0.5)
    const dDam = Math.min(
      Math.hypot(x - (GES.x0 + GES.x1) / 2, z - GES.axisZ) - (GES.x1 - GES.x0) / 2,
    )
    if (dDam < 12 && Math.abs(z - GES.axisZ) < 6) minRoad = Math.min(minRoad, dDam)
  }
}
check('дороги не пересекают воду/тело плотины', minRoad > 0, minRoad === -1 ? 'ось в глубокой воде!' : minRoad === -1.5 ? 'ось в море!' : minRoad === -0.5 ? 'ось в теле!' : `мин ${minRoad.toFixed(0)} м`)

// ---- 9. локация в списке, kind ges, 26 записей ----
// v56: +остров «КАРАСЬ» (kind island) — 26-я локация
check('ГЭС в TOWNS_LAYOUT (v56: +остров; v59: +свалка; v62: +ФАКЕЛ — 28)', TOWNS_LAYOUT.length === 32 && TOWNS_LAYOUT.some(t => t.kind === 'ges') && TOWNS_LAYOUT.some(t => t.kind === 'island'), TOWNS_LAYOUT.length + ' записей')

// ---- 10. пирс: вода у конца настила ----
const pierEnd = waterSurfaceAt(GES.pierX, GES.pierZ + 6)
check('у конца пирса — вода 6.5', pierEnd === RESERVOIR.water, String(pierEnd))
const pierShore = terrainHeight(GES.pierX, GES.pierZ - 4)
check('берег у основания пирса — суша', waterSurfaceAt(GES.pierX, GES.pierZ - 4) === null, pierShore.toFixed(1))

// ---- 11. эстуарий под плотиной — море у подошвы ----
const toeWater = waterSurfaceAt(-125, GES.axisZ + 8)
check('у подошвы водослива — морская вода (0)', toeWater === 0, String(toeWater))

// ---- 12. waterSurfaceAt не «фантомит» воду на суше ----
let phantoms = 0
for (let i = 0; i < 3000; i++) {
  const x = (Math.random() - 0.5) * 1500
  const z = (Math.random() - 0.5) * 1200
  const ws = waterSurfaceAt(x, z)
  if (ws === null) continue
  const h = terrainHeight(x, z)
  const dEll = Math.hypot((x - RESERVOIR.cx) / RESERVOIR.rx, (z - RESERVOIR.cz) / RESERVOIR.rz)
  const inChan = x > GES.chX0 && x < GES.chX1 && z > GES.chZ0 && z < GES.chZ1 + 1
  const legit = (ws === 0 && h <= 0.15) || (ws === RESERVOIR.water && (dEll < 0.99 || inChan) && h < RESERVOIR.water - 0.15)
  if (!legit) phantoms++
}
check('фантомной воды нет', phantoms === 0, phantoms + ' точек')

console.log(`\n=== test_v55: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
