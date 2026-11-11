// v69_shots3.js — прицельный пересъём: анкер L6 снаружи + трасса вдоль троса
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100; p.grounded = true; p.vel.set(0, 0, 0)
    g.matchTime = 210
  })
  await sleep(2500)
  await page.evaluate(() => {
    const c = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => c, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })
  const shot = async (name, px, py, pz, tx, ty, tz) => {
    await page.evaluate(({ px, py, pz, tx, ty, tz }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(px, py, pz)
      const dx = tx - px, dz = tz - pz, dy = ty - py
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = -Math.atan2(dy, Math.hypot(dx, dz))
      g.debugSkipRender = false
    }, { px, py, pz, tx, ty, tz })
    await sleep(3000)
    await page.screenshot({ path: `download/v69/${name}.jpg`, quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot: ' + name)
  }
  // 1. анкер ЮЗ угла кабины: камера снаружи над южным парапетом, взгляд вниз на полку
  await shot('v69_anchor_close', -35.2, 19.3, 645.8, -33.8, 17.7, 643.5)
  // 2. трасса L6 ВДОЛЬ троса: камера у анкера, взгляд на финиш (низ по кадру)
  await shot('v69_line_along', -33.8, 19.0, 643.5, -57.5, 11.0, 688)
  await browser.close()
  console.log('done')
}
main().catch(e => { console.log('FATAL', e.message); process.exit(1) })
