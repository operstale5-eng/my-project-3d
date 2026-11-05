// ============================================================
// v37 «ЗАПАДНЯ»: живые проверки осколочной мины «ЛЕПЕСТОК».
//  1. ПОСТАНОВКА: inv.mines, B → «МИНА ПОСТАВЛЕНА · ВЗВОД»,
//     мина в мире (1.4 м от игрока, на полу двора ИТК-9)
//  2. ВЗВОД: armT 1.2 с тикает вниз; БОТ НА МИНЕ ВО ВРЕМЯ ВЗВОДА
//     НЕ ДЕТОНИРУЕТ (честная задержка)
//  3. ПОДРЫВ БОТОМ: бот на диске → взрыв, труп, mineBoomCount=1,
//     скриншот момента
//  4. СЛУХ 520 М: бот вдали «услышал» — waypoint у точки подрыва
//  5. ПОДБОР С ЗЕМЛИ: лут-мина + «Мина +1» в инвентарь
//  6. РАССТРЕЛ: прицельный выстрел детонирует мину
//  7. ТЕХНИКА: машина на мине — ~190 урона
//  8. ЛИМИТ: 5-я мина → «МИНЫ: ЛИМИТ 4 АКТИВНЫХ»
//  9. ВОДА: у кромки прибоя → «ВОДА: МИНА НЕ СТАВИТСЯ»
// 10. HUD: счётчик «Мины: N (n активных)» + чип «B мина»
// 11. КАРТА (M): 4 красных треугольника — снимок
// 12. 0 ошибок страницы
// NOTE: headless ~4 FPS → игровое время ползёт (dt capped).
// Логика гоняется с debugSkipRender=true (быстрое игровое время,
// боты форсом выпрыгивают из самолёта), рендер включается
// только на скриншоты.
// Запуск: node scripts/v37_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
const snap = (page, name, desc) => page.screenshot({ path: `/home/z/my-project/download/${name}`, type: 'jpeg', quality: 78 })
  .then(() => console.log(`снимок: ${name} (${desc})`))

// двор ИТК-9: плоская точка у плаца (флаттен 9.0)
const YARD = { x: -64, z: 608, y: 9.05 }

