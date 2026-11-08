// ============================================================
// v49_live.js — ЖИВЫЕ проверки v49 «ВЕЕР» (dev на :3000):
//  1. МЕТЕОСТАНЦИЯ: приборы построены и ЖИВЫЕ — анемометр крутится
//     (в дождь втрое быстрее), флюгер следует за «ветром»
//  2. НАВИГАТОР называет станцию по имени; лут = 3 гарантированные
//     точки; коллайдеры станции на месте
//  3. ГАБАРИТЫ ГРУЗОВИКА: коллайдер не схлопывается (y1 2.75)
//  4. ДИЧЬ: хоткей Т лечит (предмет больше не «мёртвый»)
//  5. СТАТЫ ДРОБОВИКА: одно нажатие = одно попадание (не 500%)
//  6. ГРАНАТА у стены: спавн клампится лучом (не «за стеной»)
//  7. СТАДА ПОД ВЫШКАМИ: снимок охотничьего театра
//  8. 0 ошибок страницы
// Запуск: node scripts/v49_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
function httpGet(url) {
  return new Promise(resolve => {
    const req = require('http').get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
const DIR = '/home/z/my-project/download/v49'
fs.mkdirSync(DIR, { recursive: true })

async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev не отвечает')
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
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  check('матч поднят, десант', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')
  await page.evaluate(() => {
    const g = window.__gameRef.current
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

  // ============================================================
  // 1. ПРИБОРЫ МЕТЕОСТАНЦИИ ЖИВЫЕ
  // ============================================================
  const refs = await page.evaluate(() => {
    const g = window.__gameRef.current
    const ma = g.world.meteoAnim
    return {
      hasAnemo: !!ma.anemometer && ma.anemometer.children.length >= 4,
      hasVane: !!ma.vane && ma.vane.children.length >= 3,
      anemoY: ma.anemometer.position.y,
      vaneY: ma.vane.position.y,
    }
  })
  check('метео: анемометр построен (ось + 3 чашки)', refs.hasAnemo, `y=${refs.anemoY.toFixed(1)} (верх мачты ${38.5})`)
  check('метео: флюгер построен (втулка + нос + плавники)', refs.hasVane, `y=${refs.vaneY.toFixed(1)}`)
  check('метео: анемометр НАД мачтой (y ≈ 39.1)', Math.abs(refs.anemoY - 39.1) < 0.3, refs.anemoY.toFixed(2))
  // вращение: ясно
  const spinClear = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const a0 = g.world.meteoAnim.anemometer.rotation.y
    await new Promise(r => setTimeout(r, 2200))
    return g.world.meteoAnim.anemometer.rotation.y - a0
  })
  check('метео: ясно — анемометр крутится (≥0.5 рад за 2.2 с, headless-троттлинг)', spinClear > 0.5, `${spinClear.toFixed(2)} рад`)
  // дождь — втрое быстрее
  const spinRain = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.weather.active = true
    const a0 = g.world.meteoAnim.anemometer.rotation.y
    await new Promise(r => setTimeout(r, 2200))
    const d = g.world.meteoAnim.anemometer.rotation.y - a0
    g.weather.active = false
    return d
  })
  check('метео: дождь — крутится ≥×2 быстрее', spinRain > spinClear * 2, `${spinRain.toFixed(2)} против ${spinClear.toFixed(2)}`)
  // флюгер следует за ветром (сравнение по модулю 2π — поворот может
  // пройти «коротким путём» через обход полного круга)
  const vaneTurn = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.meteoWindDir = 2.5
    const v0 = g.world.meteoAnim.vane.rotation.y
    await new Promise(r => setTimeout(r, 1600))
    return { d: g.world.meteoAnim.vane.rotation.y - v0, now: g.world.meteoAnim.vane.rotation.y }
  })
  {
    const wrapped = ((vaneTurn.now - 2.5) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI
    check('метео: флюгер ПОВОРАЧИВАЕТСЯ за ветром (к 2.5 по модулю 2π)', Math.abs(vaneTurn.d) > 0.8 && Math.abs(wrapped) < 0.8, `Δ=${vaneTurn.d.toFixed(2)}, теперь ${vaneTurn.now.toFixed(2)} (Δ к 2.5 по кругу ${wrapped.toFixed(2)})`)
  }

  // ============================================================
  // 2. НАВИГАТОР + ЛУТ + КОЛЛАЙДЕРЫ СТАНЦИИ
  // ============================================================
  const place = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-265, 26.5, -296); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true; pl.driving = false; pl.riding = false
    g.update()
    return g.hudState().place
  })
  check('навигатор: на плато — «МЕТЕОСТАНЦИЯ «ВЕЕР»»', place === 'МЕТЕОСТАНЦИЯ «ВЕЕР»', `получили «${place}»`)
  const stationData = await page.evaluate(() => {
    const g = window.__gameRef.current
    const near = (x, z, r) => Math.hypot(x + 265, z + 296) < r
    return {
      lootSpots: g.world.lootSpots.filter(s => near(s.x, s.z, 22)).length,
      lootSpawned: g.loot.entities.filter(e => e.alive && near(e.pos.x, e.pos.z, 22)).length,
      lootList: g.loot.entities.filter(e => e.alive && near(e.pos.x, e.pos.z, 22))
        .map(e => `${e.item.kind}:${e.item.id || ''}`).slice(0, 5),
    }
  })
  // v52 «СТРЕЛА»: +1 лут на палубе смотровой башни (награда за
  // винт-лестницу) — итого 4 точки в радиусе станции
  check('станция: 3 гарантированных лут-точки в world.lootSpots (+1 башня v52)', stationData.lootSpots === 4, `${stationData.lootSpots}`)
  check('станция: лут ЗАСПАВНЕН (гарантированные без 22%-пропуска, v52: 3-4)', stationData.lootSpawned >= 3, `${stationData.lootSpawned} [${stationData.lootList.join(', ')}]`)
  // коллайдеры станции — ФУНКЦИОНАЛЬНО (world.colliders пуст в live —
  // сетка физики потребляет массив, урок v44): телепорт ВНУТРЬ
  // цилиндра мачты (0.2 м от оси — в самом центре нормаль
  // вырождается) → резолвер обязан вытолкнуть игрока из ствола
  const mastPush = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-264.8, 26.5, -296); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    g.update()
    return Math.hypot(pl.pos.x + 265, pl.pos.z + 296)
  })
  check('станция: мачта материальна — игрок вытолкнут из ствола (≥ 0.6 м)', mastPush >= 0.6, `вытолкнут на ${mastPush.toFixed(2)} м (r 0.3 + игрок 0.4)`)

  // ============================================================
  // 3. ГАБАРИТЫ ГРУЗОВИКА (коллайдер не схлопывается)
  // ============================================================
  const truckInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const tr = g.vehicles.vehicles.filter(v => v.kind === 'truck' && !v.destroyed)
    if (!tr.length) return null
    const v = tr[0]
    return { y1: v.collider.y1 - v.pos.y, hxz: Math.max(v.collider.hx, v.collider.hz) }
  })
  check('грузовик: коллайдер ВЫСОКИЙ 2.75 (не джиповые 1.9)', truckInfo !== null && Math.abs(truckInfo.y1 - 2.75) < 0.06, truckInfo ? `y1=${truckInfo.y1.toFixed(2)}` : 'нет грузовика в матче')

  // ============================================================
  // 4. ДИЧЬ: хоткей Т (v49: предмет был «мёртвым»)
  // ============================================================
  const meatTest = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-265, 26.5, -290); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true
    p.hp = 50
    p.inv.heals.meat = 1
    // слушатель вешается на DOCUMENT (GameShell) — диспетчим туда
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT', bubbles: true }))
    await new Promise(r => setTimeout(r, 250))
    const binded = p.healTimer > 0
    // ускоряем завершение (5 с трапезы не ждём)
    p.healTimer = 0.01
    g.update()
    return { binded, hp: p.hp, meatLeft: p.inv.heals.meat }
  })
  check('дичь: клавиша Т запускает применение (биндинг жив)', meatTest.binded, `healTimer запущен`)
  check('дичь: съедена — +55 HP (50→100) и запас пуст', meatTest.hp >= 100 && meatTest.meatLeft === 0, `hp=${meatTest.hp}, осталось ${meatTest.meatLeft}`)

  // ============================================================
  // 5. СТАТЫ ДРОБОВИКА: одно нажатие = одно попадание
  // ============================================================
  const sgStats = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    // живой бот — переносим ПАРУ на открытое плато станции и
    // переводим в наземное состояние (в начале матча часть ботов
    // ещё «inplane» — fireHitscan их пропускает)
    const bot = g.bots.bots.find(b => b.alive && b.state !== 'inplane' && b.state !== 'freefall' && b.state !== 'parachute')
      ?? g.bots.bots.find(b => b.alive)
    if (!bot) return null
    bot.pos.set(-255, 26.5, -280)
    if (bot.state === 'inplane') { bot.state = 'loot'; bot.stateTimer = 30 }
    p.pos.set(-257.2, 26.5, -280); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true
    // смотрим в грудь бота (глаз 1.6, грудь ~1.1), 2.2 м на восток
    p.yaw = -Math.PI / 2
    p.pitch = Math.atan2(1.1 - 1.6, 2.2)
    p.inv.slots[0] = { weaponId: 's686', mag: 9, att: [] }
    p.inv.activeSlot = 0
    p.reloadTimer = 0; p.switchTimer = 0; p.healTimer = 0
    ;(p).fireCooldown = 0
    const f0 = p.stats.shotsFired, h0 = p.stats.shotsHit, hd0 = p.stats.headshots
    p.tryFire()
    return { fired: p.stats.shotsFired - f0, hit: p.stats.shotsHit - h0, head: p.stats.headshots - hd0 }
  })
  check('статы: дробовик в упор — ONE выстрел засчитан', sgStats !== null && sgStats.fired === 1, JSON.stringify(sgStats))
  check('статы: попадание РОВНО 1 за нажатие (было до 9 — «точность 500%»)', sgStats !== null && sgStats.hit === 1, `hit=${sgStats ? sgStats.hit : '?'}`)
  check('статы: хедшоты ≤ 1 за нажатие', sgStats !== null && sgStats.head <= 1, `head=${sgStats ? sgStats.head : '?'}`)

  // ============================================================
  // 6. ГРАНАТА у стены: спавн клампится лучом от глаза
  // ============================================================
  const grenadeTest = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    // домик наблюдателя: центр (-258.5,-292), восточная стена
    // (толщина 0.15, внутренняя грань x = -256.475)
    p.pos.set(-257.0, 26.5, -292); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true
    p.yaw = -Math.PI / 2      // лицом на восток (к стене)
    p.pitch = 0
    p.inv.grenades = 1
    const n0 = g.grenades.length
    g.throwGrenade()
    if (g.grenades.length === n0) return { thrown: false }
    const gr = g.grenades[g.grenades.length - 1]
    const eye = p.eyePos()
    const dist = gr.mesh.position.distanceTo(eye)
    // мгновенно замираем гранату, чтобы физика не унесла
    gr.vel.set(0, 0, 0)
    return { thrown: true, dist, x: gr.mesh.position.x }
  })
  check('граната: у стены — брошена', grenadeTest.thrown)
  if (grenadeTest.thrown) {
    check('граната: дистанция спавна КЛАМПИТСЯ (< 0.5, было всегда 0.6)', grenadeTest.dist < 0.5, `${grenadeTest.dist.toFixed(2)} м`)
    check('граната: осталась В КОМНАТЕ (x < −256.45, было сквозь стену)', grenadeTest.x < -256.45, `x=${grenadeTest.x.toFixed(2)} (грань −256.475)`)
  }

  // ============================================================
  // 7. СНИМКИ: станция + охотничий театр + карта
  // ============================================================
  // широкий план с юго-восточного склона (мачта + домик + будка)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-232, 22.5, -322); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    pl.yaw = Math.atan2(33, -26); pl.pitch = 0.10
    g.update()
  })
  await sleep(800)
  await page.screenshot({ path: `${DIR}/v49_station_wide.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v49_station_wide.jpg')
  // мачта крупно (анемометр + флюгер)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-265, 26.5, -285.5); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    pl.yaw = 0; pl.pitch = 0.62
    g.update()
  })
  await sleep(800)
  await page.screenshot({ path: `${DIR}/v49_mast_top.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v49_mast_top.jpg')
  // табличка у южного края
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-263.5, 26.5, -278.4); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    pl.yaw = 0; pl.pitch = 0.22
    g.update()
  })
  await sleep(700)
  await page.screenshot({ path: `${DIR}/v49_sign.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v49_sign.jpg')
  // охотничий театр: стадо с вышки 1
  const herdInfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    let n = 0, minD = Infinity
    for (const a of g.fauna.animals) {
      if (!a.alive || a.kind !== 'deer') continue
      const d = Math.hypot(a.pos.x + 150, a.pos.z + 325)
      if (d < 160) { n++; minD = Math.min(minD, d) }
    }
    return { n, minD }
  })
  check('фауна: у вышки 1 олени в кадре (< 160 м)', herdInfo.n >= 1, `${herdInfo.n} оленей, ближайший ${herdInfo.minD.toFixed(0)} м`)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-150, 28.6, -325); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    pl.yaw = Math.atan2(-60, -25); pl.pitch = -0.34
    g.update()
  })
  await sleep(800)
  await page.screenshot({ path: `${DIR}/v49_herd_from_stand.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v49_herd_from_stand.jpg')
  // большая карта: подпись ВЕЕР
  await page.keyboard.press('m'); await sleep(900)
  await page.screenshot({ path: `${DIR}/v49_map.jpg`, type: 'jpeg', quality: 85 })
  console.log('снимок: v49_map.jpg')
  await page.keyboard.press('m'); await sleep(300)

  // ============================================================
  check('0 ошибок страницы', errs.length === 0, errs.slice(0, 3).join(' | '))
  await browser.close()
  const okN = results.filter(r => r.ok).length
  console.log('')
  console.log(okN === results.length ? `ИТОГ: ${okN}/${results.length}` : `ЕСТЬ ПРОВАЛЫ: ${okN}/${results.length}`)
  process.exit(okN === results.length ? 0 : 1)
}

main().catch(e => { console.error('FATAL', e); process.exit(2) })
