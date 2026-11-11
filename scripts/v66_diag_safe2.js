// v66_diag_safe2.js — диагностика сейфа БЕЗ THREE: проекция точки
// сейфа в экранные координаты руками (P·V·[x,y,z,1]) + проверка,
// что камера смотрит на сейф; цвет пикселя проверим отдельно PIL-ом.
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
    p.pos.set(470.2, 11.9, 433.5)
    p.yaw = Math.PI / 2   // строго на запад
    p.pitch = -0.12
    g.debugSkipRender = false
  })
  await sleep(3000)
  await page.screenshot({ path: 'download/v66/v66_diag_safe.jpg', quality: 92, type: 'jpeg' })

  const diag = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    const cam = g.camera
    const safe = window.__safes.find(s => Math.abs(s.x - 468) < 0.3 && Math.abs(s.z - 433.5) < 0.3)
    return {
      player: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3) },
      camPos: [+(cam.position.x).toFixed(2), +(cam.position.y).toFixed(2), +(cam.position.z).toFixed(2)],
      camDir: (() => { const m = Array.from(cam.matrixWorld.elements); return [+-m[8].toFixed(3), +-m[9].toFixed(3), +-m[10].toFixed(3)] })(),
      P: Array.from(cam.projectionMatrix.elements).map(v => +v.toFixed(3)),
      V: Array.from(cam.matrixWorldInverse.elements).map(v => +v.toFixed(3)),
      safe: safe ? { x: safe.x, y: +safe.y.toFixed(2), z: safe.z } : null,
      nsafes: window.__safes.length,
    }
  })
  // проекция сейфа (центр корпуса y+0.47) в пиксели
  const target = [diag.safe.x, diag.safe.y + 0.47, diag.safe.z, 1]
  const eye = mulMatVec(diag.V, target)
  const clip = mulMatVec(diag.P, eye)
  const sx = Math.round((clip[0] / clip[3] * 0.5 + 0.5) * 1280)
  const sy = Math.round((1 - (clip[1] / clip[3] * 0.5 + 0.5)) * 720)
  diag.safeScreen = { x: sx, y: sy, inFront: clip[3] > 0 }
  fs.writeFileSync('/tmp/v66_diag_safe.json', JSON.stringify(diag, null, 1))
  console.log(JSON.stringify({ player: diag.player, camPos: diag.camPos, camDir: diag.camDir, safe: diag.safe, safeScreen: diag.safeScreen, nsafes: diag.nsafes }, null, 1))
  await browser.close()
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
