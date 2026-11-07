// v50_shot2.js — вид СВЕРХХУ на худшие точки: кадр = полотно+обочина
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const SPOTS = [
  { name: 'r3_top', x: 113, y: 12.56, z: 123, yaw: 0.744 },
  { name: "r17_top", x: 90, y: 9.66, z: 179, yaw: 1.590 },
]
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
  await page.evaluate(() => window.__gameRef.current.jumpFromPlane())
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
  })
  for (const sp of SPOTS) {
    await page.evaluate(([x, y, z, yaw]) => {
      const g = window.__gameRef.current
      const pl = g.player
      // высоту берём из рельефа + 9 м, взгляд отвесно вниз
      const h = g.world ? null : null
      pl.pos.set(x, y + 9, z); pl.vel.set(0, 0, 0)
      pl.yaw = yaw; pl.pitch = -1.42; pl.grounded = false
      g.update()
    }, [sp.x, sp.y, sp.z, sp.yaw])
    await sleep(1200)
    await page.screenshot({ path: `/home/z/my-project/download/v50_probe_${sp.name}.jpg`, type: 'jpeg', quality: 85 })
    console.log('снимок:', sp.name)
  }
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
