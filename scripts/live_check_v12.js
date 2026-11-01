// ============================================================
// v12: живая проверка багфиксов в браузере (Playwright).
// rAF подменён на no-op — кадры крутим вручную через g.update()
// (debugSkipRender=true → без рендера, быстро и детерминированно).
// Запуск: bun scripts/live_check_v12.js
// ============================================================

const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const URL = 'http://localhost:3000'
const DT = 1 / 60

const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok, extra })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const pageErrors = []
  page.on('pageerror', e => pageErrors.push(String(e)))

  // rAF → no-op: игровой цикл управляется вручную
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 0
  })

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(3000)

  // старт матча
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()

  // ждём создания игры (мир строится синхронно, секунды)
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
    // зона не мешает: раскрываем её на весь мир (тесты не про урон зоны)
    g.zone.radius = 5000
    g.zone.state = 'waiting'
    g.zone.timer = 999
    return true
  })
  const frames = n => page.evaluate(n => { const g = window.__gameRef.current; for (let i = 0; i < n; i++) g.update() }, n)

  await setup()

  let r

  // ---------- 0. СОВПАДЕНИЕ ПРИЦЕЛА С КАМЕРОЙ (v12 «перевёрнутая вертикаль») ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(60, 22.02, 60)
    g.player.grounded = true
    g.player.yaw = 0.7
    g.player.pitch = 0.5
  })
  await frames(3)
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.camera.updateMatrixWorld(true)
    const look = g.player.lookDir()
    const e = g.camera.matrixWorld.elements
    return { lookY: look.y, camY: -e[9], lookX: look.x, camX: -e[8] }
  })
  check('прицел совпадает с камерой по вертикали (перевёрнутая вертикаль исправлена)',
    Math.abs(r.lookY - r.camY) < 0.02 && Math.abs(r.lookX - r.camX) < 0.02,
    `lookY=${r.lookY.toFixed(3)} camY=${r.camY.toFixed(3)}`)
  await page.evaluate(() => { window.__gameRef.current.player.pitch = 0 })

  // ---------- A. пловец ПОД Каменским мостом (центр пролёта: -315, 291; палуба 6.5, дно -16) ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-315, 0.3, 291)
    g.player.grounded = false
    g.player.vel.set(0, 0, 0)
  })
  await frames(240)
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { y: g.player.pos.y, state: g.player.state, alt: g.hudState().altitude }
  })
  check('пловец под мостом остался в воде (нет телепорта на палубу)', r.y > -1.6 && r.y < 0.1, `y=${r.y.toFixed(2)}`)
  check('  высотомер в воде = 0', r.alt === 0, `alt=${r.alt}`)

  // ---------- B. падение с 40 м на палубу над той же точкой ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.hp = 100
    g.player.pos.set(-315, 40, 291)
    g.player.grounded = false
    g.player.vel.set(0, 0, 0)
  })
  await frames(600)
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const h = g.hudState()
    return { y: g.player.pos.y, hp: g.player.hp, place: h.place, alt: h.altitude, grounded: g.player.grounded }
  })
  check('падение на палубу: приземлился НА мосту (не в воду)', r.y > 2 && r.grounded, `y=${r.y.toFixed(2)}, place=${r.place}`)
  check('  HUD показывает мост', r.place.includes('МОСТ'), r.place)
  const deckY = r.y

  // ---------- C. граната лежит на палубе ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.inv.grenades = 2
    g.player.pitch = -1.25
    g.throwGrenade()
    g.player.pitch = 0
  })
  await frames(150) // 2.5 с: летит, падает, лежит (фитиль 3.6 с)
  r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const gs = g.grenades.map(x => ({ y: x.mesh.position.y, fuse: x.fuse }))
    return { count: gs.length, first: gs[0] ?? null, deckY: g.player.pos.y }
  })
  check('граната на палубе: не провалилась в воду (лежит на полотне)',
    r.count > 0 && Math.abs(r.first.y - r.deckY) < 1.0, `y гранаты=${r.first ? r.first.y.toFixed(2) : '—'} vs палуба=${r.deckY.toFixed(2)}`)

  // ---------- D. урон от падения 15 м на сушу ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.hp = 100
    g.player.pos.set(60, 22 + 15, 60) // Центральный, рельеф 22
    g.player.grounded = false
    g.player.vel.set(0, 0, 0)
  })
  await frames(180)
  r = await page.evaluate(() => ({ hp: window.__gameRef.current.player.hp, y: window.__gameRef.current.player.pos.y }))
  check('падение с 15 м: урон получен, но жив', r.hp < 95 && r.hp > 20 && r.hp < 80, `hp=${r.hp.toFixed(0)}`)
  check('  приземлился на землю (22)', Math.abs(r.y - 22) < 0.3, `y=${r.y.toFixed(2)}`)

  // ---------- E. нырок с высоты в воду — без урона (ищем воду без лодки) ----------
  const diveSpot = await page.evaluate(() => {
    const g = window.__gameRef.current
    const cands = [[-306.8, 299.8], [-292, 337], [-272, 317], [-330, 260]]
    for (const [x, z] of cands) {
      g.player.pos.set(x, 0.3, z)
      g.player.grounded = false
      g.player.vel.set(0, 0, 0)
      for (let i = 0; i < 30; i++) g.update()
      if (g.player.pos.y < -1.0 && g.player.pos.y > -1.5) return { x, z } // чистая вода без лодки/палубы
    }
    return null
  })
  check('найдена точка чистой воды для нырка', !!diveSpot, diveSpot ? `${diveSpot.x}, ${diveSpot.z}` : 'нет')
  if (diveSpot) {
    await page.evaluate(spot => {
      const g = window.__gameRef.current
      g.player.hp = 100
      g.player.pos.set(spot.x, 20, spot.z)
      g.player.grounded = false
      g.player.vel.set(0, 0, 0)
    }, diveSpot)
    await frames(300)
    r = await page.evaluate(() => ({ hp: window.__gameRef.current.player.hp, y: window.__gameRef.current.player.pos.y }))
    check('нырок с 20 м в воду — без урона', r.hp === 100, `hp=${r.hp}`)
    check('  плывёт у поверхности', r.y > -1.6 && r.y < 0.2, `y=${r.y.toFixed(2)}`)
  }

  // ---------- F. медпакет лечит до 100 ----------
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(60, 22.02, 60)
    g.player.grounded = true
    g.player.vel.set(0, 0, 0)
    g.player.hp = 35
    g.player.inv.heals.medkit = 1
    g.player.healTimer = 0
  })
  const used = await page.evaluate(() => window.__gameRef.current.player.useHeal('medkit'))
  await frames(560) // 8 сек + запас
  r = await page.evaluate(() => ({ hp: window.__gameRef.current.player.hp, mk: window.__gameRef.current.player.inv.heals.medkit }))
  check('медпакет (клавиша 5) применяется и лечит до 100', used === true && r.hp === 100 && r.mk === 0, `hp=${r.hp}`)

  // ---------- G. HUD v12: spreadNow / zoneRel ----------
  r = await page.evaluate(() => {
    const h = window.__gameRef.current.hudState()
    return { spreadNow: h.spreadNow, zoneRel: h.zoneRel }
  })
  check('HUD v12: spreadNow и zoneRel заполнены', typeof r.spreadNow === 'number' && typeof r.zoneRel === 'number',
    `spread=${r.spreadNow.toFixed(4)}, zoneRel=${r.zoneRel.toFixed(2)}`)

  // ---------- H. скриншоты (рендер одного кадра вручную) ----------
  // вид с палубы моста (игрок уже стоит на палубе после теста B/C)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    g.player.pos.set(-315, 6.56, 291)
    g.player.pitch = 0.10
  })
  await frames(2)
  await page.screenshot({ path: '/tmp/v12_live_bridge.png' })
  // вид снизу — пловец под мостом смотрит вверх на палубу
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-315, -1.25, 291)
    g.player.pitch = 1.2 // смотрим вверх на палубу
  })
  await frames(2)
  await page.screenshot({ path: '/tmp/v12_live_under.png' })

  // ---------- ошибки страницы ----------
  check('нет ошибок страницы', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | ') || 'чисто')

  await browser.close()
  const failed = results.filter(x => !x.ok).length
  console.log(failed === 0 ? '\nЖИВАЯ ПРОВЕРКА v12: ВСЕ ТЕСТЫ ПРОШЛИ ✓' : `\nЖИВАЯ ПРОВЕРКА v12: ПРОВАЛЕНО ${failed}`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch(e => { console.error('ERROR:', e); process.exit(1) })
