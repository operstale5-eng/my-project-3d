// ============================================================
// v51_live.js — живой тест v51 «ИКАР»:
//  A. МОТОДЕЛЬТАПЛАН: стоянка → посадка F → разбег (SHIFT) →
//     отрыв [S] → набор высоты → разворот [D] → панель HUD →
//     ПРЫЖОК С ПАРАШЮТОМ [F] → купол → приземление; трайк без
//     пилота планирует
//  B. РЕГРЕСС БАГФИКСОВ v51 (выборка живых):
//     - взрыв (граната) теперь бьёт технику
//     - молотов НЕ жжёт сквозь перекрытие (dy-фильтр)
//     - HUD: чип «Y грибы» + НЕТ фантомного спидометра за ручкой
//     - interactLabel мины (был пустой промпт)
//     - ветровой конус ВПП живой (доворачивается по ветру)
//     - РПГ: попадание идёт в shotsHit (точность ≠ 0%)
// Урок v47: ручные g.update() в цикле — ТОЛЬКО с debugSkipRender.
// Запуск: node scripts/v51_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v51'
fs.mkdirSync(DIR, { recursive: true })
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => window.__gameRef.current.jumpFromPlane())
  // быстрый детерминированный десант (freefall → парашют → земля)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
  })
  check('матч поднят, десант', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0          // godmode для секций A
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
  await sleep(600)

  // ---- скриншоты ДО полёта (трайк цел на стоянке): стоянка/щит/конус ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    const gy = window.__terr(649, -58) + 0.16
    pl.pos.set(649, gy + 1.7, -58); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = 0.35; pl.pitch = -0.06
    g.update()
  })
  await sleep(900)
  await page.screenshot({ path: `${DIR}/v51_trike_parking.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v51_trike_parking.jpg')

  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    const gy = window.__terr(643, -56) + 0.16
    pl.pos.set(643, gy + 1.7, -56); pl.vel.set(0, 0, 0)
    pl.yaw = Math.PI / 2 + 0.25; pl.pitch = -0.12
    g.update()
  })
  await sleep(900)
  await page.screenshot({ path: `${DIR}/v51_sign.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v51_sign.jpg')

  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    const gy = window.__terr(630, -158) + 0.16
    pl.pos.set(630, gy + 1.7, -158); pl.vel.set(0, 0, 0)
    pl.yaw = 0.5; pl.pitch = 0.32
    g.update()
  })
  await sleep(900)
  await page.screenshot({ path: `${DIR}/v51_windsock.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v51_windsock.jpg')

  // ================= A. «ИКАР»: полный цикл =================
  // A1: трайк на стоянке у южного торца ВПП (севернее Ан-2)
  const spot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.trike
    return { x: t.pos.x, y: t.pos.y, z: t.pos.z, destroyed: t.destroyed, airborne: t.isAirborne }
  })
  check('A1 трайк на стоянке ВПП (655, -48)', Math.abs(spot.x - 655) < 1.5 && Math.abs(spot.z + 48) < 1.5 && !spot.destroyed && !spot.airborne,
    `(${spot.x.toFixed(1)}, ${spot.z.toFixed(1)}) h=${spot.y.toFixed(1)}`)

  // A2: посадка F (interact честным путём)
  const boardMsg = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(654, g.trike.pos.y + 0.1, -46); pl.vel.set(0, 0, 0); pl.grounded = true
    g.update()
    const msg = g.interact()
    return { msg, riding: g.trike.riding, driving: pl.driving }
  })
  check('A2 посадка F: riding + driving', boardMsg.riding && boardMsg.driving && /ИКАР/.test(boardMsg.msg || ''), boardMsg.msg)

  // A3+A4: разбег SHIFT ~7 с → отрыв [S]
  const roll = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.player.keys['ShiftLeft'] = true
    let v = 0
    for (let i = 0; i < 190; i++) { g.update(); v = g.trike.vSpeed }
    g.player.keys['KeyS'] = true
    let airborne = false
    for (let i = 0; i < 20 && !airborne; i++) { g.update(); airborne = g.trike.isAirborne }
    g.player.keys['KeyS'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { v, airborne, z: g.trike.pos.z }
  })
  check('A3 разбег: скорость отрыва ≥ 18 м/с', roll.v >= 18, `v=${roll.v.toFixed(1)} м/с`)
  check('A4 отрыв [S]: airborne', roll.airborne, `z=${roll.z.toFixed(0)} (к торцу 36)`)

  // A5: набор высоты — газ + тангаж 6.5 с (командная вертикаль), затем горизонт 2 с
  const climb = await page.evaluate((baseY) => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.player.keys['ShiftLeft'] = true
    g.player.keys['KeyS'] = true
    for (let i = 0; i < 160; i++) g.update()
    g.player.keys['KeyS'] = false
    for (let i = 0; i < 40; i++) g.update()
    g.player.keys['ShiftLeft'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    const t = g.trike
    return { alt: t.alt - baseY, v: t.vSpeed }
  }, spot.y)
  check('A5 набор высоты: ≥ 25 м над ВПП', climb.alt >= 25, `высота ${climb.alt.toFixed(0)} м, v=${climb.v.toFixed(0)} м/с`)

  // A6: разворот [D] — траектория уходит с осевой
  const turn = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.trike
    const x0 = t.pos.x
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.player.keys['KeyD'] = true
    for (let i = 0; i < 50; i++) g.update()
    g.player.keys['KeyD'] = false
    for (let i = 0; i < 30; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { dx: t.pos.x - x0, alt: t.alt }
  })
  check('A6 разворот [D]: траектория ушла с осевой', Math.abs(turn.dx) > 8, `снос ${turn.dx.toFixed(0)} м`)

  // A7: панель HUD «ИКАР» в полёте (DOM) + НЕТ фантомного спидометра
  await sleep(1500)
  const hudTxt = await page.evaluate(() => document.body.innerText)
  check('A7 HUD: панель «МОТОДЕЛЬТАПЛАН «ИКАР»»', hudTxt.includes('МОТОДЕЛЬТАПЛАН «ИКАР»'))
  check('A7b HUD: фантомного спидометра за ручкой НЕТ (v51)', !hudTxt.includes('F — ВЫЙТИ · SPACE — ТОРМОЗ'))

  // A8: скриншот в полёте (взгляд на остров)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = -0.34; g.player.yaw = Math.PI
    g.update()
  })
  await sleep(800)
  await page.screenshot({ path: `${DIR}/v51_flight.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v51_flight.jpg')

  // A9: ПРЫЖОК С ПАРАШЮТОМ [F] в полёте
  const jump = await page.evaluate((baseY) => {
    const g = window.__gameRef.current
    const altBefore = g.trike.alt - baseY
    const msg = g.interact()
    return { msg, state: g.player.state, riding: g.trike.riding, airborne: g.trike.isAirborne, altBefore }
  }, spot.y)
  check('A9 прыжок [F]: freefall, трайк без пилота планирует', jump.state === 'freefall' && !jump.riding && jump.airborne,
    `${jump.msg} (с высоты ${jump.altBefore.toFixed(0)} м)`)
  // быстрый спуск: купол → земля (детерминированные кадры)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let chute = false
    for (let i = 0; i < 100 && g.player.state === 'freefall'; i++) { g.update(); chute = chute || g.player.state === 'parachute' }
    for (let i = 0; i < 900 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
  })
  const afterJump = await page.evaluate(() => window.__gameRef.current.player.state)
  check('A10 купол раскрылся сам и приземление', afterJump === 'ground', `state=${afterJump}`)

  // ================= B. РЕГРЕСС ФИКСОВ v51 =================
  // B1: взрыв (граната) бьёт технику
  const expVeh = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v => !v.destroyed && v.kind !== 'boat')
    if (!v) return { ok: false }
    const hp0 = v.hp
    const at = g.player.pos.clone().set(v.pos.x + 2.5, v.pos.y + 1, v.pos.z)
    g.explosion(at, 9, 105, false, 'ГРАНАТА')
    return { ok: true, hp0, hp1: v.hp, name: v.kind }
  })
  check('B1 взрыв бьёт технику (v51: граната → машина)', expVeh.ok && expVeh.hp1 < expVeh.hp0,
    `${expVeh.name}: ${expVeh.hp0?.toFixed(0)} → ${expVeh.hp1?.toFixed(0)}`)

  // B2: молотов НЕ жжёт сквозь перекрытие (реальный урон)
  // v71: телепорт в тихий угол — после B1-взрыва боты агрятся на
  // бессмертного игрока и их пули попадали в замер «над огнём»
  // (изолированная проба v71_probe_fire: ниже 0 / на ногах 11.6 / выше 15)
  const molotov = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-602, window.__terr(-602, -106) + 1.72, -106)
    pl.vel.set(0, 0, 0); pl.state = 'ground'; pl.grounded = true
    g.fireZones.length = 0
    const stub = pl.takeDamage
    let taken = 0
    pl.takeDamage = (d) => { taken += d; pl.hp = Math.max(0, pl.hp - d); return true }
    pl.hp = 100
    const px = pl.pos.x, pz = pl.pos.z, py = pl.pos.y
    // огонь на 4 м НИЖЕ ног (этаж/грунт под перекрытием)
    g.fireZones.push({ pos: pl.pos.clone().set(px, py - 4, pz), r: 4.4, t: 0, dur: 4, crackleT: 0 })
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 20; i++) g.update()
    const above = taken
    // контроль: тот же огонь на уровне ног — горит (датчик жив)
    g.fireZones.push({ pos: pl.pos.clone().set(px, py, pz), r: 4.4, t: 0, dur: 4, crackleT: 0 })
    for (let i = 0; i < 20; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    pl.takeDamage = stub
    pl.hp = 100
    return { above, same: taken - above }
  })
  check('B2 молотов: этажом ниже НЕ жжёт', molotov.above === 0, `урон над огнём ${molotov.above.toFixed(1)}`)
  check('B2b контроль: на уровне ног — горит', molotov.same > 5, `урон ${molotov.same.toFixed(1)}`)

  // B3: HUD-чип «Y грибы» (v71: пауза на React-снапшот — раньше
  // читался сразу после ручных g.update() и ловил стейл DOM)
  await sleep(700)
  const chips = await page.evaluate(() => document.body.innerText)
  check('B3 HUD: чип «Y грибы»', chips.includes('Y грибы'))

  // B4: interactLabel мины (был пустой — плашки не было)
  const labels = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    g.loot.spawn({ kind: 'mine', amount: 1 }, pl.pos.x + 0.6, pl.pos.y + 0.1, pl.pos.z, 'military')
    const label = g.interactLabel()
    const e = g.loot.entities[g.loot.entities.length - 1]
    e.alive = false; g.loot.scene.remove(e.mesh)
    return { label }
  })
  check('B4 interactLabel: «Мина «ЛЕПЕСТОК»» (был пустой)', labels.label === 'Мина «ЛЕПЕСТОК»', JSON.stringify(labels.label))

  // B5: ветровой конус доворачивается по ветру — форсируем смену
  // направления ветра и смотрим, как шарнир его д*rжу*т (30 кадров)
  const sock = await page.evaluate(() => {
    const g = window.__gameRef.current
    const ws = g.world.meteoAnim.windsock
    const r0 = ws.rotation.y
    g.meteoWindDir = (g.meteoWindDir || 0) + 1.6
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 30; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { r0, r1: ws.rotation.y, cone: g.world.meteoAnim.windsockCone.rotation.z }
  })
  const dSock = Math.abs(((sock.r1 - sock.r0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI)
  check('B5 ветровой конус: доворачивается по ветру', dSock > 0.3,
    `поворот ${sock.r0.toFixed(2)}→${sock.r1.toFixed(2)} (Δ${dSock.toFixed(2)} рад), провис ${((-Math.PI / 2 - sock.cone) * 57.3).toFixed(0)}°`)

  // B6: РПГ — попадание в shotsHit (точность ≠ 0%)
  const rpg = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    // ровная открытая площадка — южная часть ВПП (полотно +0.14;
    // ВАЖНО: НЕ trike.pos.y — трайк после прыжка мог планировать)
    pl.pos.set(648, window.__terr(648, -120) + 0.16, -120); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = 0; pl.pitch = 0
    pl.hp = 100
    pl.inv.slots[0].weaponId = 'rpg7'; pl.inv.slots[0].mag = 2; pl.inv.activeSlot = 0
    pl.inv.ammo['rocket'] = 4
    const b = g.bots.bots.find(b => b.alive && !b.drivingVehicle
      && b.state !== 'inplane' && b.state !== 'freefall' && b.state !== 'parachute')
    if (!b) return { ok: false }
    // цель ровно по линии взгляда (после сброса_pitch/yaw); бот в
    // 'roam' ходит — пинуем его на месте как манекен каждый кадр
    const dir = pl.lookDir()
    const eye = pl.eyePos()
    const bt = { x: eye.x + dir.x * 30, y: eye.y - 0.9 + dir.y * 30, z: eye.z + dir.z * 30 }
    b.pos.set(bt.x, bt.y, bt.z)
    b.state = 'roam'
    pl.driving = false; pl.riding = false
    const f0 = pl.stats.shotsFired, h0 = pl.stats.shotsHit
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    pl.tryFire()
    const trace = []
    for (let i = 0; i < 40; i++) {
      b.pos.set(bt.x, bt.y, bt.z)
      g.update()
      if (g.rockets[0] && i % 4 === 0) {
        const p = g.rockets[0].mesh.position
        trace.push(`${p.x.toFixed(0)},${p.y.toFixed(1)},${p.z.toFixed(0)}`)
      }
    }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { ok: true, fired: pl.stats.shotsFired - f0, hit: pl.stats.shotsHit - h0, trace: trace.join(' | '), botAlive: b.alive, botY: b.pos.y, plState: pl.state, plPos: `${pl.pos.x.toFixed(0)},${pl.pos.y.toFixed(1)},${pl.pos.z.toFixed(0)}` }
  })
  check('B6 РПГ: попадание в shotsHit (v51)', rpg.ok && rpg.fired >= 1 && rpg.hit >= 1,
    `выстрелов ${rpg.fired}, попаданий ${rpg.hit} · трасса: ${rpg.trace} · бот ${rpg.botAlive ? 'жив' : 'мёртв'} y=${rpg.botY} · игрок ${rpg.plState} ${rpg.plPos}`)

  // ---- финальный высотный снимок с «ИКАРА» (если жив) — вся карта с воздуха ----
  const trikeAlive = await page.evaluate(() => !window.__gameRef.current.trike.destroyed)
  if (trikeAlive) {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const t = g.trike
      const pl = g.player
      t.riding = true; pl.driving = true
      t.throttle = 0.8; t.airborne = true; t.speed = 24
      t.pos.set(420, 135, -180)
      pl.pos.set(t.pos.x, t.pos.y + 0.58, t.pos.z)
      pl.yaw = 2.6; pl.pitch = -0.5
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 20; i++) g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
    })
    await sleep(900)
    try {
      await page.screenshot({ path: `${DIR}/v51_air_map.jpg`, type: 'jpeg', quality: 88, timeout: 60000 })
      console.log('снимок: v51_air_map.jpg (высота ~135 м)')
    } catch (e) {
      console.log('снимок v51_air_map пропущен (таймаут рендера с высоты)')
    }
  }

  check('0 ошибок страницы', errs.length === 0, errs.slice(0, 3).join(' | '))
  await browser.close()

  const failed = results.filter(r => !r.ok).length
  console.log(`\n=== ИТОГ v51_live: ${results.length - failed}/${results.length} ===`)
  if (failed > 0) process.exit(1)
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
