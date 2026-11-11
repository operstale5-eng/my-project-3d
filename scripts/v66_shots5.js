// v66_shots5.js — волна 5: петля на грани стены (не внутри), сейф
// с кропом HUD-полосы, кран: (а) клетка целиком с полом, (б) канат
// в небо; полотно двери с SSW (broadside).
const fs = require('fs')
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

  // 1. СЕЙФ с ЮВ (виден фасад с дверцей и диском); низ обрежем (HUD)
  await look('shchit5', 469.8, 11.9, 432.8, 468.0, 11.25, 433.4, -0.5)
  // 2. КРАН-ЛЮЛЬКА: клетка целиком (пол в кадре), с СЗ, pitch вниз
  await look('crane5a', 474.3, 11.8, 409.6, 477.7, 11.35, 415.3, 0.16)
  // 3. КАНАТ: круто вверх вдоль каната — небо за ним, клетка снизу
  await look('crane5b', 477.0, 11.9, 412.0, 477.6, 70, 414.9, 1.0)
  // 4. ПОЛОТНО двери прорабской с SSW — broadside + вагон за ним
  await look('camp5', 482.3, 11.8, 454.6, 483.3, 11.6, 451.7, -0.02)

  // кроп HUD-полосы у сейфа (нижние 200px — подписи подъёмника/сейфа)
  const { execSync } = require('child_process')

  await browser.close()
  // пост-обработка PIL-ом
  execSync(`python3 -c "
from PIL import Image
im = Image.open('/tmp/v66_shchit5.jpg')
im.crop((0, 0, 1280, 520)).save('download/v66/v66_shchit5.jpg', quality=90)
for n in ['crane5a','crane5b','camp5']:
    Image.open(f'/tmp/v66_{n}.jpg').save(f'download/v66/v66_{n}.jpg', quality=90)
print('post ok')
"`)
  console.log('done')
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
