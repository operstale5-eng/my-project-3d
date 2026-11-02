// ============================================================
// v20 «РАЗБЕГ»: наезды и звук. Сцены — на чистой ВПП «БЕРЁЗА».
// Изоляция: зона далеко (водитель не выйдет), detectMul=0 (боты
// не видят игрока — не стреляют), redzone off, урон зоны отключён.
// Удары считаем шпионом на hooks.onPlayerRunOver по имени водителя.
// Запуск: bun scripts/v20_runover_test.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

// общая изоляция сцены в браузере
const ISOLATE = `(tag) => {
  const g = window.__gameRef.current
  const pl = g.player
  pl.zoneDamage = () => {}
  pl.vel.set(0, 0, 0)
  // зона — строго по оси ВПП на юге (655,1000): safePoint от любой
  // точки полосы — прямо по курсу, бот-водитель едет по центру ВПП
  const z = g.zone
  z.center.set(655, 1000); z.radius = 140
  z.prevCenter.copy(z.center)
  z.phaseIndex = Math.max(z.phaseIndex, 1)
  z.state = 'waiting'; z.timer = 9999
  z.bombing = false
  // боты не видят игрока (только для теста), текущие бои сбрасываем
  g.bots.detectMul = 0
  for (const b of g.bots.bots) { if (b.target === 'player') { b.target = null } }
  // шпион наездов на игрока (runtime-private hooks)
  if (!window.__hits) {
    window.__hits = []
    const h = g.vehicles.hooks
    const orig = h.onPlayerRunOver
    h.onPlayerRunOver = (dmg, killer, dx, dz) => {
      window.__hits.push({ dmg: Math.round(dmg), killer })
      return orig(dmg, killer, dx, dz)
    }
  }
  window.__hits.length = 0
  return tag
}`

