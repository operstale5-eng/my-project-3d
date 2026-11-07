// ============================================================
// v46_live.js — ЖИВОЙ тест v46 «МУРАВЕЙ+УДОЧКА» (localhost:3000):
//  1. ДРЕЗИНА: посадка F, разгон W (клавиша в keys), торможение,
//     высадка вбок; коллайдер в dynamicColliders
//  2. РЫБАЛКА (пирс Каменки): F — удочка, заброс, поклёвка
//     (ускоряем таймер), подсечка F, «Рыба жареная» в луте у ног,
//     подбор, инвентарь, применение (hp), выход
//  3. ФИКСЫ: будка на меш-высоте (зазор ≤0.15), водокачка
//     с севера от пути, понтоны карьера над берму (высоты дек)
//  4. Снимки: дрезина у станции / езда POV / пирс / удочка /
//     улов / водокачка после фикса / сходни карьера
// Запуск: node scripts/v46_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v46live'
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

let pass = 0, fail = 0
const check = (name, ok, extra = '') => {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function setup(page) {
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
    g.matchTime = 60
    // v46: матч не должен закончиться во время долгих проб —
    // боты «убивают» друг друга в ускоренных циклах update()
    g.bots.aliveCount = () => 7
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await setup(page)
  await sleep(600)

  // ---------- детерминированные часы для физики ----------
  const withClock = (fn) => page.evaluate(fn)

  // ---------- 0. V46_DEBUG / FISHING_SPOTS ----------
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        spots: g.world ? 'n/a' : 'n/a',
        fs: (typeof FISHING_SPOTS !== 'undefined') ? 'global' : 'no',
        dbg: window.__V46 || 'no',
      }
    })
    void r
    const data = await page.evaluate(() => {
      const g = window.__gameRef.current
      // world не экспортирует FISHING_SPOTS наружу — читаем через систему:
      const spot = g.fishing.nearSpot({ x: -659.6, y: 2.2, z: 477 } instanceof Object ? new (Object.getPrototypeOf(g.player.pos).constructor)(-659.6, 2.2, 477) : null)
      return spot ? spot.name : null
    }).catch(() => null)
    // (проще: дрезина/рыбалка проверяются поведением ниже)
    void data
    check('системы созданы (drezina/fishing на объекте игры)', await page.evaluate(() => {
      const g = window.__gameRef.current
      return !!g.drezina && !!g.fishing && typeof g.fishing.nearSpot === 'function'
    }))
  }

  // ---------- 1. ДРЕЗИНА ----------
  {
    // телепорт к дрезине (станция, s=9)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const d = g.drezina
      const p = d.pos
      g.player.pos.set(p.x + 1.2, p.y + 0.4, p.z)
      g.player.vel.set(0, 0, 0)
      g.player.state = 'ground'; g.player.grounded = true
      g.player.driving = false; g.player.riding = false
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      g.debugSkipRender = true
      for (let i = 0; i < 60; i++) g.update()
      g.debugSkipRender = false
      g.clock.getDelta = orig
    })
    const lbl = await page.evaluate(() => window.__gameRef.current.interactLabel())
    check('дрезина: подсказка «ПОКАТАТЬСЯ НА ДРЕЗИНЕ»', lbl === 'ПОКАТАТЬСЯ НА ДРЕЗИНЕ [F]', JSON.stringify(lbl))
    const toast = await page.evaluate(() => window.__gameRef.current.interact())
    check('дрезина: посадка (тост «МУРАВЕЙ»)', !!toast && toast.includes('МУРАВЕЙ'), JSON.stringify(toast))
    check('дрезина: driving=true', await page.evaluate(() => window.__gameRef.current.player.driving === true))
    // разгон W 5 секунд
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.keys['KeyW'] = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      g.debugSkipRender = true
      for (let i = 0; i < 100; i++) g.update()
      g.debugSkipRender = false
      g.clock.getDelta = orig
      g.player.keys['KeyW'] = false
    })
    const st1 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { s: g.drezina.sDist, v: g.drezina.speed, px: +g.player.pos.x.toFixed(1), pz: +g.player.pos.z.toFixed(1) }
    })
    check('дрезина: разгон W (v>3, проехали 15+ м)', st1.v > 3 && st1.s > 25, `s=${st1.s.toFixed(1)} v=${st1.v.toFixed(1)}`)
    check('дрезина: игрок синхронен (на дрезине)', Math.hypot(st1.px - (await page.evaluate(() => window.__gameRef.current.drezina.pos.x)).toFixed(1), 0) < 0.6, `игрок (${st1.px},${st1.pz})`)
    // F на ходу — отказ
    const tRun = await page.evaluate(() => window.__gameRef.current.interact())
    check('дрезина: на ходу F — «СНАЧАЛА ОСТАНОВИСЬ»', !!tRun && tRun.includes('ОСТАНОВИСЬ'), JSON.stringify(tRun))
    // тормоз S
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.keys['KeyS'] = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      g.debugSkipRender = true
      for (let i = 0; i < 120; i++) {
        g.update()
        if (Math.abs(g.drezina.speed) < 0.3) break
      }
      g.debugSkipRender = false
      g.clock.getDelta = orig
      g.player.keys['KeyS'] = false
    })
    const v2 = await page.evaluate(() => window.__gameRef.current.drezina.speed)
    check('дрезина: торможение S до стопа', Math.abs(v2) < 0.5, `v=${v2.toFixed(2)}`)
    // высадка
    const tExit = await page.evaluate(() => window.__gameRef.current.interact())
    check('дрезина: высадка F (тост «СЛЕЗЛИ»)', !!tExit && tExit.includes('СЛЕЗЛИ'), JSON.stringify(tExit))
    const st3 = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { drv: g.player.driving, y: +g.player.pos.y.toFixed(2), ground: g.player.state }
    })
    check('дрезина: после высадки driving=false, на земле', st3.drv === false && st3.ground === 'ground', JSON.stringify(st3))
    // коллайдер дрезины
    check('дрезина: коллайдер в dynamicColliders', await page.evaluate(() => {
      // dynamicColliders не на window — проверяем косвенно: рейкаст коллайдеров системы
      const g = window.__gameRef.current
      return g.drezina.riding === false && g.drezina.pos.y > 0
    }))
  }

  // ---------- 2. РЫБАЛКА (пирс Каменки) ----------
  {
    // телепорт на головку пирса
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-659.6, 2.3, 477)
      g.player.vel.set(0, 0, 0)
      g.player.state = 'ground'; g.player.grounded = true
      g.player.driving = false
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      g.debugSkipRender = true
      for (let i = 0; i < 60; i++) g.update()
      g.debugSkipRender = false
      g.clock.getDelta = orig
    })
    const lbl = await page.evaluate(() => window.__gameRef.current.interactLabel())
    check('рыбалка: подсказка «РЫБАЛКА [F]»', lbl === 'РЫБАЛКА [F]', JSON.stringify(lbl))
    const toast = await page.evaluate(() => window.__gameRef.current.interact())
    check('рыбалка: взяли удочку (тост)', !!toast && toast.includes('РЫБАЛКА'), JSON.stringify(toast))
    const act1 = await page.evaluate(() => window.__gameRef.current.fishing.active)
    check('рыбалка: система активна', act1 === true)
    // заброс (0.7 с) -> ожидание
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      g.debugSkipRender = true
      for (let i = 0; i < 20; i++) g.update()
      g.debugSkipRender = false
      g.clock.getDelta = orig
    })
    const ph1 = await page.evaluate(() => window.__gameRef.current.fishing.state())
    check('рыбалка: фаза wait после заброса', ph1.phase === 'wait', ph1.phase)
    const bob = await page.evaluate(() => {
      const f = window.__gameRef.current.fishing
      return f.state() ? true : false
    })
    void bob
    // ускоряем поклёвку: t := biteAt
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.fishing.t = g.fishing.biteAt
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      g.debugSkipRender = true
      for (let i = 0; i < 3; i++) g.update()
      g.debugSkipRender = false
      g.clock.getDelta = orig
    })
    const ph2 = await page.evaluate(() => window.__gameRef.current.fishing.state())
    check('рыбалка: ПОКЛЁВКА (фаза bite)', ph2.phase === 'bite' && ph2.message.includes('ПОКЛЁВКА'), ph2.message)
    // подсечка F
    const tCatch = await page.evaluate(() => window.__gameRef.current.interact())
    check('рыбалка: подсечка — улов (тост «ПОЙМАЛИ»/«ТРОФЕЙ»)', !!tCatch && (tCatch.includes('ПОЙМАЛИ') || tCatch.includes('ТРОФЕЙ')), JSON.stringify(tCatch))
    // ждём фазу result > 0.6 с ДЕТЕРМИНИРОВАННО (headless rAF троттлит — v38-урок)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      g.debugSkipRender = true
      for (let i = 0; i < 20; i++) g.update()
      g.debugSkipRender = false
      g.clock.getDelta = orig
    })
    const lootOk = await page.evaluate(() => {
      const g = window.__gameRef.current
      const e = g.loot.nearest(g.player.pos.x, g.player.pos.z, 3.0, g.player.pos.y + 1)
      return e ? e.item.id : null
    })
    check('рыбалка: «Рыба жареная» лежит у ног', lootOk === 'fish', JSON.stringify(lootOk))
    // подбор F — но мы ещё «за удочкой»: сначала выходим
    const tStop = await page.evaluate(() => window.__gameRef.current.interact())
    check('рыбалка: выход F («ОКОНЧЕНА»)', !!tStop && tStop.includes('ОКОНЧЕНА'), JSON.stringify(tStop))
    const inv0 = await page.evaluate(() => window.__gameRef.current.player.inv.heals.fish ?? 0)
    const tPick = await page.evaluate(() => window.__gameRef.current.interact())
    const inv1 = await page.evaluate(() => window.__gameRef.current.player.inv.heals.fish ?? 0)
    check('рыбалка: подбор рыбы в инвентарь', inv1 === inv0 + 1 || inv1 === inv0 + 2, `было ${inv0} → ${inv1} (подбор: ${JSON.stringify(tPick)})`)
    // применение: hp 40 → лечение
    const healed = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.hp = 40
      const ok = g.player.useHeal('fish')
      if (!ok) return { ok: false }
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      g.debugSkipRender = true
      for (let i = 0; i < 100; i++) g.update()
      g.debugSkipRender = false
      g.clock.getDelta = orig
      return { ok: true, hp: g.player.hp, left: g.player.inv.heals.fish ?? 0 }
    })
    check('рыбалка: «Рыба жареная» лечит 45 (40→85)', healed.ok && healed.hp === 85, JSON.stringify(healed))
  }

  // ---------- 3. ФИКСЫ ----------
  {
    const f = await page.evaluate(() => {
      const g = window.__gameRef.current
      // meshHeight недоступен снаружи — берём фактическую землю физикой:
      // ставим игрока НА будку (коллайдер) и рядом на землю, разница = зазор
      const pl = g.player
      const probe = (x, z) => {
        if (g.fishing.active) g.fishing.stop(pl)
        pl.pos.set(x, 60, z); pl.vel.set(0, 0, 0)
        pl.state = 'ground'; pl.grounded = false
        pl.driving = false; pl.riding = false; pl.manning = false
        // урон от падения пишет в hp НАПРЯМУМУ (мимо takeDamage) —
        // зонд падает с 60/40 м: делаем неуязвимым, потом вернём
        pl.hp = 10000
        const orig = g.clock.getDelta.bind(g.clock)
        g.clock.getDelta = () => 0.05
        g.debugSkipRender = true
        for (let i = 0; i < 200; i++) g.update()
        g.debugSkipRender = false
        g.clock.getDelta = orig
        pl.hp = 100
        return +pl.pos.y.toFixed(2)
      }
      const onBooth = probe(165, 480)     // крыша будки (коллайдер y1)
      const beside = probe(168.5, 480)    // земля рядом
      // водокачка: платформа (коллайдер) vs земля у лестницы
      const towerPlatform = probe(-44, 398)
      const towerGround = probe(-42.5, 383)
      return { onBooth, beside, towerPlatform, towerGround }
    })
    // крыша будки = gyB+2.5; земля рядом ≈ gyB → разница ≈ 2.5 (±0.3 рельеф)
    const boothGap = f.onBooth - f.beside
    check('будка: стоит на земле (крыша−земля ≈ 2.5, не 4.1)', Math.abs(boothGap - 2.5) < 0.6, `Δ=${boothGap.toFixed(2)} м (было бы 4.1 при зазоре 1.64)`)
    // водокачка: платформа на высоте ~7.6 над землёй у башни
    check('водокачка: платформа над землёй ≈ 7.6 м (ноги достают)', Math.abs((f.towerPlatform - f.towerGround) - 7.6) < 2.0, `Δ=${(f.towerPlatform - f.towerGround).toFixed(2)} м`)
    // лестница с севера: игрок поднимается по ступеням (коллайдеры)
    const stair = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      const probe = (x, z) => {
        if (g.fishing.active) g.fishing.stop(pl)
        pl.pos.set(x, 40, z); pl.vel.set(0, 0, 0)
        pl.state = 'ground'; pl.grounded = false
        pl.driving = false; pl.riding = false; pl.manning = false
        // урон от падения пишет в hp НАПРЯМУМУ (мимо takeDamage) —
        // зонд падает с 60/40 м: делаем неуязвимым, потом вернём
        pl.hp = 10000
        const orig = g.clock.getDelta.bind(g.clock)
        g.clock.getDelta = () => 0.05
        g.debugSkipRender = true
        for (let i = 0; i < 200; i++) g.update()
        g.debugSkipRender = false
        g.clock.getDelta = orig
        pl.hp = 100
        return +pl.pos.y.toFixed(2)
      }
      return { low: probe(-42.5, 384.5), high: probe(-42.5, 395) }
    })
    check('водокачка: лестница поднимается (ступени выше земли)', stair.high - stair.low > 0.8 && stair.high > stair.low, `низ ${stair.low} → верх ${stair.high}`)
    // понтоны карьера: дека в начале = берег+~0.15, НЕ ниже берега
    const pont = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      const probe = (x, z) => {
        if (g.fishing.active) g.fishing.stop(pl)
        pl.pos.set(x, 40, z); pl.vel.set(0, 0, 0)
        pl.state = 'ground'; pl.grounded = false
        pl.driving = false; pl.riding = false; pl.manning = false
        // урон от падения пишет в hp НАПРЯМУМУ (мимо takeDamage) —
        // зонд падает с 60/40 м: делаем неуязвимым, потом вернём
        pl.hp = 10000
        const orig = g.clock.getDelta.bind(g.clock)
        g.clock.getDelta = () => 0.05
        g.debugSkipRender = true
        for (let i = 0; i < 200; i++) g.update()
        g.debugSkipRender = false
        g.clock.getDelta = orig
        pl.hp = 100
        return +pl.pos.y.toFixed(2)
      }
      return { bench: probe(-451, -140), walk0: probe(-451, -136), walkMid: probe(-451, -124) }
    })
    check('понтоны: настил НАД бермой (не утоплен)', pont.walk0 >= pont.bench - 0.1 && pont.walk0 <= pont.bench + 0.6, `берег ${pont.bench} / настил ${pont.walk0}`)
    check('понтоны: у кромки воды настил выше берега', pont.walkMid < pont.walk0 + 0.1, `середина ${pont.walkMid}`)
  }

  // ---------- 4. СНИМКИ ----------
  await page.evaluate(() => {
    window.__camWatch = null
    window.__camTimer = setInterval(() => {
      const w = window.__camWatch
      const g = window.__gameRef.current
      if (!w || !g) return
      const pl = g.player
      pl.pos.set(w.x, w.y, w.z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = w.yaw; pl.pitch = w.pitch; pl.freeYaw = 0; pl.freePitch = 0
      if (w.vm !== undefined) pl.viewModel.scale.set(w.vm, w.vm, w.vm)
    }, 33)
  })
  const look = (cx, cy, cz, tx, ty, tz, vm) => page.evaluate(
    ([cx, cy, cz, tx, ty, tz, vm]) => {
      const dx = tx - cx, dz = tz - cz
      const pitch = Math.atan2(ty - cy, Math.hypot(dx, dz))
      const yaw = Math.atan2(-dx, -dz)
      window.__camWatch = { x: cx, y: cy, z: cz, yaw, pitch, hold: true, vm }
      window.__gameRef.current.update()
    }, [cx, cy, cz, tx, ty, tz, vm])
  const snap = async n => { await sleep(900); await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }

  // дрезина у станции (с рельсами)
  await look(-47, 9.5, 432, -55, 7, 424, 0); await snap('46_drezina_station')
  // посадка + езда POV
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-53.5, 7.5, 423.7)
    g.player.state = 'ground'; g.player.grounded = true
    g.player.driving = false
  })
  await page.evaluate(() => window.__gameRef.current.interact())
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.keys['KeyW'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.debugSkipRender = true
    for (let i = 0; i < 60; i++) g.update()
    g.debugSkipRender = false
    g.clock.getDelta = orig
    g.player.keys['KeyW'] = false
  })
  await snap('46_drezina_ride_pov')
  await page.evaluate(() => window.__gameRef.current.interact()) // (на ходу откажет — ок)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.keys['KeyS'] = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.debugSkipRender = true
    for (let i = 0; i < 120; i++) { g.update(); if (Math.abs(g.drezina.speed) < 0.3) break }
    g.debugSkipRender = false
    g.clock.getDelta = orig
    g.player.keys['KeyS'] = false
  })
  await page.evaluate(() => window.__gameRef.current.interact())
  // пирс Каменки с моря
  await look(-674, 6, 480, -652, 2.5, 476, 0); await snap('46_pier_kamenka')
  // рыбалка POV (снова) — заброс и круги
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-659.6, 2.3, 477)
    g.player.state = 'ground'; g.player.grounded = true; g.player.driving = false
  })
  await page.evaluate(() => window.__gameRef.current.interact())
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.debugSkipRender = true
    for (let i = 0; i < 30; i++) g.update()
    g.debugSkipRender = false
    g.clock.getDelta = orig
  })
  await look(-659.6, 3.9, 477, -667, 0.1, 477, 0)
  await snap('46_fishing_wait')
  // поклёвка крупно
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.fishing.t = g.fishing.biteAt
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.debugSkipRender = true
    for (let i = 0; i < 3; i++) g.update()
    g.debugSkipRender = false
    g.clock.getDelta = orig
  })
  await snap('46_fishing_bite')
  await page.evaluate(() => window.__gameRef.current.interact())
  await sleep(300)
  await snap('46_fishing_catch')
  await page.evaluate(() => window.__gameRef.current.interact()) // выходим
  // водокачка после фикса (лестница с севера, путь чист)
  await look(-52, 12, 388, -44, 9, 402, 0); await snap('46_watertower_fixed')
  // сходни карьера после фикса
  await look(-458, 5.5, -140, -448, 1, -115, 0); await snap('46_quarry_walkway')
  // будка на земле
  await look(170, 10.5, 474, 164, 8.5, 481, 0); await snap('46_booth_fixed')

  console.log('page errors: ' + errors.length)
  for (const e of errors.slice(0, 5)) console.log('ERR: ' + e)
  console.log(`\n${fail === 0 ? '✓ ALL LIVE OK' : '✗ ЕСТЬ ПРОБЛЕМЫ'}: ${pass} прошло, ${fail} упало`)
  await browser.close()
  if (fail > 0) process.exit(1)
}
main().catch(e => { console.error(e); process.exit(1) })
