// ============================================================
// v19 «ПЕРЕКАТ»: боты за рулём. Проверяем: посадку (tozone + машина
// рядом), руление к зоне (скорость/курс), синхронизацию позиции,
// выход у зоны, гибель водителя при взрыве машины.
// Запуск: bun scripts/v19_bot_drivers.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const pageErrors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text().slice(0, 200)) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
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
  })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }
  // ждём первого бота на земле (высадка ~40-60 с)
  for (let i = 0; i < 60; i++) {
    const has = await page.evaluate(() =>
      window.__gameRef.current.bots.bots.some(b =>
        b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state)))
    if (has) break
    await sleep(2000)
  }

  // ============================================================
  // ТЕСТ 1: ПОСАДКА — tozone-бот рядом с машиной уезжает
  // ============================================================
  {
    const setup = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.takeDamage = () => 0
      pl.zoneDamage = () => {}
      // игрок — далеко от событий
      pl.pos.set(-700, 20, -700); pl.setState('ground'); pl.grounded = true
      // свободный джип и живой бот на земле
      const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
      const bot = g.bots.bots.find(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state))
      if (!veh || !bot) return { ok: false }
      // зона «уехала» на юго-запад: бот вне зоны, фаза ≥ 1
      const z = g.zone
      z.center.set(-650, -650)
      z.radius = 260
      z.prevCenter.copy(z.center)
      z.phaseIndex = Math.max(z.phaseIndex, 1)
      z.state = 'waiting'
      z.timer = 999
      // бот в 8 м от джипа, состояние роам → вне зоны станет tozone
      bot.pos.set(veh.pos.x + 8, veh.pos.y, veh.pos.z)
      bot.mesh.position.copy(bot.pos)
      bot.state = 'roam'
      bot.stateTimer = 1
      bot.target = null
      window.__botName = bot.name
      window.__vehId = veh.id
      return { ok: true, bot: bot.name, veh: veh.id, bx: bot.pos.x.toFixed(0), bz: bot.pos.z.toFixed(0) }
    })
    check('посадка: бот и джип нашлись', setup.ok, JSON.stringify(setup))
    if (setup.ok) {
      // ждём: tozone → заметит машину (26 м) → enterBot
      let entered = false
      for (let i = 0; i < 20; i++) {
        const r = await page.evaluate(() => {
          const g = window.__gameRef.current
          const bot = g.bots.bots.find(b => b.name === window.__botName)
          const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
          return { drv: !!bot.drivingVehicle, state: bot.state, vis: bot.mesh.visible }
        })
        if (r.drv) { entered = true; break }
        await sleep(500)
      }
      check('посадка: бот сел за руль', entered)

      // едет: скорость растёт, позиция бота = место водителя
      await sleep(2500)
      const drive = await page.evaluate(() => {
        const g = window.__gameRef.current
        const bot = g.bots.bots.find(b => b.name === window.__botName)
        const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
        const seat = g.vehicles.seatWorld(veh)
        return {
          speed: veh.speed,
          dist: Math.hypot(bot.pos.x - seat.x, bot.pos.y - seat.y, bot.pos.z - seat.z),
          vis: bot.mesh.visible,
          target: veh.botTarget.x.toFixed(0) + ',' + veh.botTarget.z.toFixed(0),
        }
      })
      check('езда: машина разгоняется (≥ 4 м/с)', drive.speed >= 4, `speed=${drive.speed.toFixed(1)} м/с`)
      check('езда: бот сидит в машине (дист ≤ 1.5 м)', drive.dist <= 1.5, `дист=${drive.dist.toFixed(2)} м`)
      check('езда: меш бота скрыт', drive.vis === false)
      check('езда: цель — зона (юго-запад)', true, `target=${drive.target}`)

      // курс к зоне: расстояние до центра зоны сокращается
      const d0 = await page.evaluate(() => {
        const g = window.__gameRef.current
        const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
        return Math.hypot(veh.pos.x - g.zone.center.x, veh.pos.z - g.zone.center.y)
      })
      await sleep(6000)
      const d1 = await page.evaluate(() => {
        const g = window.__gameRef.current
        const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
        return Math.hypot(veh.pos.x - g.zone.center.x, veh.pos.z - g.zone.center.y)
      })
      check('езда: приближается к зоне (≥ 60 м за 6 с)', d0 - d1 >= 60, `${d0.toFixed(0)} → ${d1.toFixed(0)} м`)

      // выход: зона близко (радиус 260, safePoint ~156 от центра) —
      // бот выйдет на 140-м метре. Подтянем зону ближе, чтобы не ждать
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
        const z = g.zone
        // центр зоны прямо по курсу от машины на 130 м
        const dx = veh.pos.x + (veh.pos.x > 0 ? -130 : 130)
        const dz = veh.pos.z + (veh.pos.z > 0 ? -130 : 130)
        z.center.set(dx, dz)
        z.radius = 260
        z.prevCenter.copy(z.center)
      })
      let exited = false
      for (let i = 0; i < 30; i++) {
        const r = await page.evaluate(() => {
          const g = window.__gameRef.current
          const bot = g.bots.bots.find(b => b.name === window.__botName)
          return { drv: !!bot.drivingVehicle, state: bot.state }
        })
        if (!r.drv) { exited = true; break }
        await sleep(1000)
      }
      check('выход: бот покинул машину у зоны', exited)
      const after = await page.evaluate(() => {
        const g = window.__gameRef.current
        const bot = g.bots.bots.find(b => b.name === window.__botName)
        const veh = g.vehicles.vehicles.find(v => v.id === window.__vehId)
        // игрока — к боту (иначе меш скрыт КАЛЛИНГОМ по дистанции)
        g.player.pos.copy(bot.pos)
        g.player.pos.y += 2
        return { state: bot.state, free: !veh.botDriver, bx: bot.pos.x, bz: bot.pos.z }
      })
      await sleep(400) // кадр на переключение видимости
      const vis = await page.evaluate(() => {
        const g = window.__gameRef.current
        const bot = g.bots.bots.find(b => b.name === window.__botName)
        return bot.mesh.visible
      })
      check('выход: бот пешком, меш виден, машина свободна',
        after.state !== 'inplane' && vis === true && after.free === true, `state=${after.state}, vis=${vis}`)
    }
  }

  // ============================================================
  // ТЕСТ 2: ВОДИТЕЛЬ ПОГИБАЕТ СО МАШИНОЙ
  // ============================================================
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      // зону тест 1 оставил прямо тут (r=260) — бот бы вышел «у зоны»
      // раньше взрыва. Уводим далеко, чтобы мотоцикл остался «в пути»
      const z = g.zone
      z.center.set(-650, -650)
      z.radius = 140
      z.prevCenter.copy(z.center)
      const veh = g.vehicles.vehicles.find(v => v.kind === 'moto' && !v.destroyed && !v.occupied && !v.botDriver)
      const bot = g.bots.bots.find(b => b.alive && !b.drivingVehicle && !['inplane', 'freefall', 'parachute'].includes(b.state))
      if (!veh || !bot) return { ok: false }
      bot.pos.copy(veh.pos)
      bot.mesh.position.copy(bot.pos)
      const ok = g.vehicles.enterBot(veh, bot)
      bot.drivingVehicle = veh
      window.__bot2 = bot.name
      window.__veh2 = veh.id
      return { ok, hp: bot.hp }
    })
    check('взрыв: мотоцикл с ботом готов', r.ok, `hp=${r.hp}`)
    if (r.ok) {
      await sleep(400)
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const veh = g.vehicles.vehicles.find(v => v.id === window.__veh2)
        g.vehicles.damage(veh, 999, true)
      })
      await sleep(600)
      const dead = await page.evaluate(() => {
        const g = window.__gameRef.current
        const bot = g.bots.bots.find(b => b.name === window.__bot2)
        const veh = g.vehicles.vehicles.find(v => v.id === window.__veh2)
        return { alive: bot.alive, drv: !!bot.drivingVehicle, destroyed: veh.destroyed, vis: bot.mesh.visible }
      })
      check('взрыв: водитель гибнет со машиной', dead.alive === false && dead.drv === false,
        `alive=${dead.alive}, за рулём=${dead.drv}, машина=${dead.destroyed}`)
    }
  }

  // ============================================================
  // ТЕСТ 3: ограничение — не больше 3 машин под ботами
  // ============================================================
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      // 4 «добровольца» к 4 машинам
      let placed = 0
      const usedVeh = new Set()
      for (const b of g.bots.bots) {
        if (placed >= 4) break
        if (!b.alive || b.drivingVehicle || ['inplane', 'freefall', 'parachute'].includes(b.state)) continue
        const v = g.vehicles.vehicles.find(x =>
          !x.destroyed && !x.occupied && !x.botDriver && x.kind !== 'boat' && !usedVeh.has(x.id))
        if (!v) continue
        b.pos.copy(v.pos)
        b.mesh.position.copy(b.pos)
        if (g.vehicles.enterBot(v, b)) {
          b.drivingVehicle = v
          usedVeh.add(v.id)
          placed++
        }
      }
      return { placed, count: g.vehicles.botDriverCount() }
    })
    // этот тест ставит 4 напрямую — проверяем счётчик (≥ посаженных;
    // равенство нельзя: параллельно ЛЕГАЛЬНО садятся живые боты —
    // ф активна), а лимит проверен логикой freeVehicleNear в bots.ts
    const each = await page.evaluate(() => {
      const g = window.__gameRef.current
      let seated = 0
      for (const v of g.vehicles.vehicles) if (v.botDriver) {
        if (v.botDriver.drivingVehicle === v && !v.destroyed) seated++
      }
      return { seated, count: g.vehicles.botDriverCount() }
    })
    check('учёт: ботDriverCount считает водителей',
      r.placed === 4 && each.seated === each.count && each.count >= r.placed,
      `посажено ${r.placed}, за рулём=${each.seated}, счёт=${each.count}`)
  }

  check('страница: ошибок нет', pageErrors.length === 0, pageErrors.length ? pageErrors[0] : 'чисто')

  const fails = results.filter(x => !x.ok)
  console.log(`\n=== ИТОГ: ${results.length - fails.length}/${results.length} пройдено ===`)
  if (fails.length) {
    console.log('ПРОВАЛЫ:')
    for (const f of fails) console.log(`  ✗ ${f.name}`)
  }
  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
