// v50_shot.ts — визуальная проба «трава на трассе»: снимки худших
// выемок (меш накрывает полотно). Запуск: node scripts/v50_shot.js
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const SPOTS = [
  { name: 'r3_zhelez', x: 127.8, y: 6.4, z: 138.7, yaw: 0.744 },
  { name: 'r2_dubki', x: 193.1, y: 9.8, z: -193.1, yaw: 2.356 },
  { name: 'r17_sana', x: 112.0, y: 5.5, z: 178.6, yaw: 1.590 },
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
      pl.pos.set(x, y + 1.7, z); pl.vel.set(0, 0, 0)
      pl.yaw = yaw; pl.pitch = 0.06; pl.grounded = true
      g.update()
    }, [sp.x, sp.y, sp.z, sp.yaw])
    await sleep(1200)
    await page.screenshot({ path: `/home/z/my-project/download/v50_probe_${sp.name}.jpg`, type: 'jpeg', quality: 85 })
    console.log('снимок:', sp.name)
  }
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
