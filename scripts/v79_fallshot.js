// v79_fallshot.js — кадр прыжка: свободное падение + купол рядом
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(18000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 250; i++) {
    const st = await page.evaluate(() => {
      const g = window.__gameRef?.current
      const n = g?.bots?.bots?.filter(b => b.mesh.userData.soldier)?.length ?? 0
      return { phase: g?.phase, soldiers: n }
    })
    if (st.phase === 'plane' && st.soldiers > 0) break
    await sleep(300)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await sleep(2600)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const b9 = g.bots.bots[9], b10 = g.bots.bots[10]
    b9.state = 'freefall'
    b9.landingSpot.copy(g.player.pos)
    b9.pos.copy(g.player.pos).add(new V(1.8, 0.6, 3.1))
    b9.mesh.visible = true
    b10.state = 'parachute'
    b10.stateTimer = 3
    b10.landingSpot.copy(g.player.pos)
    b10.pos.copy(g.player.pos).add(new V(-2.1, 3.4, 4.4))
    b10.mesh.visible = true
    g.player.pitch = -0.04
    g.update()
    // фиксируем оба бота рядом с камерой (физика не растаскивает)
    window.__v79fall = setInterval(() => {
      const gg = window.__gameRef.current
      if (!gg) { clearInterval(window.__v79fall); return }
      const a = gg.bots.bots[9], c = gg.bots.bots[10]
      if (a && a.alive && a.state === 'freefall') {
        a.landingSpot.copy(gg.player.pos)
        a.pos.copy(gg.player.pos).add(new V(1.8, 0.4, 3.1))
      }
      if (c && c.alive && c.state === 'parachute') {
        c.landingSpot.copy(gg.player.pos)
        c.pos.copy(gg.player.pos).add(new V(-2.1, 2.6, 4.4))
      }
    }, 80)
  })
  await sleep(1250)
  await page.screenshot({ path: '/home/z/my-project/download/v79/v79_fall.jpg', quality: 78, type: 'jpeg' })
  await page.evaluate(() => clearInterval(window.__v79fall))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
