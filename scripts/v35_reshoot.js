// Пересъёмка v35: внешний вид «БАРСА» днём + прожектор, наклонённый на плац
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
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0; g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    g.matchTime = 100
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
  // --- ДЕНЬ: игрок стоит в 7 м к югу от «БАРСА», камера на север (yaw=0 — на машину) ---
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && x.pos.z > 590)
    const pl = g.player
    pl.pos.set(v.pos.x, v.pos.y, v.pos.z + 7); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = 0; pl.pitch = -0.06   // камера смотрит на −z (север) — на машину
    g.update()
  })
  await sleep(1000)
  await page.screenshot({ path: '/home/z/my-project/download/v35_day_model.jpg', type: 'jpeg', quality: 80 })
  console.log('снимок: v35_day_model.jpg (внешний вид с юга)')
  // бок: игрок восточнее, камера на запад (yaw=π/2)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && x.pos.z > 590)
    const pl = g.player
    pl.pos.set(v.pos.x + 7, v.pos.y, v.pos.z); pl.grounded = true
    pl.yaw = Math.PI / 2; pl.pitch = -0.04
    g.update()
  })
  await sleep(1000)
  await page.screenshot({ path: '/home/z/my-project/download/v35_day_side.jpg', type: 'jpeg', quality: 80 })
  console.log('снимок: v35_day_side.jpg (боковой вид с востока)')
  // спереди: игрок СЕВЕРНЕЕ машины, камера на юг (yaw=π)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && x.pos.z > 590)
    const pl = g.player
    pl.pos.set(v.pos.x + 2, v.pos.y, v.pos.z - 7); pl.grounded = true
    pl.yaw = Math.PI; pl.pitch = -0.04
    g.update()
  })
  await sleep(1000)
  await page.screenshot({ path: '/home/z/my-project/download/v35_day_front.jpg', type: 'jpeg', quality: 80 })
  console.log('снимок: v35_day_front.jpg (вид спереди: бугель, фары, искатель)')
  // --- НОЧЬ: за рулём, луч вниз на плац ---
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 460
    const v = g.vehicles.vehicles.find(x => x.kind === 'pickup' && x.pos.z > 590)
    const pl = g.player
    pl.pos.set(v.pos.x, v.pos.y + 0.1, v.pos.z); pl.grounded = true
    pl.yaw = v.yaw; pl.pitch = -0.3    // луч на плац перед машиной
    g.vehicles.enter(v, pl)
    g.update()
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v35_night_spot.jpg', type: 'jpeg', quality: 80 })
  console.log('снимок: v35_night_spot.jpg (луч наклонён на плац)')
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
