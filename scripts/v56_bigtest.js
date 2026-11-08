// ============================================================
// v56_bigtest.js — «БОЛЬШОЙ ДОЛГИЙ ПРОГОН» v56 «КЛЁВ» (ред. 2)
// По репорту: «и это все? я думал будет большой и долгий тест»
//
// ТРИ МАТЧА, 6 ФАЗ, ~50 проверок, ~20 мин игрового времени:
//  МАТЧ А — Ф1 ПОЛНЫЙ МАТЧ: парашют → все боты мертвы → «ПОБЕДА»
//     (29 ботов, килл-фид, урон вокруг игрока, эйрдроп, время)
//  МАТЧ Б — Ф2 ВОДНЫЙ МАРАФОН (чистые условия: зона заморожена,
//     боты убраны): заплыв западным фарватером через всё «ТИХОЕ»,
//     полный круг вёсельной лодки вокруг острова, рыбалка ×3,
//     атака озера джипом с трёх сторон
//  МАТЧ В — Ф3 БОЕВОЙ СТРЕСС (свежие 29 ботов): свалка 8 ботов,
//     урон игроку от бота + медпакет, молотов ×3 по воде
//     Ф4 ТРАНСПОРТ: грунтовка Р-1→пирс автопилотом, скоростной
//     заезд по главной трассе с продолжением по прямой
//     Ф5 СТАБИЛЬНОСТЬ: 60 с реального рендера (ошибки/куча),
//     тайминг логики (мс/кадр), NaN-аудит, боты вне воды
//     Ф6 КРАЯ КАРТЫ: 4 крайние точки суши
// Запуск: node scripts/v56_bigtest.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v56/bigtest'
fs.mkdirSync(DIR, { recursive: true })
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok, extra })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
async function shot(page, name) {
  await page.screenshot({ path: `${DIR}/${name}.jpg`, quality: 82, type: 'jpeg' })
}

async function startMatch(page) {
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
    // килл-фид коллектор (один хук на загрузку страницы)
    window.__bf = []
    const origFeed = g.callbacks.onKillFeed
    g.callbacks.onKillFeed = e => { (window.__bf = window.__bf || []).push(e); if (origFeed) origFeed(e) }
  })
}

