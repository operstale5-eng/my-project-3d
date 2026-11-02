// ============================================================
// v17 ДЕБАГ: почему боты «в воздухе»? + бочки + аирдроп
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const URL = 'http://localhost:3000'
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
  })
  // ждём приземления игрока
  for (let i = 0; i < 60; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }
  // ждем 120 сек игрового времени
  await sleep(120000)

  const dbg = await page.evaluate(() => {
    const g = window.__gameRef.current
    const states = {}
    for (const b of g.bots.bots) {
      if (!b.alive) continue
      states[b.state] = (states[b.state] ?? 0) + 1
    }
    const air = g.bots.bots.filter(b => b.alive && (b.state === 'freefall' || b.state === 'parachute'))
      .slice(0, 5).map(b => ({
        name: b.name, state: b.state, y: +b.pos.y.toFixed(1),
        land: { x: +b.landingSpot.x.toFixed(0), y: +b.landingSpot.y.toFixed(1), z: +b.landingSpot.z.toFixed(0) },
        pos: { x: +b.pos.x.toFixed(0), z: +b.pos.z.toFixed(0) },
      }))
    // бочки: реальная структура
    const bm = g.barrels
    const barrelKeys = bm ? Object.keys(bm) : []
    const list = bm && bm.barrels ? bm.barrels : []
    const barrelSample = list.slice(0, 3).map(b => ({ keys: Object.keys(b).slice(0, 12), hp: b.hp, exploded: b.exploded }))
    // аирдроп: скорость падения
    const ad = g.airdrop
    return {
      t: g.matchTime, phase: g.phase, planeActive: g.plane ? g.plane.active : null,
      states, air, barrelCount: list.length, barrelSample,
      ad: ad ? { y: ad.pos.y, landed: ad.landed, vy: ad.vy ?? null, keys: Object.keys(ad).slice(0, 14) } : null,
      zonePhase: g.zone.phaseIndex,
    }
  })
  console.log(JSON.stringify(dbg, null, 2))

  // бочки: пробуем подорвать напрямую
  const boom = await page.evaluate(() => {
    const g = window.__gameRef.current
    const bm = g.barrels
    const list = bm.barrels.filter(b => !b.exploded)
    if (!list.length) return { err: 'нет живых бочек' }
    const b0 = list[0]
    const before = { hp: b0.hp, exploded: b0.exploded }
    bm.damage(b0, 200, true)
    return { before, after: { hp: b0.hp, exploded: b0.exploded }, n: list.length, keys: Object.keys(b0) }
  })
  console.log('БОЧКА ПОДРЫВ:', JSON.stringify(boom, null, 2))
  await sleep(1500)
  const chain = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { exploded: g.barrels.barrels.filter(b => b.exploded).length, total: g.barrels.barrels.length }
  })
  console.log('ПОСЛЕ ЦЕПИ:', JSON.stringify(chain))

  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(2) })
