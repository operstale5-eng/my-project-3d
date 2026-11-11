// v69_shots2.js — пересъём v69 с pointerLock-моком (чистые кадры без оверлея)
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
  // 1. вход в подкоп со двора (смотрим на юг, лаз по центру)
  await shot('v69_in_yard', -64.3, 10.2, 636.5, -64.3, 8.5, 643.5)
  // 2. из хода вверх на трап (смотрим на север)
  await shot('v69_trap_up', -64.2, 4.4, 646.5, -64.2, 8.8, 639.5)
  // 3. кабина ЮВ вышки: анкер-кронштейн ЮЗ угол
  await shot('v69_tower_anchor', -31.0, 18.6, 641.0, -34.5, 17.2, 644.5)
  // 4. трасса L6 с крыши кабины вниз
  await shot('v69_line_south', -33.2, 19.6, 641.6, -42, 7, 668)
  // 5. финиш у ПОДКОПА: столбы + колодец
  await shot('v69_finish_podkop', -53.5, 12.4, 682.5, -61, 9.0, 691)
  await browser.close()
  console.log('done')
}
main().catch(e => { console.log('FATAL', e.message); process.exit(1) })
