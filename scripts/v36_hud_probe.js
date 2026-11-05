// v36: точная проверка геометрии HUD — панель «УТЁС» vs миникарта
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http')
const sleep = ms => new Promise(r => setTimeout(r, ms))
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
async function main() {
  if (await httpGet('http://localhost:3000') !== 200) throw new Error('dev не отвечает')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    const pl = g.player
    pl.pos.set(-88 + 1.1, 16.86 + 0.02, 598 + 0.3)
    pl.vel.set(0, 0, 0); pl.grounded = true; pl.pitch = 0
    g.update()
    g.interact()
    g.update()
  })
  await sleep(500)
  const geo = await page.evaluate(() => {
    const title = [...document.querySelectorAll('span,div')].find(d => d.textContent === 'НСВ-12,7 «УТЁС»')
    const canvases = [...document.querySelectorAll('canvas')]
    // миникарта — правый нижний canvas (не основной полноэкранный)
    const mini = canvases.map(c => c.getBoundingClientRect()).filter(r => r.width < 300 && r.right > 1000 && r.bottom > 400)[0]
    const t = title?.getBoundingClientRect()
    return {
      title: t ? { top: t.top, bottom: t.bottom, right: t.right } : null,
      minimap: mini ? { top: mini.top, bottom: mini.bottom, left: mini.left, right: mini.right } : null,
      overlap: t && mini ? Math.max(0, t.top - mini.bottom) : -999,
      gap: t && mini ? +(t.top - mini.bottom).toFixed(1) : null,
    }
  })
  console.log(JSON.stringify(geo, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
