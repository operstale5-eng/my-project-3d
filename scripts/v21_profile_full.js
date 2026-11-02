// Тонкий профиль пола по всей длине Каменского моста (d=60..520)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  const out = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    g.debugSkipRender = true
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    const ax = -520, az = 480, bx = 0, bz = 0
    const len = Math.hypot(bx - ax, bz - az)
    const ux = (bx - ax) / len, uz = (bz - az) / len
    // телепорт-скан с мелким шагом 1 м: пол игрока = рельеф/палуба
    const prof = []
    for (let d = 60; d <= 520; d += 1) {
      const x = ax + ux * d, z = az + uz * d
      pl.pos.set(x, -0.5, z) // ниже палубы: snap-up мгновенно даёт floorHeight
      pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}
      await new Promise(r => setTimeout(r, 60))
      prof.push([d, +pl.pos.y.toFixed(3)])
    }
    g.debugSkipRender = false
    return prof
  })
  console.log('=== ПРОФИЛЬ ПОЛА (шаг 1 м) ===')
  let prev = null
  for (const [d, y] of out) {
    const jump = prev !== null ? (y - prev) : 0
    const mark = Math.abs(jump) > 0.25 ? ' <<<< СТУПЕНЬ' : ''
    if (d % 2 === 0 || Math.abs(jump) > 0.25) console.log(`d=${d} y=${y}${mark}`)
    prev = y
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
