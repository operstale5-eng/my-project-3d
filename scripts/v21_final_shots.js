// Финальные снимки v21: виадук с воды, маяк крупно, миникарта
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 200; i++) {
    const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' && !!g.plane })
    if (ok) break
    await sleep(300)
  }
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    if (await page.evaluate(() => window.__gameRef.current.planeJumped)) break
    await sleep(400)
  }
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  // 1) виадук Каменский: вид с воды юго-западнее середины
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    pl.pos.set(-350, -1.2, 350) // вода юго-западнее моста
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = Math.atan2(-(-300 + 350), -(260 - 350))
    pl.pitch = 0.18
  })
  await sleep(1100)
  await page.screenshot({ path: '/home/z/my-project/download/v21_final_viaduct.jpg', type: 'jpeg', quality: 86 })
  console.log('снимок: v21_final_viaduct.jpg')

  // 2) маяк с юга, крупно (луч виден)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-750, 8.2, -100)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}
    pl.yaw = Math.atan2(-(-768 + 750), -(-135 + 100))
    pl.pitch = 0.22
  })
  await sleep(1100)
  await page.screenshot({ path: '/home/z/my-project/download/v21_final_lighthouse.jpg', type: 'jpeg', quality: 86 })
  console.log('снимок: v21_final_lighthouse.jpg')

  // 3) миникарта (M) — проверка метки маяка и Р-15
  await page.keyboard.press('m')
  await sleep(900)
  await page.screenshot({ path: '/home/z/my-project/download/v21_final_map.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v21_final_map.jpg')
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