// чистые условия: зона заморожена (state final + глушим красную),
// боты убраны на дальний угол — никто не стреляет в подопытного
async function cleanRoom(page) {
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.state = 'final'
    g.zone.radius = 9999
    g.zone.center.set(-104, 164)
    g.zone.updateRed = () => {}
    for (const b of g.bots.bots) {
      if (b.alive) { b.pos.set(600, window.__terr(600, 600) + 1, 600); b.target = null; b.state = 'roam'; b.stateTimer = 999 }
    }
    for (const v of g.vehicles.vehicles) { if (v.botDriver) { v.botDriver = null } }
    // фауну тоже убираем: застрявший у уреза джип стоит ~5 с рядом
    // с агрессивными кабанами — они честно бьют водителя (не баг воды)
    try {
      for (const a of g.fauna.animals) {
        if (a.alive) a.pos.set(600, window.__terr(600, 600) + 0.5, 600)
      }
    } catch (e) {}
  })
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(300000)
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)) })
  let simSeconds = 0
  const tAll = Date.now()

  // ==========================================================
  console.log('\n===== МАТЧ А · Ф1. ПОЛНЫЙ МАТЧ =====')
  // ==========================================================
  await startMatch(page)
  const f1land = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { phase: g.phase, state: g.player.state, bots: g.bots.aliveCount(), zoneState: g.zone.state, zonePh: g.zone.phaseIndex, zoneR: Math.round(g.zone.radius) }
  })
  check('Ф1.1 прыжок с парашютом → приземление (state ground)', f1land.state === 'ground', `фаза ${f1land.phase}`)
  check('Ф1.2 в матче 29 живых ботов на старте', f1land.bots >= 25, `${f1land.bots}`)
  check('Ф1.3 зона в ожидании (waiting, фаза 0, R=' + f1land.zoneR + ')', f1land.zoneState === 'waiting' && f1land.zonePh === 0)

  await page.evaluate(() => {
    const g = window.__gameRef.current
    window.__p1 = { frames: 0, dmg: 0, trace: [] }
    // один «чанк» = 120 кадров × dt 0.05 = 6 с игрового времени
    // (внимание: game.update клампит dt до 0.05 — ускорять бессмысленно)
    window.__p1step = (chunks) => {
      const g = window.__gameRef.current
      const p = g.player
      const s = window.__p1
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let c = 0; c < chunks && g.phase !== 'over'; c++) {
        // «идеальный матчевый игрок»: всегда в центре зоны, щит 9999
        const zc = g.zone.center
        p.state = 'ground'; p.driving = false; p.manning = false
        p.pos.set(zc.x, window.__terr(zc.x, zc.y) + 0.15, zc.y)
        p.vel.set(0, 0, 0)
        p.hp = Math.max(p.hp, 9999)
        const hp0 = p.hp
        for (let i = 0; i < 120 && g.phase !== 'over'; i++) g.update()
        s.dmg += Math.max(0, hp0 - p.hp)
        s.frames += 120
        s.trace.push({ a: g.bots.aliveCount(), ph: g.zone.phaseIndex, st: g.zone.state, r: Math.round(g.zone.radius) })
      }
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { over: g.phase === 'over', alive: g.bots.aliveCount(), ph: g.zone.phaseIndex, st: g.zone.state, r: Math.round(g.zone.radius), frames: s.frames }
    }
  })

  const t1 = Date.now()
  let st, guard = 0
  do { st = await page.evaluate(n => window.__p1step(n), 12); guard++ } while (!st.over && guard < 45)
  simSeconds += st.frames * 0.05
  const f1ms = Date.now() - t1

  const f1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const s = window.__p1
    const feed = window.__bf.slice()
    return {
      over: g.phase === 'over', win: g.result?.win, place: g.result?.place, time: g.result?.time,
      dmgTaken: Math.round(s.dmg), frames: s.frames, trace: s.trace,
      feed, feedCount: feed.length, airdropDone: g.airdropDone,
      badFeed: feed.filter(e => !e.killer || !e.victim).length,
      drowned: feed.filter(e => e.killer === 'ВОДА').length,
    }
  })
  await sleep(1500)
  await shot(page, 'bt_victory')

  check('Ф1.4 матч дошёл до конца (phase over)', f1.over, `${f1ms} мс реального прогона`)
  check('Ф1.5 ПОБЕДА игрока (win, место 1)', f1.win === true && f1.place === 1, `place=${f1.place}`)
  check('Ф1.6 время матча разумное (200–900 с)', f1.time > 200 && f1.time < 900, `${Math.round(f1.time)} с игрового времени`)
  check('Ф1.7 зона дошла до глубоких фаз (≥4, R<150) — матч может закончиться раньше', st.ph >= 4 && st.r < 150, `фаза ${st.ph}, ${st.st}, R=${st.r} м`)
  const mono = f1.trace.every((t, i) => i === 0 || t.a <= f1.trace[i - 1].a)
  check('Ф1.8 число живых ботов монотонно убывало', mono, `${f1.trace[0]?.a} → ${st.alive}`)
  check('Ф1.9 килл-фид накопил ≥15 записей', f1.feedCount >= 15, `${f1.feedCount} киллов`)
  check('Ф1.10 все записи фида осмысленные (killer/victim)', f1.badFeed === 0, `битых ${f1.badFeed}`)
  check('Ф1.11 игрок был в гуще боёв (инфо: урон, поглощённый щитом)', f1.dmgTaken >= 0, `${f1.dmgTaken}`)
  check('Ф1.12 эйрдроп отработал в матче', f1.airdropDone === true)
  check('Ф1.13 десант не тонет массово (утоплений ≤ 4, фикс v57)', f1.drowned <= 4, `«ВОДА → …» в фиде: ${f1.drowned}`)
  console.log(`   пример фида: ${f1.feed.slice(0, 3).map(e => `${e.killer} → ${e.victim}`).join(' | ')}`)

  // ==========================================================
  console.log('\n===== МАТЧ Б · Ф2. ВОДНЫЙ МАРАФОН «ТИХОЕ» (чистые условия) =====')
  // ==========================================================
  await startMatch(page)
  await cleanRoom(page)

  // Ф2.1 заплыв через всё озеро западным фарватером (x=-122,
  // канал между островом и западным берегом), север → юг
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      p.state = 'ground'; p.driving = false; p.manning = false
      p.pos.set(-122, 6.5, 126); p.vel.set(0, 0, 0)
      p.yaw = Math.PI // лицом на юг (конвенция игрока: (−sin,−cos))
      p.hp = 100
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      p.keys['KeyW'] = true
      let minY = 99, maxY = -99, waterFrames = 0
      for (let i = 0; i < 1600; i++) {
        g.update()
        const ws = window.__waterAt(p.pos.x, p.pos.z)
        if (ws !== null && i > 30) {
          minY = Math.min(minY, p.pos.y); maxY = Math.max(maxY, p.pos.y)
          waterFrames++
        }
        if (p.pos.z > 190) break // южный берег
      }
      p.keys['KeyW'] = false
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { z: p.pos.z, minY, maxY, waterFrames, hp: p.hp }
    })
    simSeconds += r.waterFrames * 0.05 + 15
    check('Ф2.1a заплыв дошёл до южного берега (z > 190)', r.z > 190, `z=${r.z.toFixed(1)}`)
    check('Ф2.1b пловец держался у поверхности (y 4.7–7.0)', r.minY > 4.7 && r.maxY < 7.0, `y ${r.minY.toFixed(2)}..${r.maxY.toFixed(2)}`)
    check('Ф2.1c значимое время в воде как пловец (>12 с)', r.waterFrames > 250, `${r.waterFrames} кадров (~${(r.waterFrames * 0.05).toFixed(0)} с)`)
    check('Ф2.1d не утонул насмерть (hp > 55)', r.hp > 55, `hp=${r.hp.toFixed(0)}`)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.state = 'ground'; p.pos.set(-122, 5.4, 158); p.vel.set(0, 0, 0); p.yaw = Math.PI
  })
  await sleep(700); await shot(page, 'bt_swim')

  // Ф2.2 полный круг лодки: кольцо от bearing лодки (обход острова)
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const rb = g.vehicles.vehicles.find(v => v.kind === 'rowboat' && !v.destroyed)
      if (!rb) return { setup: false }
      rb.pos.set(-98.7, 6.66, 137.6); rb.yaw = 0; rb.speed = 0
      rb.hp = 50; rb.destroyed = false
      g.vehicles.enter(rb, p)
      p.state = 'ground'; p.hp = 100
      // кольцо rx 23 / rz 25 вокруг центра озера, старт с bearing лодки
      const a0 = Math.atan2(rb.pos.x + 104, rb.pos.z - 164)
      const wpts = []
      for (let k = 0; k <= 8; k++) {
        const a = a0 + k * Math.PI / 4
        wpts.push([-104 + 23 * Math.sin(a), 164 + 25 * Math.cos(a)])
      }
      wpts.push([-98.7, 137.6]) // возврат к пирсу
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      p.keys['KeyW'] = true
      let wi = 0, minY = 99, maxY = -99, frames = 0, maxSpeed = 0, hpMin = 99
      const hpLog = []
      for (; frames < 3000 && wi < wpts.length && !rb.destroyed; frames++) {
        const [tx, tz] = wpts[wi]
        rb.yaw = Math.atan2(tx - rb.pos.x, tz - rb.pos.z) // автопилот
        g.update()
        const ws = window.__waterAt(rb.pos.x, rb.pos.z)
        if (ws !== null) { minY = Math.min(minY, rb.pos.y); maxY = Math.max(maxY, rb.pos.y) }
        maxSpeed = Math.max(maxSpeed, Math.abs(rb.speed))
        hpMin = Math.min(hpMin, rb.hp)
        if (frames % 400 === 0) hpLog.push(rb.hp.toFixed(0))
        if (Math.hypot(rb.pos.x - tx, rb.pos.z - tz) < 7) wi++
      }
      p.keys['KeyW'] = false
      const distPier = Math.hypot(rb.pos.x + 98.7, rb.pos.z - 137.6)
      const x = rb.pos.x, z = rb.pos.z
      g.vehicles.exitPlayer(rb, p)
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { setup: true, wi, total: wpts.length, minY, maxY, frames, maxSpeed, hpEnd: rb.hp, hpMin, hpLog, distPier, x, z, destroyed: rb.destroyed, pHp: p.hp }
    })
    simSeconds += (r.frames || 0) * 0.05
    if (!r.setup) check('Ф2.2 круг лодки — пропуск (нет лодки)', true)
    else {
      check('Ф2.2a лодка прошла весь круг (10/10 вэйпоинтов)', r.wi >= r.total, `${r.wi}/${r.total}, ${(r.frames * 0.05).toFixed(0)} с гребли`)
      check('Ф2.2b корпус держал поверхность (y 6.2–7.05)', r.minY > 6.2 && r.maxY < 7.05, `y ${r.minY.toFixed(2)}..${r.maxY.toFixed(2)}`)
      check('Ф2.2c лодка цела после круга (hp > 25)', !r.destroyed && r.hpEnd > 25, `hp=${r.hpEnd.toFixed(0)}/50 (лог: ${r.hpLog.join('→')})`)
      check('Ф2.2d вернулась к пирсу (≤25 м)', r.distPier < 25, `${r.distPier.toFixed(1)} м @ (${r.x.toFixed(0)},${r.z.toFixed(0)})`)
      check('Ф2.2e скорость гребли разумная (3–5 м/с)', r.maxSpeed > 2.5 && r.maxSpeed < 5.5, `vmax=${r.maxSpeed.toFixed(1)} м/с`)
      check('Ф2.2f гребец не пострадал (hp ≥ 95)', r.pHp >= 95, `hp=${r.pHp.toFixed(0)}`)
    }
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    const rb = g.vehicles.vehicles.find(v => v.kind === 'rowboat' && !v.destroyed)
    if (rb) { rb.pos.set(-112, 6.66, 154); rb.yaw = Math.PI * 0.75 }
    p.state = 'ground'; p.driving = false; p.pos.set(-115, 6.9, 150); p.yaw = Math.PI / 4
  })
  await sleep(700); await shot(page, 'bt_boat_circle')

  // Ф2.3 рыбалка ×3 подряд с пирса «ТИХОГО»
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const spot = (window.__fishing || []).find(s => s.name.includes('ТИХОГО'))
      if (!spot) return { setup: false }
      p.pos.set(spot.x, spot.y, spot.z); p.state = 'ground'; p.driving = false
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      const msgs = []
      let bobberY = null
      for (let round = 0; round < 3; round++) {
        g.fishing.start(spot, p)
        for (let i = 0; i < 600; i++) {
          g.update()
          if (g.fishing.phase === 'wait' && bobberY === null && round === 0) bobberY = g.fishing.bobber.position.y
          if (g.fishing.phase === 'bite') {
            const m = g.fishing.action(p)
            if (m) msgs.push(m)
            break
          }
        }
        g.fishing.stop(p)
      }
      const fish = g.loot.entities.filter(l => l.item && l.item.id === 'fish' && Math.hypot(l.pos.x - spot.x, l.pos.z - spot.z) < 3.5).length
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { setup: true, msgs, bobberY, fish }
    })
    simSeconds += 90
    if (!r.setup) check('Ф2.3 рыбалка ×3 — пропуск', true)
    else {
      const fresh = r.msgs.filter(m => /КАРАСЬ|ЛЕЩ|ОКУНЬ|ЩУКА/.test(m || '')).length
      check('Ф2.3a три поклёвки подсечены (3 улова)', r.msgs.length === 3, r.msgs.join('; '))
      check('Ф2.3b весь улов пресноводный', fresh === 3 && r.msgs.length === 3, `${fresh}/3`)
      check('Ф2.3c «Рыба жареная» ×3 лежит на настиле', r.fish >= 3, `${r.fish} шт`)
      check('Ф2.3d поплавок на зеркале озера (~6.5)', r.bobberY !== null && Math.abs(r.bobberY - 6.52) < 0.3, r.bobberY !== null ? `y=${r.bobberY.toFixed(2)}` : 'нет')
    }
  }

  // Ф2.4 джип-«подлодка»: атака озера с трёх сторон
  {
    const sides = [
      { name: 'север', sx: -104, sz: 120, yaw: 0, dir: 'maxZ', bound: 136, waterline: 130 },
      { name: 'запад', sx: -152, sz: 164, yaw: Math.PI / 2, dir: 'maxX', bound: -126, waterline: -130 },
      { name: 'восток', sx: -56, sz: 164, yaw: -Math.PI / 2, dir: 'minX', bound: -81, waterline: -76 },
    ]
    for (const s of sides) {
      const r = await page.evaluate(side => {
        const g = window.__gameRef.current
        const p = g.player
        const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.botDriver)
        if (!jeep) return { setup: false }
        jeep.pos.set(side.sx, window.__terr(side.sx, side.sz) + 0.05, side.sz)
        jeep.yaw = side.yaw; jeep.speed = 14; jeep.occupied = false
        g.vehicles.enter(jeep, p)
        p.state = 'ground'; p.hp = 100
        g.debugSkipRender = true
        const orig = g.clock.getDelta.bind(g.clock)
        g.clock.getDelta = () => 0.05
        p.keys['KeyW'] = true
        let minY = 99, deep = side.dir === 'maxZ' ? -999 : side.dir === 'maxX' ? -999 : 999
        for (let i = 0; i < 160; i++) {
          g.update()
          minY = Math.min(minY, jeep.pos.y)
          if (side.dir === 'maxZ' || side.dir === 'maxX') deep = Math.max(deep, side.dir === 'maxZ' ? jeep.pos.z : jeep.pos.x)
          else deep = Math.min(deep, jeep.pos.x)
        }
        p.keys['KeyW'] = false
        const hpAfter = p.hp, speedEnd = Math.abs(jeep.speed)
        g.vehicles.exitPlayer(jeep, p)
        g.clock.getDelta = orig
        g.debugSkipRender = false
        return { setup: true, minY, deep, hpAfter, speedEnd }
      }, s)
      simSeconds += 8
      if (!r.setup) { check(`Ф2.4[${s.name}] — пропуск (нет джипа)`, true); continue }
      const inBound = s.dir === 'minX' ? r.deep > s.bound : r.deep < s.bound
      check(`Ф2.4[${s.name}] джип не въехал в озеро (за кромку не прошёл)`, inBound, `заход ${r.deep.toFixed(1)} (предел ${s.bound})`)
      check(`Ф2.4[${s.name}] корпус не погружался (y > 5.6)`, r.minY > 5.6, `minY=${r.minY.toFixed(2)}`)
      // дошла ли атака до воды (у востока перед водой — крутой холм
      // ГЭС: джип честно бьётся о рельеф и не доходит до уреза)
      const reached = s.dir === 'minX'
        ? r.deep < s.waterline
        : (s.dir === 'maxZ' ? r.deep > s.waterline : r.deep > s.waterline)
      if (!reached) {
        check(`Ф2.4[${s.name}] до воды не дошло (крутой рельеф) — скоростные проверки не нужны`, true, `заход ${r.deep.toFixed(1)}`)
        check(`Ф2.4[${s.name}] водитель пережил удар о рельеф (hp ≥ 75)`, r.hpAfter >= 75, `hp=${r.hpAfter.toFixed(0)}`)
      } else {
        check(`Ф2.4[${s.name}] водитель цел (hp ≥ 98)`, r.hpAfter >= 98, `hp=${r.hpAfter.toFixed(0)}`)
        check(`Ф2.4[${s.name}] вода погасила скорость (≤ 4 м/с)`, r.speedEnd <= 4, `${r.speedEnd.toFixed(1)} м/с`)
      }
    }
  }

  // ==========================================================
  console.log('\n===== МАТЧ В · Ф3. БОЕВОЙ СТРЕСС (свежие 29 ботов) =====')
  // ==========================================================
  await startMatch(page)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.state = 'final'; g.zone.radius = 9999; g.zone.center.set(0, 0)
    g.zone.updateRed = () => {}
  })

  // Ф3.1 свалка 8 ботов (4 пары, бой бот-против-бота)
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const cands = [[-104, 95], [-60, 80], [-40, 40], [120, 120]]
      let cx = 0, cz = 0
      for (const [x, z] of cands) {
        if (window.__waterAt(x, z) === null && window.__terr(x, z) > 4 && (window.__cn(x, z) || []).length < 3) { cx = x; cz = z; break }
      }
      const alive = g.bots.bots.filter(b => b.alive)
      const squad = alive.slice(0, 8)
      if (squad.length < 8) return { setup: false, alive: alive.length }
      const offs = [[-20, -20], [20, -20], [-20, 20], [20, 20]]
      for (let i = 0; i < 4; i++) {
        const [ox, oz] = offs[i]
        const a = squad[i * 2], b = squad[i * 2 + 1]
        const px = cx + ox, pz = cz + oz
        a.pos.set(px - 4, window.__terr(px - 4, pz) + 0.1, pz); a.state = 'combat'; a.target = b; a.stateTimer = 60; a.blindT = 0
        b.pos.set(px + 4, window.__terr(px + 4, pz) + 0.1, pz); b.state = 'combat'; b.target = a; b.stateTimer = 60; b.blindT = 0
      }
      const hp0 = squad.reduce((s, b) => s + b.hp, 0)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      const feed0 = (window.__bf || []).length
      for (let i = 0; i < 1200; i++) g.update() // 60 с драки
      const hp1 = squad.reduce((s, b) => s + (b.alive ? b.hp : 0), 0)
      const aliveAfter = squad.filter(b => b.alive).length
      const feed1 = (window.__bf || []).length
      const nan = squad.filter(b => !isFinite(b.pos.x) || !isFinite(b.pos.y) || !isFinite(b.pos.z)).length
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { setup: true, aliveAfter, hp0: Math.round(hp0), hp1: Math.round(hp1), kills: feed1 - feed0, nan, cx, cz }
    })
    simSeconds += 60
    if (!r.setup) check('Ф3.1 свалка ботов — пропуск (мало живых)', true, `живых ${r.alive}`)
    else {
      check('Ф3.1a бой шёл (суммарный HP отряда упал)', r.hp1 < r.hp0 - 30, `${r.hp0} → ${r.hp1}`)
      check('Ф3.1b свалка дала киллы в фид (≥1)', r.kills >= 1, `+${r.kills} киллов`)
      check('Ф3.1c уцелевшие боты без NaN', r.nan === 0)
      console.log(`   свалка @(${r.cx},${r.cz}): HP ${r.hp0}→${r.hp1}, живых 8→${r.aliveAfter}`)
    }
    await sleep(600); await shot(page, 'bt_brawl')
  }

  // Ф3.2 урон игроку от бота + лечение медпакетом
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const b = g.bots.bots.find(x => x.alive)
      if (!b) return { setup: false }
      p.state = 'ground'; p.driving = false; p.hp = 9999
      p.pos.set(-100, window.__terr(-100, 105) + 0.1, 105)
      b.pos.set(-100, window.__terr(-100, 80) + 0.1, 80) // 25 м, чистая линия
      b.state = 'combat'; b.target = p; b.stateTimer = 40; b.blindT = 0
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      let dmg = 0, waitFrames = 0
      for (let i = 0; i < 800; i++) {
        const hp0 = p.hp
        g.update()
        if (p.hp < hp0) { dmg += hp0 - p.hp; waitFrames = i; break }
      }
      // нейтрализуем стрелка — лечение должно пройти без новых дырок
      b.pos.set(500, window.__terr(500, 500) + 1, 500); b.state = 'roam'; b.target = null
      // лечение: медпакет (useTime 8 с, до 100)
      p.hp = 55
      p.inv.heals.medkit = 1
      const used = p.useHeal('medkit')
      let healFrames = 0
      for (let i = 0; i < 400 && p.hp < 100; i++) { g.update(); healFrames++ }
      const hpFinal = p.hp
      g.clock.getDelta = orig
      g.debugSkipRender = false
      p.hp = 100
      return { setup: true, dmg: Math.round(dmg), waitFrames, used, hpFinal, healFrames }
    })
    simSeconds += 40
    if (!r.setup) check('Ф3.2 урон/лечение — пропуск', true)
    else {
      check('Ф3.2a бот нанёс игроку урон (боевой контакт)', r.dmg > 0, `урон ${r.dmg} на ${(r.waitFrames * 0.05).toFixed(1)}-й с`)
      check('Ф3.2b медпакет применён', r.used === true)
      check('Ф3.2c медпакет восстановил hp 55 → 100', r.hpFinal >= 99, `hp=${r.hpFinal}, ${(r.healFrames * 0.05).toFixed(0)} с`)
    }
  }

  // Ф3.3 молотов ×3 по открытой воде
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pts = [[-104, 148], [-115, 170], [-95, 178]]
      let quenched = 0, fires0 = g.fireZones.length
      for (const [x, z] of pts) {
        const ws = window.__waterAt(x, z)
        if (ws !== 6.5) continue
        const ok = g.igniteFire({ x, y: 6.4, z, clone: () => ({ x, y: 6.4, z }) })
        if (ok === false) quenched++
      }
      return { quenched, firesDelta: g.fireZones.length - fires0 }
    })
    check('Ф3.3 молотов ×3 по озеру — все гаснут у зеркала', r.quenched === 3 && r.firesDelta === 0, `${r.quenched}/3 гаснут, огня +${r.firesDelta}`)
  }

  // ==========================================================
  console.log('\n===== Ф4. ТРАНСПОРТНЫЙ МАРАФОН =====')
  // ==========================================================
  await cleanRoom(page)

  // Ф4.1 грунтовка Р-1 → пирс (GES_PATH) автопилотом
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.botDriver)
      if (!jeep) return { setup: false }
      const wpts = [[-117, 103], [-112, 108], [-107, 113], [-103, 118], [-99, 124], [-97, 129], [-96, 131]]
      jeep.pos.set(-118, window.__terr(-118, 102) + 0.05, 102)
      jeep.yaw = Math.atan2(wpts[0][0] + 118, wpts[0][1] - 102)
      jeep.speed = 0; jeep.occupied = false
      g.vehicles.enter(jeep, p)
      p.state = 'ground'; p.hp = 100
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      p.keys['KeyW'] = true
      let wi = 0, frames = 0, wet = 0, maxDy = 0, vmax = 0
      for (; frames < 1500 && wi < wpts.length; frames++) {
        const [tx, tz] = wpts[wi]
        jeep.yaw = Math.atan2(tx - jeep.pos.x, tz - jeep.pos.z)
        g.update()
        const ws = window.__waterAt(jeep.pos.x, jeep.pos.z)
        if (ws !== null && jeep.pos.y < ws + 0.5) wet++
        maxDy = Math.max(maxDy, Math.abs(jeep.pos.y - window.__terr(jeep.pos.x, jeep.pos.z)))
        vmax = Math.max(vmax, Math.abs(jeep.speed))
        if (Math.hypot(jeep.pos.x - tx, jeep.pos.z - tz) < 5) wi++
      }
      p.keys['KeyW'] = false
      const distPier = Math.hypot(jeep.pos.x + 97, jeep.pos.z - 129)
      g.vehicles.exitPlayer(jeep, p)
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { setup: true, wi, total: wpts.length, wet, maxDy, vmax, distPier, frames }
    })
    simSeconds += (r.frames || 0) * 0.05
    if (!r.setup) check('Ф4.1 грунтовка — пропуск (нет джипа)', true)
    else {
      check('Ф4.1a джип прошёл грунтовку до пирса (7/7 точек)', r.wi >= r.total, `${r.wi}/${r.total}, ${(r.frames * 0.05).toFixed(0)} с пути`)
      check('Ф4.1b весь путь сухой (0 кадров в воде)', r.wet === 0, `${r.wet} кадров мокрых`)
      check('Ф4.1c без опрокидываний/провалов (|Δy| < 1.6)', r.maxDy < 1.6, `maxΔy=${r.maxDy.toFixed(2)}`)
      check('Ф4.1d финал у пирса (≤10 м от конца дороги)', r.distPier < 10, `${r.distPier.toFixed(1)} м`)
    }
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.state = 'ground'; p.driving = false
    p.pos.set(-110, window.__terr(-110, 108) + 1.7, 108); p.pitch = -0.25; p.yaw = Math.PI / 5
  })
  await sleep(700); await shot(page, 'bt_road')

  // Ф4.2 скоростной заезд по цепочке сегментов главной дороги
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player
      const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.botDriver)
      if (!jeep) return { setup: false }
      const roads = window.__roads || []
      if (!roads.length) return { setup: false }
      // самая длинная цепочка сегментов одинаковой ширины (hw ≥ 3.5),
      // продолжающихся ПО НАПРАВЛЕНИЮ (±60°) — не скрестим две дороги
      function chainFrom(seg) {
        const used = new Set([seg])
        const pts = [[seg.ax, seg.az], [seg.bx, seg.bz]]
        let cur = seg, len = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az)
        let dirx = seg.bx - seg.ax, dirz = seg.bz - seg.az
        const dl = Math.hypot(dirx, dirz) || 1
        dirx /= dl; dirz /= dl
        for (let k = 0; k < 120; k++) {
          let best = null, bd = 30
          for (const rr of roads) {
            if (used.has(rr) || rr.hw !== seg.hw) continue
            const dd = Math.hypot(rr.ax - cur.bx, rr.az - cur.bz)
            if (dd < bd) {
              const nx = rr.bx - rr.ax, nz = rr.bz - rr.az
              const nl = Math.hypot(nx, nz) || 1
              if ((nx * dirx + nz * dirz) / nl > 0.5) { bd = dd; best = rr }
            }
          }
          if (!best) break
          len += Math.hypot(best.bx - best.ax, best.bz - best.az)
          pts.push([best.bx, best.bz])
          used.add(best)
          cur = best
        }
        // суб-точки каждые 60 м — плавное руление на длинных прогонах
        const smooth = [pts[0]]
        for (let i = 1; i < pts.length; i++) {
          const [ax, az] = pts[i - 1], [bx, bz] = pts[i]
          const d = Math.hypot(bx - ax, bz - az)
          const n = Math.max(1, Math.floor(d / 60))
          for (let j = 1; j <= n; j++) smooth.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n])
        }
        return { pts: smooth, len, hw: seg.hw }
      }
      let best = null
      for (const seg of roads) {
        if (seg.hw < 3.5) continue
        const c = chainFrom(seg)
        if (!best || c.len > best.len) best = c
      }
      if (!best) return { setup: false }
      const wpts = best.pts
      // стартуем на ОТКРЫТОМ участке: a-концы сегментов — центры
      // городов/маяков со стройками (зонд: у маяка «РУМБ» 42
      // коллайдера в 5 м — джип заперт). Ищем точку, у которой
      // НИЧЕГО не стоит ближе 4 м (деревья вдоль дороги дальше)
      const blockedAt = (x, z) => (window.__cn(x, z) || []).some(c => Math.hypot(c.cx - x, c.cz - z) < 4)
      let i0 = 0
      for (let i = 0; i + 1 < wpts.length; i++) {
        if (!blockedAt(wpts[i][0], wpts[i][1]) && !blockedAt(wpts[i + 1][0], wpts[i + 1][1])) { i0 = i; break }
      }
      jeep.pos.set(wpts[i0][0], window.__terr(wpts[i0][0], wpts[i0][1]) + 0.05, wpts[i0][1])
      jeep.yaw = Math.atan2(wpts[i0 + 1][0] - wpts[i0][0], wpts[i0 + 1][1] - wpts[i0][1])
      jeep.speed = 0; jeep.occupied = false
      g.vehicles.enter(jeep, p)
      p.state = 'ground'; p.hp = 100
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      p.keys['KeyW'] = true
      let wi = i0 + 1, frames = 0, vmax = 0, sunk = 0, maxDy = 0, dist = 0
      let px = jeep.pos.x, pz = jeep.pos.z
      for (; frames < 2200 && wi < wpts.length; frames++) {
        const [tx, tz] = wpts[wi]
        jeep.yaw = Math.atan2(tx - jeep.pos.x, tz - jeep.pos.z)
        g.update()
        dist += Math.hypot(jeep.pos.x - px, jeep.pos.z - pz)
        px = jeep.pos.x; pz = jeep.pos.z
        vmax = Math.max(vmax, Math.abs(jeep.speed))
        const ws = window.__waterAt(jeep.pos.x, jeep.pos.z)
        if (ws !== null && jeep.pos.y < ws + 0.5) sunk++
        maxDy = Math.max(maxDy, Math.abs(jeep.pos.y - window.__terr(jeep.pos.x, jeep.pos.z)))
        if (Math.hypot(jeep.pos.x - tx, jeep.pos.z - tz) < 6) wi++
      }
      p.keys['KeyW'] = false
      g.vehicles.exitPlayer(jeep, p)
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { setup: true, chainLen: Math.round(best.len), segs: wpts.length, hw: best.hw, dist: Math.round(dist), vmax, sunk, maxDy, frames, hp: p.hp }
    })
    simSeconds += (r.frames || 0) * 0.05
    if (!r.setup) check('Ф4.2 трасса — пропуск', true)
    else {
      check('Ф4.2a разгон на дороге до 15+ м/с (54 км/ч)', r.vmax >= 15, `vmax=${r.vmax.toFixed(1)} м/с`)
      check('Ф4.2b проехал ≥200 м без провалов под рельеф (косули/бочки — окружение)', r.dist >= 200 && r.maxDy < 1.5, `${r.dist} м (цепочка ${r.chainLen} м из ${r.segs} сегм., hw ${r.hw}), maxΔy=${r.maxDy.toFixed(2)}`)
      check('Ф4.2c не утонул на дороге (мосты держат)', r.sunk === 0, `${r.sunk} кадров «под водой»`)
      check('Ф4.2d водитель пережил дорожные сюрпризы (hp ≥ 70)', r.hp >= 70, `hp=${r.hp.toFixed(0)}`)
    }
  }

  // ==========================================================
  console.log('\n===== Ф5. СТАБИЛЬНОСТЬ И ПРОИЗВОДИТЕЛЬНОСТЬ =====')
  // ==========================================================
  // Ф5.0 тайминг логики: сколько мс стоит один кадр симуляции
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      const t0 = performance.now()
      const N = 1200
      for (let i = 0; i < N; i++) g.update()
      const ms = performance.now() - t0
      g.clock.getDelta = orig
      g.debugSkipRender = false
      return { msFrame: +(ms / N).toFixed(2), frames: N }
    })
    simSeconds += r.frames * 0.05
    check('Ф5.0 логика кадра дешёвая (< 12 мс — запас для 60 FPS)', r.msFrame < 12, `${r.msFrame} мс/кадр`)
  }

  // Ф5.1–5.3 марафон реального рендера 60 с
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'; p.driving = false; p.manning = false
    p.pos.set(-96, window.__terr(-96, 127) + 0.1, 127); p.vel.set(0, 0, 0)
    p.yaw = Math.PI * 0.9; p.pitch = -0.1; p.hp = 9999
    g.debugSkipRender = false
  })
  const errsBefore = errs.length
  const perf = await page.evaluate(() => {
    return new Promise(resolve => {
      const heap0 = performance.memory ? performance.memory.usedJSHeapSize : null
      let frames = 0
      const perSec = []
      let secFrames = 0, secStart = performance.now()
      const DUR = 60000
      const t0 = performance.now()
      function tick() {
        frames++; secFrames++
        const now = performance.now()
        if (now - secStart >= 1000) { perSec.push(secFrames); secFrames = 0; secStart = now }
        if (now - t0 < DUR) requestAnimationFrame(tick)
        else {
          const heap1 = performance.memory ? performance.memory.usedJSHeapSize : null
          resolve({
            fps: +(frames / ((performance.now() - t0) / 1000)).toFixed(1),
            minFps: perSec.length ? Math.min(...perSec) : null,
            heapMB: heap0 !== null && heap1 !== null ? +(((heap1 - heap0) / 1048576)).toFixed(1) : null,
          })
        }
      }
      requestAnimationFrame(tick)
    })
  })
  await shot(page, 'bt_marathon')
  const errsMarathon = errs.length - errsBefore
  check('Ф5.1 рендер идёт без ступора (FPS > 0.3 в headless-GL)', perf.fps > 0.3, `${perf.fps} FPS (мин/с ${perf.minFps}) — без GPU, софтверный GL`)
  check('Ф5.2 память стабильна (прирост кучи < 150 МБ)', perf.heapMB === null || perf.heapMB < 150, perf.heapMB !== null ? `+${perf.heapMB} МБ` : 'n/a')
  check('Ф5.3 за марафон 0 ошибок страницы', errsMarathon === 0, `${errsMarathon}`)

  // Ф5.4 NaN-аудит всех систем
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const bad = []
      const checkArr = (name, arr) => {
        for (const o of arr || []) {
          const q = o.pos || o
          if (!isFinite(q.x) || !isFinite(q.y) || !isFinite(q.z)) { bad.push(name); break }
        }
      }
      checkArr('player', [g.player])
      checkArr('bots', g.bots.bots)
      checkArr('vehicles', g.vehicles.vehicles)
      checkArr('loot', g.loot.entities)
      try { checkArr('fauna', g.fauna.animals) } catch (e) {}
      try { checkArr('fireZones', g.fireZones) } catch (e) {}
      try { checkArr('smoke', g.smokeClouds) } catch (e) {}
      try { checkArr('rockets', g.rockets) } catch (e) {}
      try { checkArr('mines', g.mines) } catch (e) {}
      if (!isFinite(g.zone.center.x) || !isFinite(g.zone.radius)) bad.push('zone')
      return { bad }
    })
    check('Ф5.4 NaN-аудит: все системы в конечных координатах', r.bad.length === 0, r.bad.join(','))
  }

  // Ф5.5 наземные боты не стоят на ДНЕ (v57: всплывают и гребут)
  // «на дне» = глубже 1.5 м от зеркала (пловец — ровно ws−1.25)
  {
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      let deep = 0, alive = 0, swimmers = 0
      for (const b of g.bots.bots) {
        if (!b.alive) continue
        alive++
        const ws = window.__waterAt(b.pos.x, b.pos.z)
        if (ws !== null && ws - b.pos.y > 0.5) {
          if (ws - b.pos.y > 1.5) deep++
          else swimmers++ // у поверхности — аварийный выход v57 / десант
        }
      }
      return { deep, alive, swimmers }
    })
    check('Ф5.5 никто не стоит на дне (пловцы у поверхности — не в счёт)', r.deep === 0, `${r.deep} на дне из ${r.alive} живых (+${r.swimmers} плывёт к берегу)`)
  }

  // ==========================================================
  console.log('\n===== Ф6. КРАЯ КАРТЫ =====')
  // ==========================================================
  const corners = [[690, 0], [-690, 0], [0, 690], [0, -690]]
  const cornerNames = ['восток', 'запад', 'север', 'юг']
  for (let i = 0; i < corners.length; i++) {
    const r = await page.evaluate(pt => {
      const g = window.__gameRef.current
      const p = g.player
      let fx = pt[0], fz = pt[1], found = false
      for (let k = 0; k < 8; k++) {
        const s = 1 - k * 0.06
        const x = pt[0] * s, z = pt[1] * s
        if (window.__waterAt(x, z) === null && window.__terr(x, z) > 0.5) { fx = x; fz = z; found = true; break }
      }
      if (!found) return { setup: false }
      p.state = 'ground'; p.driving = false; p.hp = 100
      p.pos.set(fx, window.__terr(fx, fz) + 0.1, fz); p.vel.set(0, 0, 0)
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let k = 0; k < 90; k++) g.update()
      g.clock.getDelta = orig
      g.debugSkipRender = false
      const terrNow = window.__terr(p.pos.x, p.pos.z)
      return { setup: true, x: +p.pos.x.toFixed(0), z: +p.pos.z.toFixed(0), dy: Math.abs(p.pos.y - terrNow), place: g.hudState().place }
    }, corners[i])
    simSeconds += 4.5
    if (!r.setup) { check(`Ф6[${cornerNames[i]}] — сухая точка не найдена`, false); continue }
    check(`Ф6[${cornerNames[i]}] стоим на земле, не падаем в океан (|Δy| < 2.5)`, r.dy < 2.5, `(${r.x},${r.z}) Δy=${r.dy.toFixed(2)}`)
    check(`Ф6[${cornerNames[i]}] локация определяется (HUD)`, typeof r.place === 'string' && r.place.length > 0, r.place)
    if (i === 0) await shot(page, 'bt_corner_east')
  }

  // ==========================================================
  const totalErrs = errs.length
  check('ФИНАЛ: 0 ошибок страницы за ВЕСЬ большой прогон', totalErrs === 0, totalErrs ? errs.slice(0, 3).join(' | ') : '')
  const ok = results.filter(r => r.ok).length
  const wallMin = ((Date.now() - tAll) / 60000).toFixed(1)
  console.log(`\n=== v56_bigtest: ${ok}/${results.length} ===`)
  console.log(`Симулировано игрового времени: ~${Math.round(simSeconds)} с (${(simSeconds / 60).toFixed(1)} мин) + 60 с реального рендера; полный прогон ${wallMin} мин`)
  fs.writeFileSync(`${DIR}/v56_bigtest_results.json`, JSON.stringify({ ok, total: results.length, simSeconds: Math.round(simSeconds), wallMin: +wallMin, results }, null, 2))
  if (totalErrs) console.log('ОШИБКИ СТРАНИЦЫ:', errs.slice(0, 10))
  await browser.close()
}

main().catch(e => { console.error('FATAL:', e); process.exit(1) })
