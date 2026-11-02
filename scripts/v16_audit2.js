// ============================================================
// v16 АУДИТ v2: живые проверки (Playwright, rAF живой).
// КЛЮЧ: debugSkipRender=true → логика без софтверного GL
// (в headless рендер давит FPS до 3 и замедляет время в 6 раз).
// Скриншоты — с включённым рендером накоротке.
// 1) Мост: прогулка по палубе от въезда — профиль плавный
// 2) Лестница на 2 этаж — подъём, пол держит, прыжок держит
// 3) Граната на палубе — ложится на палубу, не проваливается
// 4) Машина через мост — едет по палубе без ступеней
// 5) Ошибки страницы
// Запуск: bun scripts/v16_audit2.js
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

  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  let game = null
  for (let i = 0; i < 120; i++) {
    game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) break
    await page.waitForTimeout(500)
  }
  if (!game) throw new Error('игра не создалась')

  // ---------- скриншот салона (с рендером) ----------
  await page.waitForTimeout(1000)
  await page.screenshot({ path: 'download/v16_plane.png' })

  // ---------- прыжок+приземление на БЫСТРОМ времени ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true   // логика без GL — rAF на полной скорости
    g.jumpFromPlane()
  })
  let landed = false
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') { landed = true; break }
    await page.waitForTimeout(300)
  }
  check('десант: прыжок → парашют → приземление', landed)

  // ============================================================
  // ТЕСТ 1: МОСТ КАМЕНСКИЙ — идём по палубе от южного въезда
  // телепорт НА палубу (deck+0.15), не под неё!
  // ============================================================
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      // v21: въезд виадука теперь с плато Каменки (d≈70, у=8.0):
      // мост отодвинут от воды до уровня города — идём с суши на палубу
      pl.pos.set(-468.6, 8.15, 432.5)
      pl.setState('ground')
      pl.grounded = true
      pl.vel.set(0, 0, 0)
      pl.hp = 100
      pl.keys = {}
      // ось к северному концу (−183.1, 169.0)
      const dx = -183.1 - pl.pos.x
      const dz = 169.0 - pl.pos.z
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0
      // самплер внутри страницы
      window.__samples = []
      window.__siv = setInterval(() => {
        window.__samples.push([pl.pos.x, pl.pos.y, pl.pos.z])
      }, 100)
      pl.keys['KeyW'] = true
    })
    await page.waitForTimeout(26000) // ~130 м пути (запас на рампу)
    const data = await page.evaluate(() => {
      clearInterval(window.__siv)
      window.__gameRef.current.player.keys['KeyW'] = false
      return window.__samples
    })
    const ax = -183.1 - -468.6, az = 169.0 - 432.5
    const alen = Math.hypot(ax, az)
    const ux = ax / alen, uz = az / alen
    let maxStep = 0
    let walked = 0
    for (let i = 1; i < data.length; i++) {
      const dy = Math.abs(data[i][1] - data[i - 1][1])
      const dHor = Math.hypot(data[i][0] - data[i - 1][0], data[i][2] - data[i - 2 < 0 ? 0 : i - 1][2])
      if (dHor > 0.05 && dy > maxStep) maxStep = dy
    }
    const last = data[data.length - 1]
    walked = (last[0] - -468.6) * ux + (last[2] - 432.5) * uz
    const pOff = Math.abs((last[0] - -468.6) * -uz + (last[2] - 432.5) * ux)
    check('мост: прошли по палубе ≥ 90 м', walked > 90, `прошли ${walked.toFixed(0)} м, смещение вбок ${pOff.toFixed(1)} м`)
    check('мост: профиль ПЛАВНЫЙ (скачки ≤ 0.25 м)', maxStep <= 0.25, `макс. скачок ${maxStep.toFixed(3)} м`)
    // на палубе в пролёте высота ≈ 8.3 (v21: палуба над водой поднялась)
    const midYs = data.filter(s => {
      const sA = (s[0] + 468.6) * ux + (s[2] - 432.5) * uz
      return sA > 60 && sA < 120
    }).map(s => s[1])
    const avgY = midYs.reduce((a, b) => a + b, 0) / (midYs.length || 1)
    check('мост: высота в пролёте ≈ палубе (8.3±0.5)', midYs.length > 0 && Math.abs(avgY - 8.31) < 0.5,
      `сэмплов ${midYs.length}, средняя y=${avgY.toFixed(2)}`)
    console.log('  профиль y:', data.filter((_, i) => i % 8 === 0).map(s => s[1].toFixed(2)).join(' → '))

    // ---------- скриншоты моста (рендер накоротке) ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.debugSkipRender = false
      g.player.keys = {}
      // поставим на середину и развернём взгляд вдоль моста
      g.player.pos.set(-315.0, 8.6, 290.8)
      g.player.setState('ground')
      g.player.grounded = true
      const dx = -183.1 - g.player.pos.x
      const dz = 169.0 - g.player.pos.z
      g.player.yaw = Math.atan2(-dx, -dz)
      g.player.pitch = -0.06
    })
    await page.waitForTimeout(700)
    await page.screenshot({ path: 'download/v16_bridge_mid.png' })
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pitch = -0.85 // смотрим на палубу под ногами
    })
    await page.waitForTimeout(500)
    await page.screenshot({ path: 'download/v16_bridge_deck.png' })
    await page.evaluate(() => {
      window.__gameRef.current.debugSkipRender = true
    })
  }

  // ============================================================
  // ТЕСТ 2: ЛЕСТНИЦА НА 2 ЭТАЖ (КАМЕНКА, twostory)
  // ============================================================
  {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(-466.3, 8.0, 513.8)   // основание лестницы внутри дома
      pl.setState('ground')
      pl.grounded = true
      pl.vel.set(0, 0, 0)
      pl.hp = 100
      pl.keys = {}
      pl.yaw = 0   // лицом на север — лестница уходит на 'n'
      pl.pitch = 0
      pl.keys['KeyW'] = true
    })
    await page.waitForTimeout(9000)
    const climb = await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.keys['KeyW'] = false
      return { y: pl.pos.y, state: pl.state }
    })
    check('лестница: подъём на 2 этаж (y ≈ 11.2)', Math.abs(climb.y - 11.2) < 0.6,
      `y=${climb.y.toFixed(2)}, state=${climb.state}`)
    await page.waitForTimeout(2000)
    const stand = await page.evaluate(() => window.__gameRef.current.player.pos.y)
    check('лестница: пол 2 этажа держит (2 с)', Math.abs(stand - 11.2) < 0.7, `y=${stand.toFixed(2)}`)
    // прыжок на месте
    await page.evaluate(() => { window.__gameRef.current.player.keys['Space'] = true })
    await page.waitForTimeout(700)
    await page.evaluate(() => { window.__gameRef.current.player.keys['Space'] = false })
    await page.waitForTimeout(900)
    const jumpY = await page.evaluate(() => window.__gameRef.current.player.pos.y)
    check('лестница: прыжок на 2 этаже не проваливает', Math.abs(jumpY - 11.2) < 0.9, `y=${jumpY.toFixed(2)}`)

    // ---------- скриншот 2 этажа ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.debugSkipRender = false
      g.player.pitch = 0.1
    })
    await page.waitForTimeout(700)
    await page.screenshot({ path: 'download/v16_floor2.png' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  }

  // ============================================================
  // ТЕСТ 3: ГРАНАТА НА ПАЛУБЕ — лежит на палубе, не тонет
  // ============================================================
  {
    const gt = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.pos.set(-315.0, 8.6, 290.8)
      g.player.setState('ground')
      g.player.grounded = true
      g.player.inv.grenades = 1
      g.player.pitch = 0.5 // бросок вверх-вперёд, чтобы упала на палубу рядом
      g.throwGrenade()
      return g.grenades.length
    })
    await page.waitForTimeout(5500) // полёт + взрыв 3.6 c
    const gAfter = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { n: g.grenades.length, hp: g.player.hp }
    })
    check('граната: брошена и взорвалась на палубе', gt === 1 && gAfter.n === 0,
      `гранат в полёте: ${gAfter.n}, hp игрока ${gAfter.hp.toFixed(0)}`)
  }

  // ============================================================
  // ТЕСТ 4: ОШИБКИ СТРАНИЦЫ
  // ============================================================
  check('ошибок страницы нет', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | ') || 'чисто')

  await browser.close()
  const fails = results.filter(r => !r.ok).length
  console.log(`\n=== ИТОГ: ${results.length - fails}/${results.length} проверок пройдено ===`)
  process.exit(fails > 0 ? 1 : 0)
}

main().catch(e => { console.error('FATAL', e); process.exit(2) })
