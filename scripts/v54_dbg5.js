const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
  })
  // кроп миникарты вокруг промысла (x 0..140, z 300..420)
  const mapCrop = await page.evaluate(() => {
    const g = window.__gameRef.current
    const img = g.world.minimapImage
    const cv = document.createElement('canvas')
    const S = 4
    cv.width = 140 / 1600 * img.width * S
    cv.height = 120 / 1600 * img.height * S
    const c = cv.getContext('2d')
    c.imageSmoothingEnabled = false
    c.drawImage(img,
      (0 + 800) / 1600 * img.width, (300 + 800) / 1600 * img.height,
      140 / 1600 * img.width, 120 / 1600 * img.height,
      0, 0, cv.width, cv.height)
    return cv.toDataURL('image/png').split(',')[1]
  })
  fs.writeFileSync('/tmp/v54_mapcrop.png', Buffer.from(mapCrop, 'base64'))
  console.log('map crop saved', (await page.evaluate(() => window.__gameRef.current.world.minimapImage.width)))

  // крупный план факела ночью: стоим у подножия, смотрим вверх
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.matchTime = 505
    p.pos.set(60, 8.32, 348)
    p.vel.set(0, 0, 0)
    p.yaw = Math.PI   // на север (факел в 334 — севернее)
    p.pitch = 0.9     // круто вверх
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.1
    for (let i = 0; i < 10; i++) g.update()
    g.clock.getDelta = orig
  })
  await sleep(1000)
  await page.screenshot({ path: '/tmp/v54_flare_close.png' })
  console.log('flare closeup saved')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
