// v56 «КЛЁВ»: юнит-тесты — остров «КАРАСЬ», подъездная грунтовка к
// пирсу ГЭС, вёсельная лодка (габариты/стоянка), гейты воды в ИИ
import { terrainHeight, waterSurfaceAt, TOWNS_LAYOUT, ROAD_AXES, RESERVOIR, GES, ISLAND_K, GES_PATH, ROWBOAT_SPOT } from '../src/lib/game/world'
import { vehHalfExtents, isWatercraft, type VehicleKind } from '../src/lib/game/vehicles'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}

// ---- 1. остров «КАРАСЬ»: ядро выше зеркала, пляж пологий ----
const coreH = terrainHeight(ISLAND_K.cx, ISLAND_K.cz)
check('ядро острова ~9.2', Math.abs(coreH - ISLAND_K.h) < 0.25, coreH.toFixed(2))
check('ядро — суша (выше зеркала на >2.5)', waterSurfaceAt(ISLAND_K.cx, ISLAND_K.cz) === null && coreH > RESERVOIR.water + 2.5, (coreH - RESERVOIR.water).toFixed(2) + ' м над водой')
// водолиния острова: между r 7 и r 11.5 — ищаем точку уреза
let beachR = -1
for (let r = ISLAND_K.r; r <= ISLAND_K.blend; r += 0.25) {
  if (waterSurfaceAt(ISLAND_K.cx - r, ISLAND_K.cz) !== null) { beachR = r; break }
}
check('урез воды на склоне острова (r 8..10.5)', beachR >= 8 && beachR <= 10.5, `r = ${beachR.toFixed(2)}`)
// пляж пологий: шаг высоты по радиусу ≤ 1.2 м на 0.5 м (вход в воду без обрыва)
let maxIsleStep = 0
for (let r = ISLAND_K.r - 1; r < beachR + 2; r += 0.5) {
  const h1 = terrainHeight(ISLAND_K.cx - r, ISLAND_K.cz)
  const h2 = terrainHeight(ISLAND_K.cx - r - 0.5, ISLAND_K.cz)
  maxIsleStep = Math.max(maxIsleStep, Math.abs(h2 - h1))
}
check('пляж острова пологий (≤1.2 м на 0.5 м)', maxIsleStep <= 1.2, maxIsleStep.toFixed(2))
// остров целиком в глубокой чаше: вокруг ядра (r 13) — вода со всех сторон
let ringWater = 0, ringDirs = 0
for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
  ringDirs++
  const wx = ISLAND_K.cx + Math.cos(a) * (beachR + 4), wz = ISLAND_K.cz + Math.sin(a) * (beachR + 4)
  if (waterSurfaceAt(wx, wz) === RESERVOIR.water && terrainHeight(wx, wz) < RESERVOIR.water - 1) ringWater++
}
check('вокруг острова — глубокая вода во всех направлениях', ringWater === ringDirs, `${ringWater}/${ringDirs}`)

// ---- 2. локация #26 в списке ----
const isle = TOWNS_LAYOUT.find(t => t.kind === 'island')
check('«ОСТРОВ «КАРАСЬ» — 26-я локация (v59: 27 записей)', TOWNS_LAYOUT.length === 31 && !!isle && isle.name.includes('КАРАСЬ'), TOWNS_LAYOUT.length + ' записей')
check('flat 0 (без флаттена — рельеф руками), navR 18', !!isle && isle.flat === 0 && isle.navR === 18)
// флаттен-изоляция: ни один чужой flat-круг не задевает ядро острова
let isleOverlap = false, isleOverlapName = ''
for (const t of TOWNS_LAYOUT) {
  if (t.kind === 'island' || t.flat === 0) continue
  if (Math.hypot(ISLAND_K.cx - t.x, ISLAND_K.cz - t.z) < t.flat + 8) { isleOverlap = true; isleOverlapName = t.name }
}
check('ядро острова не на чужом флаттене', !isleOverlap, isleOverlapName)

