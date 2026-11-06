// v45_sky.js — диагноз «чёрной зоны» у горизонта с верха колеса:
// та же точка/направление при разном питче; + вид без катания
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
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
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
    g.matchTime = 60
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
    window.__camWatch = null
  })
  await sleep(500)
  // вариант А: та же камера, питч сильнее вниз (-0.7) — горизонт уходит
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pa = g.world.parkAnim
    pa.wheelSpin = 0
    pa.wheel.rotation.z = -Math.PI / 2
    for (const gd of pa.gondolas) gd.rotation.z = Math.PI / 2
    pa.wheel.updateMatrixWorld(true)
    const seat = g.rides.gondolaSeat(0, g.player.pos.clone())
    g.player.pos.set(seat.x, 9.2, seat.z)
    g.player.state = 'ground'; g.player.grounded = true
    g.interact()
    pa.wheel.rotation.z = Math.PI / 2
    for (const gd of pa.gondolas) gd.rotation.z = -Math.PI / 2
    g.player.yaw = -0.35; g.player.pitch = -0.7
    g.player.inv.activeSlot = 3
  })
  await sleep(400)
  await page.screenshot({ path: '/tmp/v45/skyA_pitch07.jpg', type: 'jpeg', quality: 90 })
  // вариант Б: питч слабее (-0.15) — больше неба
  await page.evaluate(() => { window.__gameRef.current.player.pitch = -0.15 })
  await sleep(400)
  await page.screenshot({ path: '/tmp/v45/skyB_pitch015.jpg', type: 'jpeg', quality: 90 })
  // вариант В: тот же ракурс БЕЗ катания (camWatch на той же точке)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.rides.detachPlayer(g.player)
    window.__camWatch = { x: 120, y: 26.68, z: 512, yaw: -0.35, pitch: -0.15 }
    g.player.inv.activeSlot = 3
  })
  await sleep(400)
  await page.screenshot({ path: '/tmp/v45/skyC_nowheel.jpg', type: 'jpeg', quality: 90 })
  // вариант Г: смотрим на ВОСТОК с той же точки (yaw -π/2)
  await page.evaluate(() => {
    window.__camWatch = { x: 120, y: 26.68, z: 512, yaw: -1.57, pitch: -0.15 }
  })
  await sleep(400)
  await page.screenshot({ path: '/tmp/v45/skyD_east.jpg', type: 'jpeg', quality: 90 })
  console.log('done')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
