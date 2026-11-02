// ============================================================
// v14 «ГРОЗА»: живые проверки багфиксов в браузере (Playwright).
// rAF → no-op, кадры крутим вручную через g.update().
// Запуск: bun scripts/live_check_v14.js
// ============================================================

const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const URL = 'http://localhost:3000'

const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const pageErrors = []
  page.on('pageerror', e => pageErrors.push(String(e)))

  await page.addInitScript(() => { window.requestAnimationFrame = () => 0 })

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(3000)

  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()

  let game = null
  for (let i = 0; i < 120; i++) {
    game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) break
    await page.waitForTimeout(500)
  }
  if (!game) { console.log('FAIL: игра не создалась'); await browser.close(); process.exit(1) }
  console.log('игра создана, фаза:', game.phase)

  const setup = () => page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.clock.getDelta = () => 1 / 60
    g.phase = 'playing'
    g.player.setState('ground')
    g.player.hp = 100
    g.player.inv.grenades = 0
    g.player.inv.molotovs = 0
    g.player.inv.smokes = 0
    g.player.inv.flashes = 0
    g.zone.radius = 5000
    g.zone.state = 'waiting'
    g.zone.timer = 999
    return true
  })
  const frames = n => page.evaluate(n => { const g = window.__gameRef.current; for (let i = 0; i < n; i++) g.update() }, n)

  await setup()
  let r

  // ---------- 1. ДЖИП НА МОСТУ ЕДЕТ (критический фикс v14) ----------
  // Середина Каменского моста: (-315, 290.8), палуба 6.46 (из юнит-теста)
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v2 => v2.kind === 'jeep' && !v2.destroyed)
    if (!v) return { ok: false, why: 'нет джипа' }
    v.pos.set(-315, 50, 290.8)
    v.yaw = 2.316 // вдоль оси моста
    v.speed = 0
    v.occupied = false
    // падаем на палубу
    for (let i = 0; i < 200; i++) g.update()
    return { ok: true, y: v.pos.y }
  })
  check('джип УПАЛ на палубу моста (y≈6.5, не в воду)', r.ok && r.y > 3 && r.y < 10, `y=${r.y && r.y.toFixed(2)}`)

  // едем вперёд по палубе 3 секунды
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v2 => v2.kind === 'jeep' && !v2.destroyed && Math.abs(v2.pos.x + 315) < 30)
    v.occupied = true
    g.player.driving = true
    g.player.keys['KeyW'] = true
    window.__jeepId = v.id
    window.__jeepStart = { x: v.pos.x, z: v.pos.z }
  })
  await frames(180)
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v2 => v2.id === window.__jeepId)
    g.player.keys['KeyW'] = false
    return { x: v.pos.x, z: v.pos.z, y: v.pos.y, speed: v.speed }
  })
  const moved = Math.hypot(r.x + 315, r.z - 290.8)
  check('джип на палубе ЕДЕТ (не замерзает)', moved > 15 && r.speed > 4,
    `проехал ${moved.toFixed(0)} м, скорость ${r.speed.toFixed(1)} м/с, y=${r.y.toFixed(1)}`)

  // высаживаем игрока (на палубе!)
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v2 => v2.id === window.__jeepId)
    if (v && v.occupied) g.vehicles.exitPlayer(v, g.player)
    return { py: g.player.pos.y, drv: g.player.driving }
  })
  check('выход из машины на мосту: игрок НА палубе', r.py > 3 && !r.drv, `y игрока=${r.py.toFixed(1)}`)

  // ---------- 2. КИЛЛ-ФИД: ОДНА запись, оружие убийцы ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    window.__feedSpy = []
    g.callbacks.onKillFeed = e => { window.__feedSpy.push(e) }
    const bot = g.bots.bots.find(b => b.alive)
    g.bots.damageBot(bot, 500, false, 'ВЫ', 'АК-М')
    return { count: window.__feedSpy.length, entry: window.__feedSpy[0] }
  })
  check('килл-фид: ОДНА запись на килл игрока (было 2)', r.count === 1, `записей: ${r.count}`)
  check('в фиде — оружие убийцы «АК-М» (не жертвы)', r.entry && r.entry.weapon === 'АК-М',
    r.entry ? `weapon=${r.entry.weapon}` : 'нет записи')

  // ---------- 3. ВЗРЫВ ЗА СТЕНОЙ ОСЛАБЛЕН (LOS-фильтр) ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const towns = g.world.towns
    const town = towns.find(t => t.name === 'ЦЕНТРАЛЬНЫЙ')
    // здание с капитальной стеной: точка у левой четверти стены
    // (дверной проём — в центре, четверть — глухой сегмент)
    const b = town.buildings.find(bb => bb.w > 7 && bb.d > 6 && bb.type !== 'ruin' && bb.type !== 'shed')
    const x = b.cx - b.w / 4
    // базовая высота: зонд СНАРУЖИ здания (открытая земля) — иначе
    // игрок падает на КРЫШУ (floorHeight считает и её)
    g.player.pos.set(x, 40, b.cz + b.d / 2 + 4)
    g.player.grounded = false
    g.player.vel.y = 0
    for (let i = 0; i < 300; i++) {
      g.player.update(1 / 60, true)
      if (g.player.grounded) break
    }
    const baseY = g.player.pos.y
    // игрок ВНУТРИ у южной стены (на полу 1 этажа)
    g.player.pos.set(x, baseY + 0.02, b.cz + b.d / 2 - 1)
    g.player.grounded = true
    g.player.hp = 100
    const THREE = g.player.pos.constructor
    // взрыв СНАРУЖИ за южной стеной (та же X — глухой сегмент)
    g.explosion(new THREE(x, baseY + 1, b.cz + b.d / 2 + 1.2), 9, 105, false, 'ГРАНАТА', 'ТЕСТ')
    const behindWall = 100 - g.player.hp
    // контроль: взрыв вплотную БЕЗ стены — ПЕРЕД игроком, внутри помещения
    g.player.hp = 100
    g.explosion(new THREE(x, baseY + 1, b.cz + b.d / 2 - 2.5), 9, 105, false, 'ГРАНАТА', 'ТЕСТ')
    const open = 100 - g.player.hp
    return { behindWall, open, type: b.type, baseY }
  })
  check('взрыв за глухой стеной бьёт сильно слабее (×0.25)', r.behindWall < r.open * 0.45,
    `за стеной ${r.behindWall.toFixed(0)}, вплотную ${r.open.toFixed(0)} (${r.type}, пол ${r.baseY.toFixed(1)})`)

  // ---------- 4. СМЕРТЬ ОТ ЗОНЫ — В КИЛЛ-ФИДЕ ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    window.__feedSpy = []
    g.callbacks.onKillFeed = e => { window.__feedSpy.push(e) }
    // воскрешаем игрока и убиваем зоной через ИГРОВОЙ цикл
    g.player.setState('ground')
    g.player.hp = 0.5
    g.player.pos.set(300, 22.02, 300)
    g.player.grounded = true
    g.zone.radius = 10 // игрок явно снаружи
    g.zone.state = 'waiting'
    g.zone.timer = 999
    // 3 сек игровых апдейтов — зона добьёт (dps ≥ 1/с) и запишет в фид
    for (let i = 0; i < 180; i++) {
      g.update()
      if (g.player.hp <= 0) break
    }
    g.zone.radius = 5000
    return { dead: g.player.hp <= 0, count: window.__feedSpy.length, first: window.__feedSpy[0] }
  })
  check('смерть от зоны: игрок умер', r.dead)
  check('смерть от зоны попадает в килл-фид', r.count >= 1 && r.first && /ЗОНА/.test(r.first.killer),
    r.first ? `killer=${r.first.killer}` : 'нет записи')

  // ---------- 5. «ЗАРЕЙ» НЕ СБРАСЫВАЕТ ОСЛЕПЛЕНИЕ ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    // воскресим игрока для теста
    g.player.hp = 100
    g.player.setState('ground')
    g.playerFlashT = 3.5
    g.playerFlashPower = 0.95
    const THREE = g.player.pos.constructor
    const pos = g.player.pos.clone().add(new THREE(30, 0, 0))
    g.detonateFlash(pos)
    return { t: g.playerFlashT }
  })
  check('вторая (слабая) «ЗАРЕЯ» не сократила ослепление', r.t >= 3.5, `flashT=${r.t.toFixed(2)}`)

  // ---------- 6. ДЫМ ВЗРЫВА НЕ ГИГАНТСКИЙ (линейный рост) ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const THREE = g.player.pos.constructor
    const pos = g.player.pos.clone().add(new THREE(15, 0, 15))
    g.effects.explosion(pos, 9)
    // сэмпл через 1 с: клубы живы; линейный рост ≈ 3.2+2.4 ≈ 5.6,
    // старый экспоненциальный давал ~35 (e^2.4)
    for (let i = 0; i < 60; i++) g.effects.update(1 / 60)
    let maxScale = 0
    let alive = 0
    for (const s of g.effects.smokes) { maxScale = Math.max(maxScale, s.sprite.scale.x); alive++ }
    return { maxScale, alive }
  })
  check('клубы взрыва растут линейно (≤10 м через 1 с, было ~35)', r.alive > 0 && r.maxScale <= 10,
    `макс размер ${r.maxScale.toFixed(1)}, живых клубов ${r.alive}`)

  // ---------- 7. ДЕКАЛИ: FIFO (следы не пропадают) ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const THREE = g.player.pos.constructor
    for (let i = 0; i < 70; i++) {
      g.effects.impact(new THREE(i * 0.5, 30, 100), new THREE(0, 1, 0), 'wall')
    }
    return { after: g.effects.decals.length }
  })
  check('70 попаданий: декали вытесняются по FIFO, новые остаются', r.after <= 56 && r.after >= 50,
    `декалей: ${r.after}`)

  // ---------- 8. ПОСАДКА В КАТЕР: высота учитывается ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const boat = g.vehicles.vehicles.find(v2 => v2.kind === 'boat' && !v2.destroyed)
    if (!boat) return { hasBoat: false }
    // игрок В ВОДЕ рядом с катером → выбирается катер
    g.player.pos.set(boat.pos.x + 2, 0.2, boat.pos.z)
    const inWater = g.vehicles.nearest(g.player.pos, 3.4)
    // «игрок на палубе» высоко над катером → катер НЕ выбирается
    g.player.pos.set(boat.pos.x + 2, boat.pos.y + 12, boat.pos.z)
    const high = g.vehicles.nearest(g.player.pos, 3.4)
    return { hasBoat: true, inWater: inWater ? inWater.kind : null, high: high ? high.kind : null }
  })
  if (r.hasBoat) {
    check('пловец рядом с катером садится в него', r.inWater === 'boat')
    check('«игрок» на 12 м выше катера не садится в него', r.high !== 'boat', `выбрано: ${r.high}`)
  } else {
    check('катера есть в матче', false, 'нет катеров')
  }

  // ---------- 9. АИРДРОП: сел по floorHeight, приманка для ботов ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    // форсируем аирдроп
    g.zone.phaseIndex = 2
    g.airdropDone = false
    if (g.airdrop) { g.airdrop.dispose(g.scene); g.airdrop = null }
    g.update()
    if (!g.airdrop) return { ok: false, why: 'аирдроп не создался' }
    // падает ~35 с (300 м / 8.5 м/с) — крутим 2400 кадров
    for (let i = 0; i < 2400; i++) {
      g.update()
      if (g.airdrop && g.airdrop.landed) break
    }
    if (!g.airdrop || !g.airdrop.landed) return { ok: false, why: 'не приземлился' }
    // телепорт игрока над ящиком: он должен встать на ту же поверхность
    const THREE = g.player.pos.constructor
    g.player.pos.set(g.airdrop.pos.x, g.airdrop.pos.y + 20, g.airdrop.pos.z)
    g.player.grounded = false
    g.player.vel.y = 0
    for (let i = 0; i < 300; i++) {
      g.player.update(1 / 60, true)
      if (g.player.grounded) break
    }
    const diff = Math.abs(g.airdrop.pos.y - 0.65 - g.player.pos.y)
    return { ok: true, diff, crateY: g.airdrop.pos.y, playerY: g.player.pos.y }
  })
  check('аирдроп лежит на поверхности, где стоит игрок (floorHeight)',
    r.ok && r.diff !== undefined && r.diff < 0.6,
    r.ok ? `разница ${r.diff.toFixed(2)} м (ящик ${r.crateY.toFixed(1)}, игрок ${r.playerY.toFixed(1)})` : r.why)

  // боты идут к аирдропу (приманка)
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    if (!g.airdrop) return { ok: false }
    // боты в 200 м от ящика должны получить waypoint к нему
    const b = g.bots.bots.find(bb => bb.alive && bb.state !== 'combat')
    if (!b) return { ok: false }
    b.pos.set(g.airdrop.pos.x + 200, b.pos.y, g.airdrop.pos.z)
    b.state = 'camp'
    b.waypoint = null
    g.bots.alertAirdrop(g.airdrop.pos, 380)
    return { ok: b.waypoint !== null && b.state === 'roam' }
  })
  check('боты получают «приманку» аирдропа', r.ok)

  // ---------- 10. БОТЫ НА ЛЕСТНИЦЕ 2 ЭТАЖА (floorHeight) ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    // находим двухэтажку в ЦЕНТРАЛЬНОМ
    const town = g.world.towns.find(t => t.name === 'ЦЕНТРАЛЬНЫЙ')
    const b = town.buildings.find(bb => bb.type === 'twostory')
    if (!b) return { ok: false, why: 'нет двухэтажки' }
    const baseY = 22
    const bot = g.bots.bots.find(bb => bb.alive)
    // ставим бота у подножия лестницы (западная стена, юг)
    bot.pos.set(b.cx - b.w / 2 + 0.7, baseY, b.cz + b.d / 2 - 0.6)
    bot.state = 'roam'
    bot.target = null
    bot.waypoint = new (bot.pos.constructor)(b.cx - b.w / 2 + 0.7, baseY, b.cz - b.d / 2)
    bot.stateTimer = 30
    const startY = bot.pos.y
    // 12 сек идти на север
    for (let i = 0; i < 720; i++) {
      g.bots.update(1 / 60, g.player.pos, g.player.state !== 'dead', () => { })
      if (bot.pos.y > baseY + 2.5) break
    }
    return { ok: true, startY, endY: bot.pos.y }
  })
  check('бот поднялся по лестнице на 2 этаж (floorHeight)', r.ok && r.endY > r.startY + 2.5,
    r.ok ? `y: ${r.startY.toFixed(1)} → ${r.endY.toFixed(1)}` : r.why)

  // ---------- 11. МОЛНИЯ-БОЛТ ВИДЕН (v14 «ГРОЗА») ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    if (!g.weather.active) return { active: false }
    // форсируем удар: boltT почти 0 → update(0.05) спавнит болт
    // (большой dt убивал болт в том же кадре — ttl 0.26 с)
    const w = g.weather
    w.boltT = 0.01
    w.update(0.05, g.camera.position)
    return { active: true, boltTTL: w.boltTTL }
  })
  if (r.active) {
    check('болт молнии заспавнился (boltTTL > 0)', r.boltTTL > 0, `ttl=${r.boltTTL.toFixed(2)}`)
  } else {
    console.log('~ молния: матч без дождя (35% матчей) — пропускаю')
  }

  // ---------- 12. ГРОМ: задержка = dist/343 ----------
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    // проверяем формулу через подмену audio.thunder
    const calls = []
    const orig = g.weather.onThunder
    // формула в game.ts: setTimeout(..., dist/343*1000) — проверим код:
    const src = String(g.weather.onThunder)
    return { hasFormula: src.includes('343'), src: src.slice(0, 120) }
  })
  check('гром: формула задержки dist/343 в колбэке', r.hasFormula, r.src.slice(0, 80))

  // ---------- ошибки страницы ----------
  check('нет JS-ошибок на странице', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '))

  await browser.close()
  const fails = results.filter(x => !x.ok).length
  console.log('')
  console.log(fails > 0 ? `ПРОВАЛЕНО: ${fails}` : 'ВСЕ ЖИВЫЕ ПРОВЕРКИ v14 ПРОШЛИ ✓')
  process.exit(fails > 0 ? 1 : 0)
}

main().catch(e => { console.error(e); process.exit(1) })