async function newMatch(page) {
  await page.reload({ waitUntil: 'domcontentloaded' })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
    window.__feed = []
    g.callbacks.onKillFeed = e => window.__feed.push(e)
    window.__hits = null
  })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }
  for (let i = 0; i < 60; i++) {
    const has = await page.evaluate(() =>
      window.__gameRef.current.bots.bots.some(b =>
        b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state)))
    if (has) break
    await sleep(2000)
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const pageErrors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text().slice(0, 200)) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await newMatch(page)

  // ВПП: x=655, полоса z∈[-165,5]; северная половина чистая.
  // Игрок на (655,-100), машина прёт с севера (z=-160) на юг (+Z)

  // ============================================================
  // ТЕСТ 1: наезд на игрока — урон, отброс, тряска, ОДИН удар
  // ============================================================
  {
    const setup = await page.evaluate(`(${ISOLATE})('t1'); (() => {
      const g = window.__gameRef.current
      const pl = g.player
      const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
      const bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
      if (!veh || !bot) return { ok: false }
      pl.pos.set(655, 24, -100); pl.setState('ground'); pl.grounded = true
      pl.keys = {}; pl.hp = 100
      pl.yaw = Math.PI // смотрим на юг (+Z) — навстречу машине
      veh.pos.set(655, veh.pos.y, -160); veh.yaw = 0 // нос на +Z, к игроку
      veh.speed = 8
      veh.hp = 100
      g.vehicles.enterBot(veh, bot)
      bot.drivingVehicle = veh
      veh.botTarget.set(655, 0, 800) // bots.ts перенацелит на safePoint зоны — та же ось
      window.__shake0 = g.shakeCount
      window.__z0 = -100
      window.__drv1 = bot.name
      return { ok: true, driver: bot.name }
    })()`)
    check('наезд: сцена готова (ВПП)', setup.ok, JSON.stringify(setup))
    if (setup.ok) {
      await sleep(7000)
      const r = await page.evaluate(() => ({
        hits: window.__hits.filter(h => h.killer === window.__drv1),
        shaken: window.__gameRef.current.shakeCount - window.__shake0,
        z: window.__gameRef.current.player.pos.z,
        hp: window.__gameRef.current.player.hp,
      }))
      check('наезд: удар зарегистрирован', r.hits.length >= 1, JSON.stringify(r.hits))
      check('наезд: урон в норме (~92)', r.hits.length === 1 && Math.abs(r.hits[0].dmg - 92) < 45, `dmg=${r.hits[0] && r.hits[0].dmg}`)
      check('наезд: один удар за проезд (кулдаун)', r.hits.length === 1, `ударов=${r.hits.length}`)
      check('наезд: камеру трясло', r.shaken >= 1, `shake+${r.shaken}`)
      check('наезд: игрока отбросило', Math.abs(r.z - (-100)) > 1.2, `z=${r.z.toFixed(1)}`)
    }
  }

  // ============================================================
  // ТЕСТ 2: гибель игрока — килл-фид с именем водителя
  // ============================================================
  {
    const setup = await page.evaluate(`(${ISOLATE})('t2'); (() => {
      const g = window.__gameRef.current
      const pl = g.player
      if (pl.state === 'dead') return { ok: false, why: 'уже мёртв' }
      pl.setState('ground'); pl.grounded = true
      pl.hp = 100
      pl.pos.set(655, 24, -100); pl.keys = {}
      pl.vel.set(0, 0, 0)
      const veh = g.vehicles.vehicles.find(v => v.kind === 'buggy' && !v.destroyed && !v.occupied && !v.botDriver)
      const bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
      if (!veh || !bot) return { ok: false, why: 'нет машины/бота' }
      veh.pos.set(655, veh.pos.y, -160); veh.yaw = 0
      veh.speed = 16 // 40+16*6.5=144 → cap 135 → смерть
      veh.hp = 100
      g.vehicles.enterBot(veh, bot)
      bot.drivingVehicle = veh
      veh.botTarget.set(655, 0, 800)
      window.__driver = bot.name
      return { ok: true, driver: bot.name }
    })()`)
    check('смерть: сцена готова', setup.ok, JSON.stringify(setup))
    if (setup.ok) {
      await sleep(7000)
      const r = await page.evaluate(() => ({
        state: window.__gameRef.current.player.state,
        killer: window.__gameRef.current.playerKiller,
        driver: window.__driver,
        feed: window.__feed.map(e => `${e.killer}→${e.victim} (${e.weapon})`),
      }))
      check('смерть: игрок погиб под колёсами', r.state === 'dead', `state=${r.state}`)
      check('смерть: киллер — имя водителя', r.killer === r.driver, `killer=${r.killer}, водитель=${r.driver}`)
      check('смерть: килл-фид «АВТОМОБИЛЬ»', r.feed.some(e => e.includes('АВТОМОБИЛЬ') && e.includes(r.driver)), r.feed.join(' | ') || 'пусто')
    }
  }

  await newMatch(page)

  // ============================================================
  // ТЕСТ 3: машина бота калечит ботов (килл-фид с водителем)
  // ============================================================
  {
    const setup = await page.evaluate(`(${ISOLATE})('t3'); (() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.takeDamage = () => 0
      pl.pos.set(-700, 24, -700); pl.setState('ground'); pl.grounded = true
      const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
      const driver = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
      const victim = g.bots.bots.find(b => b !== driver && b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
      if (!veh || !driver || !victim) return { ok: false }
      victim.pos.set(655, 22, -100) // жертва на пути по ВПП
      victim.mesh.position.copy(victim.pos)
      victim.hp = 60 // 55+8*10=135 → гибель даже с бронёй 55%
      victim.state = 'roam'; victim.target = null
      veh.pos.set(655, veh.pos.y, -160); veh.yaw = 0
      veh.speed = 10
      veh.hp = 100
      g.vehicles.enterBot(veh, driver)
      driver.drivingVehicle = veh
      veh.botTarget.set(655, 0, 800)
      window.__driver3 = driver.name
      window.__victim3 = victim.name
      return { ok: true }
    })()`)
    check('бот→бот: сцена готова', setup.ok, JSON.stringify(setup))
    if (setup.ok) {
      await sleep(8000)
      const r = await page.evaluate(() => {
        const g = window.__gameRef.current
        const v = g.bots.bots.find(b => b.name === window.__victim3)
        return { alive: v.alive, hp: v.hp, feed: window.__feed.map(e => `${e.killer}→${e.victim} (${e.weapon})`) }
      })
      check('бот→бот: жертва погибла', r.alive === false, `alive=${r.alive}, hp=${r.hp.toFixed(0)}`)
      check('бот→бот: килл-фид — водитель и АВТОМОБИЛЬ',
        r.feed.some(e => e.includes(window.__driver3) && e.includes('АВТОМОБИЛЬ')), r.feed.join(' | ') || 'пусто')
    }
  }

  // ============================================================
  // ТЕСТ 4: мотор чужой машины — панорама и затухание
  // ============================================================
  {
    const setup = await page.evaluate(`(${ISOLATE})('t4'); (() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.takeDamage = () => 0
      // центр ВПП, смотрим на СЕВЕР (yaw=0): восток (+X) — СПРАВА
      pl.pos.set(655, 24, -80); pl.setState('ground'); pl.grounded = true
      pl.vel.set(0, 0, 0)
      pl.keys = {}; pl.hp = 100; pl.yaw = 0
      const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
      const bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
      if (!veh || !bot) return { ok: false }
      // машина СПРАВА (восток, x=695), едет на юг мимо игрока
      veh.pos.set(695, veh.pos.y, -130); veh.yaw = 0
      veh.speed = 12
      veh.hp = 100
      g.vehicles.enterBot(veh, bot)
      bot.drivingVehicle = veh
      veh.botTarget.set(695, 0, 800)
      // шпион на audio (runtime-private поле менеджера)
      const audio = g.vehicles.audio
      window.__snd = []
      const orig = audio.enemyEngineUpdate.bind(audio)
      audio.enemyEngineUpdate = (a, s, d, p) => { window.__snd.push({ a, s: Math.round(s), d: Math.round(d), p: +p.toFixed(2) }); return orig(a, s, d, p) }
      return { ok: true }
    })()`)
    check('звук: сцена готова', setup.ok)
    if (setup.ok) {
      await sleep(2000)
      const near = await page.evaluate(() => {
        const snd = window.__snd
        const act = snd.filter(x => x.a)
        const last = act[act.length - 1]
        return { n: snd.length, nAct: act.length, last }
      })
      check('звук: вызывается для чужой машины', near.n > 10 && near.nAct > 5, `n=${near.n}, активных=${near.nAct}`)
      check('звук: громкость по дистанции (d < 90)', near.last && near.last.d < 90 && near.last.d > 0, `d=${near.last && near.last.d}`)
      // машина на востоке, игрок смотрит на север → панорама ПРАВЕЕ (pan > 0)
      check('звук: панорама справа (pan > 0)', near.last && near.last.p > 0.1, `pan=${near.last && near.last.p}`)
      // увести ВСЕ машины с ботами далеко — звук выключается
      await page.evaluate(() => {
        const g = window.__gameRef.current
        for (const v of g.vehicles.vehicles) {
          if (v.botDriver) { v.pos.set(1500, v.pos.y, 1500); v.speed = 0 }
        }
      })
      await sleep(900)
      const far = await page.evaluate(() => {
        const snd = window.__snd
        return snd[snd.length - 1]
      })
      check('звук: далеко — выключается (active=false)', far && far.a === false, JSON.stringify(far))
    }
  }

  check('страница: ошибок нет', pageErrors.length === 0, pageErrors.length ? pageErrors[0] : 'чисто')
  const fails = results.filter(x => !x.ok)
  console.log(`\n=== ИТОГ: ${results.length - fails.length}/${results.length} ===`)
  if (fails.length) {
    console.log('ПРОВАЛЫ:')
    for (const f of fails) console.log(`  ✗ ${f.name}`)
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
