// v66_shots6.js — волна 6 (выверенная): сейф с пиксельной проекцией,
// кран ИЗНУТРИ забора (z > 411), дверь под углом 47° (перспектива
// распашивания читается). Пиксельная проверка сейфа/клети встроена.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

function mulMatVec(m, v) {
  return [
    m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12]*v[3],
    m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13]*v[3],
    m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]*v[3],
    m[3]*v[0]+m[7]*v[1]+m[11]*v[2]+m[15]*v[3],
  ]
}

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
    const mats = await page.evaluate(([px, py, pz, tx, ty, tz, pitch]) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(px, py, pz)
      const dx = tx - px, dz = tz - pz
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = pitch
      g.debugSkipRender = false
      const cam = g.camera
      return { P: Array.from(cam.projectionMatrix.elements), V: Array.from(cam.matrixWorldInverse.elements), player: [p.pos.x, p.pos.y, p.pos.z] }
    }, [px, py, pz, tx, ty, tz, pitch])
    await sleep(wait)
    await page.screenshot({ path: `/tmp/v66_${name}.jpg`, quality: 90, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name, 'player:', mats.player.map(v => +v.toFixed(2)))
    return mats
  }

  // 1. СЕЙФ (ЮВ от сейфа, фасад с диском) + пиксельная проекция
  const m1 = await look('shchit6', 469.4, 11.9, 432.6, 468.0, 11.2, 433.4, -0.55)
  const safeTarget = [468, 11.17, 433.5, 1]
  let e = mulMatVec(m1.V, safeTarget), c = mulMatVec(m1.P, e)
  const safeSx = Math.round((c[0] / c[3] * 0.5 + 0.5) * 1280), safeSy = Math.round((1 - (c[1] / c[3] * 0.5 + 0.5)) * 720)
  console.log('safe screen:', safeSx, safeSy, 'front:', c[3] > 0)

  // 2. КРАН-ЛЮЛЬКА изнутри забора (z 412.3 > 411) + проекция центра клети
  const m2 = await look('crane6', 475.5, 12.3, 412.3, 477.7, 11.4, 415.1, 0.12)
  const cageTarget = [477.5, 11.0, 415, 1]
  e = mulMatVec(m2.V, cageTarget); c = mulMatVec(m2.P, e)
  const cageSx = Math.round((c[0] / c[3] * 0.5 + 0.5) * 1280), cageSy = Math.round((1 - (c[1] / c[3] * 0.5 + 0.5)) * 720)
  console.log('cage screen:', cageSx, cageSy, 'front:', c[3] > 0)

  // 3. ДВЕРЬ вагона под 47° (перспектива распашивания)
  await look('camp6', 481.0, 11.7, 452.8, 483.3, 11.6, 451.75, -0.03)

  await browser.close()
  fs.writeFileSync('/tmp/v66_pts.json', JSON.stringify({ safeSx, safeSy, cageSx, cageSy }))
  const { execSync } = require('child_process')
  execSync(`python3 -c "
from PIL import Image
im = Image.open('/tmp/v66_shchit6.jpg')
im.crop((0, 0, 1280, 500)).save('download/v66/v66_shchit6.jpg', quality=90)
import json
pts = json.load(open('/tmp/v66_pts.json'))
im2 = Image.open('/tmp/v66_shchit6.jpg').convert('RGB')
sx, sy = pts['safeSx'], pts['safeSy'] - 220   # кроп -220px
if 0 <= sx < 1280 and 0 <= sy < 500:
    print('SAFE pixels:', [im2.getpixel((max(0,min(1279,sx+dx)), max(0,min(499,sy+dy)))) for dx in (-25,0,25) for dy in (-25,0,25)])
im3 = Image.open('/tmp/v66_crane6.jpg').convert('RGB')
sx, sy = pts['cageSx'], pts['cageSy']
print('CAGE pixels:', [im3.getpixel((max(0,min(1279,sx+dx)), max(0,min(719,sy+dy)))) for dx in (-25,0,25) for dy in (-25,0,25)])
Image.open('/tmp/v66_crane6.jpg').save('download/v66/v66_crane6.jpg', quality=90)
Image.open('/tmp/v66_camp6.jpg').save('download/v66/v66_camp6.jpg', quality=90)
print('post ok')
"`)
  console.log('done')
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
