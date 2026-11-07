// v49: дополнительные снимки — стадо вблизи + домик/будка станции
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
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })
  await sleep(600)

  // стадо вблизи: ближайший к вышке 1 олень, игрок в 16 м от него на земле
  await page.evaluate(() => {
    const g = window.__gameRef.current
    let best = null, bd = Infinity
    for (const a of g.fauna.animals) {
      if (!a.alive || a.kind !== 'deer') continue
      const d = Math.hypot(a.pos.x + 150, a.pos.z + 325)
      if (d < bd) { bd = d; best = a }
    }
    const pl = g.player
    if (best) {
      const dx = best.pos.x - (-150), dz = best.pos.z - (-325)
      const L = Math.hypot(dx, dz)
      // встаём в 16 м от оленя со стороны вышки
      pl.pos.set(best.pos.x - dx / L * 16, best.pos.y, best.pos.z - dz / L * 16)
      pl.yaw = Math.atan2(-(best.pos.x - pl.pos.x), -(best.pos.z - pl.pos.z))
      pl.pitch = -0.06
    }
    pl.vel.set(0, 0, 0); pl.state = 'ground'; pl.grounded = true
    g.update()
  })
  await sleep(900)
  await page.screenshot({ path: '/home/z/my-project/download/v49/v49_herd_close.jpg', type: 'jpeg', quality: 90 })
  console.log('снимок: v49_herd_close.jpg')

  // домик + будка: с северо-запада плато
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-268, 26.5, -288); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    pl.yaw = Math.atan2(14, -8); pl.pitch = -0.02
    g.update()
  })
  await sleep(900)
  await page.screenshot({ path: '/home/z/my-project/download/v49/v49_hut.jpg', type: 'jpeg', quality: 90 })
  console.log('снимок: v49_hut.jpg')
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(2) })
