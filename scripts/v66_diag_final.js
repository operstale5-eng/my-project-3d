// v66_diag_final.js — пиксельная верификация: (1) ржавое полотно двери
// на camp9 — кластер rust-пикселей у вагона; (2) сейф на shchit9 —
// проекция после settles + steel-пиксели; (3) размеры листа на экране.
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

  // ---- ДВЕРЬ: игрок на точке camp9, матрицы ПОСЛЕ settle ----
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(481.3, 11.6, 450.5)
    p.yaw = Math.atan2(2.3, 1.8)
    p.pitch = -0.03
    g.debugSkipRender = false
  })
  await sleep(3200)
  const doorMats = await page.evaluate(() => {
    const g = window.__gameRef.current
    const cam = g.camera
    const p = g.player
    return { P: Array.from(cam.projectionMatrix.elements), V: Array.from(cam.matrixWorldInverse.elements), player: [p.pos.x, p.pos.y, p.pos.z] }
  })
  await page.screenshot({ path: '/tmp/v66_campdiag.jpg', quality: 92, type: 'jpeg' })
  console.log('door player:', doorMats.player.map(v => +v.toFixed(2)))
  // проекция точек листа: петля (483.85, 11.5, 451.95) и кончик (482.96, 11.5, 452.66)
  const proj = t => { const e = mulMatVec(doorMats.V, [t[0], t[1], t[2], 1]); const c = mulMatVec(doorMats.P, e); return [Math.round((c[0]/c[3]*0.5+0.5)*1280), Math.round((1-(c[1]/c[3]*0.5+0.5))*720), c[3] > 0] }
  const hingePx = proj([483.85, 11.5, 451.95]), tipPx = proj([482.96, 11.5, 452.66])
  console.log('leaf hinge px:', hingePx, 'tip px:', tipPx)

  // ---- СЕЙФ: точка shchit9 ----
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(467.8, 11.9, 430.6)
    p.yaw = Math.atan2(0.8, 2.9)
    p.pitch = -0.35
    g.debugSkipRender = false
  })
  await sleep(3200)
  const safeMats = await page.evaluate(() => {
    const g = window.__gameRef.current
    const cam = g.camera
    const p = g.player
    return { P: Array.from(cam.projectionMatrix.elements), V: Array.from(cam.matrixWorldInverse.elements), player: [p.pos.x, p.pos.y, p.pos.z] }
  })
  await page.screenshot({ path: '/tmp/v66_safediag.jpg', quality: 92, type: 'jpeg' })
  console.log('safe player:', safeMats.player.map(v => +v.toFixed(2)))
  const proj2 = t => { const e = mulMatVec(safeMats.V, [t[0], t[1], t[2], 1]); const c = mulMatVec(safeMats.P, e); return [Math.round((c[0]/c[3]*0.5+0.5)*1280), Math.round((1-(c[1]/c[3]*0.5+0.5))*720), c[3] > 0] }
  const safeTop = proj2([467, 11.5, 433.6]), safeBot = proj2([467, 10.7, 433.6])
  console.log('safe top px:', safeTop, 'bottom px:', safeBot)

  await browser.close()
  fs.writeFileSync('/tmp/v66_finalpts.json', JSON.stringify({ hingePx, tipPx, safeTop, safeBot }))
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
