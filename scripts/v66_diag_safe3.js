// v66_diag_safe3.js — честная проекция сейфа: матрицы читаются ПОСЛЕ
// settles+рендера (3 c), затем скриншот и пиксельная проверка области.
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
  await sleep(1500)
  await page.evaluate(() => {
    const cv = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => cv, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(469.4, 11.9, 432.6)
    p.yaw = Math.atan2(1.4, 0.9)   // на сейф (468, 433.4)
    p.pitch = -0.55
    g.debugSkipRender = false
  })
  await sleep(3200)   // settles + рендер
  const mats = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    const cam = g.camera
    return {
      P: Array.from(cam.projectionMatrix.elements),
      V: Array.from(cam.matrixWorldInverse.elements),
      player: [p.pos.x, p.pos.y, p.pos.z, p.yaw, p.pitch],
      camPos: [cam.position.x, cam.position.y, cam.position.z],
    }
  })
  await page.screenshot({ path: '/tmp/v66_safe3.jpg', quality: 92, type: 'jpeg' })
  // проекция ЦЕНТРА сейфа и его углов
  const proj = t => {
    const e = mulMatVec(mats.V, [t[0], t[1], t[2], 1])
    const c = mulMatVec(mats.P, e)
    return { x: Math.round((c[0] / c[3] * 0.5 + 0.5) * 1280), y: Math.round((1 - (c[1] / c[3] * 0.5 + 0.5)) * 720), front: c[3] > 0 }
  }
  const center = proj([468, 11.17, 433.5])
  const tl = proj([467.64, 11.5, 433.19]), br = proj([468.36, 10.85, 433.81])
  console.log('player:', mats.player.map(v => +v.toFixed(2)))
  console.log('camPos:', mats.camPos.map(v => +v.toFixed(2)))
  console.log('safe center px:', center, 'tl:', tl, 'br:', br)
  fs.writeFileSync('/tmp/v66_safe3.json', JSON.stringify({ center, tl, br }))
  await browser.close()
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
