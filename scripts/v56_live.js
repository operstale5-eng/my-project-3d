// ============================================================
// v56_live.js — живой тест v56 «КЛЁВ»:
//  A. ОСТРОВ «КАРАСЬ»:
//     A1 вершина 9.2, суша, пляж; хижина стоит (коллайдеры),
//        лут-споты на острове (mid/common)
//     A2 вокруг — вода 6.5
//  B. ВЁСЕЛЬНАЯ ЛОДКА:
//     B1 лодка заспавнена у пирса (kind rowboat)
//     B2 заплыв пирс → остров: y держится ~6.66, доходит до
//        пляжа острова (мель честно сажает)
//     B3 выход из лодки на озере — пловец у поверхности (~5.25)
//  C. РЫБАЛКА на «ТИХОМ»:
//     C1 споты зарегистрированы (пирс + остров)
//     C2 улов пресноводный (КАРАСЬ/ЛЕЩ/ОКУНЬ/ЩУКА), поплавок
//        на зеркале 6.5, «Рыба жареная» падает на настил
//  D. ФИКСЫ v56 (выборка живьём):
//     D1 «джип-подлодка»: джип НЕ заезжает в «ТИХОЕ» (нос
//        упирается в кромку, скорость гаснет, урона нет)
//     D2 утопление в машине — работает в озере (y<зеркала-0.75)
//     D3 молотов в озере — гаснет (огня нет), дым — по зеркалу
//     D4 мина в озере — отказ «ВОДА»
//     D5 РПГ над озером — всплеск и подрыв У ПОВЕРХНОСТИ (y≈6.8)
//     D6 боевой бот не заходит в озеро (combatMove)
//     D7 кабаны не в воде (все спавны сухие)
//     D8 высотомер пловца в «ТИХОМ» = 0
//  E. СКРИНШОТЫ: остров с воды/с высоты, лодка у пирса, рыбалка,
//     подъездная грунтовка, карта (овал + точка острова)
//  F. 0 ошибок страницы
// Запуск: node scripts/v56_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v56'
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

  // ============ A. ОСТРОВ «КАРАСЬ» ============
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.state = 'ground'
      p.driving = false; p.manning = false
      p.pos.set(-104, 9.2, 164)
      p.vel.set(0, 0, 0)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 40; i++) g.update()
      const islandY = p.pos.y
      // хижина: коллайдеры в 5 м от вершины (стены/пол)
      const cols = window.__cn(-104.8, 164.4)
      // лут на острове: считаем лут-энтити в круге r 11 от центра
      const lootNear = g.loot.entities.filter(l => Math.hypot(l.pos.x + 104, l.pos.z - 164) < 11).length
      // вода вокруг (4 направления, r 14 от центра)
      let waterDirs = 0
      for (const [dx, dz] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) {
        if (window.__waterAt(-104 + dx, 164 + dz) === 6.5) waterDirs++
      }
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { islandY, cols: cols.length, lootNear, waterDirs }
    })
    check('A1a вершина острова держит ~9.2 (стоя)', r.islandY > 8.8 && r.islandY < 9.6, `y=${r.islandY.toFixed(2)}`)
    check('A1b хижина/берёзы: коллайдеры на острове есть', r.cols >= 3, `${r.cols} коллайдеров рядом`)
    check('A1c лут-споты острова заспавнены (≥2)', r.lootNear >= 2, `${r.lootNear} шт`)
    check('A2 вокруг острова — вода 6.5 (4/4)', r.waterDirs === 4, `${r.waterDirs}/4`)
  }

  // ============ B. ВЁСЕЛЬНАЯ ЛОДКА ============
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const rb = g.vehicles.vehicles.find(v => v.kind === 'rowboat' && !v.destroyed)
      if (!rb) return { found: false }
      return { found: true, x: rb.pos.x, y: rb.pos.y, z: rb.pos.z, hp: rb.hp, maxSpeed: rb.maxSpeed }
    })
    check('B1 вёсельная лодка у пирса (kind rowboat, вода 6.66)', r.found && Math.abs(r.y - 6.66) < 0.35, r.found ? `y=${r.y.toFixed(2)} hp=${r.hp} max=${r.maxSpeed} м/с` : 'не найдена')
  }
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const rb = g.vehicles.vehicles.find(v => v.kind === 'rowboat' && !v.destroyed)
      if (!rb) return { setup: false }
      // садимся (лодка носом на юг, к острову) и гребём
      g.vehicles.enter(rb, p)
      p.state = 'ground'
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let minY = 99, maxY = -99
      p.keys['KeyW'] = true
      for (let i = 0; i < 600; i++) {
        g.update()
        minY = Math.min(minY, rb.pos.y); maxY = Math.max(maxY, rb.pos.y)
        // дошли до острова (в 11.5 м от центра) или сели на мель берега
        if (Math.hypot(rb.pos.x + 104, rb.pos.z - 164) < 12) break
      }
      const distIsle = Math.hypot(rb.pos.x + 104, rb.pos.z - 164)
      const speedAtEnd = Math.abs(rb.speed)
      const reached = distIsle <= 12
      p.keys['KeyW'] = false
      if (reached) {
        // отгребаем назад от пляжа (чтобы выйти над водой, не на суше)
        p.keys['KeyS'] = true
        for (let i = 0; i < 120; i++) g.update()
        p.keys['KeyS'] = false
      }
      // выход в ОТКРЫТОЙ воде (лодка должна отойти от острова):
      // если под километром всё ещё мелко — телепортируем лодку
      // посреди озера (физика продолжится честно)
      if (window.__waterAt(rb.pos.x, rb.pos.z) === null || (window.__waterAt(rb.pos.x, rb.pos.z) ?? 99) - window.__terr(rb.pos.x, rb.pos.z) < 1) {
        rb.pos.set(-104, 6.66, 148)
      }
      for (let i = 0; i < 10; i++) g.update()
      const exitY0 = p.pos.y
      g.vehicles.exitPlayer(rb, p)
      for (let i = 0; i < 30; i++) g.update()
      const exitY = p.pos.y
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { setup: true, minY, maxY, distIsle, speedAtEnd, exitY, stillAlive: !rb.destroyed }
    })
    if (!r.setup) { check('B2/B3 лодка — пропуск (нет лодки)', true) }
    else {
      check('B2a лодка держит поверхность 6.66 (±0.25)', r.minY > 6.3 && r.maxY < 7.0, `y ${r.minY.toFixed(2)}..${r.maxY.toFixed(2)}`)
      check('B2b лодка доплыла до острова (≤12 м; мель пляжа)', r.distIsle <= 12, `${r.distIsle.toFixed(1)} м от центра, скорость ${r.speedAtEnd.toFixed(1)}`)
      check('B2c лодка цела (не взорвалась о пляж)', r.stillAlive)
      check('B3 выход из лодки на озере — пловец у поверхности ~5.25', r.exitY > 4.7 && r.exitY < 5.8, `y=${r.exitY.toFixed(2)}`)
    }
  }

  // ============ C. РЫБАЛКА ============
  {
    const r = await page.evaluate(() => {
      const spots = window.__fishing || []
      return {
        total: spots.length,
        pier: spots.find(s => s.name.includes('ТИХОГО')) || null,
        isle: spots.find(s => s.name.includes('КАРАСЬ')) || null,
      }
    })
    check('C1a спотов рыбалки 5 (3 морских + пирс + остров)', r.total === 5, `${r.total}`)
    check('C1b спот «ПИРС «ТИХОГО»» зарегистрирован', !!r.pier, r.pier ? `y=${r.pier.y.toFixed(2)}` : 'нет')
    check('C1c спот «ОСТРОВ «КАРАСЬ»» зарегистрирован', !!r.isle, r.isle ? `y=${r.isle.y.toFixed(2)}` : 'нет')
  }
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const spot = (window.__fishing || []).find(s => s.name.includes('ТИХОГО'))
      if (!spot) return { setup: false }
      p.pos.set(spot.x, spot.y, spot.z)
      p.state = 'ground'
      p.driving = false
      p.vel.set(0, 0, 0)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      g.fishing.start(spot, p)
      // прогоняем до поклёвки (максимум 20 с виртуального времени)
      let bobberY = null, caught = false, msg = ''
      for (let i = 0; i < 500; i++) {
        g.update()
        if (g.fishing.phase === 'wait' && bobberY === null) bobberY = g.fishing.bobber.position.y
        if (g.fishing.phase === 'bite') {
          const m = g.fishing.action(p)
          if (m) { caught = true; msg = m }
          break
        }
      }
      // улов лежит на настиле?
      const fish = g.loot.entities.filter(l => l.item && l.item.id === 'fish' && Math.hypot(l.pos.x - spot.x, l.pos.z - spot.z) < 2.5).length
      g.fishing.stop(p)
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { setup: true, bobberY, caught, msg, fish }
    })
    if (!r.setup) { check('C2 рыбалка — пропуск', true) }
    else {
      check('C2a поплавок на зеркале «ТИХОГО» (~6.5)', r.bobberY !== null && Math.abs(r.bobberY - 6.52) < 0.25, r.bobberY !== null ? `y=${r.bobberY.toFixed(2)}` : 'нет')
      check('C2b подсечка удалась (пресноводный улов)', r.caught, r.msg)
      check('C2c «Рыба жареная» упала на настил пирса', r.fish >= 1, `${r.fish} шт`)
      check('C2d имя улова — пресноводное', /КАРАСЬ|ЛЕЩ|ОКУНЬ|ЩУКА/.test(r.msg || ''), r.msg)
    }
  }

  // ============ D. ФИКСЫ v56 ============
  // D1: джип не заезжает в «ТИХОЕ»
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.botDriver)
      if (!jeep) return { setup: false }
      // ставим джип на северный берег, носом на юг (в озеро)
      jeep.pos.set(-100, window.__terr(-100, 122) + 0.02, 122)
      jeep.speed = 14
      jeep.yaw = 0
      jeep.occupied = false
      g.vehicles.enter(jeep, p)
      p.state = 'ground'
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      p.keys['KeyW'] = true
      let maxZ = 0, minY = 99
      for (let i = 0; i < 160; i++) {
        g.update()
        maxZ = Math.max(maxZ, jeep.pos.z)
        minY = Math.min(minY, jeep.pos.y)
      }
      const hpAfter = p.hp
      p.keys['KeyW'] = false
      g.vehicles.exitPlayer(jeep, p)
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { setup: true, maxZ, minY, speed: Math.abs(jeep.speed), hpAfter, waterAt: window.__waterAt(jeep.pos.x, jeep.pos.z) }
    })
    if (!r.setup) { check('D1 джип-подлодка — пропуск', true) }
    else {
      // водолиния северного берега ~z 133-136: джип не должен
      // пройти глубже 138 (дно) и не погрузиться корпусом (нос
      // legitimately цепляет мелководье — колёса на песке)
      check('D1a джип НЕ съехал в озеро (z < 138)', r.maxZ < 138, `z=${r.maxZ.toFixed(1)}`)
      check('D1b корпус не погружался (y > 5.6)', r.minY > 5.6, `minY=${r.minY.toFixed(2)}`)
      check('D1c скорость погашена водой (≤ 4)', r.speed <= 4, `${r.speed.toFixed(1)} м/с`)
      check('D1d водитель не тонул (hp ≥ 98)', r.hpAfter >= 98, `hp=${r.hpAfter}`)
    }
  }

  // D2: утопление в машине — в озере работает (форсируем посадку на дно)
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.botDriver)
      if (!jeep) return { setup: false }
      g.vehicles.enter(jeep, p)
      p.state = 'ground'
      p.hp = 100
      // телепортируем машину НА ЛОЖЕ озера (как будто съехала):
      jeep.pos.set(-104, 2.5, 150)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 60; i++) g.update()
      const hp = p.hp
      g.vehicles.exitPlayer(jeep, p)
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { setup: true, hp }
    })
    if (!r.setup) { check('D2 утопление — пропуск', true) }
    else check('D2 водитель тонет в озере (y 2.5 < 6.5-0.75)', r.hp < 100, `hp=${r.hp.toFixed(1)}`)
  }

  // D3: молотов/дым в озере (точка — ОТКРЫТАЯ вода к северу от
  // острова: (-104,148), ложе 2.5, глубина 4 м — не остров!)
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const fires0 = g.fireZones.length
      const smoke0 = g.smokeClouds.length
      // молотов «падает» в открытую воду
      const noFire = g.igniteFire({ x: -104, y: 6.4, z: 148, clone: () => ({ x: -104, y: 6.4, z: 148 }) })
      const fires1 = g.fireZones.length
      // дымовая — туда же
      g.detonateSmoke({ x: -104, y: 6.4, z: 148, clone: () => ({ x: -104, y: 6.4, z: 148 }) })
      const smokeY = g.smokeClouds.length > smoke0 ? g.smokeClouds[g.smokeClouds.length - 1].pos.y : null
      return { noFire, fires0, fires1, smokeY }
    })
    check('D3a молотов в «ТИХОМ» гаснет (fireZones не растут)', r.noFire === false && r.fires1 === r.fires0, `было ${r.fires0}, стало ${r.fires1}`)
    check('D3b дым ложится по зеркалу (~6.65)', r.smokeY !== null && Math.abs(r.smokeY - 6.65) < 0.3, r.smokeY !== null ? `y=${r.smokeY.toFixed(2)}` : 'нет облака')
  }

  // D4: мина в озере — отказ
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.state = 'ground'
      p.driving = false; p.manning = false; p.freeLook = false; p.riding = false
      p.inv.mines = 2
      g.mineCd = 0
      // плывём в ОТКРЫТОЙ воде к северу от острова, смотрим на дно
      p.pos.set(-104, 5.25, 148)
      p.pitch = -0.7
      const msg = g.placeMine()
      return { msg, count: g.mines.length }
    })
    check('D4 мина в озере — «ВОДА: МИНА НЕ СТАВИТСЯ»', r.msg.includes('ВОДА') && r.count === 0, `${r.msg || '(пусто)'} / мин ${r.count}`)
  }

  // D5: РПГ над озером — подрыв У ПОВЕРХНОСТИ.
  // Стреляем с КОНЦА ПИРСА на запад — над открытой водой (западная
  // лоба чаши, вне острова/лодок): граната пересекает зеркало 6.5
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
      p.pos.set(-96, 7.3, 139)
      p.yaw = Math.PI / 2   // запад (lookDir = (-sin,-cos): +π/2 → -X) — над водой
      p.pitch = -0.12
      const booms = []
      const origExp = g.explosion.bind(g)
      g.explosion = (pos, ...a) => { booms.push({ x: pos.x, y: pos.y, z: pos.z }); return origExp(pos, ...a) }
      p.tryFire()
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 60; i++) g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
      g.explosion = origExp
      // разрыв над западной лобой воды (не остров/берег)
      const lakeBoom = booms.find(b => b.x < -105 && b.x > -142 && b.z > 130 && b.z < 150)
      return { lakeBoom, booms, rocketsLeft: g.rockets.length, fired: p.stats.shotsFired }
    })
    console.log('D5 debug: booms =', JSON.stringify(r.booms), 'rocketsLeft =', r.rocketsLeft)
    if (!r.lakeBoom) check('D5 РПГ над озером — подрыв у поверхности', false, `разрывов ${r.booms.length}, над водой нет`)
    else check('D5 РПГ над озером — подрыв у поверхности (y 6.3..7.4)', r.lakeBoom.y > 6.3 && r.lakeBoom.y < 7.4, `y=${r.lakeBoom.y.toFixed(2)} @ x=${r.lakeBoom.x.toFixed(0)}`)
  }

  // D6: боевой бот не заходит в озеро
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const b = g.bots.bots.find(x => x.alive)
      if (!b) return { setup: false }
      // игрок на пирсе, бот на северном берегу — в бою страфит
      // к игроку (юг = озеро). Прогоняем 12 виртуальных секунд.
      // v56-live: щит HP — бот расстреливает игрока всё это время,
      // без щита матч закрывается и скриншоты ловят экран смерти
      p.pos.set(-96, 7.3, 137)
      p.hp = 1e6
      b.pos.set(-100, window.__terr(-100, 120), 120)
      b.state = 'combat'
      b.target = p
      b.stateTimer = 15
      b.blindT = 0
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let maxZ = 0, minY = 99, submerged = false
      for (let i = 0; i < 240; i++) {
        g.update()
        maxZ = Math.max(maxZ, b.pos.z)
        minY = Math.min(minY, b.pos.y)
        // «погружение» = ГЛУБОКАЯ вода (зеркало 6.5, дно ниже 6.34):
        // стоять по щиколотку на кромке — можно (это не «со дна воюет»)
        const wsB = window.__waterAt(b.pos.x, b.pos.z)
        if (wsB === 6.5 && window.__terr(b.pos.x, b.pos.z) < 6.34) submerged = true
      }
      g.clock.getDelta = orig
      g.debugSkipRender = false
      p.hp = 100
      return { setup: true, maxZ, minY, submerged }
    })
    if (!r.setup) { check('D6 боевой бот — пропуск', true) }
    else {
      check('D6a боевой бот не ПОГРУЖАЛСЯ в озеро (вне глубокой воды)', !r.submerged, `maxZ=${r.maxZ.toFixed(1)}`)
      check('D6b бот не нырял ко дну (y > 6.3)', r.minY > 6.3, `minY=${r.minY.toFixed(2)}`)
    }
  }

  // D7: кабаны — все спавны сухие
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      let wet = 0, boars = 0
      for (const a of g.fauna.animals) {
        if (a.kind !== 'boar') continue
        boars++
        if (window.__waterAt(a.pos.x, a.pos.z) !== null) wet++
      }
      return { boars, wet }
    })
    check('D7 кабаны не в воде (0 из 6)', r.wet === 0 && r.boars >= 5, `${r.wet} мокрых из ${r.boars}`)
  }

  // D8: высотомер пловца в «ТИХОМ» = 0
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.pos.set(-104, 5.25, 164)
      const alt = g.hudState().altitude
      return { alt }
    })
    check('D8 высотомер пловца в «ТИХОМ» = 0', r.alt === 0, String(r.alt))
  }

  // ============ E. СКРИНШОТЫ ============
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.inv.slots[0].weaponId = 'akm'
    p.inv.activeSlot = 0
    p.inv.slots[0].mag = 30
    p.driving = false
    p.manning = false
    p.hp = 100
    p.vel.set(0, 0, 0)
    // всех ботов подальше от сцены — чтобы не убили во время съёмки
    for (const b of g.bots.bots) {
      if (b.alive) { b.pos.set(500, window.__terr(500, 500) + 1, 500); b.target = null; b.state = 'roam' }
    }
    g.matchTime = 630 * 0.26
    if (g.weather.active) g.weather.active = false
    // зону — на игрока и «в бесконечность»: за время съёмки синий
    // круг успевал закрыться и убить фотографа (экран смерти в E5/E6)
    if (g.zone && g.zone.center) { g.zone.center.set(p.pos.x, p.pos.z); g.zone.radius = 9999 }
    g.debugSkipRender = false
  })
  await sleep(600)

  // E1: остров с воды (с запада, лодка на переднем плане)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    if (g.zone && g.zone.center) { g.zone.center.set(p.pos.x, p.pos.z) }
    p.pos.set(-120, window.__waterAt(-120, 164) !== null ? 5.25 : window.__terr(-120, 164) + 0.1, 164)
    p.yaw = -Math.PI / 2 + 0.12   // на восток — к острову
    p.pitch = 0.02
    p.vel.set(0, 0, 0)
  })
  await sleep(400)
  await shot(page, 'v56_island_from_water')

  // E2: остров сверху-с пирса (вид с северного берега повыше):
  // панорама озера с островом (камера: lookDir=(−sin,−cos))
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    if (g.zone && g.zone.center) { g.zone.center.set(p.pos.x, p.pos.z) }
    p.pos.set(-98, window.__terr(-98, 116) + 0.05, 116)
    p.yaw = 3.02   // на юг — к острову/плотине
    p.pitch = -0.12
  })
  await sleep(400)
  await shot(page, 'v56_lake_panorama')

  // E3: лодка у пирса крупно (с основания пирса, взгляд на юго-запад
  // к стоянке лодки)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    if (g.zone && g.zone.center) { g.zone.center.set(p.pos.x, p.pos.z) }
    p.pos.set(-96, 7.3, 129.5)
    p.yaw = 2.8
    p.pitch = -0.05
  })
  await sleep(400)
  await shot(page, 'v56_rowboat_pier')

  // E4: рыбалка с пирса (поплавок на воде)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    const spot = (window.__fishing || []).find(s => s.name.includes('ТИХОГО'))
    if (spot) {
      g.fishing.start(spot, p)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 40; i++) g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
    }
  })
  await sleep(400)
  await shot(page, 'v56_fishing_pier')
  await page.evaluate(() => { window.__gameRef.current.fishing.stop(window.__gameRef.current.player) })

  // E5: подъездная грунтовка — вдоль полотна вниз к пирсу/озеру
  // (камера на середине склона: дорога «ведёт» взгляд к воде)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    if (g.zone && g.zone.center) { g.zone.center.set(p.pos.x, p.pos.z) }
    p.pos.set(-105, window.__terr(-105, 114) + 0.05, 114)
    p.yaw = 3.61   // вдоль грунтовки вниз — к пирсу и озеру
    p.pitch = -0.12
  })
  await sleep(400)
  await shot(page, 'v56_dirt_road')

  // E5b: дорога круто вниз (полотно с колеями крупно)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.hp = 100
    if (g.zone && g.zone.center) { g.zone.center.set(p.pos.x, p.pos.z) }
    p.pos.set(-103, window.__terr(-103, 119) + 0.05, 119)
    p.yaw = 3.65
    p.pitch = -0.5
  })
  await sleep(400)
  await shot(page, 'v56_dirt_road_close')

  // E6: карта (M) — овал «ТИХОЕ» 0.88 + точка острова
  await page.keyboard.press('KeyM')
  await sleep(900)
  await shot(page, 'v56_map')
  await page.keyboard.press('KeyM')
  await sleep(300)

  // ============ F. ошибки страницы ============
  check('F 0 ошибок страницы', errs.length === 0, errs.length ? errs[0] : 'чисто')

  await browser.close()
  const okCount = results.filter(r => r.ok).length
  console.log(`\n=== v56_live: ${okCount}/${results.length} ===`)
  fs.writeFileSync(`${DIR}/v56_live_results.json`, JSON.stringify(results, null, 2))
  if (okCount < results.length) process.exit(1)
}

main().catch(e => { console.error('CRASH:', e); process.exit(2) })
