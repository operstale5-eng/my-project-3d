const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(400) }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) { if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0; g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
    g.matchTime = 60
    window.__camTimer = setInterval(() => {
      const w = window.__camWatch, g2 = window.__gameRef.current
      if (!w || !g2) return
      const pl = g2.player
      pl.pos.set(w.x, w.y, w.z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = w.yaw; pl.pitch = w.pitch; pl.freeYaw = 0; pl.freePitch = 0
      pl.viewModel.scale.set(0, 0, 0)
    }, 33)
  })
  const look = (cx, cy, cz, tx, ty, tz) => page.evaluate(([cx, cy, cz, tx, ty, tz]) => {
    const dx = tx - cx, dz = tz - cz
    window.__camWatch = { x: cx, y: cy, z: cz, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(ty - cy, Math.hypot(dx, dz)) }
    window.__gameRef.current.update()
  }, [cx, cy, cz, tx, ty, tz])
  // сбоку с юго-востока: лестница + балкон + нога колеса одним планом
  await look(138, 9.2 + 1.7, 524, 122, 14, 513)
  await sleep(900)
  await page.screenshot({ path: '/tmp/v44/p_stair.jpg', type: 'jpeg', quality: 92 })
  console.log('снимок: p_stair')
  // фронтально с юга: лестница ведёт к платформе
  await look(124.6, 9.2 + 1.7, 532, 124.6, 13, 514)
  await sleep(900)
  await page.screenshot({ path: '/tmp/v44/p_stair2.jpg', type: 'jpeg', quality: 92 })
  console.log('снимок: p_stair2')
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
