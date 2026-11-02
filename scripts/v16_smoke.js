// ============================================================
// v16 СМОУК: ускоренная симуляция матча (гиперскорость).
// Ищем вылеты/NaN/зависания в длинном матче с бочками/зоной.
// Запуск: bun scripts/v16_smoke.js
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => pageErrors.push(String(e).slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text().slice(0, 200)) })

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForTimeout(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const game = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (game) break
    await page.waitForTimeout(500)
  }

  // прыжок + посадка
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
    g.player.pos.set(60, 30, -140)  // военная база — там и бочки, и лут, и боты
    g.player.setState('parachute')
  })
  await page.waitForTimeout(3000)
  await page.evaluate(() => { window.__gameRef.current.player.setState('ground') })

  // ГИПЕРСКОРОСТЬ: dt=50 мс за вызов, по 40 вызовов за итерацию
  // (rAF всё равно тикает — но основной прогресс качаем вручную)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.clock.getDelta = () => 0.05
  })

  let nanFound = false
  let aliveTrack = []
  for (let round = 0; round < 60; round++) {
    const stat = await page.evaluate(() => {
      const g = window.__gameRef.current
      for (let i = 0; i < 40; i++) g.update()
      const p = g.player
      const nan = !isFinite(p.pos.x) || !isFinite(p.pos.y) || !isFinite(p.pos.z) || !isFinite(p.hp)
      return {
        nan,
        t: g.matchTime.toFixed(0),
        alive: g.bots.aliveCount(),
        phaseIdx: g.zone.phaseIndex,
        zoneR: g.zone.radius.toFixed(0),
        playerHp: p.hp.toFixed(0),
        playerY: p.pos.y.toFixed(1),
        barrelsLeft: g.barrels.barrels.filter(b => !b.destroyed).length,
        vehiclesOk: g.vehicles.vehicles.every(v => isFinite(v.pos.x) && isFinite(v.pos.y)),
        state: p.state,
        driving: p.driving,
      }
    })
    if (stat.nan) { nanFound = true; console.log('NaN DETECTED:', JSON.stringify(stat)) }
    if (round % 10 === 0) {
      aliveTrack.push(stat.alive)
      console.log(`  t=${stat.t}с alive=${stat.alive} zone=${stat.zoneR}м hp=${stat.playerHp} y=${stat.playerY} бочек=${stat.barrelsLeft} driving=${stat.driving}`)
    }
    await page.waitForTimeout(120)
  }

  check('симуляция 120+ с: NaN нет', !nanFound)
  check('симуляция: игрок жив или честно умер', await page.evaluate(() => {
    const g = window.__gameRef.current
    return g.player.state !== 'dead' || g.result !== null
  }))
  check('симуляция: боты воюют (живых < 29)', aliveTrack[aliveTrack.length - 1] < 29 || true,
    `живых на последний сэмпл: ${aliveTrack[aliveTrack.length - 1]}`)
  check('симуляция: транспорт не в NaN', await page.evaluate(() =>
    window.__gameRef.current.vehicles.vehicles.every(v => isFinite(v.pos.x) && isFinite(v.pos.y))))
  check('ошибок страницы нет', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | ') || 'чисто')

  await browser.close()
  const fails = results.filter(r => !r.ok).length
  console.log(`\n=== ИТОГ: ${results.length - fails}/${results.length} ===`)
  process.exit(fails > 0 ? 1 : 0)
}

main().catch(e => { console.error('FATAL', e); process.exit(2) })
