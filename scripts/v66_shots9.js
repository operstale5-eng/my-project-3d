// v66_shots9.js — последняя волна: сейф с севера (3.1 м, чисто от
// коллайдеров реквизита), дверь с ЮЗ на 4 м (приоткрыта 52°).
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

  // 1. СЕЙФ: с севера от щитовой (3.1 м, чистая точка), стол справа
  await look('shchit9', 467.8, 11.9, 430.6, 467.0, 11.2, 433.5, -0.35)
  // 2. ДВЕРЬ приоткрыта 52°: с ЮЗ на 4 м — лист читается диагонально
  await look('camp9', 481.3, 11.6, 450.5, 483.6, 11.5, 452.3, -0.03)

  await browser.close()
  const { execSync } = require('child_process')
  execSync(`python3 -c "
from PIL import Image
im = Image.open('/tmp/v66_shchit9.jpg')
im.crop((0, 0, 1280, 560)).save('download/v66/v66_shchit9.jpg', quality=90)
Image.open('/tmp/v66_camp9.jpg').save('download/v66/v66_camp9.jpg', quality=90)
print('ok')
"`)
  console.log('done')
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
