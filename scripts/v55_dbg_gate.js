const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.addStyleTag({ content: 'div.z-\\[38\\] { display:none !important }' })
  await sleep(5000)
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
    g.matchTime = 630 * 0.26
    g.weather.active = false; g.weather.foggy = false
    if (g.weather.mesh) g.weather.mesh.visible = false
    for (const b of g.bots.bots) { b.pos.set(500, 10, -450); b.target = null }
    for (let i = 0; i < 40; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    const p = g.player
    p.state = 'ground'
    // с берега бухки (глаз ~3 м над зеркалом), чуть слева от оси
    // водослива — оба пролёта и ковш в кадре, взгляд СВЕРХУ воды
    p.pos.set(-125, window.__terr(-125, 222) + 0.02, 222)
    p.yaw = 0.08
    p.pitch = 0.12
    p.hp = 100
  })
  await sleep(900)
  await page.screenshot({ path: '/home/z/my-project/download/v55/v55_gate_overview.jpg', quality: 86, type: 'jpeg' })
  console.log('done')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
