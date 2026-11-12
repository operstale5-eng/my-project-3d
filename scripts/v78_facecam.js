// v78_facecam.js — чистый снимок: солдат лицом к камере, винтовка
// смотрит на зрителя (HOLD + наводка по курсу)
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
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 200; i++) {
    const s = await page.evaluate(() => window.__gameRef.current.player.state)
    if (s === 'freefall' || s === 'parachute' || s === 'ground') break
    await sleep(300)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    // площадь посёлка ЛУГОВОЕ — открытое место без деревьев
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 0.8
    g.update()
  })
  await sleep(1500)
  await page.evaluate(() => {
    document.querySelectorAll('div').forEach(d => {
      if (d.childElementCount === 0 && d.innerText && d.innerText.includes('ЗАХВАТИТЬ')) {
        if (d.parentElement) d.parentElement.style.display = 'none'
      }
    })
  })
  // бот перед камерой, лицом к зрителю
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.alive = true
    b.pos.set(g.player.pos.x + fwd.x * 4.5, g.player.pos.y + 0.2, g.player.pos.z + fwd.z * 4.5)
    b.state = 'camp'; b.stateTimer = 90; b.waypoint = null
    b.mesh.visible = true
    g.update()
  })
  await sleep(2400)
  // перед самым снимком: развернуть бота ЛИЦОМ к камере (camp медленно
  // вращает yaw — фиксируем прямо перед кадром)
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const b = g.bots.bots[9]
      b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
      g.update()
    })
    await sleep(220)
  }
  const ndc = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const p = b.mesh.position.clone(); p.y += 1.1
    const n = p.project(g.camera)
    return { x: +n.x.toFixed(2), y: +n.y.toFixed(2), yaw: +b.yaw.toFixed(2) }
  })
  console.log('NDC:', JSON.stringify(ndc))
  await page.screenshot({ path: '/home/z/my-project/download/v78_hold.jpg', quality: 78, type: 'jpeg' })
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
