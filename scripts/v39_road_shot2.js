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
    g.player.takeDamage = () => 0; g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    g.matchTime = 60
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
  const cam = (x, y, z, yaw, pitch) => page.evaluate(
    ([x, y, z, yaw, pitch]) => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(x, y, z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = yaw; pl.pitch = pitch; pl.freeYaw = 0
      g.update()
    }, [x, y, z, yaw, pitch])
  const snap = async n => { await sleep(1600); await page.screenshot({ path: `/tmp/v39/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }
  // НА НОВОМ ПОЛОТНЕ (гребень): (−353,45) смотрим на юг вдоль дороги
  await cam(-353, 16.2, 45, 0.06, -0.08); await snap('40_dirt_ridge_south')
  // середина: (−350,−12) → на юг к берме
  await cam(-350, 12.5, -12, 0.02, -0.06); await snap('41_dirt_mid')
  // подъезд к площадке у серпантина: (−341,−45) → на юго-запад
  await cam(-341, 15.4, -45, 0.85, -0.06); await snap('42_dirt_berme_approach')
  // стык с Р-7 у (−355,85): с дороги смотрим на съезд
  await cam(-360, 16.2, 90, -1.1, -0.08); await snap('43_dirt_junction_r7')
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
