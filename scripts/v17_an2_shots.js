// ============================================================
// v17 СКРИНШОТ Ан-2 вблизи: осмотр обломков с нескольких сторон
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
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

  // Вид 1: с севера, близко (хвост и фюзеляж)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(650, 12.4, -8)
    pl.setState('ground'); pl.grounded = true
    pl.keys = {}
    // смотреть на центр обломков (653, -22): yaw = atan2(-dx, -dz)
    pl.yaw = Math.atan2(-(653 - 650), -(-22 - -8)); pl.pitch = -0.05
    g.debugSkipRender = false
  })
  await sleep(800)
  await page.screenshot({ path: 'download/v17_an2_close1.jpg' })

  // Вид 2: с юго-востока (нос, двигатель, кабина)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(668, 12.4, -30)
    pl.setState('ground'); pl.grounded = true
    pl.yaw = Math.atan2(-(653 - 668), -(-22 - -30)); pl.pitch = -0.02
  })
  await sleep(700)
  await page.screenshot({ path: 'download/v17_an2_close2.jpg' })

  // Вид 3: оторванное крыло (637, -33) с запада
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(628, 12.4, -38)
    pl.setState('ground'); pl.grounded = true
    pl.yaw = Math.atan2(-(637 - 628), -(-33 - -38)); pl.pitch = -0.05
  })
  await sleep(700)
  await page.screenshot({ path: 'download/v17_an2_wing.jpg' })

  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(2) })
