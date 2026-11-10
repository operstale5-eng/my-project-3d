// v66_shots7.js — финальные кадры после всех фиксов: сейф в ЮЗ-углу
// (новая позиция 467.0×433.6), дверь вагона с петлёй НА ГРАНИ стены.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, setTimeout, 0) ? 0 : 0) // noop

async function main() {
  const slp = ms => new Promise(r => setTimeout(r, ms))
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await slp(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await slp(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    g.debugSkipRender = true
    g.matchTime = 210
    p.pos.set(478, 10.5, 428)
  })
  await slp(2000)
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
    await slp(wait)
    await page.screenshot({ path: `/tmp/v66_${name}.jpg`, quality: 90, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name)
  }

  // 1. СЕЙФ в ЮЗ-углу (467, 433.6), вид с ЮВ: фасад с дверцей и диском
  await look('shchit7', 468.5, 11.9, 432.3, 467.0, 11.15, 433.5, -0.5)
  // 2. ДВЕРЬ вагона: петля на грани, лист 109° от стены, вид под 47°
  await look('camp7', 481.0, 11.7, 452.8, 483.3, 11.6, 451.75, -0.03)
  // 3. Клеть крана изнутри забора (crane6 снимок уже есть, обновим после правок)
  await look('crane7', 475.5, 12.3, 412.3, 477.7, 11.4, 415.1, 0.12)

  await browser.close()
  const { execSync } = require('child_process')
  execSync(`python3 -c "
from PIL import Image
im = Image.open('/tmp/v66_shchit7.jpg')
im.crop((0, 0, 1280, 500)).save('download/v66/v66_shchit7.jpg', quality=90)
Image.open('/tmp/v66_camp7.jpg').save('download/v66/v66_camp7.jpg', quality=90)
Image.open('/tmp/v66_crane7.jpg').save('download/v66/v66_crane7.jpg', quality=90)
print('ok')
"`)
  console.log('done')
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
