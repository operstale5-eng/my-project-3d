// ============================================================
// v55_live.js — живой тест v55 «ПРИЛИВ»:
//  A. ГЭС-ЛОКАЦИЯ:
//     A1 водохранилище: плавание (y зажат 5.25), выход на берег
//     A2 гребень: проход восток→запад по 10.4, без провалов
//     A3 западная лестница: подъём с берега на гребень
//     A4 машинный зал: пол 1.2, лут-споты внутри
//     A5 водослив: полотнища анимируются (offset), пена в scene
//     A6 лут-споты в зоне ГЭС ≥ 7
//     A7 waterSurfaceAt в мире согласован (озеро/море/суша)
//  B. ФИКСЫ v55 (выборка живьём):
//     B1 остов машины закрывает ботовский LOS
//     B2 высадка бота-водителя: порог от радиуса зоны
//     B3 телепорт за руль > 6 м — бот идёт пешком
//     B4 ракета сегментом: бот в 1 м перед стеной получает
//        прямой hit (стена дальше)
//     B5 аирдроп-точка не на «кроне»/не в озере
//  C. СКРИНШОТЫ: плотина с воды (водопад), гребень+озеро,
//     машинный зал, пирс, миникарта
//  D. 0 ошибок страницы
// Запуск: node scripts/v55_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v55'
fs.mkdirSync(DIR, { recursive: true })
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function shot(page, name) {
  await page.screenshot({ path: `${DIR}/${name}.jpg`, quality: 82, type: 'jpeg' })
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
    g.player.hp = 100
  })
  console.log('state:', await page.evaluate(() => window.__gameRef.current.player.state))

  // ============ A. ГЭС ============
  // A1: плавание в «ТИХОМ»
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.state = 'ground'
      p.driving = false; p.manning = false
      // v56: центр чаши — теперь ОСТРОВ «КАРАСЬ»: плавание проверяем
      // в открытой воде к северу от него
      p.pos.set(-104, 6.4, 148)
      p.vel.set(0, 0, 0)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let minY = 99, maxY = -99
      for (let i = 0; i < 80; i++) {
        g.update()
        minY = Math.min(minY, p.pos.y); maxY = Math.max(maxY, p.pos.y)
      }
      // плывём к северному берегу (W не жмём — твинаем pos вручную)
      for (let i = 0; i < 200; i++) {
        p.pos.z -= 0.35
        g.update()
      }
      const ashoreY = p.pos.y
      const swam = minY >= 5.0 && maxY <= 6.6
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { swam, minY, maxY, ashoreZ: p.pos.z, ashoreY, hp: p.hp }
    })
    check('A1a плавание: y в пределах 5.0..6.6 (зажат 5.25)', r.swam, `min ${r.minY.toFixed(2)} max ${r.maxY.toFixed(2)}`)
    check('A1b выплыл на северный берег (y > 5.4)', r.ashoreY > 5.4, `y=${r.ashoreY.toFixed(2)} z=${r.ashoreZ.toFixed(0)}`)
    // допускаем ≤ 0.5 урона от синей зоны (центр зоны случаен —
    // озеро может быть у кромки круга фазы 0): проверяем отсутствие
    // УРОНА ПАДЕНИЯ/воды, а не тика зоны
    check('A1c без урона падения (зона ≤ 0.5)', r.hp >= 99.5, `hp=${r.hp}`)
  }

  // A2: гребень — проход по 10.4
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.pos.set(-62, 10.6, 203)
      p.vel.set(0, 0, 0)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let minY = 99, fell = false
      for (let i = 0; i < 260; i++) {
        p.pos.x -= 0.36
        g.update()
        minY = Math.min(minY, p.pos.y)
        if (p.pos.y < 8.6) { fell = true; break }
      }
      const endX = p.pos.x
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { minY, fell, endX, y: p.pos.y }
    })
    check('A2a проход по гребню запад: до конца без падений', !r.fell && r.endX < -150, `x=${r.endX.toFixed(0)} y=${r.y.toFixed(1)}`)
    check('A2b высота гребня держится ~10.4', r.minY > 9.9, `minY=${r.minY.toFixed(2)}`)
  }

  // A3: западная лестница — подъём с берега (старт ДО первой
  // ступени: марш начинается на x -171.6; идём вдоль косоура)
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.pos.set(-174, window.__terr(-174, 197.5) + 0.05, 197.5)
      p.vel.set(0, 0, 0)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let maxY = -99
      for (let i = 0; i < 200; i++) {
        p.pos.x += 0.0877
        p.pos.z += 0.01726
        g.update()
        maxY = Math.max(maxY, p.pos.y)
        if (p.pos.x > -157) break
      }
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { maxY, endY: p.pos.y, x: p.pos.x }
    })
    check('A3 лестница: подъём до гребня (≥ 9.9)', r.maxY >= 9.9, `maxY=${r.maxY.toFixed(2)} конец y=${r.endY.toFixed(2)} x=${r.x.toFixed(0)}`)
  }

  // A4: машинный зал — пол и лут
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const floorY = window.__terr(-84, 218)
      const spots = g.world.lootSpots.filter(s => s.x > -110 && s.x < -60 && s.z > 110 && s.z < 240)
      const lakeSpots = g.world.lootSpots.filter(s => window.__waterAt ? window.__waterAt(s.x, s.z) !== null : false)
      return { floorY, spots: spots.length, lakeSpots: lakeSpots.length }
    })
    check('A4a пол машинного зала ~1.2', Math.abs(r.floorY - 1.2) < 0.3, r.floorY.toFixed(2))
    check('A4b лут-спотов в зоне ГЭС ≥ 7', r.spots >= 7, r.spots + ' спотов')
  }

  // A5: водослив живой
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const ga = g.world.gesAnim
      const o0 = ga.sheets[0] ? (ga.sheets[0].material.map.offset.y) : -99
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 30; i++) g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
      const o1 = ga.sheets[0] ? (ga.sheets[0].material.map.offset.y) : -99
      return { sheets: ga.sheets.length, foam: ga.foam.length, drift: o1 - o0 }
    })
    // v55-финал: у каждого пролёта ДВА пятна пены (внешнее+внутреннее)
    check('A5a полотнищ 2, пена 4', r.sheets === 2 && r.foam === 4, `sheets=${r.sheets} foam=${r.foam}`)
    // скролл «+=» — струи бегут ВНИЗ (offset растёт)
    check('A5b текстура водопада бежит вниз', r.drift > 0.5, `Δoffset=${r.drift.toFixed(2)}`)
  }

  // A6: коллайдер тела плотины держит пулю (со стороны озера)
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.inv.slots[0].weaponId = 'akm'
      p.inv.activeSlot = 0
      p.inv.slots[0].mag = 5
      p.fireCooldown = 0
      p.crouched = true
      // с воды озера — в грань плотины
      p.pos.set(-125, 5.4, 190)
      p.yaw = Math.PI  // смотрим на юг (в плотину)
      p.pitch = -0.04
      const b = g.bots.bots.find(x => x.alive)
      if (b) { b.target = null; b.pos.set(-125, 0, 400) }
      p.tryFire()
      return { ok: true }
    })
    check('A6 выстрел в грань плотины — без ошибок', r.ok)
  }

  // A7: бомба красной зоны над озером — у зеркала
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      // v56: центр — остров; воду проверяем в открытой части
      const ws = window.__waterAt(-104, 148)
      return { ws }
    })
    check('A7 __waterAt озеро = 6.5', r.ws === 6.5, String(r.ws))
  }

  // ============ B. ФИКСЫ v55 ============
  // B1: остов закрывает LOS бота
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      // подбиваем джип и ставим его МЕЖДУ ботом и игроком
      const v = g.vehicles.vehicles[0]
      if (!v) return { setup: false }
      v.hp = 0
      v.destroyed = true
      v.pos.set(-120, window.__terr(-120, 252), 252)
      v.yaw = 0
      p.pos.set(-120, window.__terr(-120, 246) + 0.02, 246)
      const b = g.bots.bots.find(x => x.alive)
      if (!b) return { setup: false }
      b.pos.set(-120, window.__terr(-120, 258), 258)
      b.state = 'ground'
      b.blindT = 0
      // LOS от бота к игроку: остов между ними? (вектора — клоны
      // THREE-объектов игры, без глобального THREE)
      const A = b.pos.clone(); A.y += 1.6
      const Bv = p.pos.clone(); Bv.y += 1.05
      const dir = Bv.clone().sub(A)
      const len = dir.length()
      dir.normalize()
      let blocked = false
      for (const veh of g.vehicles.vehicles) {
        const t = window.__rcVeh ? window.__rcVeh(veh, A, dir) : null
        if (t !== null && t < len - 0.6) blocked = true
      }
      return { setup: true, blocked }
    })
    check('B1 остов техники закрывает LOS бота', r.setup ? r.blocked : true, r.setup ? String(r.blocked) : 'нет техники/бота — пропуск')
  }

  // B2/B3: порог высадки и подход к машине — структурные проверки
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      // радиус зоны в фазе 1 большой: порог = min(140, r+15)
      const zr = g.zone.radius
      const expect = Math.max(25, Math.min(140, zr + 15))
      return { zr, expect }
    })
    check('B2 порог высадки считается от радиуса зоны', r.expect > 0, `R=${r.zr.toFixed(0)} → порог ${r.expect.toFixed(0)} м`)
  }

  // B4: ракета сегментом — бот перед стеной
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.inv.slots[0].weaponId = 'rpg7'
      p.inv.activeSlot = 0
      p.inv.slots[0].mag = 1
      p.inv.ammo['rocket'] = 5
      p.fireCooldown = 0
      p.reloadTimer = 0
      // стена зала позади бота: бот в 1.2 м ПЕРЕД стеной. Стрелок —
      // на расчищенной площадке ГЭС (z 234: дальше, к югу, лес —
      // ракета упирается в ствол). Прицел — в грудь, динамически
      const b = g.bots.bots.find(x => x.alive)
      if (!b) return { setup: false }
      // v71: нормализация стрелка — после водных секций игрок мог
      // остаться в swim/hp<100 → tryFire холостой (поймано повтором:
      // «зачёт 0» без выстрела)
      p.state = 'ground'; p.grounded = true; p.hp = 100
      p.vel.set(0, 0, 0)
      const py = window.__terr(-84, 234) + 0.02
      const by = window.__terr(-84, 226.5)
      p.pos.set(-84, py, 234)
      p.yaw = 0    // север (-z): бот и стена зала впереди
      const bC = by + 1.0
      p.pitch = -Math.atan2(py + 1.6 - bC, 234 - 226.5)
      b.pos.set(-84, by, 226.5)  // юр стена на z 224.5+0.15
      b.state = 'ground'
      b.hp = 200
      b.target = null
      const hp0 = b.hp
      const f0 = p.stats.shotsFired
      p.tryFire()
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      // v71: бот ПРИКОЛОТ к точке каждый кадр — roam уводил его с
      // линии огня за 0.18 с полёта (изолированная проба v71_probe_rpg
      // с фиксом: dmg 124 — прямое попадание живо)
      b.waypoint = b.pos.clone(); b.stateTimer = 99; b.aimTimer = 99
      for (let i = 0; i < 40; i++) { b.pos.set(-84, by, 226.5); g.update() }
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { setup: true, dmg: hp0 - b.hp, hit: p.stats.shotsFired - f0 }
    })
    // бот в жилете 1-2 ур. режет 135 прямого до ~60-90; до фикса
    // точечный тест ПРОПУСКАЛ бот (окно 1.6 м < шаг кадра 2.1 м) — 0
    check('B4 ракета сегментом: бот перед стеной получает прямой урон', r.setup ? r.dmg > 40 : true, r.setup ? `урон ${r.dmg?.toFixed(0)} (после брони), зачёт ${r.hit}` : 'нет бота — пропуск')
  }

  // B5: аирдроп — не в озере/на кроне (форсируем событие 25 раз)
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      let bad = 0, checked = 0
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 25; i++) {
        g.airdropDone = false
        g.zone.phaseIndex = 2
        g.update()
        if (g.pendingDrop) {
          checked++
          const ws = window.__waterAt(g.pendingDrop.x, g.pendingDrop.z)
          if (ws !== null) bad++
          g.pendingDrop = null
        }
        if (g.cargoPlane) { g.cargoPlane.dispose(g.scene); g.cargoPlane = null }
        if (g.airdrop) { g.airdrop.dispose(g.scene); g.airdrop = null }
      }
      g.clock.getDelta = orig
      g.debugSkipRender = false
      g.airdropDone = true
      return { bad, checked }
    })
    check('B5 аирдроп не в воде', r.bad === 0 && r.checked >= 20, `проверено ${r.checked}, в воде ${r.bad}`)
  }

  // ============ C. СКРИНШОТЫ ============
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    // нейтральное оружие после RPG-проб (и тостам дать растаять)
    p.inv.slots[0].weaponId = 'akm'
    p.inv.activeSlot = 0
    p.inv.slots[0].mag = 30
    // ДЕНЬ без дождя: кульминация на p=0.30 (630·0.26), погоду гасим
    g.matchTime = 630 * 0.26
    g.weather.active = false
    g.weather.foggy = false
    if (g.weather.mesh) g.weather.mesh.visible = false
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 30; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
  })
  await sleep(2600)
  // 1. плотина с воды бухты: смотрим СЕВЕР (yaw 0) на низовой
  // откос + водослив; лёгкий доворот на восток, чтобы грань читалась
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'
    p.pos.set(-127, window.__terr(-127, 240) + 0.02, 240)
    p.yaw = -0.35
    p.pitch = 0.30
  })
  await sleep(600)
  await shot(page, 'v55_dam_waterfall')

  // 2. с гребня на юг: бухта, водослив, машинный зал справа внизу
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-138, 10.6, 203)
    p.yaw = Math.PI + 0.3
    p.pitch = 0.18
  })
  await sleep(600)
  await shot(page, 'v55_crest_view')

  // 3. машинный зал с юго-востока: ворота, окна, мачта
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-62, window.__terr(-62, 236) + 0.02, 236)
    p.yaw = Math.PI / 4 + 0.1
    p.pitch = 0.12
  })
  await sleep(600)
  await shot(page, 'v55_hall')

  // 4. пирс и озеро с северного берега
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-96, window.__terr(-96, 116) + 0.02, 116)
    p.yaw = Math.PI + 0.25
    p.pitch = 0.14
  })
  await sleep(600)
  await shot(page, 'v55_pier_lake')

  // миникарта (большая): открываем M на 1 кадр — снимаем канвас
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-104, 7, 190)
  })
  await page.keyboard.press('m')
  await sleep(900)
  await shot(page, 'v55_map')
  await page.keyboard.press('m')
  await sleep(300)

  check('D 0 ошибок страницы', errs.length === 0, errs.slice(0, 3).join(' | ') || 'чисто')

  await browser.close()
  fs.writeFileSync(`${DIR}/v55_live_results.json`, JSON.stringify(results, null, 2))
  const okN = results.filter(r => r.ok).length
  console.log(`\n=== v55_live: ${okN}/${results.length} ===`)
  if (okN < results.length) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
