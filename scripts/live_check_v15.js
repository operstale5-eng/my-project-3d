// ============================================================
// v15 «ШТУРМ»: живые проверки в браузере (Playwright).
// Страница A — с настоящим rAF (проверка самого React-цикла:
// замерзание при смене настроек, пауза останавливает мир).
// Страница B — rAF → no-op, кадры крутим вручную (детерминизм).
// Запуск: bun scripts/live_check_v15.js
// ============================================================

const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const URL = 'http://localhost:3000'

const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function startMatch(page) {
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) return game
    await page.waitForTimeout(500)
  }
  throw new Error('игра не создалась')
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const pageErrors = []

  // ==========================================================
  // СТРАНИЦА A: настоящий rAF — живой React-цикл
  // ==========================================================
  {
    const pageA = await browser.newPage({ viewport: { width: 1600, height: 900 } })
    pageA.on('pageerror', e => pageErrors.push('A: ' + String(e)))
    await pageA.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await pageA.waitForTimeout(3000)

    // ник для килл-фида
    await pageA.evaluate(() => { try { window.localStorage.setItem('br_nick', 'ШТУРМОВИК') } catch { } })
    const gA = await startMatch(pageA)
    console.log('A: игра создана, фаза:', gA.phase)

    // ---------- 1. ЦИКЛ ЖИВ (rAF тикает) ----------
    const t1 = await pageA.evaluate(() => window.__gameRef.current.matchTime)
    await pageA.waitForTimeout(900)
    const t2 = await pageA.evaluate(() => window.__gameRef.current.matchTime)
    check('игровой цикл живёт (rAF)', t2 > t1, `t ${t1.toFixed(2)} → ${t2.toFixed(2)}`)

    // ---------- 2. СМЕНА НАСТРОЕК НЕ ЗАМЕРАЖИВАЕТ ИГРУ (крит. фикс v15) ----------
    // ESC → пауза; двигаем ползунок чувствительности (setSettings!);
    // ESC → продолжаем. Старый код: после setSettings RAF-цикл умирал
    // НАВСЕГДА (effect пересоздавался, guard не давал запуститься)
    await pageA.keyboard.press('Escape')
    await pageA.waitForTimeout(300)
    const pausedNow = await pageA.evaluate(() =>
      (document.body.textContent || '').includes('ПАУЗА'))
    check('ESC открывает меню паузы', pausedNow)

    await pageA.evaluate(() => {
      const slider = document.querySelector('input[type="range"]')
      if (!slider) throw new Error('ползунок чувствительности не найден')
      // обход React value-tracker: прямой set затирает трекер, и
      // React считает, что значение НЕ менялось → onChange не зовётся.
      // Нативный сеттер прототипа обходит перехват — событие доезжает
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
      setter?.call(slider, '2.5')
      slider.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await pageA.waitForTimeout(500)
    const sensApplied = await pageA.evaluate(() => window.__gameRef.current.player.sensitivity)
    check('ползунок применил чувствительность к игроку', Math.abs(sensApplied - 2.5) < 0.01,
      `sens=${sensApplied}`)

    // продолжаем (ESC) и проверяем, что мир снова тикает
    await pageA.keyboard.press('Escape')
    await pageA.waitForTimeout(300)
    const t3 = await pageA.evaluate(() => window.__gameRef.current.matchTime)
    await pageA.waitForTimeout(900)
    const t4 = await pageA.evaluate(() => window.__gameRef.current.matchTime)
    check('ПОСЛЕ СМЕНЫ НАСТРОЕК ЦИКЛ ЖИВ (старый баг: замерзание)',
      t4 > t3, `t ${t3.toFixed(2)} → ${t4.toFixed(2)}`)

    // ---------- 3. ПАУЗА ОСТАНАВЛИВАЕТ МИР ----------
    await pageA.keyboard.press('Escape')
    await pageA.waitForTimeout(300)
    const tp1 = await pageA.evaluate(() => window.__gameRef.current.matchTime)
    await pageA.waitForTimeout(900)
    const tp2 = await pageA.evaluate(() => window.__gameRef.current.matchTime)
    check('на паузе мир ЗАМЕР (боты/зона не двигаются)', tp2 === tp1,
      `t ${tp1.toFixed(2)} → ${tp2.toFixed(2)}`)
    await pageA.keyboard.press('Escape')
    await pageA.waitForTimeout(300)
    const tp3 = await pageA.evaluate(() => window.__gameRef.current.matchTime)
    await pageA.waitForTimeout(900)
    const tp4 = await pageA.evaluate(() => window.__gameRef.current.matchTime)
    check('после продолжения мир снова тикает', tp4 > tp3)

    // ---------- 4. ПОЗЫВНОЙ + БОЕВОЙ ТОСТ (честный выстрел) ----------
    // Каменский мост: игрок и бот на палубе, 30 м между ними.
    // Транспорт убираем с линии огня — джипы спавнятся СЛУЧАЙНО,
    // в том числе прямо на палубе моста (заспавнившийся на пути
    // джип перехватывал пулю в OBB-тесте и «съедал» фраг)
    const killRes = await pageA.evaluate(() => {
      const g = window.__gameRef.current
      const out = { pn: g.pn(), feed: [], toasts: [] }
      const origFeed = g.callbacks.onKillFeed
      const origToast = g.callbacks.onEventToast
      g.callbacks.onKillFeed = e => { out.feed.push(e); origFeed?.(e) }
      g.callbacks.onEventToast = (t, s) => { out.toasts.push(t + '|' + s); origToast?.(t, s) }
      g.phase = 'playing'
      g.player.setState('ground')
      g.player.hp = 100
      g.player.inv.slots[0] = { weaponId: 'awm', mag: 5, att: [] }
      g.player.inv.activeSlot = 0
      const px = -315, pz = 290.8, py = 6.6
      const bx = px + 0.735 * 30, bz = pz - 0.678 * 30   // вдоль оси моста
      g.player.pos.set(px, py, pz)
      g.vehicles.vehicles.forEach((v, i) => { v.pos.set(5000 + i * 30, -60, 5000) })
      const bot = g.bots.bots.find(b => b.alive)
      bot.hp = 100; bot.vestLevel = 0; bot.helmetLevel = 0
      bot.pos.set(bx, py, bz)
      bot.state = 'camp'
      // lookDir = (-sin(yaw), sinP, -cos(yaw)) ∝ (dx, dz)
      const dx = bx - px, dz = bz - pz
      g.player.yaw = Math.atan2(-dx, -dz)
      g.player.pitch = -0.052 // ниже на величину отдачи АВМ (она до выстрела)
      out.fireRet = g.player.tryFire()
      out.botHp = bot.hp
      out.botAlive = bot.alive
      out.kills = g.player.stats.kills
      return out
    })
    check('позывной из меню доезжает до движка', killRes.pn === 'ШТУРМОВИК', `pn=${killRes.pn}`)
    check('бот убит выстрелом АВМ', !killRes.botAlive && killRes.kills === 1,
      `kills=${killRes.kills}, fire=${killRes.fireRet}, hp=${killRes.botHp}`)
    check('килл-фид: убийца — НИК, не «ВЫ»',
      killRes.feed.length === 1 && killRes.feed[0].killer === 'ШТУРМОВИК',
      killRes.feed[0] ? `killer=${killRes.feed[0].killer}` : 'нет записи')
    check('боевой тост «ПЕРВАЯ КРОВЬ» показан',
      killRes.toasts.some(t => t.startsWith('ПЕРВАЯ КРОВЬ')),
      `тосты: [${killRes.toasts.join('; ')}]`)

    // ДУБЛЬ: второй фраг в пределах 16 с (прицел выставляем ЗАНОВО —
    // отдача первого выстрела задрала ствол вверх)
    const dub = await pageA.evaluate(() => {
      const g = window.__gameRef.current
      const toasts = []
      const origToast = g.callbacks.onEventToast
      g.callbacks.onEventToast = (t, s) => { toasts.push(t); origToast?.(t, s) }
      g.matchTime += 5 // в окне серии
      g.player.fireCooldown = 0
      g.player.inv.slots[0].mag = 5
      g.player.pos.set(-315, 6.6, 290.8)
      g.vehicles.vehicles.forEach((v, i) => { v.pos.set(5000 + i * 30, -60, 5000) })
      const bx = -315 + 0.735 * 30, bz = 290.8 - 0.678 * 30
      const bot = g.bots.bots.find(b => b.alive)
      bot.hp = 100; bot.vestLevel = 0; bot.helmetLevel = 0
      bot.pos.set(bx, 6.6, bz)
      bot.state = 'camp'
      const dx = bx + 315, dz = bz - 290.8
      g.player.yaw = Math.atan2(-dx, -dz)
      g.player.pitch = -0.052 // ниже на величину отдачи АВМ (она до выстрела)
      g.player.tryFire()
      return { toasts, kills: g.player.stats.kills }
    })
    check('серия: второй фраг даёт тост «ДУБЛЬ»', dub.toasts.includes('ДУБЛЬ'),
      `тосты: [${dub.toasts.join(', ')}], kills=${dub.kills}`)

    await pageA.close()
  }

  // ==========================================================
  // СТРАНИЦА B: rAF → no-op, кадры вручную (детерминизм)
  // ==========================================================
  {
    const pageB = await browser.newPage({ viewport: { width: 1600, height: 900 } })
    pageB.on('pageerror', e => pageErrors.push('B: ' + String(e)))
    await pageB.addInitScript(() => { window.requestAnimationFrame = () => 0 })
    await pageB.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await pageB.waitForTimeout(3000)
    const gB = await startMatch(pageB)
    console.log('B: игра создана, фаза:', gB.phase)

    const frames = n => pageB.evaluate(n => {
      const g = window.__gameRef.current
      for (let i = 0; i < n; i++) g.update()
    }, n)

    await pageB.evaluate(() => {
      const g = window.__gameRef.current
      g.debugSkipRender = true
      g.clock.getDelta = () => 1 / 60
      g.phase = 'playing'
      g.player.setState('ground')
      g.player.hp = 100
      g.player.stamina = 100
      g.zone.radius = 5000
      g.zone.state = 'waiting'
      g.zone.timer = 999
      // ферма «Заречье» — плоская суша
      g.player.pos.set(40, 20, 180)
      g.player.keys = { ShiftLeft: true, KeyW: true }
      g.player.yaw = Math.PI // бежим в +Z
    })

    // ---------- 5. ВЫНОСЛИВОСТЬ: спринт вживую ----------
    await frames(30) // приземлились
    const p0 = await pageB.evaluate(() => {
      const p = window.__gameRef.current.player.pos
      return { x: p.x, z: p.z }
    })
    await frames(120) // 2 секунды бега
    const runRes = await pageB.evaluate(p0 => {
      const g = window.__gameRef.current
      const p = g.player.pos
      return {
        stamina: g.player.stamina,
        sprinting: g.player.sprinting,
        moved: Math.hypot(p.x - p0.x, p.z - p0.z),
        hudStamina: g.hudState().stamina,
      }
    }, p0)
    check('спринт вживую тратит выносливость (2 с ≈ −18)', runRes.stamina < 85 && runRes.stamina > 60,
      `stamina=${runRes.stamina.toFixed(1)}`)
    check('HUD сообщает выносливость', typeof runRes.hudStamina === 'number' && runRes.hudStamina < 85,
      `hud.stamina=${runRes.hudStamina}`)
    check('спринт реально быстрее (≈8.6 м/с)', runRes.moved > 14 && runRes.moved < 20,
      `пробежал ${runRes.moved.toFixed(1)} м за 2 с`)

    await frames(650) // ~11 с — исчерпание (потом немного регена)
    const drained = await pageB.evaluate(() => {
      const g = window.__gameRef.current
      return { st: g.player.stamina, sprint: g.player.sprinting }
    })
    check('выносливость исчерпана — спринт отключился (Shift зажат, блок до 25%)',
      !drained.sprint && drained.st < 25, `stamina=${drained.st.toFixed(1)}, sprint=${drained.sprint}`)

    // ---------- 6. ТУМАН: plumbing ----------
    await pageB.evaluate(() => {
      const g = window.__gameRef.current
      g.player.keys = {}
      g.weather.foggy = true
      g.bots.detectMul = 0.45
      g.scene.fog.near = 22
      g.scene.fog.far = 250
    })
    await frames(2)
    const fogRes = await pageB.evaluate(() => {
      const g = window.__gameRef.current
      const h = g.hudState()
      return { fog: h.fog, nick: h.nick, far: g.scene.fog.far }
    })
    check('флаг тумана доезжает до HUD', fogRes.fog === true)
    check('HUD несёт ник', typeof fogRes.nick === 'string' && fogRes.nick.length > 0, `nick=${fogRes.nick}`)
    check('дальность тумана 250 м', fogRes.far === 250)

    // ---------- 7. НАЕЗД: по земле работает, сквозь палубу — нет ----------
    const roRes = await pageB.evaluate(() => {
      const g = window.__gameRef.current
      const hit = []
      const orig = g.vehicles.hooks.onRunOver
      g.vehicles.hooks.onRunOver = (b, d, byP) => { hit.push({ name: b.name, y: b.pos.y }); orig?.(b, d, byP) }
      g.player.keys = {}
      // (а) обычный наезд: бот перед джипом на земле
      const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed)
      const botRoad = g.bots.bots.find(b => b.alive)
      botRoad.hp = 100; botRoad.vestLevel = 0; botRoad.helmetLevel = 0
      botRoad.pos.set(jeep.pos.x + Math.sin(jeep.yaw) * 1.5, jeep.pos.y, jeep.pos.z + Math.cos(jeep.yaw) * 1.5)
      botRoad.state = 'camp'
      jeep.speed = 10; jeep.occupied = false; jeep.destroyed = false
      g.vehicles.update(0.05, g.player, g.bots.bots)
      const roadHit = hit.length > 0
      // (б) вертикаль: катер в глубокой воде под Каменским мостом,
      // бот «на палубе» (y=7) и пловец в воде (y=0.2)
      hit.length = 0
      const boat = g.vehicles.vehicles.find(v => v.kind === 'boat' && !v.destroyed)
      const bDeck = g.bots.bots.find(b => b.alive && b !== botRoad)
      const bWater = g.bots.bots.find(b => b.alive && b !== botRoad && b !== bDeck)
      let deckHit = null
      let waterHit = null
      if (boat && bDeck && bWater) {
        boat.pos.set(-292, 0.15, 317)
        boat.yaw = 2.32
        boat.speed = 10; boat.occupied = false; boat.destroyed = false
        bDeck.pos.set(-291.5, 7.0, 317); bDeck.state = 'camp'
        bWater.pos.set(-292.6, 0.2, 317.4); bWater.state = 'camp'
        g.vehicles.update(0.05, g.player, g.bots.bots)
        deckHit = hit.some(h => h.y > 5)
        waterHit = hit.some(h => h.y < 1)
      }
      return { roadHit, deckHit, waterHit }
    })
    check('наезд по земле работает (регресс)', roRes.roadHit)
    check('катер ПОД мостом не сбивает бота НА палубе', roRes.deckHit === false,
      `deckHit=${roRes.deckHit}`)
    // (контроль «катер сбивает пловца» покрыт юнит-тестом §4: в браузере
    //  катер у моста тормозится об ОПОРУ до порога 5 м/с — это честное
    //  поведение физики, а не баг наезда)

    // ---------- 8. СКРИНШОТЫ (рендер включаем) ----------
    await pageB.evaluate(() => {
      const g = window.__gameRef.current
      g.debugSkipRender = false
      g.player.stamina = 38
      g.player.inv.grenades = 2
      g.player.pos.set(40, 18.5, 180)
      g.player.yaw = Math.PI * 0.75
      g.player.pitch = -0.03
    })
    await frames(5)
    await pageB.waitForTimeout(300)
    await pageB.screenshot({ path: 'download/v15_stamina.png' })

    // тост + килл-фид с ником
    await pageB.evaluate(() => {
      const g = window.__gameRef.current
      g.callbacks.onEventToast?.('ДУБЛЬ', '2 фрага за 16 секунд')
      g.callbacks.onKillFeed?.({ killer: g.pn(), victim: 'ПАНТЕРА', weapon: 'АВМ-М «АРКТИКА»', t: performance.now() })
    })
    await pageB.waitForTimeout(250)
    await pageB.screenshot({ path: 'download/v15_toast.png' })
    await pageB.waitForTimeout(2800) // тост истёк

    // туман: игрок на Каменском мосту
    await pageB.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-315, 7.2, 290.8)
      g.player.yaw = 2.316 // вдоль моста
      g.player.pitch = -0.05
      g.weather.foggy = true
      g.bots.detectMul = 0.45
      g.scene.fog.near = 22
      g.scene.fog.far = 250
      g.player.stamina = 100
    })
    await frames(8)
    await pageB.waitForTimeout(300)
    await pageB.screenshot({ path: 'download/v15_fog.png' })

    await pageB.close()
  }

  await browser.close()

  if (pageErrors.length) {
    console.log('\nОШИБКИ СТРАНИЦ:')
    for (const e of pageErrors) console.log('  ' + e.slice(0, 200))
  } else {
    console.log('\nошибок страниц нет')
  }
  const bad = results.filter(r => !r.ok).length
  console.log(bad === 0 ? '\nВСЕ LIVE-ПРОВЕРКИ v15 ПРОШЛИ ✓' : `\n✗ ПРОВАЛЕНО: ${bad}`)
  process.exit(bad === 0 ? 0 : 1)
}

main().catch(e => { console.error(e); process.exit(1) })
