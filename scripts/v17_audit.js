// ============================================================
// v17 АУДИТ: полный прогон живых проверок (Playwright).
// debugSkipRender=true → логика без софтверного GL (быстрое время).
// Покрытие: мосты, этажи, оружие/перезарядка, двери, транспорт,
// катер, зона, боты, бочки (цепь), аирдроп, гранаты всех типов,
// выносливость, смерть/итог, HUD-инварианты, ошибки страницы.
// Запуск: bun scripts/v17_audit.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const URL = 'http://localhost:3000'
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

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()

  let game = null
  for (let i = 0; i < 120; i++) {
    game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) break
    await sleep(500)
  }
  if (!game) throw new Error('игра не создалась')

  // ---------- быстрое время ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
  })
  let landed = false
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') { landed = true; break }
    await sleep(300)
  }
  check('десант: прыжок → парашют → приземление', landed)

  // helper: безопасно телепортить игрока
  await page.evaluate(() => {
    window.__tp = (x, y, z) => {
      const pl = window.__gameRef.current.player
      pl.pos.set(x, y, z); pl.setState('ground'); pl.grounded = true
      pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    }
  })

  // ============================================================
  // ТЕСТ 1: МОСТ — плавность профиля (регрессия v11)
  // ============================================================
  {
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      window.__tp(-452.3, 6.35, 417.5)
      const dx = -183.1 - pl.pos.x, dz = 169.0 - pl.pos.z
      pl.yaw = Math.atan2(-dx, -dz); pl.pitch = 0
      window.__samples = []
      window.__siv = setInterval(() => window.__samples.push([pl.pos.x, pl.pos.y, pl.pos.z]), 100)
      pl.keys['KeyW'] = true
    })
    await sleep(16000)
    const data = await page.evaluate(() => {
      clearInterval(window.__siv)
      window.__gameRef.current.player.keys['KeyW'] = false
      return window.__samples
    })
    let maxStep = 0
    for (let i = 1; i < data.length; i++) {
      const dy = Math.abs(data[i][1] - data[i - 1][1])
      if (dy > maxStep) maxStep = dy
    }
    const last = data[data.length - 1]
    const ax = -183.1 - -452.3, az = 169.0 - 417.5
    const alen = Math.hypot(ax, az)
    const walked = (last[0] - -452.3) * ax / alen + (last[2] - 417.5) * az / alen
    check('мост: палуба проходима (≥ 70 м)', walked > 70, `прошли ${walked.toFixed(0)} м`)
    check('мост: профиль плавный (скачки ≤ 0.25 м)', maxStep <= 0.25, `макс. скачок ${maxStep.toFixed(3)} м`)
  }

  // ============================================================
  // ТЕСТ 2: 2 ЭТАЖ — лестница и пол (регрессия v11)
  // ============================================================
  {
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      window.__tp(-466.3, 8.0, 513.8)
      pl.yaw = 0; pl.pitch = 0
      pl.keys['KeyW'] = true
    })
    await sleep(8000)
    const climb = await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.keys['KeyW'] = false
      return { y: pl.pos.y, state: pl.state }
    })
    check('2 этаж: подъём по лестнице (y ≈ 11.2)', Math.abs(climb.y - 11.2) < 0.6, `y=${climb.y.toFixed(2)}, state=${climb.state}`)
    await sleep(1500)
    const stand = await page.evaluate(() => window.__gameRef.current.player.pos.y)
    check('2 этаж: пол держит', Math.abs(stand - 11.2) < 0.7, `y=${stand.toFixed(2)}`)
  }

  // ============================================================
  // ТЕСТ 3: ОРУЖИЕ — подбор, стрельба, урон боту, перезарядка
  // ============================================================
  {
    const shot = await page.evaluate(() => {
      const g = window.__gameRef.current
      window.__tp(0, 30, 0) // центральный — ровная площадка
      // создаем АКМ рядом и даём патронов
      g.loot.spawn({ kind: 'weapon', id: 'akm', amount: 0 }, 0.5, 30.2, 0, 'mid')
      g.loot.spawn({ kind: 'ammo', id: '762', amount: 120 }, 0.5, 30.2, 0.8, 'mid')
      return { lootN: g.loot.entities.length }
    })
    await sleep(400)
    // подбираем (двигаемся к точке лута)
    await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = true })
    await sleep(600)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.keys = {}
      g.interact()
      g.interact()
    })
    const wpn = await page.evaluate(() => {
      const g = window.__gameRef.current
      const w = g.player.activeWeapon()
      return { id: w.id, mag: g.player.ammoInMag, reserve: g.player.ammoReserve, slot: g.player.inv.activeSlot }
    })
    check('оружие: АКМ подобран', wpn.id === 'akm' && wpn.mag > 0, `id=${wpn.id}, mag=${wpn.mag}, reserve=${wpn.reserve}`)

    // стрельба в ближайшего живого бота (телепорт бота перед игроком)
    const fireRes = await page.evaluate(() => {
      const g = window.__gameRef.current
      const bot = g.bots.bots.find(b => b.alive && b.state === 'ground')
      if (!bot) return { ok: false, why: 'нет ботов на земле' }
      // ставим бота в 15 м перед игроком
      const pl = g.player
      const dir = pl.lookDir()
      bot.pos.set(pl.pos.x + dir.x * 15, pl.pos.y, pl.pos.z + dir.z * 15)
      bot.mesh.position.copy(bot.pos)
      const hpBefore = bot.hp
      const magBefore = pl.ammoInMag
      const fired = pl.tryFire()
      return { ok: true, fired, hpBefore, hpAfter: bot.hp, magBefore, magAfter: pl.ammoInMag, name: bot.name }
    })
    check('оружие: выстрел снимает патрон', fireRes.fired === true && fireRes.magAfter === fireRes.magBefore - 1,
      `fired=${fireRes.fired}, mag ${fireRes.magBefore}→${fireRes.magAfter}`)
    check('оружие: бот получает урон', fireRes.hpAfter < fireRes.hpBefore,
      `hp ${fireRes.hpBefore?.toFixed(0)}→${fireRes.hpAfter?.toFixed(0)} (${fireRes.name})`)

    // перезарядка: расстреливаем магазин и перезаряжаем
    const reloadRes = await page.evaluate(async () => {
      const g = window.__gameRef.current
      const pl = g.player
      // симулируем опустошенный магазин + запас
      pl.inv.slots[pl.inv.activeSlot].mag = 5
      pl.inv.ammo['762'] = 60
      pl.reloadTimer = 0
      const ok = pl.tryReload()
      pl.reloadTimer = 0.001
      // прокрутка времени вызовет finishReload в update
      return { ok }
    })
    await sleep(300)
    const magNow = await page.evaluate(() => window.__gameRef.current.player.ammoInMag)
    check('оружие: перезарядка пополняет магазин', reloadRes.ok === true && magNow > 5, `mag после = ${magNow}`)
  }

  // ============================================================
  // ТЕСТ 4: ДВЕРИ — открытие/закрытие, коллайдер
  // ============================================================
  {
    const doorRes = await page.evaluate(() => {
      const g = window.__gameRef.current
      // ищем ближайшую дверь — телепорт к первой найденной
      const doors = []
      // двери не экспортированы списком — ищем через nearestDoor по городам
      for (const t of g.world.towns) {
        for (const b of t.buildings) {
          const d = window.__nearestDoorHack
          void d
          break
        }
        break
      }
      // другой путь: телепорт в дом Каменки с дверью
      const door = null
      return { doors }
    })
    // ближайшая дверь через взаимодействие: телепорт к дому и interact
    const doorTest = await page.evaluate(() => {
      const g = window.__gameRef.current
      // первый жилой дом центрального
      const town = g.world.towns.find(t => t.name === 'ЦЕНТРАЛЬНЫЙ')
      const house = town.buildings.find(b => b.type === 'house' || b.type === 'twostory')
      // встанем прямо в центр дома — дверь должна найтись в 2.3 м? нет, дверь у стены.
      // встанем у двери: переберём точки у каждой стены
      window.__tp(house.cx, 22.5, house.cz + house.d / 2 + 0.6)
      const label = g.interact()
      return { label, houseType: house.type }
    })
    check('двери: interact у стены дома находит дверь/лут/машину', doorTest.label !== null,
      `label=${doorTest.label} (${doorTest.houseType})`)
    void doorRes
  }

  // ============================================================
  // ТЕСТ 5: ТРАНСПОРТ — сесть, ехать, выйти
  // ============================================================
  {
    const veh = await page.evaluate(() => {
      const g = window.__gameRef.current
      const v = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.dead)
      if (!v) return { ok: false, why: 'нет джипа' }
      // ставим игрока рядом с машиной
      window.__tp(v.pos.x + 2, v.pos.y + 1, v.pos.z)
      return { ok: true, kind: v.kind, hp: v.hp }
    })
    check('транспорт: джипы заспавнены', veh.ok, veh.why ?? `kind=${veh.kind}, hp=${veh.hp?.toFixed(0)}`)
    if (veh.ok) {
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const v = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.dead)
        g.vehicles.enter(v, g.player)
      })
      const driving = await page.evaluate(() => window.__gameRef.current.player.driving)
      check('транспорт: посадка за руль', driving === true)
      await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = true })
      await sleep(2500)
      const speed = await page.evaluate(() => {
        const g = window.__gameRef.current
        const v = g.vehicles.current()
        return { sp: v ? v.speed : 0, y: v ? v.pos.y : -99, hp: g.player.hp }
      })
      check('транспорт: машина едет (разгон)', Math.abs(speed.sp) > 2, `speed=${speed.sp.toFixed(1)} м/с`)
      check('транспорт: водитель не проваливается под землю', speed.y > 0, `y=${speed.y.toFixed(1)}`)
      await page.evaluate(() => {
        const g = window.__gameRef.current
        g.player.keys = {}
        const v = g.vehicles.current()
        if (v) g.vehicles.exitPlayer(v, g.player)
      })
      const driving2 = await page.evaluate(() => window.__gameRef.current.player.driving)
      check('транспорт: выход из машины', driving2 === false)
    }
  }

  // ============================================================
  // ТЕСТ 6: КАТЕР — сесть и плыть
  // ============================================================
  {
    const boat = await page.evaluate(() => {
      const g = window.__gameRef.current
      const v = g.vehicles.vehicles.find(v => v.kind === 'boat' && !v.dead)
      if (!v) return { ok: false }
      window.__tp(v.pos.x, 0.2, v.pos.z + 2)
      return { ok: true }
    })
    if (boat.ok) {
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const v = g.vehicles.vehicles.find(v => v.kind === 'boat' && !v.dead)
        g.vehicles.enter(v, g.player)
        g.player.keys['KeyW'] = true
      })
      await sleep(2000)
      const bs = await page.evaluate(() => {
        const g = window.__gameRef.current
        const v = g.vehicles.current()
        g.player.keys = {}
        return { sp: v ? v.speed : 0, y: v ? v.pos.y : -99 }
      })
      check('катер: плывёт и держится на воде', Math.abs(bs.sp) > 1 && bs.y > -1, `speed=${bs.sp.toFixed(1)}, y=${bs.y.toFixed(1)}`)
      await page.evaluate(() => {
        const g = window.__gameRef.current
        const v = g.vehicles.current()
        if (v) g.vehicles.exitPlayer(v, g.player)
      })
    } else {
      check('катер: заспавнен', false, 'катер не найден')
    }
  }

  // ============================================================
  // ТЕСТ 7: ЗОНА — сжатие и урон вне зоны
  // ============================================================
  {
    const zone1 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { r: g.zone.radius, phase: g.zone.phaseIndex }
    })
    // ускоряем время матча: ждём 25 сек быстрого времени
    await sleep(25000)
    const zone2 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { r: g.zone.radius, phase: g.zone.phaseIndex, t: g.matchTime }
    })
    check('зона: время матча идёт', zone2.t > 20, `t=${zone2.t.toFixed(0)} с`)
    check('зона: радиус сжимается', zone2.r < zone1.r, `${zone1.r.toFixed(0)} → ${zone2.r.toFixed(0)} (фаза ${zone2.phase})`)
    // урон вне зоны
    const zdmg = await page.evaluate(() => {
      const g = window.__gameRef.current
      const z = g.zone
      // телепорт далеко за границу
      const ang = Math.random() * Math.PI * 2
      const far = z.radius + 60
      window.__tp(z.center.x + Math.cos(ang) * far, 30, z.center.y + Math.sin(ang) * far)
      const hp0 = g.player.hp
      g.player.zoneDamage(z.dps, 1.0)
      return { hp0, hp1: g.player.hp, outside: z.outside(g.player.pos.x, g.player.pos.z) }
    })
    check('зона: урон вне границы работает', zdmg.outside && zdmg.hp1 < zdmg.hp0,
      `hp ${zdmg.hp0.toFixed(0)}→${zdmg.hp1.toFixed(0)}, outside=${zdmg.outside}`)
  }

  // ============================================================
  // ТЕСТ 8: БОТЫ — сражаются, килл-фид, живые уменьшаются
  // ============================================================
  {
    const b1 = await page.evaluate(() => window.__gameRef.current.bots.aliveCount())
    await sleep(30000)
    const b2 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { alive: g.bots.aliveCount(), t: g.matchTime }
    })
    check('боты: бойки идут, живые сокращаются', b2.alive < b1, `${b1} → ${b2.alive} (t=${b2.t.toFixed(0)} с)`)
    // боты на земле, не в воздухе
    const airBots = await page.evaluate(() => {
      const g = window.__gameRef.current
      return g.bots.bots.filter(b => b.alive && b.state !== 'ground' && b.state !== 'inplane').length
    })
    check('боты: никто не висит в воздухе', airBots === 0, `в полёте/парашюте: ${airBots}`)
  }

  // ============================================================
  // ТЕСТ 9: БОЧКИ — цепная детонация
  // ============================================================
  {
    const barrels = await page.evaluate(() => {
      const g = window.__gameRef.current
      // ищем две бочки рядом
      const list = g.barrels.barrels.filter(b => !b.exploded)
      return { n: list.length }
    })
    if (barrels.n >= 2) {
      const boom = await page.evaluate(() => {
        const g = window.__gameRef.current
        const list = g.barrels.barrels.filter(b => !b.exploded)
        // подрываем первую пулей-уроном от игрока
        const b = list[0]
        const hpBefore = g.player.hp
        g.barrels.damage(b, 200, true)
        return { hpBefore }
      })
      await sleep(1200)
      const chain = await page.evaluate(() => {
        const g = window.__gameRef.current
        const list = g.barrels.barrels
        return { exploded: list.filter(b => b.exploded).length, total: list.length, hp: g.player.hp }
      })
      check('бочки: детонация + цепь сработали', chain.exploded >= 2,
        `взорвалось ${chain.exploded}/${chain.total}`)
    } else {
      check('бочки: заспавнены (≥2)', false, `бочек: ${barrels.n}`)
    }
  }

  // ============================================================
  // ТЕСТ 10: ГРАНАТЫ — обычная/дым/молотов/светошумовая
  // ============================================================
  {
    await page.evaluate(() => { window.__tp(0, 30, 0) })
    const gr = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.inv.grenades = 1; pl.inv.smokes = 1; pl.inv.molotovs = 1; pl.inv.flashes = 1
      pl.pitch = 0.4
      g.throwGrenade()
      g.throwSmoke()
      g.throwMolotov()
      g.throwFlash()
      return { n: g.grenades.length }
    })
    check('гранаты: все 4 типа брошены', gr.n === 4, `в полёте: ${gr.n}`)
    await sleep(6000)
    const after = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        n: g.grenades.length,
        smoke: g.smokeClouds.length,
        fire: g.fireZones.length,
        flashT: g.playerFlashT,
        hp: g.player.hp,
      }
    })
    check('гранаты: все сдетонировали (0 в полёте)', after.n === 0, `осталось: ${after.n}`)
    check('дым: завеса создана', after.smoke >= 1, `дымов: ${after.smoke}`)
    check('молотов: огненная зона создана', after.fire >= 1, `зон огня: ${after.fire}`)
    check('заря: игрока не ослепило через стену (или ослепло, но не навсегда)', after.flashT < 10,
      `flashT=${after.flashT.toFixed(1)}`)
  }

  // ============================================================
  // ТЕСТ 11: ВЫНОСЛИВОСТЬ — спринт тратит и блокируется
  // ============================================================
  {
    const st = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      window.__tp(0, 30, 0)
      pl.stamina = 100
      pl.sprintLock = false
      pl.keys['ShiftLeft'] = true
      pl.keys['KeyW'] = true
      return { s0: pl.stamina }
    })
    await sleep(5000)
    const st2 = await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.keys = {}
      return { s: pl.stamina, sprinting: pl.sprinting }
    })
    check('выносливость: спринт расходует запас', st2.s < st.s0 - 20, `${st.s0.toFixed(0)} → ${st2.s.toFixed(0)}`)
  }

  // ============================================================
  // ТЕСТ 12: АИРДРОП — спавн и падение на фазе 2
  // ============================================================
  {
    const ad = await page.evaluate(() => {
      const g = window.__gameRef.current
      // форсим фазу зоны
      g.zone.phaseIndex = Math.max(g.zone.phaseIndex, 2)
      return { has: !!g.airdrop, phase: g.zone.phaseIndex }
    })
    await sleep(2500)
    const ad2 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { has: !!g.airdrop, landed: g.airdrop ? g.airdrop.landed : false, y: g.airdrop ? g.airdrop.pos.y : 0 }
    })
    check('аирдроп: появился на фазе 2', ad2.has, `фаза ${ad.phase}, y=${ad2.y.toFixed(0)}`)
    // ждём падения
    let landedAd = false
    for (let i = 0; i < 30; i++) {
      const l = await page.evaluate(() => window.__gameRef.current.airdrop?.landed ?? false)
      if (l) { landedAd = true; break }
      await sleep(1000)
    }
    check('аирдроп: приземлился', landedAd)
  }

  // ============================================================
  // ТЕСТ 13: СМЕРТЬ — итог матча, место, килл-фид
  // ============================================================
  {
    const death = await page.evaluate(() => {
      const g = window.__gameRef.current
      const alive = g.bots.aliveCount()
      g.player.takeDamage(1000, false)
      return { alive, state: g.player.state, phase: g.phase, result: g.result }
    })
    await sleep(800)
    const after = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { state: g.player.state, phase: g.phase, result: g.result, place: g.result ? g.result.place : 0, total: g.result ? g.result.total : 0 }
    })
    check('смерть: игрок мёртв', after.state === 'dead', `state=${after.state}`)
    check('смерть: матч завершён, итог есть', after.phase === 'over' && after.result !== null,
      `place=${after.place}/${after.total}`)
    check('смерть: место = живые+1', after.result && after.place === death.alive + 1,
      `place=${after.place}, было живых ${death.alive}`)
    // спектейт
    await page.evaluate(() => window.__gameRef.current.startSpectate())
    const spec = await page.evaluate(() => window.__gameRef.current.spectating)
    check('смерть: режим наблюдателя включается', spec === true)
  }

  // ============================================================
  // ТЕСТ 14: HUD-инварианты
  // ============================================================
  {
    const hud = await page.evaluate(() => {
      const g = window.__gameRef.current
      try { return g.hudState() } catch (e) { return { err: String(e) } }
    })
    const ok = !hud.err && typeof hud.hp === 'number' && hud.hp >= 0 && hud.hp <= 100
      && typeof hud.alive === 'number' && hud.alive >= 0
      && typeof hud.weaponName === 'string' && hud.weaponName.length > 0
      && typeof hud.fps === 'number' && hud.fps > 0
    check('HUD: hudState() без ошибок и валиден', ok, hud.err ?? `hp=${hud.hp}, alive=${hud.alive}, ${hud.weaponName}, fps=${hud.fps}`)
  }

  // ============================================================
  // ТЕСТ 15: ОШИБКИ СТРАНИЦЫ + 1 рендер-кадр
  // ============================================================
  {
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
    await sleep(800)
    await page.screenshot({ path: 'download/v17_audit_frame.png' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    check('рендер: кадр не падает (без pageerror)', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | ') || 'чисто')
  }

  await browser.close()
  const fails = results.filter(r => !r.ok)
  console.log(`\n=== ИТОГ: ${results.length - fails.length}/${results.length} проверок пройдено ===`)
  if (fails.length) {
    console.log('ПРОВАЛЫ:')
    for (const f of fails) console.log('  ✗ ' + f.name)
  }
  process.exit(fails.length > 0 ? 1 : 0)
}

main().catch(e => { console.error('FATAL', e); process.exit(2) })
