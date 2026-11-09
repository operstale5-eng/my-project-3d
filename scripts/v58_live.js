// v58_live.js — живой браузерный тест v58 «ДЕСАНТ» (детерминированный):
// каждый сценарий САМ готовит чистое состояние (телепорт + сброс
// таймеров) и восстанавливает часы — реальное время между секциями
// не влияет на измерения.
//  A. ДЕСАНТ: наследование хода самолёта, разгон к терминалу 52,
//     раскрытие в 2 фазы, купол-крыло (нейтраль/[W]/[S]/разворот),
//     ФЛАРЕ → мягкая посадка; БЕЗ фларе → жёсткая с уроном
//  B. ВЫШКА «ПРЫЖОК»: площадки достижимы пешком по маршам,
//     прыжок с боевой = падение→автокупол→посадка на газон
//  C. БОТЫ-ДЕСАНТНИКИ: разгон падения, посадка на сушу
//  D. СТАБИЛЬНОСТЬ: без NaN, 0 ошибок страницы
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
  // подготовка: прыжок (замер наследования скорости) + чистая комната
  const a1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const p = g.player
    const h0 = Math.hypot(p.ffVel.x, p.ffVel.z)   // сразу после выхода
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.zone.state = 'final'; g.zone.radius = 9999; g.zone.center.set(0, 0)
    g.zone.updateRed = () => {}
    for (const b of g.bots.bots) if (b.alive) { b.pos.set(500, 40, 500); b.state = 'roam'; b.target = null; b.stateTimer = 999 }
    return { state: 'ok', h0: +h0.toFixed(1) }
  })
  check('A1 прыжок: freefall + унаследованный ход ~52 м/с (дрифт за бортом)', a1.h0 > 45 && a1.h0 < 60, `h=${a1.h0} м/с`)

  // A2: разгон к терминальной (весь сценарий в одном evaluate — чисто)
  const a2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(0, 600, 0)          // высоко над Центральным — чисто
    p.ffVel.set(0, 0, 0)
    p.setState('freefall')
    p.chutePhase = 'flying'; p.flareT = -1
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let v05 = 0
    for (let i = 0; i < 10; i++) { g.update(); v05 = p.ffVel.y }
    for (let i = 0; i < 500 && p.state === 'freefall'; i++) g.update()
    const vTerm = p.ffVel.y
    g.clock.getDelta = orig
    return { v05: +(-v05).toFixed(1), vTerm: +(-vTerm).toFixed(1), state: p.state }
  })
  check('A2 падение: разгон НЕ мгновенный (0.5 с ≈ 11-14 м/с)', a2.v05 >= 11 && a2.v05 <= 14, `v0.5=${a2.v05}`)
  check('A2 падение: терминальная ~52 м/с «на пузе»', a2.vTerm >= 50 && a2.vTerm <= 54, `vTerm=${a2.vTerm}`)

  // A3: ручное раскрытие на 280 м — фазы «сосиска»→«наполнение»→«полёт»
  const a3 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(0, 600, 0)
    p.ffVel.set(0, -52, 0)
    p.setState('freefall')
    p.chutePhase = 'flying'; p.flareT = -1
    p.openParachute()
    const ph0 = p.chutePhase
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 6; i++) g.update()      // 0.30 с — чистая «сосиска»
    const dSnivel = Math.abs(p.ffVel.y + 52)
    const phAfterSnivel = p.chutePhase
    for (let i = 0; i < 2; i++) g.update()      // 0.40 с — переход
    const phInflate = p.chutePhase
    for (let i = 0; i < 16; i++) g.update()     // 1.2 с всего — наполнение
    const phFly = p.chutePhase
    const vFly = p.ffVel.y
    g.clock.getDelta = orig
    return { ph0, dSnivel: +dSnivel.toFixed(1), phAfterSnivel, phInflate, phFly, vFly: +(-vFly).toFixed(1) }
  })
  check('A3 раскрытие: сразу фаза «сосиска»', a3.ph0 === 'snivel', a3.ph0)
  check('A3 «сосиска» 0.3 с: скорость почти та же (Δ<2)', a3.dSnivel < 2 && a3.phAfterSnivel === 'snivel', `Δ=${a3.dSnivel}`)
  check('A3 после 0.4 с — «наполнение», после 1.2 с — купол ЛЕТИТ (<14 м/с)', a3.phInflate === 'inflate' && a3.phFly === 'flying' && a3.vFly < 14, `v=${a3.vFly}`)

  // A4: купол-крыло — нейтраль / [W] тяга / [S] тормоз
  const a4 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(0, 600, 0)
    p.setState('parachute'); p.chutePhase = 'flying'; p.flareT = -1
    p.chVy = -5; p.chVel.set(0, 0)
    p.yaw = 0; p.pitch = 0
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 100; i++) g.update()
    const fwd0 = Math.hypot(p.chVel.x, p.chVel.y), vy0 = p.chVy
    p.keys['KeyW'] = true
    for (let i = 0; i < 60; i++) g.update()
    const fwdW = Math.hypot(p.chVel.x, p.chVel.y), vyW = p.chVy
    p.keys['KeyW'] = false
    p.keys['KeyS'] = true
    for (let i = 0; i < 60; i++) g.update()
    const fwdS = Math.hypot(p.chVel.x, p.chVel.y), vyS = p.chVy
    p.keys['KeyS'] = false
    g.clock.getDelta = orig
    return { fwd0: +fwd0.toFixed(1), vy0: +vy0.toFixed(1), fwdW: +fwdW.toFixed(1), vyW: +vyW.toFixed(1), fwdS: +fwdS.toFixed(1), vyS: +vyS.toFixed(1) }
  })
  check('A4 купол: нейтраль — ход ~10, снижение ~5', a4.fwd0 > 8.5 && a4.fwd0 < 11.5 && Math.abs(a4.vy0 + 5) < 0.8, `f=${a4.fwd0} vy=${a4.vy0}`)
  check('A4 купол: [W] тяга — 12..14 м/с, сыпемся ~6.3', a4.fwdW > 11.5 && a4.fwdW < 14.5 && a4.vyW < -5.7, `f=${a4.fwdW} vy=${a4.vyW}`)
  check('A4 купол: [S] тормоз — ~5.5 м/с, снижение ~3.9', a4.fwdS > 4.5 && a4.fwdS < 6.5 && a4.vyS > -4.5, `f=${a4.fwdS} vy=${a4.vyS}`)

  // A5: разворот крутит КУРС + крен
  const a5 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(0, 600, 0)
    p.setState('parachute'); p.chutePhase = 'flying'; p.flareT = -1
    p.yaw = 0; p.pitch = 0
    const yaw0 = p.yaw
    p.keys['KeyA'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 40; i++) g.update()
    g.clock.getDelta = orig
    p.keys['KeyA'] = false
    return { dYaw: +(p.yaw - yaw0).toFixed(2), bank: +p.bank.toFixed(2) }
  })
  check('A5 разворот: [A] 2 с → курс +2..2.6 рад, крен >0.3', a5.dYaw > 1.8 && a5.dYaw < 2.8 && Math.abs(a5.bank) > 0.3, `Δyaw=${a5.dYaw} bank=${a5.bank}`)

  // A6: ФЛАРЕ у земли — мягкая посадка (чистое состояние)
  const a6 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    p.pos.set(-520, 10.0, 480)        // плато Каменки 8.0 + 2 м
    p.setState('parachute'); p.chutePhase = 'flying'; p.flareT = -1
    p.chVy = -5; p.chVel.set(0, 0)
    p.yaw = 0; p.pitch = 0
    p.flare()
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let frames = 0
    while (p.state === 'parachute' && frames < 80) { g.update(); frames++ }
    g.clock.getDelta = orig
    const l = p.lastLanding
    return { state: p.state, hp: +p.hp.toFixed(1), soft: l?.soft, dmg: l?.dmg, vy: l?.vy, frames }
  })
  check('A6 фларе: посадка МЯГКАЯ (0 урона, HP 100)', a6.state === 'ground' && a6.soft === true && a6.dmg === 0 && a6.hp === 100, `dmg=${a6.dmg} vy=${a6.vy}`)

  // A7: БЕЗ фларе на полной скорости — жёсткая
  const a7 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    p.pos.set(-520, 11.0, 480)        // 3 м над плато
    p.setState('parachute'); p.chutePhase = 'flying'; p.flareT = -1
    p.chVy = -5; p.chVel.set(0, 10)
    p.yaw = Math.PI; p.pitch = 0
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let frames = 0
    while (p.state === 'parachute' && frames < 80) { g.update(); frames++ }
    g.clock.getDelta = orig
    const l = p.lastLanding
    return { state: p.state, hp: +p.hp.toFixed(1), soft: l?.soft, dmg: l?.dmg }
  })
  check('A7 без фларе: ЖЁСТКАЯ посадка — урон >0, HP просел', a7.state === 'ground' && a7.soft === false && a7.dmg > 0 && a7.hp < 100, `dmg=${a7.dmg} hp=${a7.hp}`)

  // A8: ветер стихает после посадки (windGain очищен)
  const a8 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const audio = g.player.audio
    return { hasWind: !!(audio && audio.windGain) }
  })
  check('A8 после посадки: петля ветра остановлена (тишина на земле)', a8.hasWind === false)

  // ============ B. ВЫШКА ДЕСАНТА «ПРЫЖОК» ============
  const b1 = await page.evaluate(() => {
    const l1 = window.__fh(155.5, 522.5, 40)
    const p2 = window.__fh(139, 522, 40)
    const midStair = window.__fh(148.25, 526.3, 40)   // центр ступени 20 марша 1
    const terr = window.__terr(148, 522)
    return { l1: +l1.toFixed(2), p2: +p2.toFixed(2), midStair: +midStair.toFixed(2), terr: +terr.toFixed(2) }
  })
  check('B1 вышка: плато 9.2, учебная ~21.36, боевая ~33.52', Math.abs(b1.terr - 9.2) < 0.2 && Math.abs(b1.l1 - 21.36) < 0.4 && Math.abs(b1.p2 - 33.52) < 0.4, `terr=${b1.terr} L1=${b1.l1} P2=${b1.p2}`)
  check('B1 марш 1: пол по ступеням растёт (середина 13..17)', b1.midStair > b1.terr + 4 && b1.midStair < b1.l1 - 3, `mid=${b1.midStair}`)

  // B2: подъём пешком по маршу 1
  const b2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    p.setState('ground')
    p.pos.set(138.6, window.__terr(138.6, 526.3) + 0.05, 526.3)
    p.grounded = true
    p.vel.set(0, 0, 0)
    p.yaw = -Math.PI / 2  // на ВОСТОК — вверх по маршу 1
    p.pitch = 0
    p.keys['KeyW'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let frames = 0
    while (frames < 600 && p.pos.y < 21.2) { g.update(); frames++ }
    // верх марша — поворачиваем НА СЕВЕР и заходим на площадку
    p.yaw = 0
    for (let i = 0; i < 60 && p.pos.z > 522.5; i++) g.update()
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    return { y: +p.pos.y.toFixed(2), x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), t: +(frames * 0.05).toFixed(1) }
  })
  check('B2 марш 1: пешком до учебной площадки (y≈21.36, зашли на плато)', b2.y > 20.8 && b2.y < 21.9 && b2.z < 525.5, `y=${b2.y} x=${b2.x} за ${b2.t} с`)

  // B3: марш 2 — с учебной на боевую (по северной стороне)
  const b3 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(157.2, 21.4, 519.3)   // внутри ступени-0 марша 2 (не на стыке)
    p.grounded = true
    p.vel.set(0, 0, 0)
    p.yaw = Math.PI / 2    // на ЗАПАД
    p.pitch = 0
    p.keys['KeyW'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let frames = 0
    while (frames < 600 && p.pos.y < 33.0) { g.update(); frames++ }
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    return { y: +p.pos.y.toFixed(2), x: +p.pos.x.toFixed(1), t: +(frames * 0.05).toFixed(1) }
  })
  check('B3 марш 2: до боевой площадки (y≈33.5, x<143)', b3.y > 32.9 && b3.y < 34.2 && b3.x < 143, `y=${b3.y} x=${b3.x} за ${b3.t} с`)

  // B4: ПРЫЖОК с боевой через южный проём
  const b4 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    p.pos.set(139, 33.6, 523.5)
    p.setState('ground')
    p.grounded = true
    p.vel.set(0, 0, 0)
    p.yaw = Math.PI       // на ЮГ (+Z) — к прыжковому проёму
    p.pitch = 0
    p.lastLanding = null
    p.keys['KeyW'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const seen = []
    let frames = 0, flared = false, wasAir = false
    while (frames < 600) {
      g.update(); frames++
      if (p.state === 'freefall' || p.state === 'parachute') wasAir = true
      if (p.state === 'parachute') {
        if (!seen.includes('chute')) seen.push('chute')
        if (p.chutePhase === 'flying' && !flared && p.agl() <= 3) {
          p.flare(); flared = true; seen.push('flare')
        }
      }
      if (wasAir && p.state === 'ground' && p.lastLanding) break
    }
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    const l = p.lastLanding
    return {
      seen: seen.join(','), z: +p.pos.z.toFixed(1), y: +p.pos.y.toFixed(2),
      state: p.state, hp: +p.hp.toFixed(1), soft: l?.soft, dmg: l?.dmg, vy: l?.vy,
    }
  })
  check('B4 прыжок: падение → АВТОМАТИЧЕСКИЙ купол (24 м < 110)', b4.seen.includes('chute'), b4.seen)
  check('B4 прыжок: приземлился на газон к ЮГУ (z > 526)', b4.state === 'ground' && b4.z > 526, `z=${b4.z} y=${b4.y}`)
  check('B4 прыжок: HP цел (урон ≤ 5)', b4.hp >= 95, `hp=${b4.hp} dmg=${b4.dmg} vy=${b4.vy}`)

  // B5: лут на площадках
  const b5 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const found = []
    const ents = g.loot.entities ?? []
    for (const e of ents) {
      const d1 = Math.hypot(e.pos.x - 155.5, e.pos.z - 522.5)
      const d2 = Math.hypot(e.pos.x - 139, e.pos.z - 522)
      if ((d1 < 6 && Math.abs(e.pos.y - 21.6) < 2) || (d2 < 6 && Math.abs(e.pos.y - 33.8) < 2)) found.push(e.item.id)
    }
    return { n: found.length, ids: found.slice(0, 6) }
  })
  check('B5 лут: на площадках вышки есть спавн (≥2)', b5.n >= 2, `${b5.n} шт: ${b5.ids.join(',')}`)

  // ============ C. БОТЫ-ДЕСАНТНИКИ ============
  const c1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots.find(x => x.alive)
    if (!b) return null
    b.state = 'freefall'
    b.ffVy = 0
    b.landingSpot.set(120, 9.2, 490)
    b.pos.set(120, 400, 490)
    b.swimT = 0
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let v05 = 0, v2 = 0
    for (let i = 0; i < 10; i++) { g.update(); v05 = b.ffVy }
    for (let i = 0; i < 30; i++) { g.update(); v2 = b.ffVy }
    let chuteT = -1
    for (let i = 0; i < 400 && chuteT < 0; i++) {
      g.update()
      if (b.state === 'parachute') chuteT = i * 0.05
    }
    let frames = 0
    while (b.alive && b.state !== 'loot' && b.state !== 'roam' && frames < 1500) { g.update(); frames++ }
    g.clock.getDelta = orig
    return {
      v05: +v05.toFixed(1), v2: +v2.toFixed(1), chuteT: +chuteT.toFixed(1),
      landY: +b.pos.y.toFixed(2), state: b.state, alive: b.alive,
    }
  })
  if (!c1) {
    check('C1 бот-десантник: есть живой бот', false)
  } else {
    check('C1 бот: разгон падения (0.5 с ≈ 12..17, не 52)', c1.v05 >= 12 && c1.v05 <= 17, `v0.5=${c1.v05}`)
    check('C1 бот: к 2 с — у терминала (45..53)', c1.v2 >= 45 && c1.v2 <= 53, `v2=${c1.v2}`)
    check('C1 бот: раскрытие на ~100 м над опорой (3..9 с)', c1.chuteT > 3 && c1.chuteT < 9, `t=${c1.chuteT} с`)
    check('C1 бот: сел на сушу живым (y≈9.2, loot/roam)', c1.alive && (c1.state === 'loot' || c1.state === 'roam') && Math.abs(c1.landY - 9.2) < 1.5, `state=${c1.state} y=${c1.landY}`)
  }

  // ============ D. СТАБИЛЬНОСТЬ ============
  const d1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 200; i++) g.update()
    g.clock.getDelta = orig
    const p = g.player
    return { state: p.state, nan: Number.isNaN(p.pos.x) || Number.isNaN(p.pos.y) || Number.isNaN(p.hp) }
  })
  check('D1 стабильность: 10 с апдейтов — без NaN', !d1.nan, `state=${d1.state}`)
  check('D2 стабильность: 0 ошибок страницы за прогон', errs.length === 0, errs.slice(0, 3).join(' | '))

  await browser.close()
  console.log(`\n=== v58_live: ${pass}/${pass + fail} ===`)
  if (fail > 0) process.exit(1)
}

main().catch(e => { console.error('CRASH:', e); process.exit(2) })
