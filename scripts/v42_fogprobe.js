// v42_fogprobe.js — что с туманом после сетапа аудита?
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
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
    g.matchTime = 60
  })
  await sleep(1500)
  const info = await page.evaluate(() => {
    const g = window.__gameRef.current
    const fog = g.scene.fog
    // как камера: far, fov, позиция игрока
    const cam = g.camera
    return {
      fog: fog ? { near: fog.near, far: fog.far, type: fog.constructor.name } : null,
      camFar: cam.far, camNear: cam.near, fov: cam.fov,
      playerY: g.player.pos.y, state: g.player.state,
      weatherActive: g.weather.active, weatherFoggy: g.weather.foggy,
      foggyVal: g.weather.foggy, fogDensity: g.weather.fogDensity,
    }
  })
  console.log(JSON.stringify(info, null, 2))
  // ещё раз после update() — не перетирает ли погода туман
  await page.evaluate(() => { window.__gameRef.current.update() })
  const info2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { fog: g.scene.fog ? { near: g.scene.fog.near, far: g.scene.fog.far } : null }
  })
  console.log('после update():', JSON.stringify(info2))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
