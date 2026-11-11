// v68_shots2.js — пересъём 3 неудачных ракурсов VLM + струя зерна
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const fs = require('fs')
const log = s => fs.appendFileSync('/tmp/v68_shots2.log', s + '\n')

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
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    p.pos.set(370, window.__terr(370, 30) + 2, 30)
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
    await page.screenshot({ path: `download/v68/${name}.jpg`, quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    log('shot: ' + name)
  }
  // 1. арка запада ИЗДАЛИ (видна арка+табличка на столбах)
  await shot('v68_elev_west2', 353, 11.5 + 1.7, 30, 367, 14.5, 30)
  // 2. лестница-обход: марш А (юг) + площадка, вид с юго-востока
  await shot('v68_stairs2', 379, 12.5, 41, 367, 18, 33)
  // 3. весовая ИЗНУТРИ: шкаф-пускатель с рычагом на северной стене
  await shot('v68_noria2', 361.3, 12.6, 41.9, 360.5, 12.4, 39.4)
  // 4. зерно-струя ИЗ ЖЁЛОБА при работающей нории: пуск рычагом [F],
  //    затем камера у горки, снимок пока runT > 0 (4 с струя)
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(window.__noria.lever.x, window.__noria.lever.y + 0.2, window.__noria.lever.z + 1.0)
    p.yaw = 0; p.pitch = 0; p.vel.set(0, 0, 0)
    g.interact()   // ГРОХОТ: runT=4, зерно сыплется
  })
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(373.5, 13.5, 14)
    p.yaw = Math.atan2(-(371.2 - 373.5), -(18.8 - 14))
    p.pitch = -Math.atan2(13 - 13.5, Math.hypot(371.2 - 373.5, 18.8 - 14))
    g.debugSkipRender = false
  })
  await sleep(1200)   // зерно уже в струе (runT 4с)
  await page.screenshot({ path: 'download/v68/v68_grain_stream.jpg', quality: 82, type: 'jpeg' })
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  log('shot: v68_grain_stream')
  await browser.close()
  log('DONE')
}
main().catch(e => { log('ERR ' + e.message); process.exit(1) })
