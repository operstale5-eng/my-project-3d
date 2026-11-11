// ============================================================
// v47_live.js — ЖИВОЙ тест v47 «СТАЯ» (localhost:3000):
//  1. СИСТЕМЫ: birds (16) / butterflies (10) созданы, 0 ошибок
//  2. ОЛЕНЬ ПО КУРСУ (репорт «животные бегут в бок»): испуг,
//     мир-матрица — шея ВПЕРЕДИ корпуса по вектору движения
//  3. ПАСТЬБА: шея опущена (rot.x > 0.6) — голова к траве
//  4. ОТСТРЕЛ ПТИЦЫ: КАРА-98 в чайку → падение кувырком →
//     тушка на боку
//  5. СНИМКИ: бег оленя (вид с боку — корпус по курсу), пастьба,
//     кабан рыхлит, чайки над бухтой, вороны над лесом, пляж
//     (зонты/шезлонги), стога (поле/ферма), бабочка
// Запуск: node scripts/v47_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v47live'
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
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)) })
  await setup(page)
  await sleep(600)

  // ---------- 1. СИСТЕМЫ ----------
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        birds: g.birds ? g.birds.birds.length : -1,
        gulls: g.birds ? g.birds.birds.filter(b => b.kind === 'gull').length : -1,
        crows: g.birds ? g.birds.birds.filter(b => b.kind === 'crow').length : -1,
        bfl: g.butterflies ? g.butterflies.butterflies.length : -1,
        soaring: g.birds ? g.birds.birds.filter(b => b.state === 'soar' || b.state === 'descend').length : -1,
      }
    })
    check('птиц 16 (8 чаек + 8 ворон)', r.birds === 16 && r.gulls === 8 && r.crows === 8,
      `${r.birds} = ${r.gulls}+${r.crows}`)
    check('бабочек 10', r.bfl === 10, `${r.bfl}`)
    check('птицы в полёте (soar/descend ≥ 8)', r.soaring >= 8, `${r.soaring}`)
  }

  // ---------- 2. ОЛЕНЬ ПО КУРСУ (репорт «бегут боком») ----------
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const deer = g.fauna.animals.find(a => a.kind === 'deer' && a.alive)
      if (!deer) return { ok: false, why: 'нет оленя' }
      const V = Object.getPrototypeOf(g.player.pos).constructor
      // игрок вплотную — олень в бегстве; тикаем мир вручную (без рендера:
      // headless-урок v38/v46 — отрисовка в цикле наматывает минуты)
      g.debugSkipRender = true
      g.player.pos.set(deer.pos.x + 8, deer.pos.y + 1.7, deer.pos.z)
      g.player.vel.set(0, 0, 0)
      g.clock.getDelta = () => 0.05
      let checked = 0, ahead = 0, speedMin = 99
      for (let i = 0; i < 60; i++) {
        g.update()
        if (deer.state === 'flee' && deer.speed > 4) {
          deer.group.updateMatrixWorld(true)
          const neckW = new V()
          deer.neck.getWorldPosition(neckW)
          const off = new V(neckW.x - deer.pos.x, 0, neckW.z - deer.pos.z)
          const fwd = new V(Math.sin(deer.yaw), 0, Math.cos(deer.yaw))
          if (off.length() > 0.2) {
            checked++
            speedMin = Math.min(speedMin, deer.speed)
            if (off.clone().normalize().dot(fwd) > 0.7) ahead++
          }
        }
      }
      // пастьба: сразу в состояние (естественный цикл проверен юнит-тестом),
      // шея сходится вниз за ~1 с; игрок в 224 м < радиуса анимации 420
      g.player.pos.set(deer.pos.x + 200, deer.pos.y + 1.7, deer.pos.z + 100)
      deer.state = 'graze'; deer.stateT = 0; deer.speed = 0
      let grazeX = -1
      for (let i = 0; i < 44; i++) {
        g.update()
        grazeX = deer.neck.rotation.x
      }
      g.debugSkipRender = false
      return { ok: checked > 0 && ahead / checked > 0.9, checked, ahead, speedMin, grazeX }
    })
    check('ОЛЕНЬ БЕЖИТ КОРПУСОМ ВПЕРЁД (шея по курсу ≥90% кадров)',
      r.ok, `${r.ahead}/${r.checked}, v=${r.speedMin.toFixed(1)}`)
    check('пастьба: шея опущена к траве (rot.x > 0.6)', r.grazeX > 0.6, `x=${r.grazeX.toFixed(2)}`)
  }

  // ---------- 3. ОТСТРЕЛ ПТИЦЫ (КАРА-98 в чайку) ----------
  {
    const r = await page.evaluate(async () => {
      const g = window.__gameRef.current
      // цель: парящая чайка ВЫШЕ гребней волн (волны до +1.4 м
      // срезают путь пули к низко летящей птице — raycastTerrain
      // стоит в цепочке первым; урок детерминизма живого теста)
      let gull = g.birds.birds.find(b => b.kind === 'gull' && b.alive
        && (b.state === 'soar' || b.state === 'descend') && b.pos.y > 6)
      if (!gull) {
        // все низко — поднимаем первую парящую принудительно (тест)
        gull = g.birds.birds.find(b => b.kind === 'gull' && b.alive
          && (b.state === 'soar' || b.state === 'descend'))
        if (gull) gull.pos.y = Math.max(gull.pos.y, 10)
      }
      if (!gull) return { ok: false, why: ' нет парящей чайки' }
      g.player.inv.slots[0] = { weaponId: 'kar98', mag: 5, att: [] }
      g.player.inv.activeSlot = 0
      g.player.inv.ammo['762'] = 50
      g.player.fireCooldown = 0
      // стрелок в 40 м от чайки НА ЕЁ ВЫСОТЕ (открытое небо: путь
      // пули не пересекает гребни волн раньше сферы — урок v26)
      g.player.pos.set(gull.pos.x - 40, gull.pos.y - 1.7, gull.pos.z)
      g.player.state = 'ground'; g.player.grounded = true
      g.player.vel.set(0, 0, 0)
      g.player.yaw = 0; g.player.pitch = 0
      const eye = g.player.eyePos()
      const ex = gull.pos.x - eye.x, ez = gull.pos.z - eye.z, eyv = gull.pos.y - eye.y
      g.player.yaw = Math.atan2(-ex, -ez)
      g.player.pitch = Math.atan2(eyv, Math.hypot(ex, ez))
      g.player.freeYaw = 0; g.player.freePitch = 0
      g.player.fireCooldown = 0
      const st0 = gull.state
      g.debugSkipRender = true
      g.player.tryFire()
      const st1 = gull.state, hp1 = gull.hp
      // даём упасть (кувырок ~1-2 с)
      for (let i = 0; i < 90; i++) { g.update(); if (gull.state === 'dead') break }
      g.debugSkipRender = false
      return {
        ok: true, st0, st1, hp1, dead: gull.state === 'dead',
        y: gull.pos.y.toFixed(2), rotZ: gull.group.rotation.z.toFixed(2),
        floor: Math.max(g.world ? 0 : 0, -99),
      }
    })
    check('выстрел: чайка падает (state falling, hp≤0)', r.st1 === 'falling' && r.hp1 <= 0,
      `${r.st0}→${r.st1} hp=${r.hp1}`)
    check('тушка упала на землю/воду (dead, на боку)', r.dead && Math.abs(Math.abs(Number(r.rotZ)) - Math.PI / 2) < 0.2,
      `y=${r.y} rotZ=${r.rotZ}`)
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
  const snap = async n => { await sleep(1000); await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }
  const slow = v => page.evaluate(v2 => { window.__gameRef.current.clock.getDelta = () => v2 }, v)
  // пин-наблюдатель: держит зверя/птицу в позе для снимка (анимация
  // шеи/крыльев продолжается — тикает update), пока камера рядом
  const pinDeer = on => page.evaluate(v2 => {
    if (v2) {
      window.__deerWatch = setInterval(() => {
        const d = window.__DEER47
        if (d && d.alive) { d.state = 'graze'; d.stateT = 1; d.speed = 0; d.alertT = 0 }
      }, 33)
    } else if (window.__deerWatch) { clearInterval(window.__deerWatch); window.__deerWatch = null }
  }, on)
  const pinBird = on => page.evaluate(v2 => {
    if (v2) {
      window.__birdWatch = setInterval(() => {
        const b = window.__BIRD47
        if (b && b.alive) {
          b.pos.set(window.__BIRDPOS.x, window.__BIRDPOS.y, window.__BIRDPOS.z)
          if (b.state === 'ground' || b.state === 'descend') { b.state = 'soar'; b.stateT = 1 }
        }
      }, 33)
    } else if (window.__birdWatch) { clearInterval(window.__birdWatch); window.__birdWatch = null }
  }, on)

  // --- олень в бегстве: вид С БОКУ (корпус должен быть по курсу);
  //     перед кадром выставляем фазу маха РАСТЯЖКИ (передняя пара
  //     вперёд/задняя назад читается как галоп — не «сбор» ног) ---
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const deer = g.fauna.animals.find(a => a.kind === 'deer' && a.alive)
      g.debugSkipRender = true
      g.player.pos.set(deer.pos.x + 10, deer.pos.y + 1.7, deer.pos.z + 4)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 26; i++) g.update()   // ~1.3 с бегства, разгон и галоп
      deer.stride = Math.PI / 4   // фаза растяжки всех четырёх ног
      g.debugSkipRender = false
      const hx = Math.sin(deer.yaw), hz = Math.cos(deer.yaw)
      return { x: deer.pos.x, y: deer.pos.y, z: deer.pos.z, hx, hz, sp: deer.speed }
    })
    // камера сбоку от курса, смотрим вперёд по ходу
    const px = r.x - r.hz * 11, pz = r.z + r.hx * 11
    await look(px, r.y + 2.6, pz, r.x + r.hx * 5, r.y + 1.2, r.z + r.hz * 5, 0)
    await slow(0.004)
    await snap('47_deer_flee')
    await slow(0.05)
  }

  // --- пастьба оленя (голова вниз; камера ближе 26 м = радиус
  //     испуга — держим зверя пин-наблюдателем; alertT=0 — иначе
  //     остаточное «вскидывание» держит голову поднятой) ---
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const deer = g.fauna.animals.find(a => a.kind === 'deer' && a.alive)
      window.__DEER47 = deer
      g.debugSkipRender = true
      deer.state = 'graze'; deer.stateT = 0; deer.speed = 0; deer.alertT = 0
      g.player.pos.set(deer.pos.x + 200, deer.pos.y + 1.7, deer.pos.z + 100)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 44; i++) g.update()
      g.debugSkipRender = false
      return { x: deer.pos.x, y: deer.pos.y, z: deer.pos.z, neckX: deer.neck.rotation.x }
    })
    await pinDeer(true)
    await look(r.x + 8, r.y + 2.0, r.z + 8, r.x, r.y + 0.8, r.z, 0)
    await slow(0.004)
    await snap('47_deer_graze')
    await slow(0.05)
    await pinDeer(false)
  }

  // --- кабан рыхлит носом (тоже пин — камера ближе 9 м = таран!) ---
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const boar = g.fauna.animals.find(a => a.kind === 'boar' && a.alive)
      g.debugSkipRender = true
      boar.state = 'graze'; boar.stateT = 0; boar.speed = 0
      g.player.pos.set(boar.pos.x + 200, boar.pos.y + 1.7, boar.pos.z + 100)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 44; i++) g.update()
      boar.state = 'graze'; boar.stateT = 1; boar.speed = 0
      g.debugSkipRender = false
      window.__BOAR47 = boar
      window.__boarWatch = setInterval(() => {
        const b = window.__BOAR47
        if (b && b.alive) { b.state = 'graze'; b.stateT = 1; b.speed = 0 }
      }, 33)
      return { x: boar.pos.x, y: boar.pos.y, z: boar.pos.z }
    })
    await look(r.x - 7, r.y + 1.6, r.z + 7, r.x, r.y + 0.4, r.z, 0)
    await slow(0.004)
    await snap('47_boar_root')
    await slow(0.05)
    await page.evaluate(() => { if (window.__boarWatch) { clearInterval(window.__boarWatch); window.__boarWatch = null } })
  }

  // --- чайка над бухтой: берём УЖЕ ПАРЯЩУЮ птицу и пиним её
  //     НА ВЫСОТЕ КРУГА (y=anchor.h): снижающаяся птица при
  //     переводе в soar уходит вверх из прицела — диагностика
  //     pin-а показала расхождение pos/group на 9.5 м) ---
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      let b = g.birds.birds.find(x => x.kind === 'gull' && x.alive && x.state === 'soar')
      if (!b) b = g.birds.birds.find(x => x.kind === 'gull' && x.alive)
      if (!b) return null
      b.state = 'soar'; b.stateT = 1
      b.pos.y = b.anchor.h
      window.__BIRD47 = b
      window.__BIRDPOS = { x: b.pos.x, y: b.pos.y, z: b.pos.z }
      return { x: b.pos.x, y: b.pos.y, z: b.pos.z }
    })
    if (r) {
      await pinBird(true)
      await look(r.x + 8, r.y + 1.2, r.z + 5, r.x, r.y, r.z, 0)
      await slow(0.008)
      await snap('47_gulls_bay')
      await slow(0.05)
      await pinBird(false)
    }
  }

  // --- ворона над лесом: парящая, пин на высоте круга ---
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      let b = g.birds.birds.find(x => x.kind === 'crow' && x.alive && x.state === 'soar')
      if (!b) b = g.birds.birds.find(x => x.kind === 'crow' && x.alive)
      if (!b) return null
      b.state = 'soar'; b.stateT = 1
      b.pos.y = b.anchor.h
      window.__BIRD47 = b
      window.__BIRDPOS = { x: b.pos.x, y: b.pos.y, z: b.pos.z }
      return { x: b.pos.x, y: b.pos.y, z: b.pos.z }
    })
    if (r) {
      await pinBird(true)
      await look(r.x + 8, r.y + 1, r.z + 5, r.x, r.y, r.z, 0)
      await slow(0.008)
      await snap('47_crows_forest')
      await slow(0.05)
      await pinBird(false)
    }
  }

  // --- пляж санатория: высокий ракурс с променада (пирс не
  //     перекрывает взгляд на дальний ряд) + уровень воды с юга ---
  await look(211.5, 8.0, 185.5, 220.5, 1.4, 198, 0)
  await snap('47_beach')
  await look(220.5, 2.6, 207.5, 218.5, 1.4, 195, 0)
  await snap('47_beach_pier_side')

  // --- стога: поле (шире — все 3 в кадре) + ферма ---
  await look(-238, 24, -100, -262, 14, -117, 0)
  await snap('47_haystacks_field')
  await look(28, 24, 222, 14, 17, 244, 0)
  await snap('47_haystacks_farm')

  // --- бабочка крупно: пин ПОДНЯТ на +0.8 м над её высотой —
  //     иначе прячетСЯ в траве (высота порхания ~0.9 м, трава
  //     до 0.8 м); крылья продолжают трепетать ---
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const bf = g.butterflies.butterflies[0]
      bf.scareT = 0
      window.__BF47 = bf
      window.__BFPOS = { x: bf.pos.x, y: bf.pos.y + 0.8, z: bf.pos.z }
      window.__bfWatch = setInterval(() => {
        const b = window.__BF47
        if (b) b.pos.set(window.__BFPOS.x, window.__BFPOS.y, window.__BFPOS.z)
      }, 33)
      return window.__BFPOS
    })
    await look(r.x + 1.2, r.y + 0.1, r.z + 1.2, r.x, r.y, r.z, 0)
    await slow(0.002)
    await snap('47_butterfly')
    await slow(0.05)
    await page.evaluate(() => { if (window.__bfWatch) { clearInterval(window.__bfWatch); window.__bfWatch = null } })
  }

  check('0 ошибок страницы за матч', errors.length === 0, errors.slice(0, 4).join(' | '))
  await browser.close()
  console.log(`\n${fail === 0 ? '✓ ALL OK' : '✗ ЕСТЬ ПРОБЛЕМЫ'}: ${pass} прошло, ${fail} упало`)
  process.exit(fail === 0 ? 0 : 1)
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
