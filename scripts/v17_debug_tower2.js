// ============================================================
// v17 ДЕБАГ 2: почему в feature-тесте лестница не работает?
// Проба: телепорт ПРЯМО на ступень 1 и чтение y (стоит ли коллайдер)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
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
  for (let i = 0; i < 60; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  // === ШАГ А: телепорт ПРЯМО на ступень 1 марша 1 (614.6, -8.45) ===
  const probe1 = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(614.6, 12.2, -8.45)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0)
    pl.keys = {}
    await new Promise(r => setTimeout(r, 400))
    return { y: +pl.pos.y.toFixed(3) }
  })
  console.log('старт НА ступени 1 (ожид. 12.32):', JSON.stringify(probe1))

  // === ШАГ Б: то же для ступени 5 (614.6, -10.45, ожид. ~13.6) ===
  const probe2 = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(614.6, 12.2, -10.45)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0)
    pl.keys = {}
    await new Promise(r => setTimeout(r, 400))
    return { y: +pl.pos.y.toFixed(3) }
  })
  console.log('старт НА ступени 5 (ожид. ~13.6):', JSON.stringify(probe2))

  // === ШАГ В: полный проход feature-теста: flat-тест → марш 1 ===
  const flat = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const ys = []
    for (const [tx, tz] of [[655, -160], [655, -80], [655, 0], [640, -32], [600, -50]]) {
      pl.pos.set(tx, 12.6, tz); pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0)
      pl.keys = {}
      await new Promise(r => setTimeout(r, 350))
      ys.push(+pl.pos.y.toFixed(2))
    }
    return { ys }
  })
  console.log('flat-тест:', JSON.stringify(flat))

  // теперь марш 1 — как в feature-тесте
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(614.6, 12.2, -7.6)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.hp = 100
    pl.keys = {}
    pl.yaw = 0; pl.pitch = 0
    pl.keys['KeyW'] = true
  })
  await sleep(3800)
  const walk = await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.keys['KeyW'] = false
    return { x: +pl.pos.x.toFixed(2), y: +pl.pos.y.toFixed(2), z: +pl.pos.z.toFixed(2) }
  })
  console.log('после марша 1 (ожид. y≈17.1, z≈-16):', JSON.stringify(walk))

  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(2) })
