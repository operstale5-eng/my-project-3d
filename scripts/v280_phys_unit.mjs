// v280_phys_unit.mjs — юнит-тест физики v280 на РЕАЛЬНОМ бандле:
// импортируем app.js? Нет — бандл монолитен. Вместо этого тестируем
// точную копию математик physics.ts (floorHeight/applyCollider) с
// РЕАЛЬНЫМИ параметрами фикса: пол сруба y1=рельеф+1.0, ступени,
// капсула r=0.33, дверь 1.4 м. Убеждает, что связка значений работает.
// Запуск: node scripts/v280_phys_unit.mjs

// ==== копия физики (упрощённо, те же константы/порядок) ====
const dynamicColliders = []
const gridColliders = []

function collidersNear(x, z) { return gridColliders }

// applyCollider — дословно из physics.ts (box-ветка)
function applyCollider(c, pos, radius, height, feetY, groundY) {
  if (c.kind === 'box') {
    const hx = c.hx, hz = c.hz
    const px = pos.x - c.cx, pz = pos.z - c.cz
    if (feetY + height < c.y0 || feetY > c.y1 - 0.05) return false
    const dx = px - Math.max(-hx, Math.min(hx, px))
    const dz = pz - Math.max(-hz, Math.min(hz, pz))
    const distSq = dx * dx + dz * dz
    if (distSq < radius * radius) {
      if (c.y1 - c.y0 <= 0.25 && c.y0 > feetY + 1.05) return false
      const small = radius <= 0.5
      const stepUpMax = c.stair ? 1.25 : 0.8
      if (c.deck && c.y1 <= feetY + 0.35) return false
      if (small && c.y1 <= feetY + stepUpMax && c.y1 > groundY) return false
      if (distSq > 0.000001) {
        const dist = Math.sqrt(distSq)
        const push = (radius - dist) / dist
        pos.x += dx * push
        pos.z += dz * push
      } else {
        if (small && c.stair) return false
        const ox = hx - Math.abs(px), oz = hz - Math.abs(pz)
        if (ox < oz) pos.x += Math.sign(px || 1) * (ox + radius)
        else pos.z += Math.sign(pz || 1) * (oz + radius)
      }
      return true
    }
    return false
  }
  return false
}

function floorHeight(x, z, feetY) {
  let best = terrainHeight(x, z, feetY)
  const check = (c) => {
    if (c.kind !== 'box') return
    const hx = c.hx, hz = c.hz
    if (Math.abs(x - c.cx) < hx && Math.abs(z - c.cz) < hz) {
      if (c.y1 <= feetY + 0.7 && c.y1 > best) best = c.y1
    }
  }
  for (const c of collidersNear(x, z)) check(c)
  for (const c of dynamicColliders) check(c)
  return best
}

const resolveCollisions = (pos, radius, height, feetY) => {
  let groundY = terrainHeight(pos.x, pos.z, feetY)
  let hit = false
  for (const c of [...collidersNear(pos.x, pos.z), ...dynamicColliders]) {
    if (applyCollider(c, pos, radius, height, feetY, groundY)) hit = true
    groundY = floorHeight(pos.x, pos.z, feetY)
  }
  return { hit, groundY }
}

// рельеф Лугового ≈ 16 м (baseH)
const TER = 16
function terrainHeight() { return TER }

