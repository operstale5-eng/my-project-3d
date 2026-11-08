// ============================================================
// v52_live.js — живой тест v52 «СТРЕЛА»:
//  A. ТРОСОВЫЙ СПУСК: башня МЕТЕО → посадка F → разгон по тросу
//     (скорость/т) → финиш сам (t≥0.998, высадка на землю у
//     ЛУГОВОГО) → HUD-панель «ТРОС «СТРЕЛА»» в DOM
//  B. ПРЫЖОК СО «СТРЕЛЫ» на середине → freefall → купол → земля
//  C. РЕГРЕСС БАГФИКСОВ v52 (живые):
//     - ОТРЫВ ПРИ 90+ ГЦ: dt=6 мс — отрыв не убивается «посадкой»
//       в тон же кадра (главный фикс версии)
//     - БЕЗ ПИЛОТА: планирование → касание = crash (destroyed)
//     - КАТАСТРОФА: урон пилоту ≥ 85 (crashDmg оживил)
//     - ЖИВЫЕ ПРИБОРЫ: анемометр/флюгер/конус — ДЕТИ сцены
//       (раньше отвязывались bake-ом) + вращение меняется
//     - ПЕРЕВЯЗКА vs ТУРЕЛЬ: healTimer глушит очередь
//     - МИНИКАРТА: вдоль линии A→B есть коралловые пиксели СТРЕЛЫ
// Урок v47/v51: ручные g.update() — ТОЛЬКО с debugSkipRender.
// Запуск: node scripts/v52_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v52'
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
  // godmode для секции A (оригинал takeDamage сохранить для C3)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    window.__realTakeDamage = g.player.takeDamage.bind(g.player)
    g.player.takeDamage = () => 0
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

  // ================= A. «СТРЕЛА»: ПОЛНЫЙ ПРОЕЗД =================
  const ride = await page.evaluate(() => {
    const g = window.__gameRef.current
    const Z = g.world ? null : null
    // башня: палуба (радиус 2.2 от центра к курсу), ноги на 32.5
    // координаты берём из закрытых полей zipline (приват — рантайм)
    const zl = g.zipline
    const A = { x: -252.1, y: 33.25, z: -283.7 }   // ZIPLINE (константы мира)
    const B = { x: -152, y: 17.7, z: -188 }
    const L = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / L, uz = (B.z - A.z) / L
    const TC = { x: A.x - ux * 2.6, z: A.z - uz * 2.6 }  // центр башни
    const deckY = window.__terr(TC.x, TC.z) + 6.0
    const p = g.player
    p.pos.set(TC.x + ux * 2.2, deckY + 0.02, TC.z + uz * 2.2)
    p.vel.set(0, 0, 0); p.grounded = true; p.driving = false
    p.yaw = Math.atan2(ux, uz)
    g.update()
    const msg = g.interact()
    return { msg, riding: zl.riding, deckY }
  })
  check('A1 посадка F на палубе башни', ride.riding === true, String(ride.msg).slice(0, 60))
  const domPanel = await page.evaluate(() => document.body.innerText.includes('ТРОС «СТРЕЛА»'))
  check('A2 HUD-панель «ТРОС «СТРЕЛА»» в DOM', domPanel === true)

  // скриншот: старт на башне (вид на трос)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.yaw = Math.atan2(-(-152 - g.player.pos.x), -(-188 - g.player.pos.z))
    g.player.pitch = -0.18
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v52_tower_start.jpg`, type: 'jpeg', quality: 88 })

  // едим: 0.05 с шагами, следим за скоростью/т (до середины ~7 с)
  const ride1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let vMax = 0, midY = 0
    for (let i = 0; i < 200 && g.zipline.riding; i++) {
      g.update()
      vMax = Math.max(vMax, g.zipline.speed)
      if (i === 100) midY = g.player.pos.y
    }
    const half = { riding: g.zipline.riding, t: g.zipline.progress, v: g.zipline.speed, vMax, midY, px: g.player.pos.x, pz: g.player.pos.z }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return half
  })
  check('A3 разгон: t>0.35 к 10-й секунде, v>10', (ride1.t || 0) > 0.35 && ride1.vMax > 10, `v=${ride1.v.toFixed(1)} vMax=${ride1.vMax.toFixed(1)} t=${(ride1.t || 0).toFixed(2)}`)

  // скриншот: POV на середине (возврат камеры от первого лица)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = -0.1
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v52_ride.jpg`, type: 'jpeg', quality: 88 })

  // доезжаем: финиш сам (t≥0.998 → высадка)
  const fin = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    let vEnd = 0
    for (let i = 0; i < 200 && g.zipline.riding; i++) {
      vEnd = g.zipline.speed
      g.update()
    }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    const p = g.player
    return { riding: g.zipline.riding, state: p.state, x: p.pos.x, z: p.pos.z, vEnd, driving: p.driving }
  })
  const dFin = Math.hypot(fin.x - (-152), fin.z - (-188))
  check('A4 финиш сам: riding=false, state=ground', fin.riding === false && fin.state === 'ground', `v в конце ${fin.vEnd.toFixed(1)} м/с`)
  check('A5 высадка у приёмных столбов (≤ 4 м)', dFin <= 4, `${dFin.toFixed(1)} м от (−152,−188)`)
  check('A6 руль не «залип» (driving=false)', fin.driving === false)

  // ================= B. ПРЫЖОК СО «СТРЕЛЫ» =================
  const jump = await page.evaluate(() => {
    const g = window.__gameRef.current
    const zl = g.zipline
    const p = g.player
    // снова садимся и прыгаем на середине
    const A = { x: -252.1, y: 33.25, z: -283.7 }
    p.pos.set(A.x, 32.6, A.z); p.driving = false
    g.interact()
    if (!zl.riding) return { boarded: false }
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 150 && zl.riding; i++) g.update()   // t ~ 0.4-0.5
    const tJump = zl.progress
    const msg = zl.exit(p)
    let chute = false, ground = false, last = p.state
    for (let i = 0; i < 600; i++) {
      g.update()
      last = p.state
      if (p.state === 'parachute') chute = true
      if (p.state === 'ground') { ground = true; break }
    }
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { boarded: true, tJump, msg, last, chute, ground, x: p.pos.x, z: p.pos.z }
  })
  check('B1 повторная посадка на башне', jump.boarded === true)
  check('B2 прыжок в пути: freefall', jump.boarded && jump.last !== undefined && jump.msg.includes('ПРЫЖОК'), `t=${(jump.tJump || 0).toFixed(2)} — «${String(jump.msg).slice(0, 40)}»`)
  check('B3 купол/приземление', jump.chute || jump.ground, `финал: ${jump.last}`)

  // ================= C. РЕГРЕСС БАГФИКСОВ =================
  // C1: отрыв при 90+ Гц (dt=6 мс) — главный фикс
  const hz = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.trike, p = g.player
    // телепорт на стоянку, посадка
    p.pos.set(655, window.__terr(655, -48) + 0.9, -48); p.driving = false
    t.pos.set(655, window.__terr(655, -48) + 0.14, -48)
    p.pos.set(655, window.__terr(655, -48) + 0.72, -48)
    g.interact()
    if (!t.riding) return { boarded: false }
    p.keys['ShiftLeft'] = true; p.keys['KeyS'] = true
    const dt = 0.006    // 167 Гц!
    let airborneFrames = 0, liftoffY = 0
    for (let i = 0; i < 1600; i++) {
      t.update(dt, p)
      if (t.isAirborne) {
        if (!liftoffY) liftoffY = t.pos.y
        airborneFrames++
        if (airborneFrames >= 30) break   // 30 кадров в воздухе = отрыв жив
      }
    }
    p.keys['ShiftLeft'] = false; p.keys['KeyS'] = false
    const res = { boarded: true, airborne: airborneFrames >= 30, airborneFrames, climb: t.pos.y - liftoffY }
    // свернули эксперимент: высадим и остановим
    t.speed = 0; t.exit(p)
    return res
  })
  check('C1 ОТРЫВ ПРИ 90+ ГЦ: dt=6 мс, 30 кадров в воздухе', hz.boarded && hz.airborne === true,
    `кадров в воздухе ${hz.airborneFrames}, набор +${(hz.climb || 0).toFixed(1)} м`)

  // C2: без пилота — планирование и касание = crash (глайдер оседает
  // ~1 м/с — стартуем невысоко, чтобы касание случилось за ~6 с)
  const riderless = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.trike
    const p = g.player
    const x = -230, z = -250
    t.pos.set(x, window.__terr(x, z) + 6, z)
    t.speed = 20
    t['airborne'] = true
    t.riding = false
    let crashed = false
    g.debugSkipRender = true
    for (let i = 0; i < 600 && !t.destroyed; i++) {
      t.update(0.05, p)
      if (t.destroyed) crashed = true
    }
    g.debugSkipRender = false
    return { crashed, destroyed: t.destroyed, y: t.pos.y }
  })
  check('C2 БЕЗ ПИЛОТА: планирование → касание = катастрофа', riderless.destroyed === true,
    `y остова ${riderless.y.toFixed(1)} (спека v51: «планирует и разбивается»)`)

  // C3: катастрофа бьёт пилота (crashDmg 85) — живой takeDamage
  // (C2 уже остовил трайк — снимаем флаг destroyed для чистого прогона)
  const crashDmg = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.trike, p = g.player
    t['destroyed'] = false
    p.takeDamage = window.__realTakeDamage  // настоящий урон
    p.hp = 100
    const x = -230, z = -250
    t.pos.set(x, window.__terr(x, z) + 1.5, z)
    t['riding'] = true
    t['crash'](true, p, true)   // вода — раньше урона НЕ БЫЛО ВООБЩЕ
    const dmg = 100 - p.hp
    t['riding'] = false
    p.driving = false
    p.takeDamage = () => 0
    return { dmg }
  })
  check('C3 КАТАСТРОФА (вода): пилот −85', crashDmg.dmg >= 85, `урон ${crashDmg.dmg}`)

  // C4: живые приборы — дети сцены + вращение меняется
  const instr = await page.evaluate(() => {
    const g = window.__gameRef.current
    const ma = g.world.meteoAnim
    const r0 = ma.anemometer.rotation.y
    const w0 = ma.windsock ? ma.windsock.rotation.y : 0
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 30; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    const sceneHas = o => !!o && o.parent === g.scene
    return {
      anemometerInScene: sceneHas(ma.anemometer),
      vaneInScene: sceneHas(ma.vane),
      windsockInScene: !!ma.windsock && ma.windsock.parent === g.scene,
      anemometerSpin: Math.abs(ma.anemometer.rotation.y - r0),
      windsockTurn: Math.abs(ma.windsock.rotation.y - w0),
    }
  })
  check('C4 ПРИБОРЫ В СЦЕНЕ (не отвязаны bake-ом)', instr.anemometerInScene && instr.vaneInScene && instr.windsockInScene,
    `анемометр ${instr.anemometerInScene ? '✓' : '✗'} флюгер ${instr.vaneInScene ? '✓' : '✗'} конус ${instr.windsockInScene ? '✓' : '✗'}`)
  check('C5 ПРИБОРЫ ВРАЩАЮТСЯ ЖИВО', instr.anemometerSpin > 0.1 && instr.windsockTurn > 0.01,
    `анемометр Δ${instr.anemometerSpin.toFixed(2)} рад, конус Δ${instr.windsockTurn.toFixed(2)} рад`)

  // C6: перевязка глушит турель
  const healGate = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.manning = true
    p.healTimer = 1.0
    const fired = p.tryFire()
    p.healTimer = 0
    const firedAfter = p.tryFire()
    p.manning = false
    p.firing = false
    return { fired, firedAfter }
  })
  check('C6 ПЕРЕВЯЗКА vs ТУРЕЛЬ: во время лечения огня нет', healGate.fired === false && healGate.firedAfter === true,
    `heal=1: ${healGate.fired}, heal=0: ${healGate.firedAfter}`)

  // C7: миникарта — коралловые пиксели вдоль линии СТРЕЛЫ
  const mm = await page.evaluate(() => {
    const g = window.__gameRef.current
    const cv = g.world.minimapImage
    const c2 = cv.getContext('2d')
    const W = cv.width, H = cv.height
    const MAP = 1600   // MAP_SIZE
    const toPx = v => v / MAP * W + W / 2
    const A = { x: -252.1, z: -283.7 }, B = { x: -152, z: -188 }
    let coral = 0
    for (let i = 0; i <= 40; i++) {
      const t = i / 40
      const px = Math.round(toPx(A.x + (B.x - A.x) * t))
      const py = Math.round(toPx(A.z + (B.z - A.z) * t))
      // сэмпл 5×5 вокруг точки
      for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
        const d = c2.getImageData(px + dx, py + dy, 1, 1).data
        // коралл rgba(232,140,90)
        if (d[0] > 200 && d[1] > 100 && d[1] < 180 && d[2] < 130) coral++
      }
    }
    return { coral }
  })
  check('C7 МИНИКАРТА: линия «СТРЕЛА» нарисована', mm.coral >= 10, `${mm.coral} коралловых сэмплов вдоль A→B`)

  // ---- скриншоты: башня с земли / финиш / конус ВПП ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    // башня с юго-запада, с земли
    p.pos.set(-262, window.__terr(-262, -296) + 0.02, -296)
    p.vel.set(0, 0, 0); p.grounded = true; p.driving = false
    p.yaw = Math.atan2(-(-254 - p.pos.x), -(-285.5 - p.pos.z))
    p.pitch = 0.12
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v52_tower_ground.jpg`, type: 'jpeg', quality: 88 })

  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-158, window.__terr(-158, -182) + 0.02, -182)
    p.vel.set(0, 0, 0); p.grounded = true; p.driving = false
    p.yaw = Math.atan2(-(-152 - p.pos.x), -(-188 - p.pos.z))
    p.pitch = 0.1
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v52_finish.jpg`, type: 'jpeg', quality: 88 })

  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(630, window.__terr(630, -165) + 0.02, -165)
    p.vel.set(0, 0, 0); p.grounded = true; p.driving = false
    p.yaw = Math.atan2(-(636 - p.pos.x), -(-158 - p.pos.z))
    p.pitch = 0.25
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v52_windsock.jpg`, type: 'jpeg', quality: 88 })

  check('0 ошибок страницы', errs.length === 0, errs.slice(0, 3).join(' | '))
  await browser.close()

  const failed = results.filter(r => !r.ok).length
  console.log(`\n=== ИТОГ v52_live: ${results.length - failed}/${results.length} ===`)
  if (failed > 0) process.exit(1)
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
