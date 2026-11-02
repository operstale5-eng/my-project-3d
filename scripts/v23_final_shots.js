// Финальные снимки v23: панорама разъезда с СВД, вид вдоль путей
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 150)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 200; i++) {
    const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' && !!g.plane })
    if (ok) break
    await sleep(300)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  // 1) с площадки водокачки: СВД в руках, взгляд вдоль путей к лесопогрузке
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    pl.inv.slots[0] = { weaponId: 'svd', mag: 10, att: [] }
    pl.inv.activeSlot = 0; pl.switchTimer = 0; pl.hp = 100
    pl.pos.set(-44, 14.32, 410); pl.grounded = true; pl.keys = {}
    // взгляд вдоль пути (на юго-восток, к (92,283))
    const dx = 92 - (-44), dz = 283 - 410
    pl.yaw = Math.atan2(-dx, -dz); pl.pitch = 0.14
  })
  await sleep(1400)
  await page.screenshot({ path: '/home/z/my-project/download/v23_station_rails_svd.jpg', type: 'jpeg', quality: 87 })
  console.log('снимок: v23_station_rails_svd.jpg')
  // 2) у вагонеток с РПГ на изготовку — вид на сцеп и семафор
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.inv.slots[0] = { weaponId: 'rpg7', mag: 1, att: [] }
    pl.switchTimer = 0
    pl.pos.set(-38, 6.5, 412); pl.grounded = true
    const dx = -33.7 + 38, dz = 403.5 - 412
    pl.yaw = Math.atan2(-dx, -dz); pl.pitch = 0.04
  })
  await sleep(1400)
  await page.screenshot({ path: '/home/z/my-project/download/v23_station_rpg.jpg', type: 'jpeg', quality: 87 })
  console.log('снимок: v23_station_rpg.jpg')
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