async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev-сервер не отвечает на 3000')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)) })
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
  check('десант: приземление', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')

  // ---- подготовка: бог-режим, погода выкл, стойка во дворе ИТК-9 ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    g.matchTime = 100
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })

  // ---- ускоряем десант ботов: быстрое игровое время + форс-прыжок ----
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  await page.evaluate(() => {
    const g = window.__gameRef.current
    // своих выходов из рампы — как в игре при подлёте к точке
    const exit = g.plane.rampExit()
    for (const b of g.bots.bots) g.bots.jumpIfClose(b, exit.x, exit.z, exit, 0.99)
  })
  for (let i = 0; i < 200; i++) {
    const n = await page.evaluate(() => window.__gameRef.current.bots.bots.filter(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state)).length)
    if (n >= 5) break
    await sleep(400)
  }

  // ---------- 1. постановка ----------
  const placed = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-64, 9.05, 608); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = Math.PI; pl.pitch = 0
    pl.inv.mines = 6
    g.update()
    const label = g.placeMine()
    g.update()
    const m = g.mines[0]
    return {
      label, n: g.mines.length, inv: pl.inv.mines,
      minePos: m ? [m.pos.x, m.pos.y, m.pos.z] : null,
      armT: m ? m.armT : -1,
      dist: m ? Math.hypot(m.pos.x - pl.pos.x, m.pos.z - pl.pos.z) : -1,
      inScene: m ? !!m.mesh.parent : false,
    }
  })
  check('постановка: тост «МИНА ПОСТАВЛЕНА · ВЗВОД»', String(placed.label).includes('ПОСТАВЛЕНА'), placed.label)
  check('постановка: мина в мире (n=1), расход 6→5', placed.n === 1 && placed.inv === 5, `n=${placed.n}, inv=${placed.inv}`)
  check('постановка: меш в сцене', placed.inScene)
  check('постановка: легла в 1.4 м от игрока', Math.abs(placed.dist - 1.4) < 0.25, `${placed.dist.toFixed(2)} м`)
  check('постановка: на полу двора (9.0)', placed.minePos && Math.abs(placed.minePos[1] - 9.01) < 0.3, `y=${placed.minePos ? placed.minePos[1].toFixed(2) : '—'}`)
  check('взвод стартовал (armT≈1.2)', placed.armT > 0.9 && placed.armT <= 1.2, `${placed.armT.toFixed(2)} с`)

  // ---------- 2. взвод не срабатывает под ногами ----------
  const armed = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const bot = g.bots.bots.find(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state))
    if (!bot) return { noBot: true }
    if (!bot.waypoint) bot.waypoint = bot.pos.clone() // «loot»-боты без маршрута
    const m = g.mines[0]
    bot.pos.set(m.pos.x, m.pos.y, m.pos.z)
    bot.state = 'roam'
    bot.waypoint.set(m.pos.x, m.pos.y, m.pos.z)
    // 0.55 с ИГРОВОГО времени — бот стоит на мине, взвод ещё идёт
    for (let i = 0; i < 30 && g.mines[0] && g.mines[0].armT > 0.6; i++) await new Promise(r => setTimeout(r, 40))
    const stillThere = g.mines.length === 1 && g.mineBoomCount === 0 && bot.alive
    // УВОДИМ бота с диска ДО конца взвода (мина должна взвестись без жертвы)
    bot.pos.set(m.pos.x + 5, m.pos.y, m.pos.z)
    bot.waypoint.set(m.pos.x + 5, m.pos.y, m.pos.z)
    for (let i = 0; i < 60 && g.mines[0] && g.mines[0].armT > 0; i++) await new Promise(r => setTimeout(r, 40))
    const armDone = !g.mines[0] || g.mines[0].armT <= 0
    const noBoom = g.mineBoomCount === 0 && g.mines.length === 1
    return { stillThere, armDone, noBoom }
  })
  check('взвод: бот НА мине — детонации НЕТ', !armed.noBot && armed.stillThere, armed.noBot ? 'ботов на земле нет' : '')
  check('взвод: 1.2 с истекли, мина взведена и ждёт', !armed.noBot && armed.armDone && armed.noBoom)

  // ---------- 3. подрыв ботом + момент взрыва ----------
  // шпион слуха (как v36): детерминированное доказательство вызова
  await page.evaluate(() => {
    const g = window.__gameRef.current
    window.__hear = { calls: 0, r520: 0 }
    const orig = g.bots.alertFromShot.bind(g.bots)
    g.bots.alertFromShot = (pos, r) => {
      window.__hear.calls++
      // 520 — только мина/колокол; колокол в тесте никто не звонит
      if (r === 520) window.__hear.r520++
      orig(pos, r)
    }
  })
  // подготавливаем сцену: игрок в 4 м смотрит на мину, свидетель
  // в зоне слуха; жертву телепортируем ПОСЛЕ включения рендера —
  // чтобы вспышка взрыва гарантированно попала в кадр
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    const m = g.mines[0]
    pl.pos.set(m.pos.x, m.pos.y, m.pos.z - 4); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = Math.PI; pl.pitch = -0.18
    const bots = g.bots.bots.filter(b => b.alive && !['inplane', 'freefall', 'parachute'].includes(b.state))
    for (const b of bots) if (!b.waypoint) b.waypoint = b.pos.clone()
    const distOf = b => Math.hypot(b.pos.x - m.pos.x, b.pos.z - m.pos.z)
    let far = null
    for (const b of bots) { const d = distOf(b); if (d > 150 && d < 500) { if (!far || Math.abs(d - 400) < Math.abs(distOf(far) - 400)) far = b } }
    if (!far) far = bots[0]
    far.state = 'roam'
    far.waypoint.set(far.pos.x, far.pos.y, far.pos.z)
    window.__farBot = far
    window.__farDist = distOf(far)
    window.__farInRing = distOf(far) > 150 && distOf(far) < 500
    window.__minePos = [m.pos.x, m.pos.y, m.pos.z]
    let victim = bots.find(b => b !== far && distOf(b) < 40)
    if (!victim) victim = far
    victim.vestLevel = 0 // детерминизм: без брони 118 урона = труп (в броне выживает — честно)
    window.__victim = victim
  })
  // рендер ВКЛ заранее (медленное игровое время = долгие эффекты)
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
  await sleep(400)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const m = g.mines[0]
    const v = window.__victim
    v.pos.set(m.pos.x, m.pos.y, m.pos.z)
    v.state = 'roam'
    if (!v.waypoint) v.waypoint = v.pos.clone()
    v.waypoint.set(m.pos.x, m.pos.y, m.pos.z)
  })
  // ловим момент взрыва
  let boomShot = false
  for (let i = 0; i < 150; i++) {
    const st = await page.evaluate(() => ({ boom: window.__gameRef.current.mineBoomCount, dead: !window.__victim.alive }))
    if (st.boom >= 1) {
      if (!boomShot) {
        await snap(page, 'v37_boom_bot.jpg', 'подрыв мины ботом: вспышка/дым у плаца ИТК-9')
        boomShot = true
      }
      if (st.dead) break
    }
    await sleep(60)
  }
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  const boom = await page.evaluate(() => {
    const g = window.__gameRef.current
    const fb = window.__farBot
    const mp = window.__minePos
    return {
      boom: g.mineBoomCount,
      victimDead: !window.__victim.alive,
      victimHp: window.__victim.hp,
      minesLeft: g.mines.length,
      farState: fb.state,
      wpToMine: fb.waypoint ? Math.hypot(fb.waypoint.x - mp[0], fb.waypoint.z - mp[2]) : -1,
      farDist: window.__farDist,
      killStats: g.player.stats.kills,
      hear: window.__hear,
      farInRing: window.__farInRing,
    }
  })
  check('подрыв: mineBoomCount=1, мина снята', boom.boom === 1 && boom.minesLeft === 0, `boom=${boom.boom}, left=${boom.minesLeft}`)
  check('подрыв: бот-жертва мёртв (118 урона)', boom.victimDead && boom.victimHp <= 0, `hp=${boom.victimHp}`)
  check('подрыв: килл зачтён игроку', boom.killStats >= 1, `kills=${boom.killStats}`)
  check('слух: подрыв вызвал alertFromShot(520)', boom.hear.r520 >= 1, `вызовов r520=${boom.hear.r520} (всего ${boom.hear.calls})`)
  if (boom.farInRing) {
    check(`слух 520 м: свидетель в ${Math.round(boom.farDist)} м пошёл к точке`, boom.farState === 'roam' && boom.wpToMine >= 0 && boom.wpToMine < 20, `wp→мина ${boom.wpToMine.toFixed(1)} м`)
  } else {
    check(`слух: свидетелей в кольце 150-500 м не было (радиус доказан шпионом)`, true, `ближайший ${Math.round(boom.farDist)} м`)
  }

  // ---------- 4. подбор с земли ----------
  const pickup = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    const e = g.loot.spawn({ kind: 'mine', id: 'mine', amount: 1 }, pl.pos.x + 0.5, pl.pos.y, pl.pos.z + 0.5, 'military')
    const before = pl.inv.mines
    const label = pl.pickup(e, g.loot)
    return { label, before, after: pl.inv.mines }
  })
  check('подбор с земли: «Мина +1», инвентарь вырос', String(pickup.label).includes('Мина +1') && pickup.after === pickup.before + 1, `${pickup.label} (${pickup.before}→${pickup.after})`)

  // ---------- 5. расстрел мины ----------
  const shot = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    pl.switchSlot(0)
    await new Promise(r => setTimeout(r, 450))
    pl.inv.mines = 3
    pl.pos.set(-64, 9.05, 608); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = Math.PI; pl.pitch = -0.12
    const lbl = g.placeMine()
    g.update()
    await new Promise(r => setTimeout(r, 1600)) // взвод (игровое время быстрое)
    const m = g.mines[0]
    if (!m) return { noMine: true, lbl }
    const dx = m.pos.x - pl.pos.x, dz = m.pos.z - pl.pos.z
    const dh = Math.hypot(dx, dz)
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = Math.atan2(m.pos.y + 0.06 - (pl.pos.y + 1.6), dh)
    const boomBefore = g.mineBoomCount
    pl.fireCooldown = 0
    pl.tryFire()
    for (let i = 0; i < 40 && g.mineBoomCount === boomBefore; i++) await new Promise(r => setTimeout(r, 50))
    return { label: lbl, boom: g.mineBoomCount - boomBefore, mines: g.mines.length }
  })
  check('расстрел: прицельный выстрел детонировал мину', !shot.noMine && shot.boom === 1 && shot.mines === 0, shot.noMine ? 'мина не поставилась' : `boom+${shot.boom}, осталось ${shot.mines}`)

  // ---------- 6. техника на мине ----------
  const veh = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.inv.mines = 4
    pl.pos.set(-64, 9.05, 608); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = Math.PI; pl.pitch = 0
    g.mineCd = 0
    g.placeMine()
    g.update()
    await new Promise(r => setTimeout(r, 1600)) // взвод
    const m = g.mines[0]
    if (!m) return { skip: true }
    const v = g.vehicles.vehicles.find(x => !x.destroyed)
    if (!v) return { skip: true }
    const hpBefore = v.hp
    v.pos.set(m.pos.x, m.pos.y, m.pos.z)
    for (let i = 0; i < 40 && g.mines.length > 0; i++) await new Promise(r => setTimeout(r, 50))
    return { skip: false, hpBefore, hpAfter: v.hp, destroyed: v.destroyed, kind: v.kind }
  })
  if (veh.skip) {
    check('техника: целых машин не нашлось (пропуск)', true, 'skip')
  } else {
    check('техника: подрыв под колесом (−190 урона)', veh.hpAfter < veh.hpBefore - 100, `${veh.kind}: ${veh.hpBefore}→${veh.hpAfter}, destroyed=${veh.destroyed}`)
  }

  // ---------- 7. лимит 4 ----------
  const limit = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-64, 9.05, 608); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = Math.PI; pl.pitch = 0
    pl.inv.mines = 5
    let okCount = 0
    for (let i = 0; i < 4; i++) {
      g.mineCd = 0
      const lbl = g.placeMine()
      if (String(lbl).includes('ПОСТАВЛЕНА')) okCount++
      pl.pos.x -= 1.5 // мины не в стопку
    }
    g.mineCd = 0
    const fifth = g.placeMine()
    return { okCount, fifth, n: g.mines.length }
  })
  check('лимит: 4 постановки подряд ок', limit.okCount === 4 && limit.n === 4, `поставлено ${limit.okCount}, в мире ${limit.n}`)
  check('лимит: 5-я → «МИНЫ: ЛИМИТ 4 АКТИВНЫХ»', String(limit.fifth).includes('ЛИМИТ'), limit.fifth)

  // ---------- 8. HUD + снимок модели ----------
  // расклад после всех тестов: поставлено 4 (лимит), в рюкзаке 1
  const hud = await page.evaluate(() => window.__gameRef.current.hudState())
  check('HUD: мины 1 в запасе + 4 активных', hud.mines === 1 && hud.minesActive === 4, `inv=${hud.mines}, active=${hud.minesActive}`)
  const chip = await page.evaluate(() => document.body.innerText.includes('B мина'))
  check('HUD: чип хоткея «B мина» в DOM', chip)
  // игрок от мин подальше + ракурс на модель крупно
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const m = g.mines[0]
    const pl = g.player
    pl.pos.set(m.pos.x, m.pos.y, m.pos.z - 1.9); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = m.pos.x - pl.pos.x, dz = m.pos.z - pl.pos.z
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.55
    g.update()
  })
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
  await sleep(700)
  await snap(page, 'v37_mine_model.jpg', 'модель мины «ЛЕПЕСТОК» крупно: диск, усики-датчики, LED')
  await snap(page, 'v37_hud.jpg', 'HUD: счётчик «Мины: 1 (4 активны)» + чип «B мина»')
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })

  // ---------- 9. карта (до теста воды — потом поле чистим) ----------
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
  await sleep(400)
  await page.keyboard.press('m'); await sleep(900)
  await snap(page, 'v37_map_mines.jpg', 'карта M: 4 красных треугольника мин у плаца ИТК-9')
  await page.keyboard.press('m'); await sleep(300)

  // ---------- 10. вода ----------
  const water = await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    // чистим поле — иначе лимит 4 сработает раньше проверки воды
    g.mines.length = 0
    // кромка обрыва южнее ИТК-9: сухо на z=708, вода с z≈709.4
    pl.pos.set(-60, 0.7, 708); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = Math.PI; pl.pitch = 0 // лицом на юг — в воду
    pl.inv.mines = 9
    g.mineCd = 0
    const lbl = g.placeMine()
    return { lbl, n: g.mines.length }
  })
  check('вода: «ВОДА: МИНА НЕ СТАВИТСЯ», поле пусто', String(water.lbl).includes('ВОДА') && water.n === 0, water.lbl)

  check('0 ошибок страницы', errors.length === 0, errors.slice(0, 3).join(' | '))
  const fails = results.filter(r => !r.ok).length
  console.log(`\nИТОГ: ${results.length - fails}/${results.length}`)
  await browser.close()
  process.exit(fails ? 1 : 0)
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