// ---- 3. подъездная грунтовка ГЭС ----
let pathDry = true, pathMinH = Infinity, pathMaxStep = 0
for (let i = 0; i < GES_PATH.length; i++) {
  const [x, z] = GES_PATH[i]
  if (waterSurfaceAt(x, z) !== null) pathDry = false
  pathMinH = Math.min(pathMinH, terrainHeight(x, z))
  if (i > 0) {
    const h0 = terrainHeight(GES_PATH[i - 1][0], GES_PATH[i - 1][1])
    pathMaxStep = Math.max(pathMaxStep, Math.abs(terrainHeight(x, z) - h0))
  }
}
check('весь путь подъезда — суша', pathDry)
check('путь — высоко от моря (min > 4; у Р-1 6.2 — уже долина)', pathMinH > 4, pathMinH.toFixed(2))
check('профиль пути плавный (шаг сегмента ≤ 1.6 м)', pathMaxStep <= 1.6, pathMaxStep.toFixed(2))
// конец пути — у схода на пирс (≤ 8 м от начала настила)
const [ex0, ez0] = GES_PATH[GES_PATH.length - 1]
check('конец пути у пирса (≤8 м от основания)', Math.hypot(ex0 - GES.pierX, ez0 - (GES.pierZ - 4)) <= 8, Math.hypot(ex0 - GES.pierX, ez0 - (GES.pierZ - 4)).toFixed(1) + ' м')
// начало — у Р-1 (ось Каменка→Центральный): дистанция до прямой ≤ 12
{
  const a = TOWNS_LAYOUT[0], b = TOWNS_LAYOUT[4]
  const [sx0, sz0] = GES_PATH[0]
  const abx = b.x - a.x, abz = b.z - a.z
  const t = Math.max(0, Math.min(1, ((sx0 - a.x) * abx + (sz0 - a.z) * abz) / (abx * abx + abz * abz)))
  const d = Math.hypot(sx0 - (a.x + abx * t), sz0 - (a.z + abz * t))
  check('начало пути примыкает к Р-1 (≤12 м)', d <= 12, d.toFixed(1) + ' м')
}
// оси полотна зарегистрированы (hw 4.25 — лента 8.5 м)
{
  const first = GES_PATH[0], second = GES_PATH[1]
  const found = ROAD_AXES.some(r => r.ax === first[0] && r.az === first[1] && r.bx === second[0] && r.bz === second[1] && r.hw === 4.25)
  check('сегменты пути в ROAD_AXES (hw 4.25)', found)
}

// ---- 4. вёсельная лодка ----
check('габариты rowboat (hx 0.75 / hz 1.75)', vehHalfExtents('rowboat').hx === 0.75 && vehHalfExtents('rowboat').hz === 1.75)
check('isWatercraft: катер и лодка — плавсредства', isWatercraft('boat' as VehicleKind) && isWatercraft('rowboat' as VehicleKind) && !isWatercraft('jeep' as VehicleKind))
const rbDepth = (waterSurfaceAt(ROWBOAT_SPOT.x, ROWBOAT_SPOT.z) ?? -99) - terrainHeight(ROWBOAT_SPOT.x, ROWBOAT_SPOT.z)
check('стоянка лодки — глубокая вода (≥1.5 м под килём)', rbDepth >= 1.5, rbDepth.toFixed(2) + ' м')
check('стоянка у пирса (≤4 м от настила)', Math.hypot(ROWBOAT_SPOT.x - GES.pierX, ROWBOAT_SPOT.z - (GES.pierZ + 4)) <= 4)
// от стоянки до острова — чистая вода по прямой (можно доплыть/догрести)
{
  const mx = (ROWBOAT_SPOT.x + ISLAND_K.cx) / 2, mz = (ROWBOAT_SPOT.z + ISLAND_K.cz) / 2
  const wsM = waterSurfaceAt(mx, mz)
  check('путь лодка→остров — по воде (середина = 6.5)', wsM === RESERVOIR.water, String(wsM))
}

// ---- 5. точки спавна фауны — сухие (кабан больше не в озере) ----
// BOAR_SPOTS не экспортированы — проверяем сам «бывший underwater» спот:
// вокруг (-160,155) в радиусе 7 м — суша; и вне r+25 круга ГЭС
{
  let dry = true
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
    const x = -160 + Math.cos(a) * 7, z = 155 + Math.sin(a) * 7
    if (waterSurfaceAt(x, z) !== null) dry = false
  }
  check('новая точка кабана (-160,155) — сухая зона', dry)
  const gesT = TOWNS_LAYOUT.find(t => t.kind === 'ges')!
  check('точка кабана вне r+25 круга ГЭС', Math.hypot(-160 - gesT.x, 155 - gesT.z) > gesT.radius + 25, Math.hypot(-160 - gesT.x, 155 - gesT.z).toFixed(0) + ' > ' + (gesT.radius + 25))
}

// ---- 6. ГЭС: navR покрывает пирс (внутри локации не «· 73 М») ----
{
  const ges = TOWNS_LAYOUT.find(t => t.kind === 'ges')!
  const pierD = Math.hypot(GES.pierX - (ges.navX ?? ges.x), GES.pierZ - (ges.navZ ?? ges.z))
  check('navR ГЭС покрывает пирс (navR ≥ дистанции)', (ges.navR ?? 0) >= pierD, `${pierD.toFixed(0)} ≤ ${ges.navR}`)
}

console.log(`\n=== test_v56: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
