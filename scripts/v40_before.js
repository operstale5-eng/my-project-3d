// v40 «ЗАБОР»: снимки «ДО» фикса — плачевные заборы фермы и военной базы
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
  const snap = async n => { await sleep(1600); await page.screenshot({ path: `/tmp/v40/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }

  // ФЕРМА: восточная сторона (x=92) — там ступени до 5.4 м; стоим снаружи (x=98)
  // на широте z=170, смотрим на ЮГ вдоль забора (к углу (92,232) h=9.2)
  await cam(99, 22, 168, 0.2, -0.14); await snap('farm_east_before')
  // ФЕРМА: ЮВ угол снаружи (100, ~11, 240) — угол на 9 м ниже фермы
  await cam(102, 13, 242, -2.35, -0.12); await snap('farm_corner_before')
  // БАЗА: восточная сторона (x=155), зона ступени 2.2 м @ (155,-169)
  await cam(162, 24, -166, 0.2, -0.12); await snap('mil_east_before')
  // БАЗА: СВ угол (155,-235) снаружи, h=18.6 против плоских 26 внутри
  await cam(163, 22, -243, -2.3, -0.12); await snap('mil_corner_before')
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
