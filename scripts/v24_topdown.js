// v24: вид СВЕРХУ на карьер (снимает вопрос «читаются ли террасы»)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r => ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 }); console.log('страница загружена')
  await sleep(5000)
  await page.click('text=НАЧАТЬ МАТЧ', { timeout: 30000 }); console.log('клик сделан')
  for (let i = 0; i < 240; i++) {
    const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' })
    if (ok) break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }

  const winfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const fog = g.scene.fog
    return { foggy: g.weather.foggy, fogNear: fog && fog.near, fogFar: fog && fog.far }
  })
  console.log('погода:', JSON.stringify(winfo))

  // убрать туман для чистоты кадра
  await page.evaluate(() => {
    const g = window.__gameRef.current
    if (g.scene.fog) { g.scene.fog.near = 4000; g.scene.fog.far = 6000 }
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.player.inv.slots[0] = { weaponId: 'p92', mag: 15, att: [] }
    g.player.inv.activeSlot = 0
    g.player.switchTimer = 0
  })

  // вид строго сверху: игрок над центром котлована
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-455, 120, -75); pl.vel.set(0, 0, 0); pl.grounded = false
    pl.yaw = 0; pl.pitch = -1.45
  })
  await sleep(1200)
  await page.screenshot({ path: '/home/z/my-project/download/v24_topdown.jpg', type: 'jpeg', quality: 90 })
  console.log('снимок: v24_topdown.jpg')

  // панорама с бермы без тумана
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-430, 13.5, 30); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = -455 + 430, dz = -75 - 30
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.26
  })
  await sleep(1200)
  await page.screenshot({ path: '/home/z/my-project/download/v24_rim_clear.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_rim_clear.jpg')

  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
