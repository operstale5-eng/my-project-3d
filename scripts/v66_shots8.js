// v66_shots8.js — волна 8: питчи ВНИЗ (клеть ниже глаза — раньше
// смотрели вверх и она выпадала из кадра), сейф мягче + кроп 160,
// дверь вдоль стены с севера (вынос листа 1.1 м читается глубиной).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    g.debugSkipRender = true
    g.matchTime = 210
    p.pos.set(478, 10.5, 428)
  })
  await sleep(2000)
  await page.evaluate(() => {
    const cv = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => cv, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })

  const look = async (name, px, py, pz, tx, ty, tz, pitch, wait = 3000) => {
    await page.evaluate(([px, py, pz, tx, ty, tz, pitch]) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(px, py, pz)
      const dx = tx - px, dz = tz - pz
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = pitch
      g.debugSkipRender = false
    }, [px, py, pz, tx, ty, tz, pitch])
    await sleep(wait)
    await page.screenshot({ path: `/tmp/v66_${name}.jpg`, quality: 90, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name)
  }

  // 1. СЕЙФ (467, 433.6): с ЮВ, 2.5 м, питч мягкий -0.35 (не срезать низ)
  await look('shchit8', 468.6, 11.9, 432.4, 467.0, 11.3, 433.45, -0.35)
  // 2. КЛЕТЬ крана: питч ВНИЗ -0.2 (клеть ниже глаза), 5.5 м с СЗ
  await look('crane8', 475.3, 12.3, 412.0, 477.7, 10.9, 415.1, -0.2)
  // 3. ДВЕРЬ вагона: с СЕВЕРА вдоль стены, 3.5 м — вынос листа = глубина
  await look('camp8', 484.8, 11.6, 448.6, 484.2, 11.6, 452.4, -0.02)

  await browser.close()
  const { execSync } = require('child_process')
  execSync(`python3 -c "
from PIL import Image
im = Image.open('/tmp/v66_shchit8.jpg')
im.crop((0, 0, 1280, 560)).save('download/v66/v66_shchit8.jpg', quality=90)
Image.open('/tmp/v66_crane8.jpg').save('download/v66/v66_crane8.jpg', quality=90)
Image.open('/tmp/v66_camp8.jpg').save('download/v66/v66_camp8.jpg', quality=90)
print('ok')
"`)
  console.log('done')
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
