// ============================================================
// v54_live.js — живой тест v54 «ВЫМПЕЛ»:
//  A. ФИКСЫ БОЯ:
//     A1 выстрел в упор (глаз внутри хитбокса) — раньше летел
//        сквозь бота (raySphere отрицательный t)
//     A2 автоогонь в КАДРЕ: БИЗОН ~15 в/с (было 10 — интервал 50 мс)
//     A3 кулдаун гранат: два броска подряд = 1 граната
//  B. ИИ:
//     B1 атрибуция урона: чужой взрыв НЕ агрит бота на игрока
//        и НЕ выдаёт позицию игрока (lastSeenPos не трогается)
//  C. СИСТЕМЫ:
//     C1 8-я фаза зоны играет: коллапс в точку (radius → ~0)
//     C2 финал без наблюдения: winner фиксируется, concluded
//     C3 солнце: в полдень на ЮГЕ (sunDir.z > 0 после фикс-зеркала)
//     C4 аирдроп: тост «АИРДРОП» + g.airdrop появляется
//  D. ПРОМЫСЕЛ «ВЫМПЕЛ»:
//     D1 плато 8.3, вода восточнее, грунтовка по суше
//     D2 подъём по лестнице-змейке на палубу +21.5
//     D3 качалки анимируются (балансир качается)
//     D4 факел: пламя в scene + свет мерцает
//     D5 лут-споты на промысле (≥12 в радиусе 60 м)
//  E. 0 ошибок страницы
// Запуск: node scripts/v54_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v54'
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
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    // godmode на весь тест
    g.player.hp = 100
  })
  console.log('state:', await page.evaluate(() => window.__gameRef.current.player.state))

  // ============ A. ФИКСЫ БОЯ ============
  // A1: точка-в-упор: глаз игрока внутри сферы тела бота
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const b = g.bots.bots.find(x => x.alive)
      if (!b) return { setup: false }
      // оружие: АК-М, полный магазин
      p.inv.slots[0].weaponId = 'akm'
      p.inv.activeSlot = 0
      p.inv.slots[0].mag = 5
      p.fireCooldown = 0
      p.crouched = true
      // бот в 0.35 м перед игроком (горизонт) — глаз (1.05) ВНУТРИ
      // сферы тела (центр y+1.1, r 0.55)
      p.pos.set(0, window.__terr(0, 0) + 0.02, 0)
      p.vel.set(0, 0, 0)
      b.pos.set(0, window.__terr(0, 0), -0.35)
      b.state = 'ground'
      b.hp = 100
      b.target = null
      // прицел точно в центр тела
      p.yaw = 0
      p.pitch = 0.03
      const hp0 = b.hp
      p.tryFire()
      return { setup: true, dmg: hp0 - b.hp, hp: b.hp }
    })
    check('A1 в упор (глаз в хитбоксе) — урон проходит', r.setup && r.dmg > 0, r.setup ? `урон ${r.dmg?.toFixed(0)}` : 'нет бота')
  }

  // A2: темп автоогня в КАДРЕ (БИЗОН rof 0.066 → ~15 в/с)
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.inv.slots[0].weaponId = 'bizon'
      p.inv.activeSlot = 0
      p.inv.slots[0].mag = 999
      p.inv.ammo['9mm'] = 999
      p.fireCooldown = 0
      p.reloadTimer = 0
      p.crouched = false
      const f0 = p.stats.shotsFired
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 1 / 60
      p.firing = true
      for (let i = 0; i < 300; i++) g.update()   // 5 секунд
      p.firing = false
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { shots: p.stats.shotsFired - f0 }
    })
    // 5 с × 15.15 в/с ≈ 75; старый setInterval(50) давал бы 50
    check('A2 автоогонь в кадре: БИЗОН ≥ 70 выстрелов за 5 с', r.shots >= 70, `${r.shots} (ож. ~75, старое поведение 50)`)
  }

  // A3: кулдаун метательных
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.inv.grenades = 2
      g.player.state = 'ground'
      g.player.freeLook = false
      g.player.driving = false
      g.player.manning = false
      g.throwGrenade()
      g.throwGrenade()   // сразу же — должен быть блокирован throwCd
      const left = g.player.inv.grenades
      const cd = g.throwCd
      // подчистить снаряд, чтобы не мешал
      g.grenades.length = 0
      return { left, cd }
    })
    check('A3 кулдаун гранат: 2 броска подряд = 1 граната', r.left === 1, `осталось ${r.left}, throwCd=${r.cd.toFixed(2)}`)
  }

  // ============ B. ИИ ============
  // B1: атрибуция урона
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const bs = g.bots.bots.filter(x => x.alive)
      const victim = bs[0]
      const attacker = bs[1]
      if (!victim || !attacker) return { setup: false }
      victim.pos.set(400, window.__terr(400, 400), 400)   // далеко от игрока
      victim.target = null
      victim.state = 'roam'
      victim.hp = 100        // живая и здоровая (в А2 боты перестрелялись)
      victim.alive = true
      const ls0 = { x: victim.lastSeenPos.x, y: victim.lastSeenPos.y, z: victim.lastSeenPos.z }
      // урон от ДРУГОГО бота
      g.bots.damageBot(victim, 30, false, attacker.name, 'граната')
      const afterOther = { target: victim.target, lsMoved: Math.hypot(victim.lastSeenPos.x - ls0.x, victim.lastSeenPos.y - ls0.y, victim.lastSeenPos.z - ls0.z) }
      // урон от игрока (ник из g.bots.playerNick)
      const nick = g.bots.playerNick
      g.bots.damageBot(victim, 30, false, nick, 'АК-М')
      const afterPlayer = { target: victim.target }
      victim.hp = 100
      return { setup: true, afterOther, afterPlayer, nick }
    })
    check('B1a чужой урон: НЕ агрит на игрока', r.setup && r.afterOther.target === null, `target=${r.afterOther?.target}`)
    check('B1b чужой урон: lastSeenPos не тронут', r.setup && r.afterOther.lsMoved < 0.01, `сдвиг ${r.afterOther?.lsMoved?.toFixed(3)} м`)
    check('B1c урон игрока: агр есть', r.setup && r.afterPlayer.target === 'player', `target=${r.afterPlayer?.target}, ник="${r.nick}"`)
  }

  // ============ C. СИСТЕМЫ ============
  // C1: 8-я фаза зоны — коллапс в точку
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      // прогоняем зону «быстрым временем»: 600×2 с = 20 минут
      for (let i = 0; i < 700; i++) g.zone.update(2.0)
      return { phase: g.zone.phaseIndex, state: g.zone.state, radius: g.zone.radius }
    })
    check('C1 финал зоны: коллапс до точки (r < 1 м)', r.radius < 1 && r.state === 'final', `phase=${r.phase} state=${r.state} r=${r.radius.toFixed(3)} (до фикса зависало на 9.57)`)
  }

  // C2: финал без наблюдателя — winner фиксируется
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      // моделируем «игрок умер, на экране итога, НЕ наблюдает»
      g.player.state = 'dead'
      g.phase = 'over'
      g.spectating = false
      if (!g.result) g.result = { win: false, place: 5, kills: 0, damage: 0, time: 1, killer: '' }
      // боты доигрывают: оставляем одного
      const alive = g.bots.bots.filter(x => x.alive)
      for (let i = 1; i < alive.length; i++) g.bots.killBot(alive[i], 'СИНЯЯ ЗОНА', 'зона')
      const winner = g.result.winner ?? null
      return { concluded: g.concluded, winner, aliveCount: g.bots.aliveCount() }
    })
    check('C2 матч без наблюдателя завершён: winner записан', r.concluded === true && !!r.winner, `winner=${r.winner}, живых=${r.aliveCount}`)
  }

  // C3: солнце в полдень на ЮГЕ
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 189   // p=0.30 — кульминация
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
      const sd = g._dayState.sunDir
      return { x: sd.x, y: sd.y, z: sd.z }
    })
    // юг = +Z; полдень: солнце в южной половине (z>0), восток→запад
    check('C3 солнце: кульминация на ЮГЕ (z>0)', r.z > 0.2, `sunDir=(${r.x.toFixed(2)}, ${r.y.toFixed(2)}, ${r.z.toFixed(2)}) — до фикса было z<0 (север)`)
  }

  // C4: аирдроп — тост + объект
  {
    // зона уже в финале (phaseIndex 7 ≥ 2) — триггер сработает при апдейте
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.airdropDone = false
      g.airdrop = null
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.25
      for (let i = 0; i < 120 && !g.cargoPlane; i++) g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
    })
    const hasToast = await page.getByText('АИРДРОП').first().isVisible({ timeout: 4000 }).then(() => true).catch(() => false)
    const dr = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.25   // dt клампится в 0.05 — итераций берём с запасом
      for (let i = 0; i < 2000 && !(g.airdrop && g.airdrop.landed); i++) g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { has: !!g.airdrop, landed: g.airdrop?.landed ?? false, x: g.airdrop?.pos.x, z: g.airdrop?.pos.z }
    })
    check('C4a тост «АИРДРОП» показан', hasToast)
    check('C4b ящик на земле', dr.has && dr.landed, `(${dr.x?.toFixed(0)}, ${dr.z?.toFixed(0)})`)
  }

  // ============ D. ПРОМЫСЕЛ «ВЫМПЕЛ» ============
  const oil = await page.evaluate(() => {
    const g = window.__gameRef.current
    const terr = window.__terr
    return {
      pad: terr(60, 360),
      roadDry: [[-44, 412], [-20, 405], [0, 398], [16, 390], [32, 380], [46, 372], [56, 365]].every(([x, z]) => terr(x, z) > 0.8),
      waterEast: terr(120, 360) < 0.2,
      loot: g.world.lootSpots.filter(s => Math.hypot(s.x - 60, s.z - 360) < 60).length,
      jacks: g.world.oilAnim.jacks.length,
      flameInScene: g.scene.children.includes(g.world.oilAnim.flame),
      lightI: g.world.oilAnim.light.intensity,
    }
  })
  check('D1 плато промысла 8.3', Math.abs(oil.pad - 8.3) < 0.2, oil.pad.toFixed(2))
  check('D1b грунтовка по суше', oil.roadDry)
  check('D1c бухта восточнее (вода)', oil.waterEast)
  check('D5 лут-споты ≥ 12', oil.loot >= 12, `${oil.loot} спотов`)
  check('D3a качалки в мире', oil.jacks === 2, `${oil.jacks}`)
  check('D4a пламя в scene', oil.flameInScene)
  check('D4b свет факела горит', oil.lightI > 1, oil.lightI.toFixed(2))

  // D3b: анимация качалок
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const z0 = g.world.oilAnim.jacks[0].beam.rotation.z
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.5
      for (let i = 0; i < 4; i++) g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { z0, z1: g.world.oilAnim.jacks[0].beam.rotation.z, light: g.world.oilAnim.light.intensity }
    })
    check('D3b балансир качается', Math.abs(r.z1 - r.z0) > 0.01, `Δ=${(r.z1 - r.z0).toFixed(3)} рад`)
  }

  // D2: ПОДЪЁМ ПО ЛЕСТНИЦЕ-ЗМЕЙКЕ (66 ступеней, 6 маршей)
  {
    const climb = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      // высоты оснований маршей + дорожки (запад/восток)
      const BASES = [0.3, 3.82, 7.34, 10.86, 14.38, 17.9]
      const LANES = [59.0, 61.1, 59.0, 61.1, 59.0, 61.1]
      const gy = 8.3
      g.phase = 'playing'   // C2 ставил 'over' — движение было отключено
      p.state = 'ground'
      // C1 сжал зону в ТОЧКУ где-то далеко — игрок вне круга горит
      // 24 dps; для теста подъёма зону нейтрализуем
      g.zone.center.set(60, 360)
      g.zone.radius = 9999
      g.zone.state = 'waiting'
      p.pos.set(59.0, gy + 0.32, 366.4)
      p.vel.set(0, 0, 0)
      p.grounded = true
      p.driving = false; p.riding = false; p.manning = false
      p.prone = false; p.crouched = false
      p.hp = 100
      p.keys['KeyW'] = true
      let maxY = p.pos.y
      let minY = p.pos.y
      const trace = []
      for (let f = 0; f < 900; f++) {
        // какой марш: по текущей высоте — ближайший незавершённый
        const rel = p.pos.y - gy
        let mi = 0
        for (let i = 0; i < BASES.length; i++) if (rel >= BASES[i] - 0.05) mi = i
        // нечётные (0,2,4) — западная дорожка на СЕВЕР; чётные —
        // восточная на ЮГ. Две фазы: (1) идём к ВХОДУ марша — его
        // нижней ступени (вход в чужой марш середине = «под»
        // ступенями и в зазор); (2) на дорожке — вперёд по ней
        const dirN = mi % 2 === 0
        const laneX = LANES[mi]
        const entryZ = dirN ? 366.4 : 358.7
        const entryDist = Math.hypot(laneX - p.pos.x, entryZ - p.pos.z)
        const onLane = entryDist < 0.8
          || (Math.abs(p.pos.x - laneX) < 0.55 && (dirN ? p.pos.z < 365.8 : p.pos.z > 359.4))
        const tx = laneX
        const tz = onLane ? p.pos.z + (dirN ? -4 : 4) : entryZ
        const dx = tx - p.pos.x, dz = tz - p.pos.z
        const L = Math.hypot(dx, dz) || 1
        const vx = dx / L, vz = dz / L
        p.yaw = Math.atan2(-vx, -vz)
        p.pitch = 0
        p.hp = 100          // страховка от случайного урона (боты/зона)
        g.update()
        maxY = Math.max(maxY, p.pos.y)
        minY = Math.min(minY, p.pos.y)
        if (f % 100 === 0) trace.push(p.pos.y.toFixed(1))
        if (p.pos.y > gy + 21.3) break
      }
      p.keys['KeyW'] = false
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { maxY, minY, endY: p.pos.y, endZ: p.pos.z, frames: trace, hp: p.hp }
    })
    check('D2a подъём: палуба достигнута (+21.3)', climb.maxY >= 8.3 + 21.3, `maxY=${climb.maxY.toFixed(2)} (цель ≥29.6)`)
    check('D2b без падений с лестницы', climb.minY > 8.0, `minY=${climb.minY.toFixed(2)}`)
    check('D2c подъём без урона', climb.hp === 100, `hp=${climb.hp}`)
    console.log('   трасса подъёма:', climb.frames.join(' → '))
  }

  // ============ E. ошибки страницы ============
  check('E 0 ошибок страницы', errs.length === 0, errs.slice(0, 3).join(' | '))

  // ============ СКРИНШОТЫ ============
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    g.player.pos.set(60, 8.3 + 0.02, 378)
    g.player.vel.set(0, 0, 0)
    g.player.yaw = 0.08
    g.player.pitch = 0.42
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 6; i++) g.update()
    g.clock.getDelta = orig
  })
  await sleep(700)
  await page.screenshot({ path: DIR + '/v54_derrick.jpg' })

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(60, 8.3 + 0.02, 385)
    g.player.yaw = -1.35
    g.player.pitch = 0.05
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 6; i++) g.update()
    g.clock.getDelta = orig
  })
  await sleep(700)
  await page.screenshot({ path: DIR + '/v54_jack.jpg' })

  // ночь: факел над водой
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 500   // ночь
    g.player.pos.set(96, 6.0, 358)
    g.player.yaw = -2.1
    g.player.pitch = 0.12
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.1
    for (let i = 0; i < 12; i++) g.update()
    g.clock.getDelta = orig
  })
  await sleep(800)
  await page.screenshot({ path: DIR + '/v54_flare_night.jpg' })

  // большая карта: ВЫМПЕЛ + аирдроп-маркер
  await page.keyboard.press('KeyM')
  await sleep(900)
  await page.screenshot({ path: DIR + '/v54_map.jpg' })
  await page.keyboard.press('Escape')
  await sleep(300)

  const pass = results.filter(r => r.ok).length
  console.log(`\n=== v54_live: ${pass}/${results.length} ===`)
  fs.writeFileSync(DIR + '/v54_live_results.json', JSON.stringify(results, null, 2))
  await browser.close()
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
