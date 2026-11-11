// ============================================================
// v45_live.js — живой тест v45 «ПРОКАТ»:
//  1. КОЛЕСО: посадка F у нижней кабинки → riding=true, позиция
//     следует за кабинкой (пол-оборота — игрок на 26.7 м),
//     выход наверху = ПРЫЖОК с парашютом (freefall → купол →
//     земля), выход внизу = чистая высадка сбоку
//  2. КАРУСЕЛЬ: посадка с борта платформы на лошадку, позиция
//     вращается вокруг центра, спешивание наружу r=CR+1.8
//  3. ТИР «МИШЕНЬ»: 3 выстрела КАРА-98 из-за прилавка — утки
//     падают, счёт растёт, 3-е попадание = ПРИЗ на прилавке
//     (лут-энтити в сцене)
//  4. Подсказки interactLabel: «ПОКАТАТЬСЯ…» / «ВЫЙТИ…»
//  5. Снимки: колесо-POV сверху, карусель-POV, ТИР (стенд +
//     сбитая утка + приз), фонтан, шары у портала, плаза
// Запуск: node scripts/v45_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v45'
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const errors = []
  // v71: 960×540 (было 1600×900) — тяжёлая сцена парка под
  // swiftshader роняла рендерер на скриншотах (страница закрывалась
  // посреди теста); логике проверок разрешение не нужно
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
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

  // подготовка: бессмертие, чистая погода, скрыть оверлей мыши
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
    g.matchTime = 60
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
    // камера-ватч: экстерьерные снимки (для POV-катания выключаем)
    window.__camWatch = null
    window.__camTimer = setInterval(() => {
      const w = window.__camWatch
      const g2 = window.__gameRef.current
      if (!w || !g2) return
      const pl = g2.player
      if (pl.riding) return   // райдер синхронизируется аттракционом
      pl.pos.set(w.x, w.y, w.z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = w.yaw; pl.pitch = w.pitch
      pl.freeYaw = 0; pl.freePitch = 0
    }, 33)
  })
  await sleep(600)

  let pass = 0, fail = 0
  const check = (name, ok, extra = '') => {
    if (ok) pass++; else { fail++; }
    console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
  }
  const snap = async n => {
    await sleep(850)
    // v71: скриншот косметика — таймаут рендера под swiftshader
    // (тяжёлая сцена парка) не должен ронять ЛОГИКУ теста
    try {
      await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 90, timeout: 30000 })
      console.log('снимок: ' + n)
    } catch (e) {
      console.log('снимок пропущен (' + n + '): ' + String(e.message).slice(0, 60))
    }
  }

  // ================= 1. КОЛЕСО ОБОЗРЕНИЯ =================
  {
    // остановить колесо и поставить кабинку 0 в нижнюю точку
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pa = g.world.parkAnim
      pa.wheelSpin = 0
      pa.wheel.rotation.z = -Math.PI / 2
      for (const gd of pa.gondolas) gd.rotation.z = Math.PI / 2
      pa.wheel.updateMatrixWorld(true)
      // игрок у кабинки (сиденье = подвес − 2.62)
      const seat = g.rides.gondolaSeat(0, g.player.pos.clone())
      g.player.pos.set(seat.x, 9.2, seat.z)
      g.player.vel.set(0, 0, 0)
      g.player.state = 'ground'; g.player.grounded = true
    })
    await sleep(200)
    const lbl = await page.evaluate(() => window.__gameRef.current.interactLabel())
    check('подсказка у нижней кабинки: «ПОКАТАТЬСЯ НА КОЛЕСЕ»',
      !!lbl && lbl.includes('ПОКАТАТЬСЯ НА КОЛЕСЕ'), lbl)
    const toast = await page.evaluate(() => window.__gameRef.current.interact())
    check('посадка F: riding=true (тост «КОЛЕСО»)', !!toast && toast.includes('КОЛЕСО'), toast)
    const st1 = await page.evaluate(() => ({
      riding: window.__gameRef.current.player.riding,
      crouched: window.__gameRef.current.player.crouched,
    }))
    check('флаги: riding=true, crouched (глаз в окнах)', st1.riding && st1.crouched)

    // пол-оборота — игрок НА ВЕРХУ
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pa = g.world.parkAnim
      pa.wheel.rotation.z = Math.PI / 2
      for (const gd of pa.gondolas) gd.rotation.z = -Math.PI / 2
    })
    await sleep(250)
    const top = await page.evaluate(() => window.__gameRef.current.player.pos.y)
    check('пол-оборота: игрок на 26..27 м (снайперское гнездо)', top > 26 && top < 27.5, `y=${top.toFixed(2)}`)

    // POV-снимок сверху: взгляд на СЕВЕР — плаза/фонтан/карусель/ТИР
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.yaw = -0.35   // север-северо-запад, к плазе и ТИРу
      g.player.pitch = -0.42
      g.player.freeYaw = 0; g.player.freePitch = 0
      g.player.inv.activeSlot = 3   // кулаки — без винтовки в кадре
    })
    await snap('v45_wheel_top_pov')

    // выход наверху = ПРЫЖОК с парашютом
    const toast2 = await page.evaluate(() => window.__gameRef.current.interact())
    check('выход наверху: ПРЫЖОК С ПАРАШЮТОМ', !!toast2 && toast2.includes('ПРЫЖОК'), toast2)
    const stFree = await page.evaluate(() => window.__gameRef.current.player.state)
    check('freefall стартует (потом купол < 85 м)', stFree === 'freefall' || stFree === 'parachute', stFree)
    // ждём приземления (26 м / 6.2 м/с ≈ 4.5 с + купол)
    let landed = false
    for (let i = 0; i < 90; i++) {
      await sleep(300)
      const s = await page.evaluate(() => window.__gameRef.current.player.state)
      if (s === 'ground') { landed = true; break }
    }
    check('после прыжка: мягкое приземление (ground)', landed)

    // повторная посадка и выход ВНИЗУ (чистая высадка)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pa = g.world.parkAnim
      pa.wheel.rotation.z = -Math.PI / 2
      for (const gd of pa.gondolas) gd.rotation.z = Math.PI / 2
      pa.wheel.updateMatrixWorld(true)
      const seat = g.rides.gondolaSeat(0, g.player.pos.clone())
      g.player.pos.set(seat.x, 9.2, seat.z)
      g.player.state = 'ground'; g.player.grounded = true
      window.__v45Cab = { x: seat.x, z: seat.z }
    })
    await sleep(150)
    await page.evaluate(() => window.__gameRef.current.interact())
    const toast3 = await page.evaluate(() => window.__gameRef.current.interact())
    const stExit = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        state: g.player.state, riding: g.player.riding,
        x: g.player.pos.x, z: g.player.pos.z, y: g.player.pos.y,
        cab: window.__v45Cab,
      }
    })
    const d = Math.hypot(stExit.x - stExit.cab.x, stExit.z - stExit.cab.z)
    check('выход внизу: высадка сбоку ~1.9 м, ground, riding=false',
      toast3.includes('НИЖНЕЙ ТОЧК') && stExit.state === 'ground' && !stExit.riding
      && d > 1.5 && d < 2.4 && Math.abs(stExit.y - 9.2) < 0.15,
      `d=${d.toFixed(2)} y=${stExit.y.toFixed(2)}`)
  }

  // ================= 2. КАРУСЕЛЬ =================
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pa = g.world.parkAnim
      pa.carouselSpin = 0
      pa.carousel.rotation.y = 0
      pa.carousel.updateMatrixWorld(true)
      // лошадка 0 при rotation 0: мир (91.9, 490); игрок у борта r 6.0
      g.player.pos.set(94, 9.2, 490)
      g.player.vel.set(0, 0, 0)
      g.player.state = 'ground'; g.player.grounded = true
    })
    await sleep(200)
    const lbl = await page.evaluate(() => window.__gameRef.current.interactLabel())
    check('подсказка у карусели: «ПОКАТАТЬСЯ НА КАРУСЕЛИ»',
      !!lbl && lbl.includes('КАРУСЕЛИ'), lbl)
    const toast = await page.evaluate(() => window.__gameRef.current.interact())
    check('посадка на лошадку (тост «КАРУСЕЛЬ»)', !!toast && toast.includes('КАРУСЕЛЬ'), toast)
    // POV: едем на лошадке — взгляд на КОЛЕСО через парк (витринный ракурс)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      // с лошадки (91.9, 490) на колесо (120, 512): yaw = atan2(−28, −22)
      g.player.yaw = Math.PI + 0.9
      g.player.pitch = -0.02
      g.player.inv.activeSlot = 3   // кулаки — чистый кадр
    })
    await snap('v45_carousel_ride_pov')
    // поворот на 90° — игрок уехал с лошадкой
    await page.evaluate(() => { window.__gameRef.current.world.parkAnim.carousel.rotation.y = Math.PI / 2 })
    await sleep(250)
    const rot = await page.evaluate(() => {
      const g = window.__gameRef.current
      const dx = g.player.pos.x - 88, dz = g.player.pos.z - 490
      return { r: Math.hypot(dx, dz), x: g.player.pos.x, z: g.player.pos.z, riding: g.player.riding }
    })
    check('поворот карусели: игрок на радиусе 3.9, позиция повернулась',
      Math.abs(rot.r - 3.9) < 0.05 && Math.abs(rot.x - 88) < 0.05 && Math.abs(rot.z - 486.1) < 0.05,
      `r=${rot.r.toFixed(2)} (${rot.x.toFixed(1)}, ${rot.z.toFixed(1)})`)
    const toast2 = await page.evaluate(() => window.__gameRef.current.interact())
    const ex = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { r: Math.hypot(g.player.pos.x - 88, g.player.pos.z - 490), state: g.player.state }
    })
    check('спешивание: r=7.4, ground, тост', toast2.includes('КАРУСЕЛЬ')
      && Math.abs(ex.r - 7.4) < 0.15 && ex.state === 'ground',
      `r=${ex.r.toFixed(2)}`)
  }

  // ================= 3. ТИР «МИШЕНЬ» =================
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      // КАРА-98 с полным магазином (снайперка — сведение точное)
      g.player.inv.slots[0] = { weaponId: 'kar98', mag: 5, att: [] }
      g.player.inv.activeSlot = 0
      g.player.inv.ammo['762'] = 50
      g.player.fireCooldown = 0
      // стрелок за прилавком
      g.player.pos.set(100, 9.2, 468.2)
      g.player.state = 'ground'; g.player.grounded = true
    })
    await sleep(150)
    // прицел в утку 2 (100, 10.47, 483) из-за глаза (100, 10.82, 468.2)
    const shots = await page.evaluate(async () => {
      const g = window.__gameRef.current
      const results = []
      const targets = [2, 0, 1]   // три утки
      for (const idx of targets) {
        // ждать, пока утка ПОДНЯТА (цикл 4/2.6 с)
        // v71: + визуальная готовность rotation.x > -0.5 — флаг up
        // поднимается раньше наклона: стрелять в «восходящую» утку
        // бессмысленно (ниже -0.55 она неуязвима — задумка v45),
        // тест ловил промах «hits=2»
        for (let w = 0; w < 150; w++) {
          const d = g.tir.ducks[idx]
          if (d.up && !d.knocked && d.group.rotation.x > -0.5) break
          await new Promise(r => setTimeout(r, 100))
        }
        const c = g.tir.ducks[idx].center
        const dx = c.x - 100, dz = c.z - 468.2, dy = c.y - 10.82
        g.player.yaw = Math.atan2(-dx, -dz)
        g.player.pitch = Math.atan2(dy, Math.hypot(dx, dz))
        g.player.freeYaw = 0; g.player.freePitch = 0
        g.player.fireCooldown = 0
        g.player.tryFire()
        const hitsNow = g.tir.hitsTotal
        // даём анимации падения отыграть (~0.16 с до −1.45)
        await new Promise(r => setTimeout(r, 450))
        results.push({ hits: hitsNow, duckRot: g.tir.ducks[idx].group.rotation.x })
      }
      return results
    })
    // v71: вместо чтения позы утки (ротация в момент чтения — фаза
    // цикла: сбитая успевает ПОДНЯТЬСЯ; поза не доказывает попадание)
    // проверяем СЧЁТ: каждый выстрел обязан засчитываться (+1)
    check('3 выстрела: каждый засчитан (+1 к счёту)', shots.length === 3
      && shots[0].hits === 1 && shots[1].hits === 2 && shots[2].hits === 3,
      shots.map(s => s.hits).join('/'))
    check('счёт ТИРа = 3', shots[2].hits === 3, `hits=${shots[2].hits}`)
    // приз на прилавке — лут-энтити рядом с (100, 10.3, 469.8)
    const prize = await page.evaluate(() => {
      const g = window.__gameRef.current
      return g.loot.entities.filter(e =>
        Math.hypot(e.pos.x - 100, e.pos.z - 469.5) < 2.5).map(e => e.item.kind + ':' + e.item.id)
    })
    check('ПРИЗ на прилавке (лут-энтити: бинты)', prize.length >= 1 && prize.some(p => p.includes('bandage')),
      prize.join(','))
    // счёт в HUD
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.yaw = Math.PI; g.player.pitch = 0.05
    })
    await snap('v45_tir_hits')
  }

  // ================= 4. СНИМКИ: ТИР/фонтан/шары/плаза =================
  {
    // ТИР с высоты стрелка: прилавок + линия уток + табличка
    await page.evaluate(() => {
      window.__camWatch = { x: 100, y: 12.5, z: 462, yaw: Math.PI + 0.25, pitch: -0.5 }
      window.__gameRef.current.update()
    })
    await snap('v45_tir_pavilion')
    // фонтан крупно (с востока)
    await page.evaluate(() => {
      window.__camWatch = { x: 126, y: 11.2, z: 498, yaw: Math.PI / 2, pitch: -0.12 }
      window.__gameRef.current.update()
    })
    await snap('v45_fountain')
    // шары у портала (с дороги, along 40)
    await page.evaluate(() => {
      window.__camWatch = { x: 158, y: 12.5, z: 473, yaw: -2.3, pitch: -0.1 }
      window.__gameRef.current.update()
    })
    await snap('v45_balloons')
    // плаза сверху (обзор: фонтан, клумбы, колесо на фоне)
    await page.evaluate(() => {
      window.__camWatch = { x: 140, y: 24, z: 480, yaw: Math.PI + 0.9, pitch: -0.55 }
      window.__gameRef.current.update()
    })
    await snap('v45_plaza_overview')
    // катание на колесе — общий вид со стороны (кабинка с игроком наверху)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pa = g.world.parkAnim
      // посадим райдера и поднимем наверх для витрины
      pa.wheelSpin = 0
      pa.wheel.rotation.z = -Math.PI / 2
      for (const gd of pa.gondolas) gd.rotation.z = Math.PI / 2
      pa.wheel.updateMatrixWorld(true)
      const seat = g.rides.gondolaSeat(0, g.player.pos.clone())
      g.player.pos.set(seat.x, 9.2, seat.z)
      g.player.state = 'ground'; g.player.grounded = true
      window.__camWatch = null
      g.interact()
      pa.wheel.rotation.z = Math.PI / 2
      for (const gd of pa.gondolas) gd.rotation.z = -Math.PI / 2
      g.player.yaw = Math.PI * 0.9
      g.player.pitch = -0.2
      g.player.inv.activeSlot = 3   // кулаки — без винтовки
    })
    await sleep(300)
    await snap('v45_wheel_ride_showcase')
    // снимок колеса снаружи с райдером наверху
    await page.evaluate(() => {
      const g = window.__gameRef.current
      // зафиксируем райдера наверху и отойдём камерой-ватчем нельзя
      // (райдер синхронизируется) — снимем через вторую страницу не надо:
      // выйдем из кабинки и сделаем экстерьер колеса
      window.__gameRef.current.interact() // прыжок с парашютом
    })
    for (let i = 0; i < 30; i++) {
      await sleep(250)
      const s = await page.evaluate(() => window.__gameRef.current.player.state)
      if (s === 'ground') break
    }
    await page.evaluate(() => {
      window.__camWatch = { x: 138, y: 14, z: 528, yaw: -2.1, pitch: 0.02 }
      window.__gameRef.current.update()
    })
    await snap('v45_wheel_exterior')
  }

  console.log(`\n${fail === 0 ? '✓ ALL LIVE OK' : '✗ ' + fail + ' FAIL'} (${pass} passed, ${fail} failed)`)
  if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'))
  await browser.close()
  process.exit(fail || errors.length ? 1 : 0)
}

main().catch(e => { console.error(e); process.exit(1) })
