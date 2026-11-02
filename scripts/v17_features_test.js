// ============================================================
// v17 ПРОВЕРКА НОВЫХ ФИЧ: аэродром «Берёза» (ВПП, ангары,
// вышка с лестницей, Ан-2), заглядывание Q/E, чайки, наезд
// машины на бочку. Скриншоты для визуальной проверки.
// Запуск: bun scripts/v17_features_test.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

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
  for (let i = 0; i < 60; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  // ============================================================
  // ТЕСТ 1: АЭРОДРОМ существует и корректен
  // ============================================================
  const air = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.world.towns.find(t => t.kind === 'airstrip')
    if (!t) return { found: false }
    const hangars = t.buildings.filter(b => b.type === 'warehouse').length
    const hq = t.buildings.filter(b => b.type === 'twostory').length
    // лут в квадрате аэродрома (radius 150)
    const lootN = g.world.lootSpots.filter(s => Math.hypot(s.x - t.x, s.z - t.z) < 160).length
    // бочки рядом с полосой
    const barrelsN = g.world.barrelSpots.filter(s => Math.hypot(s.x - 655, s.z + 80) < 110).length
    // рельеф на полосе — ровный (±0.3 от 12)
    const samples = []
    for (const [tx, tz] of [[655, -80], [655, -160], [655, 0], [620, -32], [585, -140]]) {
      samples.push(+g.world ? 0 : 0) // placeholder — terrainHeight не экспортирована в window
    }
    return { found: true, name: t.name, buildings: t.buildings.length, hangars, hq, lootN, barrelsN, x: t.x, z: t.z }
  })
  check('аэродром: локация создана', air.found, air.name ?? 'нет')
  check('аэродром: 2 ангара + штаб + 2 сарая', air.found && air.hangars === 2 && air.hq === 1 && air.buildings === 5,
    `зданий ${air.buildings}, ангаров ${air.hangars}, штабов ${air.hq}`)
  check('аэродром: лут заспавнен (≥ 8 точек)', air.lootN >= 8, `точек лута: ${air.lootN}`)
  check('аэродром: бочки у обломков/ангар (≥ 4)', (air.barrelsN ?? 0) >= 4, `бочек: ${air.barrelsN}`)

  // рельеф полосы — плоский (через коллайдер-сетку нет; проверим высоту ног)
  const flat = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const ys = []
    for (const [tx, tz] of [[655, -160], [655, -80], [655, 0], [640, -32], [600, -50]]) {
      pl.pos.set(tx, 12.6, tz); pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0)
      pl.keys = {}
      await new Promise(r => setTimeout(r, 350))
      ys.push(+pl.pos.y.toFixed(2))
    }
    return { ys, spread: Math.max(...ys) - Math.min(...ys) }
  })
  check('аэродром: ВПП плоская (разброс ≤ 0.5 м)', flat.spread <= 0.5, `высоты: ${flat.ys.join(', ')}`)

  // вышка: марш 1 — сэмплы высоты во время ходьбы (игрок доходит до
  // L1 и, если не свернуть, сходит с площадки — важен МАКСИМУМ)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(614.6, 12.2, -7.6)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.hp = 100
    pl.keys = {}
    pl.yaw = 0; pl.pitch = 0
    window.__ysamp = []
    window.__yiv = setInterval(() => window.__ysamp.push(+pl.pos.y.toFixed(2)), 100)
    pl.keys['KeyW'] = true
  })
  await sleep(3000)
  const l1 = await page.evaluate(() => {
    clearInterval(window.__yiv)
    const pl = window.__gameRef.current.player
    pl.keys['KeyW'] = false
    return { maxY: Math.max(...window.__ysamp), n: window.__ysamp.length }
  })
  check('вышка: марш 1 → L1 (макс. y ≥ 16.5)', l1.maxY >= 16.5, `макс. y=${l1.maxY}, сэмплов ${l1.n}`)

  // марш 2 (западная сторона, с L1) → верх: старт ПРЯМО на 1-й ступени
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(609.4, 17.6, -16.2)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0)
    pl.yaw = 0; pl.pitch = 0
    window.__ysamp = []
    window.__yiv = setInterval(() => window.__ysamp.push(+pl.pos.y.toFixed(2)), 100)
    pl.keys['KeyW'] = true
  })
  await sleep(3200)
  const tower = await page.evaluate(() => {
    clearInterval(window.__yiv)
    const pl = window.__gameRef.current.player
    pl.keys['KeyW'] = false
    return { maxY: Math.max(...window.__ysamp), n: window.__ysamp.length }
  })
  check('вышка: марш 2 → верх (макс. y ≥ 21.9)', tower.maxY >= 21.9, `макс. y=${tower.maxY}, сэмплов ${tower.n}`)
  // площадка L2 держит: телепорт в центр верхней площадки
  const hold = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(612, 22.6, -21.9)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0)
    pl.keys = {}
    await new Promise(r => setTimeout(r, 1200))
    return +pl.pos.y.toFixed(2)
  })
  check('вышка: верхняя площадка держит (y ≈ 22.5)', Math.abs(hold - 22.48) < 0.5, `y=${hold}`)

  // ============================================================
  // ТЕСТ 2: ЗАГЛЯДЫВАНИЕ Q/E
  // ============================================================
  const leanOpen = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    // центр ВПП — открытое место
    pl.pos.set(655, 12.2, -80); pl.setState('ground'); pl.grounded = true
    pl.keys = {}
    pl.keys['KeyE'] = true
    return true
  })
  await sleep(1200)
  const leanE = await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    const eye = pl.eyePos()
    return { lean: +pl.lean.toFixed(2), eyeOff: +(eye.x - pl.pos.x).toFixed(2) }
  })
  check('заглядывание: E выносит вправо', leanE.lean > 0.5 && leanE.eyeOff > 0.2, `lean=${leanE.lean}, вынос глаз ${leanE.eyeOff} м`)
  await page.evaluate(() => { const pl = window.__gameRef.current.player; pl.keys['KeyE'] = false; pl.keys['KeyQ'] = true })
  await sleep(1200)
  const leanQ = await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    const eye = pl.eyePos()
    return { lean: +pl.lean.toFixed(2), eyeOff: +(eye.x - pl.pos.x).toFixed(2) }
  })
  check('заглядывание: Q выносит влево', leanQ.lean < -0.5 && leanQ.eyeOff < -0.2, `lean=${leanQ.lean}, вынос глаз ${leanQ.eyeOff} м`)
  await page.evaluate(() => { window.__gameRef.current.player.keys['KeyQ'] = false })
  await sleep(800)
  const leanBack = await page.evaluate(() => +window.__gameRef.current.player.lean.toFixed(2))
  check('заглядывание: отпускание возвращает (|lean| < 0.1)', Math.abs(leanBack) < 0.1, `lean=${leanBack}`)

  // у стены вынос ограничен: телепорт вплотную к стене ангара (западная стена x=585-8=577)
  const leanWall = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    // стоим у восточной стены ангара 1 (585+8=593), лицом на восток — стена СЗАДИ
    pl.pos.set(591.2, 12.2, -140); pl.setState('ground'); pl.grounded = true
    pl.keys = {}
    pl.yaw = -Math.PI / 2 // смотрим на восток (+X): yaw -PI/2 → forward = (cos? ...) проверим фактом
    pl.keys['KeyQ'] = true // влево от взгляда на восток = на север — открыто
    return true
  })
  await sleep(1000)
  const leanWallRes = await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    return { lean: +pl.lean.toFixed(2) }
  })
  // Q при взгляде на восток — вынос на юг? право от востока = юг... право=(cos yaw,0,-sin yaw), yaw=-PI/2: право=(0,0,1)=юг(+Z). Q=влево=север(−Z). Открыто.
  check('заглядывание: у стены работает (открытая сторона)', Math.abs(leanWallRes.lean) > 0.4, `lean=${leanWallRes.lean}`)

  // ============================================================
  // ТЕСТ 3: ЧАЙКИ
  // ============================================================
  const birds = await page.evaluate(() => {
    const g = window.__gameRef.current
    const r0 = g.world.birds.map(b => b.rotation.y)
    return { n: g.world.birds.length, r0 }
  })
  await sleep(1500)
  const birds2 = await page.evaluate(() => window.__gameRef.current.world.birds.map(b => +b.rotation.y.toFixed(3)))
  const rotating = birds.r0.some((r, i) => Math.abs(((birds2[i] - r) % (Math.PI * 2))) > 0.001)
  check('чайки: 3 стаи кружат', birds.n === 3 && rotating, `стай: ${birds.n}, вращаются: ${rotating}`)

  // ============================================================
  // ТЕСТ 4: НАЕЗД НА БОЧКУ → ВЗРЫВ
  // ============================================================
  const ram = await page.evaluate(() => {
    const g = window.__gameRef.current
    // ищем джип и бочку на открытом месте: телепорт бочки перед джипом
    const v = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed)
    if (!v) return { ok: false, why: 'нет джипа' }
    const b = g.barrels.barrels.find(b => !b.destroyed)
    if (!b) return { ok: false, why: 'нет бочки' }
    // ставим бочку прямо по курсу (нос джипа), ВЫРОВНЯВ высоту
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw)
    b.x = v.pos.x + fx * 5; b.z = v.pos.z + fz * 5; b.y = v.pos.y
    b.mesh.position.set(b.x, v.pos.y, b.z)
    b.collider.cx = b.x; b.collider.cz = b.z
    const pl = g.player
    pl.pos.set(v.pos.x - fx * 2, v.pos.y + 1, v.pos.z - fz * 2)
    pl.setState('ground'); pl.grounded = true
    g.vehicles.enter(v, pl)
    v.speed = 12
    return { ok: true, bX: b.x, bZ: b.z }
  })
  if (ram.ok) {
    await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = true })
    await sleep(1500)
    const ramAfter = await page.evaluate(() => {
      const g = window.__gameRef.current
      const v = g.vehicles.current()
      g.player.keys = {}
      // бочка, что стояла на пути
      const b = g.barrels.barrels.find(b => Math.hypot(b.x - (v ? v.pos.x : 0), b.z - (v ? v.pos.z : 0)) < 30)
      return { destroyedCount: g.barrels.barrels.filter(x => x.destroyed).length }
    })
    check('наезд: бочка детонирует под колёсами', ramAfter.destroyedCount >= 1, `уничтожено бочек: ${ramAfter.destroyedCount}`)
  } else {
    check('наезд: подготовка', false, ram.why)
  }

  // ============================================================
  // ТЕСТ 5: СКРИНШОТЫ (рендер накоротке)
  // ============================================================
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    // выходим из машины если внутри
    const v = g.vehicles.current()
    if (v) g.vehicles.exitPlayer(v, pl)
    // панорама аэродрома: стоим на рулёжке, смотрим на юг вдоль ВПП
    pl.pos.set(612, 12.3, -20); pl.setState('ground'); pl.grounded = true
    pl.keys = {}
    pl.yaw = 0; pl.pitch = -0.05
    g.debugSkipRender = false
  })
  await sleep(900)
  await page.screenshot({ path: 'download/v17_airstrip.jpg' })
  // вид на вышку
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(600, 12.3, 8)
    pl.yaw = Math.atan2(-(612 - 600), -(-14 - 8)); // смотрим на вышку (612,-14)
    pl.pitch = 0.12
  })
  await sleep(700)
  await page.screenshot({ path: 'download/v17_tower.jpg' })
  // вид на Ан-2 с юга
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(653, 12.3, -5)
    pl.yaw = Math.atan2(-(653 - 653), -(-22 - -5)) // на юг к обломкам
    pl.pitch = -0.02
  })
  await sleep(700)
  await page.screenshot({ path: 'download/v17_an2.jpg' })
  // заглядывание с креном (виден наклон горизонта)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(655, 12.3, -60)
    pl.yaw = 0.3; pl.pitch = 0
    pl.keys['KeyE'] = true
  })
  await sleep(1300)
  await page.screenshot({ path: 'download/v17_lean.jpg' })
  await page.evaluate(() => {
    window.__gameRef.current.player.keys['KeyE'] = false
    window.__gameRef.current.debugSkipRender = true
  })

  // карта (M) с ВПП
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
  await page.keyboard.press('KeyM')
  await sleep(900)
  await page.screenshot({ path: 'download/v17_map.jpg' })
  await page.keyboard.press('KeyM')

  check('ошибок страницы нет', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | ') || 'чисто')

  await browser.close()
  const fails = results.filter(r => !r.ok)
  console.log(`\n=== ИТОГ: ${results.length - fails.length}/${results.length} пройдено ===`)
  if (fails.length) for (const f of fails) console.log('  ✗ ' + f.name)
  process.exit(fails.length ? 1 : 0)
}
main().catch(e => { console.error('FATAL', e); process.exit(2) })
