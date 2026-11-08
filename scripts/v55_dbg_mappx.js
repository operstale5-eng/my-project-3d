const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    const cv = g.world.minimapImage
    const ctx = cv.getContext('2d')
    const size = cv.width
    const toPx = v => v / 1600 * size + size / 2
    const px = (x, z) => {
      const d = ctx.getImageData(Math.round(toPx(x)), Math.round(toPx(z)), 1, 1).data
      return [d[0], d[1], d[2]]
    }
    return {
      size,
      lake: px(-104, 164),           // центр озера → вода (46,94,128)
      lakeN: px(-104, 120),           // северный берег → суша
      channel: px(-125, 196),         // канал → вода
      hall: px(-84, 218),             // зал → серый
      sea: px(-700, 0),               // море
      land: px(0, 0),                 // суша
    }
  })
  console.log('minimap size:', r.size)
  console.log('центр озера:', r.lake, '(ож. ~[46,94,128])')
  console.log('канал:', r.channel)
  console.log('север. берег:', r.lakeN)
  console.log('машзал:', r.hall, '(ож. ~[150,148,142])')
  console.log('море:', r.sea, 'суша:', r.land)
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