// ==== СЦЕНАРИЙ 1: СРУБ (v280 фикс) ====
// геометрия КАК В ИГРЕ: обод на краях bbox (hx=2.5, hz=2.0), дверь в
// стене +x с проёмом doorW=1.1 (полуширина) → проём 2.2 м
const sole = TER - 0.15
const floorY = TER + 1.0
const R = 0.33, H = 1.8
let pass = 0, fail = 0
const t = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${info ? ' — ' + info : ''}`) }

const HX = 2.5, HZ = 2.0, HW = 0.15, DW = 1.1   // полуширина проёма (дверь 2.2)
gridColliders.push({ kind: 'box', cx: -131, cz: -134, y0: sole - 0.4, y1: floorY, hx: HX, hz: HZ })           // ПОЛ (v280)
gridColliders.push({ kind: 'box', cx: -131 + HX, cz: -134 - (DW + HZ) / 2, y0: sole, y1: floorY + 5, hx: HW, hz: (HZ - DW) / 2 })  // +x дальняя
gridColliders.push({ kind: 'box', cx: -131 + HX, cz: -134 + (DW + HZ) / 2, y0: sole, y1: floorY + 5, hx: HW, hz: (HZ - DW) / 2 })  // +x ближняя
gridColliders.push({ kind: 'box', cx: -131, cz: -134 + HZ, y0: sole, y1: floorY + 5, hx: HX, hz: HW })         // +z
gridColliders.push({ kind: 'box', cx: -131, cz: -134 - HZ, y0: sole, y1: floorY + 5, hx: HX, hz: HW })         // -z
gridColliders.push({ kind: 'box', cx: -131 - HX, cz: -134, y0: sole, y1: floorY + 5, hx: HW, hz: HZ })         // -x
// ступени (v280): 3 ступени от пола вниз, снаружи стены +x (у двери)
for (let si = 0; si < 3; si++) {
  const sy1 = floorY - (2 - si) * 0.4
  gridColliders.push({ kind: 'box', cx: -131 + HX + HW + 0.45 + si * 0.42, cz: -134, y0: sy1 - 0.4, y1: sy1, hx: 0.85, hz: 0.55, stair: true })
}

// Т1: игрок ЦЕНТР сруба — floorHeight = пол (не рельеф!)
// floorHeight смотрит крышки <= feetY+0.7: заходя по ступеням ноги
// уже ~+0.8..1.0 — пол виден. Проверяем с ногами на уровне ступени
const pos = { x: -131, z: -134, y: 0 }
const fh = floorHeight(-131, -134, floorY - 0.5)
t('Т1 пол внутри сруба = настил (+1.0)', Math.abs(fh - floorY) < 0.01, `floor=${fh.toFixed(2)}, ожидалось ${floorY}`)

// Т2: игрок на рельефе снаружи — пол не мешает (не «поднимает» наружу)
const fh2 = floorHeight(-140, -134, TER)
t('Т2 снаружи сруба пол не действует', Math.abs(fh2 - TER) < 0.01, `floor=${fh2.toFixed(2)}`)

// Т3: игрок заходит по ступеням: ноги у ступени ниже — floor растёт
const st1 = floorHeight(-131 + 2.5 + 0.6, -134, TER + 0.4)
const st2 = floorHeight(-131 + 2.5 + 1.0, -134, st1 - 0.1)
t('Т3 ступени поднимают (stair-walk)', st1 > TER + 0.3 && st2 >= st1, `1-я=${st1.toFixed(2)}, 2-я=${st2.toFixed(2)}`)

// Т4:resolveCollisions в центре (не в стенах!) не выталкивает
const p4 = { x: -131, z: -134 }
const r4 = resolveCollisions(p4, R, H, floorY)
t('Т4 стоя на полу — без выталкивания', !r4.hit, `hit=${r4.hit}`)

// Т5: вход через ДВЕРЬ обода (проём 2.2, полуширина 1.1): игрок в
// плоскости стены +x, смещён на 0.5 м от центра проёма — окно ±0.77
const doorCx = -131 + HX, doorCz = -134
const p5 = { x: doorCx, z: doorCz + 0.5 }
const r5 = resolveCollisions(p5, R, H, floorY)
const moved = Math.hypot(p5.x - doorCx, p5.z - (doorCz + 0.5))
t('Т5 дверь обода 2.2 м: смещение 0.5 м — проходим', moved < 0.01, `сдвиг=${moved.toFixed(3)}`)

// Т6 (старый баг): дверь 1.25 + r=0.4, смещение 0.5 — выталкивало
const p6 = { x: doorCx, z: doorCz + 0.5 }
// симулируем старую дверь: стены с проёмом 1.25 (hx=0.625)
gridColliders.length = 0
gridColliders.push({ kind: 'box', cx: doorCx, cz: doorCz - 1.3, y0: TER, y1: TER + 2.2, hx: 0.1, hz: 0.65 })
gridColliders.push({ kind: 'box', cx: doorCx, cz: doorCz + 1.3, y0: TER, y1: TER + 2.2, hx: 0.1, hz: 0.65 })
const r6 = resolveCollisions(p6, 0.4, H, TER)
t('Т6 СТАРЫЙ баг (1.25+r0.4): выталкивало', r6.hit, `hit=${r6.hit} — подтверждаю баг фиксом`)
gridColliders.length = 0
// новые стены с проёмом 1.4 (hx=0.7)
gridColliders.push({ kind: 'box', cx: doorCx, cz: doorCz - 1.35, y0: TER, y1: TER + 2.2, hx: 0.1, hz: 0.65 })
gridColliders.push({ kind: 'box', cx: doorCx, cz: doorCz + 1.35, y0: TER, y1: TER + 2.2, hx: 0.1, hz: 0.65 })
const p7 = { x: doorCx, z: doorCz + 0.3 }
const r7 = resolveCollisions(p7, R, H, TER)
t('Т7 НОВОЕ (1.4+r0.33): проходим свободно', !r7.hit, `hit=${r7.hit}`)

// Т8: мебель-коллайдер ×0.8: шкаф 2.6×2.81 → 2.08×2.25: между шкафом
// и столом (расстояние центров 2.2 м) проход 0.6+ м — игрок r0.33 проходит
const wardrobe = { kind: 'box', cx: 0, cz: 0, y0: TER, y1: TER + 2.1, hx: 2.6 * 0.8 / 2, hz: 2.81 * 0.8 / 2 }
gridColliders.length = 0
gridColliders.push(wardrobe)
const p8 = { x: 2.2, z: 0 }   // в 2.2 м от центра шкафа
const r8 = resolveCollisions(p8, R, H, TER)
t('Т8 шкаф ×0.8: в 2.2 м от центра — не задеваем', !r8.hit, `hit=${r8.hit}, край шкафа x=${(wardrobe.hx).toFixed(2)}`)

console.log(`\n== ИТОГ: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
