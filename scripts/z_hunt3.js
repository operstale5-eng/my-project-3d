// ОХОТА НА «Z» v4: малая миникарта (всегда видна в игре) при игроке у АЗС.
// Гипотеза: подпись «АЗС» на зуме малой карты читается как белая «Z» на красной точке.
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
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    // встаём в 40 м СЕВЕРНЕЕ АЗС, чтобы точка с подписью была чуть ниже центра карты
    const pl = g.player
    pl.pos.set(465, 0, 132); pl.vel.set(0, 0, 0); pl.grounded = true
    g.update()
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
  await sleep(1200)
  await page.screenshot({ path: '/tmp/zhunt/08_minimap_live_azs.jpg', type: 'jpeg', quality: 84 })
  console.log('снимок готов')
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
