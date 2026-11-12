// v78_reshoot.js — пересъёмка крупных планов солдата:
// прятать оверлей «захвати мышь», ставить камеру точно на бота,
// проверять NDC-проекцию бота в кадре ДО снимка
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) {
    const ok = await page.evaluate(() => {
      const g = window.__gameRef?.current
      return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
    })
    if (ok) break
    await sleep(300)
  }
  // прыжок + ускоренная посадка
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 200; i++) {
    const s = await page.evaluate(() => window.__gameRef.current.player.state)
    if (s === 'freefall' || s === 'parachute' || s === 'ground') break
    await sleep(300)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-120, 2.2, 60); g.player.setState('ground')
    g.update()
  })
  await sleep(1500)
  // спрятать оверлей «КЛИКНИТЕ, ЧТОБЫ ЗАХВАТИТЬ МЫШЬ»
  await page.evaluate(() => {
    document.querySelectorAll('div').forEach(d => {
      if (d.childElementCount === 0 && d.innerText && d.innerText.includes('ЗАХВАТИТЬ')) {
        if (d.parentElement) d.parentElement.style.display = 'none'
      }
    })
  })

  // ---- сцена 1: стоящий солдат HOLD, крупно: бот строго ПЕРЕД
  // камерой по текущему взгляду игрока (камера сглаживается —
  // не дёргаем yaw игрока, а ставим бота на готовый луч взгляда) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[7]
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.alive = true
    b.pos.set(g.player.pos.x + fwd.x * 4.5, g.player.pos.y + 0.2, g.player.pos.z + fwd.z * 4.5)
    b.state = 'camp'; b.stateTimer = 60; b.waypoint = null
    b.mesh.visible = true
    g.update()
  })
  await sleep(2500) // кроссфейд в Idle + HOLD довёртка рук
  const proj = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[7]
    const cam = g.camera
    const dir = cam.getWorldDirection(b.mesh.position.clone())
    const rel = b.mesh.position.clone().sub(cam.position)
    const dot = dir.dot(rel) // > 0: перед камерой
    const p = b.mesh.position.clone()
    p.y += 1.1 // грудь солдата
    const ndc = p.project(cam)
    return { x: +ndc.x.toFixed(2), y: +ndc.y.toFixed(2), inFront: dot > 0, visible: b.mesh.visible, d: b.pos.distanceTo(g.player.pos) }
  })
  console.log('NDC бот(грудь):', JSON.stringify(proj))
  await sleep(700)
  await page.screenshot({ path: '/home/z/my-project/download/v78_hold.jpg', quality: 76, type: 'jpeg' })

  // ---- сцена 2: бег НА камеру (15 м впереди, цель — игрок) ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[3]
    const V3 = b.pos.constructor
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.alive = true
    b.pos.set(g.player.pos.x + fwd.x * 15, g.player.pos.y + 0.2, g.player.pos.z + fwd.z * 15)
    b.state = 'roam'; b.stateTimer = 90
    // бежит прямо на камеру игрока
    b.waypoint = new V3(g.player.pos.x, g.player.pos.y, g.player.pos.z)
    b.mesh.visible = true
    g.update()
  })
  await sleep(1600)
  const runNdc = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[3]
    const cam = g.camera
    const dir = cam.getWorldDirection(b.mesh.position.clone())
    const rel = b.mesh.position.clone().sub(cam.position)
    const p = b.mesh.position.clone(); p.y += 1.0
    const ndc = p.project(cam)
    return { x: +ndc.x.toFixed(2), y: +ndc.y.toFixed(2), inFront: dir.dot(rel) > 0, clip: b.mesh.userData.soldier.current, v: b.speedNow.toFixed(1) }
  })
  console.log('NDC бег:', JSON.stringify(runNdc))
  await sleep(400)
  await page.screenshot({ path: '/home/z/my-project/download/v78_run.jpg', quality: 76, type: 'jpeg' })

  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
