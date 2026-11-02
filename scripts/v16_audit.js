// ============================================================
// v16 АУДИТ: живые проверки в браузере (Playwright, rAF живой).
// 1) Мост: пешая прогулка вдоль палубы — профиль ДОЛЖЕН быть
//    плавным (нет «ступеней» > 0.3 м между сэмплами)
// 2) Лестница на 2 этаж: подъём по ступеням — в конце стоим
//    на перекрытии (baseY + 3.2), не проваливаемся
// 3) ФПС после минуты игры
// 4) Ошибки страницы
// Скриншоты — в download/v16_*.png для визуальной проверки VLM
// Запуск: bun scripts/v16_audit.js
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
  const pageErrors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text().slice(0, 200)) })

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(4000)

  // старт матча
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  let game = null
  for (let i = 0; i < 120; i++) {
    game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) break
    await page.waitForTimeout(500)
  }
  if (!game) throw new Error('игра не создалась')
  console.log('игра создана, фаза:', game.phase)

  // ---------- скриншот салона самолёта ----------
  await page.waitForTimeout(1200)
  await page.screenshot({ path: 'download/v16_plane.png' })

  // ---------- прыжок + парашют ----------
  await page.keyboard.press('KeyF')
  await page.waitForTimeout(400)
  const st1 = await page.evaluate(() => window.__gameRef.current.player.state)
  check('прыжок с рампы → freefall', st1 === 'freefall', st1)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'download/v16_freefall.png' })
  // ждём приземления (авто-парашют на ~85 м)
  let landed = false
  for (let i = 0; i < 100; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') { landed = true; break }
    await page.waitForTimeout(300)
  }
  check('приземление (авто-парашют)', landed)
  await page.screenshot({ path: 'download/v16_landed.png' })

  // ============================================================
  // ТЕСТ 1: МОСТ КАМЕНСКИЙ — плавность палубы при ходьбе
  // ============================================================
  {
    // телепорт на южный въезд (s=7 от начала)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.debugSkipRender = false
      g.player.pos.set(-446.9, 4.5, 412.5)
      g.player.setState('ground')
      g.player.grounded = true
      g.player.vel.set(0, 0, 0)
      g.player.hp = 100
      // yaw вдоль оси моста к северному концу
      g.player.yaw = Math.atan2(0.751, 0.660) // = atan2(-ux, -uz) для ux=−0.751? считаем ниже
      g.player.pitch = 0
    })
    // ось моста: from (-446.9,412.5) to (-183.1,169.0) → ux=(‑0.704? ) уточним вживую:
    await page.evaluate(() => {
      const g = window.__gameRef.current
      // пойдём к северному въезду: (−183.1, 169.0)
      const dx = -183.1 - g.player.pos.x
      const dz = 169.0 - g.player.pos.z
      g.player.yaw = Math.atan2(-dx, -dz)
    })
    await page.waitForTimeout(300)
    // walk: держим W, сэмплы позиции каждые 120 мс
    await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = true })
    const samples = []
    for (let i = 0; i < 50; i++) {
      await page.waitForTimeout(120)
      const p = await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        return { x: pl.pos.x, y: pl.pos.y, z: pl.pos.z }
      })
      samples.push(p)
    }
    await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = false })
    // прогресс вдоль моста: проекция на ось
    const ax = -183.1 - -446.9, az = 169.0 - 412.5
    const alen = Math.hypot(ax, az)
    const ux = ax / alen, uz = az / alen
    let maxStep = 0
    let maxStepAt = 0
    let onDeck = 0
    for (let i = 1; i < samples.length; i++) {
      const dy = Math.abs(samples[i].y - samples[i - 1].y)
      const dHor = Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z)
      if (dHor > 0.05 && dy > maxStep) { maxStep = dy; maxStepAt = i }
    }
    for (const s of samples) {
      const sAlong = (s.x - -446.9) * ux + (s.z - 412.5) * uz
      const pOff = Math.abs((s.x - -446.9) * -uz + (s.z - 412.5) * ux)
      if (sAlong > 26 && sAlong < 348 && pOff < 4.6 && s.y > 3) onDeck++
    }
    const endProj = (samples[samples.length - 1].x - -446.9) * ux + (samples[samples.length - 1].z - 412.5) * uz
    check('мост: прошли вдоль палубы (>200 м из 374)', endProj > 200, `прошли ${endProj.toFixed(0)} м`)
    check('мост: палуба ПЛАВНАЯ (нет ступеней > 0.3 м)', maxStep <= 0.3,
      `макс. скачок ${maxStep.toFixed(2)} м между сэмплами (шаг ~0.66 м)`)
    check('мост: сэмплов на палубе в пролёте', onDeck > 10, `${onDeck}`)
    console.log('  профиль:', samples.filter((_, i) => i % 5 === 0).map(s => s.y.toFixed(2)).join(' → '))

    // скриншоты: середина пролёта
    await page.screenshot({ path: 'download/v16_bridge_mid.png' })
    // смотрим вниз на палубу
    await page.evaluate(() => { window.__gameRef.current.player.pitch = -0.9 })
    await page.waitForTimeout(200)
    await page.screenshot({ path: 'download/v16_bridge_deck.png' })
    await page.evaluate(() => { window.__gameRef.current.player.pitch = 0 })
  }

  // ============================================================
  // ТЕСТ 2: ЛЕСТНИЦА НА 2 ЭТАЖ (КАМЕНКА, twostory)
  // ============================================================
  {
    // телепорт к основанию лестницы ВНУТРИ дома
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-466.3, 8.0, 513.8)   // stairX, baseY, stairZ
      g.player.setState('ground')
      g.player.grounded = true
      g.player.vel.set(0, 0, 0)
      g.player.hp = 100
      g.player.yaw = 0 // лицом на север (лестница идёт на 'n')
      g.player.pitch = 0
    })
    await page.waitForTimeout(200)
    const y0 = await page.evaluate(() => window.__gameRef.current.player.pos.y)
    // подъём: шагами по 400 мс, всего 4 с (10 ступеней + выход)
    await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = true })
    const stairSamples = []
    for (let i = 0; i < 16; i++) {
      await page.waitForTimeout(300)
      const p = await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        return { y: pl.pos.y, state: pl.state }
      })
      stairSamples.push(p)
    }
    await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = false })
    const yFinal = stairSamples[stairSamples.length - 1].y
    const yStable = stairSamples.slice(-6).every(s => Math.abs(s.y - yFinal) < 0.35)
    const onFloor2 = Math.abs(yFinal - (8.0 + 3.2)) < 0.6
    check('лестница: поднялись на 2 этаж (y ≈ 11.2)', onFloor2, `y: ${y0.toFixed(2)} → ${yFinal.toFixed(2)}`)
    check('лестница: НЕ проваливаемся сквозь перекрытие', yStable && stairSamples[stairSamples.length - 1].state === 'ground',
      `последние: ${stairSamples.slice(-4).map(s => s.y.toFixed(2)).join(', ')}`)
    // стоим на 2 этаже ещё 2 с — пола не теряем
    await page.waitForTimeout(2000)
    const yAfter = await page.evaluate(() => window.__gameRef.current.player.pos.y)
    check('лестница: пол 2 этажа держит (2 с стоя)', Math.abs(yAfter - 11.2) < 0.7, `y=${yAfter.toFixed(2)}`)
    await page.screenshot({ path: 'download/v16_floor2.png' })
    // прыжок на месте на 2 этаже
    await page.evaluate(() => { window.__gameRef.current.player.keys['Space'] = true })
    await page.waitForTimeout(600)
    await page.evaluate(() => { window.__gameRef.current.player.keys['Space'] = false })
    await page.waitForTimeout(800)
    const yJump = await page.evaluate(() => window.__gameRef.current.player.pos.y)
    check('лестница: прыжок на 2 этаже не проваливает', Math.abs(yJump - 11.2) < 0.9, `y=${yJump.toFixed(2)}`)
  }

  // ============================================================
  // ТЕСТ 3: ФПС через минуту игры + ошибки
  // ============================================================
  await page.waitForTimeout(3000)
  const fps = await page.evaluate(() => window.__gameRef.current.hudState().fps)
  check('ФПС ≥ 25 (headless chromium, software GL)', fps >= 25, `fps=${fps}`)
  const aliveN = await page.evaluate(() => window.__gameRef.current.bots.aliveCount())
  console.log(`  живых ботов: ${aliveN}/29`)
  check('ошибок страницы нет', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | ') || 'чисто')

  await browser.close()

  const fails = results.filter(r => !r.ok).length
  console.log(`\n=== ИТОГ: ${results.length - fails}/${results.length} проверок пройдено ===`)
  process.exit(fails > 0 ? 1 : 0)
}

main().catch(e => { console.error('FATAL', e); process.exit(2) })
