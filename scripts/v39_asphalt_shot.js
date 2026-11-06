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
  // камера НА ДОРОГЕ: (x,z) + направление к (tx,tz)
  const camOnRoad = (x, z, tx, tz, lift = 2.0) => page.evaluate(
    ([x, z, tx, tz, lift]) => {
      const g = window.__gameRef.current
      const pl = g.player
      const y = g.groundHeight ? g.groundHeight(x, z) : 10
      pl.pos.set(x, y + lift, z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      const dx = tx - x, dz = tz - z
      pl.yaw = Math.atan2(-dx, -dz) // взгляд (−sin,−cos) → на (dx,dz)
      pl.pitch = -0.04; pl.freeYaw = 0
      g.update()
    }, [x, z, tx, tz, lift])
  const snap = async n => { await sleep(1600); await page.screenshot({ path: `/tmp/v39/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }
  // Р-15 (Луговое -180,-160 → Маяк -768,-135): три точки вдоль
  await camOnRoad(-300, -154, -500, -142); await snap('50_r15_on_a')
  await camOnRoad(-500, -142, -650, -138); await snap('51_r15_on_b')
  await camOnRoad(-650, -138, -760, -135); await snap('52_r15_on_c')
  // Р-18 (Санаторий 145,192 → Ферма 40,180)
  await camOnRoad(120, 188, 60, 183); await snap('53_r18_on_a')
  await camOnRoad(70, 183, 40, 180); await snap('54_r18_on_b')
  // Р-20 (Тюрьма -60,620 → Разъезд -60,430)
  await camOnRoad(-60, 560, -60, 460); await snap('55_r20_on_a')
  await camOnRoad(-60, 480, -60, 430); await snap('56_r20_on_b')
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
