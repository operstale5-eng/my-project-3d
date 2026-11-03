// v24: прицельные крупные планы карьера для VLM-проверки
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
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
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    // убрать кулаки из кадра — дать пистолет
    g.player.inv.slots[0] = { weaponId: 'p92', mag: 15, att: [] }
    g.player.inv.activeSlot = 0
    g.player.switchTimer = 0
  })

  // кадр 1: с уступа 1 рядом с экскаватором — вниз на озеро и баржу
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-440, 8.2, 20); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = -451 - (-440), dz = -108 - 20
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.33
  })
  await sleep(1600)
  await page.screenshot({ path: '/home/z/my-project/download/v24_bench1_view.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_bench1_view.jpg')

  // кадр 2: с берега уступа 2 — через воду на баржу и стену котлована
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-480, 3.4, -20); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = -451 - (-480), dz = -108 - (-20)
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.1
  })
  await sleep(1600)
  await page.screenshot({ path: '/home/z/my-project/download/v24_bench2_view.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_bench2_view.jpg')

  // кадр 3: с берм, вид вдоль серпантина вниз (дорога в разрезе стены)
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-350, 13.5, -66); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = -455 + 108 * Math.cos(0.6) - (-350), dz = -75 + 108 * Math.sin(0.6) - (-66)
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.3
  })
  await sleep(1600)
  await page.screenshot({ path: '/home/z/my-project/download/v24_serpantin_view.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_serpantin_view.jpg')

  // кадр 4: вид СВЕРХУ (уступы читаются кольцами) + без тумана
  const winfo = await page.evaluate(() => {
    const g = window.__gameRef.current
    const fog = g.scene.fog
    const out = { foggy: g.weather.foggy, near: fog && fog.near, far: fog && fog.far }
    if (fog) { fog.near = 4000; fog.far = 6000 }
    return out
  })
  console.log('погода (туман убран для кадра):', JSON.stringify(winfo))
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-455, 110, -75); pl.vel.set(0, 0, 0)
    pl.yaw = 0; pl.pitch = -1.4
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v24_topdown.jpg', type: 'jpeg', quality: 90 })
  console.log('снимок: v24_topdown.jpg')

  // кадр 5: панорама с бермы без тумана
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-430, 13.5, 30); pl.vel.set(0, 0, 0); pl.grounded = true
    const dx = -455 + 430, dz = -75 - 30
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.26
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v24_rim_clear.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_rim_clear.jpg')

  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
