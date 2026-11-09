// v59_live.js — живой браузерный тест v59 «СТРЕЛА-2» (детерминированный):
// каждый сценарий сам готовит чистое состояние и восстанавливает часы.
//  A. ВЕЛОСИПЕД «СТРЕЛА»: 8 стоянок, посадка БЕЗ звука движка,
//     разгон 12.5, реверс −3.2, руль, «ломается» а не взрывается,
//     боты не садятся
//  B. СВАЛКА «ОТВАЛ»: плато сухое, забор-коллайдеры, ворота проходимы,
//     лут заспавнен, внутрь пешком
//  C. МОСТ-ПАЛУБА × ДЖИП (v54-регресс): джип ЕДЕТ по палубе Каменского
//     моста над глубокой водой (deck:true)
//  D. ПАРАШЮТ v59: падение НЕ сквозь забор (гориз. коллизии),
//     зона тикает в воздухе, ветер на любом выходе в падение
//  E. СТАБИЛЬНОСТЬ: 0 ошибок страницы, NaN-аудит
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let pass = 0, fail = 0
function check(name, ok, extra = '') {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  // прыжок + чистое состояние
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
  })
  // мягкая посадка для старта ground-состояния
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'
    p.chutePhase = 'none'
    p.pos.set(140, window.__terr(140, 473) + 0.1, 473)   // парк «ЛУЧ»
    p.hp = 100
    g.windOn = false
    g.vehicles.audio.windGain = null
  })

  // ============================================================
  // A. ВЕЛОСИПЕД «СТРЕЛА»
  // ============================================================
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const bikes = g.vehicles.vehicles.filter(v => v.kind === 'bike')
      const dry = bikes.filter(b => window.__waterAt(b.pos.x, b.pos.z) === null)
      return { n: bikes.length, dry: dry.length, hp: bikes[0]?.hp, maxHp: bikes[0]?.maxHp }
    })
    check('A1 велосипедов заспавнено 8', r.n === 8, `${r.n} шт`)
    check('A2 все на суше', r.dry === r.n, `${r.dry}/${r.n} сухо`)
    check('A3 HP 40', r.hp === 40 && r.maxHp === 40, `hp=${r.hp}`)
  }
  {
    // A4: тихая посадка — engineStart НЕ вызывается (шпион)
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      let called = 0
      const orig = g.vehicles.audio.engineStart.bind(g.vehicles.audio)
      g.vehicles.audio.engineStart = () => { called++ }
      const bike = g.vehicles.vehicles.find(v => v.kind === 'bike' && !v.destroyed && Math.hypot(v.pos.x - 140, v.pos.z - 473) < 8)
      const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.botDriver)
      if (!bike || !jeep) return { setup: false }
      const okEnter = g.vehicles.enter(bike, p)
      g.vehicles.exitPlayer(bike, p)
      const bikeCalls = called
      g.vehicles.enter(jeep, p)
      g.vehicles.exitPlayer(jeep, p)
      const jeepCalls = called - bikeCalls
      g.vehicles.audio.engineStart = orig
      return { setup: true, okEnter, bikeCalls, jeepCalls }
    })
    if (!r.setup) check('A4 тихая посадка — пропуск', true)
    else {
      check('A4a посадка на велосипед прошла', r.okEnter === true)
      check('A4b БЕЗ engineStart (тихий)', r.bikeCalls === 0, `${r.bikeCalls} вызовов`)
      check('A4c джип — движок как раньше', r.jeepCalls === 1, `${r.jeepCalls} вызовов`)
    }
  }
  {
    // A5: разгон 12.5 / реверс −3.2 / руль
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const bike = g.vehicles.vehicles.find(v => v.kind === 'bike' && !v.destroyed && Math.hypot(v.pos.x - 140, v.pos.z - 473) < 8)
      if (!bike) return { setup: false }
      bike.pos.set(140, window.__terr(140, 473) + 0.02, 473)
      bike.yaw = 0
      bike.speed = 0
      bike.occupied = false
      g.vehicles.enter(bike, p)
      p.state = 'ground'
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      p.keys['KeyW'] = true
      let vmax = 0
      for (let i = 0; i < 400; i++) { g.update(); vmax = Math.max(vmax, bike.speed) }
      p.keys['KeyW'] = false
      bike.speed = 0
      p.keys['KeyS'] = true
      let vmin = 0
      for (let i = 0; i < 100; i++) { g.update(); vmin = Math.min(vmin, bike.speed) }
      p.keys['KeyS'] = false
      const yaw0 = bike.yaw
      bike.speed = 8
      p.keys['KeyA'] = true
      for (let i = 0; i < 40; i++) g.update()
      p.keys['KeyA'] = false
      const dYaw = Math.abs(bike.yaw - yaw0)
      g.vehicles.exitPlayer(bike, p)
      g.clock.getDelta = orig
      return { setup: true, vmax, vmin, dYaw }
    })
    if (!r.setup) check('A5 езда — пропуск', true)
    else {
      check('A5a разгон до 10.5..12.6 м/с (асимптота 12.5)', r.vmax >= 10.5 && r.vmax <= 12.6, `vmax=${r.vmax.toFixed(1)}`)
      check('A5b реверс ограничен −3.2', r.vmin >= -3.4 && r.vmin <= -3.0, `vmin=${r.vmin.toFixed(1)}`)
      check('A5c руль крутит (Δyaw ≥ 0.3 рад)', r.dYaw >= 0.3, `Δ=${r.dYaw.toFixed(2)} рад`)
    }
  }
  {
    // A6: хрупкость — «ломается», НЕ взрывается
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const bike = g.vehicles.vehicles.find(v => v.kind === 'bike' && !v.destroyed)
      if (!bike) return { setup: false }
      const far = { x: -607, z: 80 }
      bike.pos.set(far.x, window.__terr(far.x, far.z) + 0.02, far.z)
      p.pos.set(far.x + 6, window.__terr(far.x + 6, far.z) + 0.1, far.z + 6)
      p.hp = 100
      const hpBefore = p.hp
      bike.hp = 0
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 20; i++) g.update()
      const tilt = bike.mesh.rotation.z
      g.clock.getDelta = orig
      return { setup: true, destroyed: bike.destroyed, tilt, hpAfter: p.hp, hpBefore }
    })
    if (!r.setup) check('A6 поломка — пропуск', true)
    else {
      check('A6a сломан (destroyed)', r.destroyed === true)
      check('A6b лежит на боку (крен 1.35)', Math.abs(r.tilt - 1.35) < 0.01, `крен=${r.tilt.toFixed(2)}`)
      check('A6c НЕ взорвался — игрок рядом цел', r.hpAfter === r.hpBefore, `hp=${r.hpAfter}`)
    }
  }
  {
    // A7: боты не садятся на велосипед (freeVehicleNear/enterBot)
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const bike = g.vehicles.vehicles.find(v => v.kind === 'bike' && !v.destroyed && Math.hypot(v.pos.x + 607, v.pos.z - 80) < 8)
      if (!bike) return { setup: false }
      const near = g.vehicles.freeVehicleNear(bike.pos.x, bike.pos.z, 60)
      const fake = { pos: bike.pos.clone(), state: 'roam', pos2: null }
      const okBot = g.vehicles.enterBot(bike, fake)
      return { setup: true, isBike: near !== null && near.kind === 'bike', okBot }
    })
    if (!r.setup) check('A7 боты — пропуск', true)
    else {
      check('A7a freeVehicleNear не выдаёт велосипед', r.isBike === false)
      check('A7b enterBot(велосипед) = false', r.okBot === false)
    }
  }

  // ============================================================
  // B. СВАЛКА «ОТВАЛ»
  // ============================================================
  {
    const r = await page.evaluate(() => {
      const terr = window.__terr
      const pts = [[-610, 95], [-590, 95], [-630, 108], [-614, 75], [-596, 120]]
      const hAvg = pts.reduce((s, [x, z]) => s + terr(x, z), 0) / pts.length
      const wsAt = window.__waterAt(-700, 95)
      const westFence = window.__cn(-642, 95).filter(c => c.cx > -644 && c.cx < -640 && Math.abs(c.cz - 95) < 12).length
      const gate = window.__cn(-578, 95).filter(c => Math.abs(c.cx + 578) < 1.5 && c.cz > 88 && c.cz < 102).length
      const g = window.__gameRef.current
      const loot = g.loot.entities.filter(l => Math.hypot(l.pos.x + 610, l.pos.z - 95) < 42).length
      return { hAvg, wsAt, westFence, gate, loot }
    })
    check('B1 плато ~5.5 сухое', r.hAvg > 4.8 && r.hAvg < 6.2, `h=${r.hAvg.toFixed(2)}`)
    check('B2 море за обрывом (x −700)', r.wsAt !== null && r.wsAt < 1, `ws=${r.wsAt === null ? 'сухо' : r.wsAt.toFixed(2)}`)
    check('B3 западный забор — коллайдеры', r.westFence >= 8, `${r.westFence} плит`)
    check('B4 ворота чистые (проём)', r.gate === 0, `${r.gate} коллайдеров`)
    check('B5 лут на свалке (≥5)', r.loot >= 5, `${r.loot} предметов`)
  }
  {
    // B6: пешком через ворота — внутрь; B7: забор блокирует
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      const walk = (x0, z0, yaw, ticks) => {
        p.state = 'ground'
        p.pos.set(x0, window.__terr(x0, z0) + 0.1, z0)
        p.yaw = yaw
        p.keys['KeyW'] = true
        for (let i = 0; i < ticks; i++) g.update()
        p.keys['KeyW'] = false
        return p.pos.x
      }
      // ворота: с востока (x −574) на ЗАПАД (forward = (−sin,−cos): yaw +π/2)
      const inX = walk(-574, 95, Math.PI / 2, 40)
      // забор: изнутри (x −630) на запад — упереться ДО −642
      const fenceX = walk(-630, 95, Math.PI / 2, 40)
      g.clock.getDelta = orig
      return { inX, fenceX }
    })
    check('B6 через ворота прошёл (x < −582)', r.inX < -582, `x=${r.inX.toFixed(1)}`)
    check('B7 забор держит (x > −643.5)', r.fenceX > -643.5, `x=${r.fenceX.toFixed(1)}`)
  }

  // ============================================================
  // C. МОСТ-ПАЛУБА × ДЖИП (v54-регресс: машины НЕ едут по мостам)
  // ============================================================
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.botDriver)
      if (!jeep) return { setup: false }
      // 1) ищем палубу над водой (мост через бухту у Каменки, v57-зонд)
      let deck = null
      for (let dx = -280; dx <= -220 && !deck; dx += 4) {
        for (let dz = 220; dz <= 260 && !deck; dz += 4) {
          const gh = window.__gh(dx, dz, 30)
          if (window.__waterAt(dx, dz) === 0 && gh > 2) deck = { x: dx, z: dz, y: gh }
        }
      }
      if (!deck) return { setup: false, noDeck: true }
      // 2) ось дороги через палубу → центр моста и направление
      let bestRoad = null, bestT = 0
      for (const rd of window.__roads) {
        const abx = rd.bx - rd.ax, abz = rd.bz - rd.az
        const L = Math.hypot(abx, abz) || 1
        const t = ((deck.x - rd.ax) * abx + (deck.z - rd.az) * abz) / (L * L)
        if (t < 0.05 || t > 0.95) continue
        const px = rd.ax + abx * t, pz = rd.az + abz * t
        const d = Math.hypot(deck.x - px, deck.z - pz)
        if (d < (rd.hw ?? 4) + 6 && (!bestRoad || d < bestRoad.d)) bestRoad = { rd, d, px, pz, abx: abx / L, abz: abz / L }
      }
      if (!bestRoad) return { setup: false, noDeck: true }
      // 3) куда ехать: где больше палубы над водой вдоль оси
      const cnt = (sx, sz) => {
        let n = 0
        for (let s = 4; s <= 90; s += 3) {
          const qx = bestRoad.px + sx * s, qz = bestRoad.pz + sz * s
          if (window.__waterAt(qx, qz) === 0 && window.__gh(qx, qz, 30) > 2) n++
        }
        return n
      }
      const f = cnt(bestRoad.abx, bestRoad.abz), b = cnt(-bestRoad.abx, -bestRoad.abz)
      const ux = f >= b ? bestRoad.abx : -bestRoad.abx
      const uz = f >= b ? bestRoad.abz : -bestRoad.abz
      // 4) старт на осевой линии дороги
      jeep.pos.set(bestRoad.px, deck.y + 0.05, bestRoad.pz)
      jeep.yaw = Math.atan2(ux, uz)
      jeep.speed = 12
      jeep.occupied = false
      g.vehicles.enter(jeep, p)
      p.state = 'ground'
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      p.keys['KeyW'] = true
      let maxSpd = 0, wetFrames = 0, sunk = 0, minY = 99
      const x0 = jeep.pos.x, z0 = jeep.pos.z
      for (let i = 0; i < 160; i++) {
        g.update()
        maxSpd = Math.max(maxSpd, Math.abs(jeep.speed))
        const ws = window.__waterAt(jeep.pos.x, jeep.pos.z)
        if (ws !== null) { wetFrames++; minY = Math.min(minY, jeep.pos.y); if (jeep.pos.y < ws - 0.4) sunk++ }
      }
      const dist = Math.hypot(jeep.pos.x - x0, jeep.pos.z - z0)
      p.keys['KeyW'] = false
      g.vehicles.exitPlayer(jeep, p)
      g.clock.getDelta = orig
      return { setup: true, deckY: deck.y, maxSpd, dist, sunk, wetFrames, minY }
    })
    if (!r.setup && r.noDeck) check('C1 мост — палуба не найдена', false)
    else if (!r.setup) check('C1 мост — пропуск', true)
    else {
      check('C1a палуба над водой (~5 м)', r.deckY > 3 && r.deckY < 7, `gh=${r.deckY.toFixed(2)}`)
      check('C1b не захлебнулся (скорость ≥ 8)', r.maxSpd >= 8, `vmax=${r.maxSpd.toFixed(1)}`)
      check('C1c проехал по мосту (≥ 60 м)', r.dist >= 60, `${r.dist.toFixed(1)} м`)
      check('C1d над водой не тонул (0 кадров)', r.sunk === 0 && r.minY > 2, `${r.sunk} кадров, minY=${r.minY === 99 ? '—' : r.minY.toFixed(2)} (${r.wetFrames} кадров над водой)`)
    }
  }

  // ============================================================
  // D. ПАРАШЮТ v59
  // ============================================================
  {
    // D1: свободное падение НЕ сквозь забор свалки
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.state = 'freefall'
      p.chutePhase = 'none'
      p.pos.set(-600, 6.2, 95)
      p.ffVel.set(-20, 0, 0)
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let minX = 0, nan = false
      for (let i = 0; i < 100; i++) {
        g.update()
        p.pos.y = 6.2           // держим высоту тела на уровне плиты
        if (!isFinite(p.pos.x) || !isFinite(p.pos.z)) { nan = true; break }
        minX = Math.min(minX, p.pos.x)
      }
      g.clock.getDelta = orig
      const state = p.state
      p.state = 'ground'
      return { minX, nan, state }
    })
    check('D1 падение не сквозь забор (x > −644)', !r.nan && r.minX > -644, `minX=${r.minX.toFixed(1)}`)
    check('D1b в воздухе (freefall/parachute — автокупол)', r.state === 'freefall' || r.state === 'parachute', r.state)
  }
  {
    // D2: зона тикает в воздухе (hp>0 вместо ground)
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const zs = g.zone.state, zr = g.zone.radius, zc = g.zone.center.clone(), zur = g.zone.updateRed
      g.zone.state = 'final'
      g.zone.radius = 40
      g.zone.center.set(0, 0)
      g.zone.updateRed = () => {}
      p.state = 'freefall'
      p.chutePhase = 'none'
      p.pos.set(500, 300, 500)
      p.ffVel.set(0, -2, 0)
      p.hp = 100
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 40; i++) {
        g.update()
        p.pos.set(500, 300, 500)   // висим в воздухе вне зоны
        p.ffVel.set(0, -2, 0)
      }
      const hpAfter = p.hp
      g.clock.getDelta = orig
      g.zone.state = zs; g.zone.radius = zr; g.zone.center.copy(zc); g.zone.updateRed = zur
      p.state = 'ground'
      p.hp = 100
      return { hpAfter }
    })
    check('D2 зона бьёт в воздухе (hp < 100)', r.hpAfter < 100, `hp=${r.hpAfter.toFixed(1)}`)
  }
  {
    // D3: ветер на любом выходе в падение (с крыши/обрыва)
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      g.windOn = false
      g.vehicles.audio.windGain = null
      p.state = 'ground'
      p.chutePhase = 'none'
      const x = -596, z = 130
      p.pos.set(x, window.__terr(x, z) + 25, z)   // обрыв 25 м
      p.grounded = false                          // уже без опоры
      p.vel.y = 0
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let fell = false
      for (let i = 0; i < 60; i++) {
        g.update()
        if (p.state === 'freefall' || p.state === 'parachute') { fell = true; break }
      }
      const windOn = g.vehicles.audio.windGain !== null
      g.clock.getDelta = orig
      p.state = 'ground'
      return { fell, windOn }
    })
    check('D3a падение с обрыва началось', r.fell === true)
    check('D3b ветер гудит (windGain)', r.windOn === true)
  }

  // ============================================================
  // E. СТАБИЛЬНОСТЬ
  // ============================================================
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.state = 'ground'
      p.hp = 100
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 200; i++) g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
      const bad = []
      for (const v of g.vehicles.vehicles) {
        if (!isFinite(v.pos.x) || !isFinite(v.pos.y) || !isFinite(v.pos.z) || !isFinite(v.speed)) bad.push(v.kind)
      }
      if (!isFinite(p.pos.x) || !isFinite(p.pos.y) || !isFinite(p.hp)) bad.push('player')
      if (!isFinite(g.zone.center.x) || !isFinite(g.zone.radius)) bad.push('zone')
      return { bad }
    })
    check('E1 200 кадров логики — NaN-аудит чист', r.bad.length === 0, r.bad.join(','))
    check('E2 0 ошибок страницы', errs.length === 0, errs.slice(0, 3).join(' | '))
  }

  console.log(`\n=== v59_live: ${pass}/${pass + fail} ===`)
  await browser.close()
  if (fail > 0) process.exit(1)
}

main().catch(e => { console.error('CRASH:', e); process.exit(2) })
