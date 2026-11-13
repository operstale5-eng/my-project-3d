// v79_grip.js — стабильные постановочные кадры: хват (aim) и огонь
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(18000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 250; i++) {
    const st = await page.evaluate(() => {
      const g = window.__gameRef?.current
      const n = g?.bots?.bots?.filter(b => b.mesh.userData.soldier)?.length ?? 0
      return { phase: g?.phase, soldiers: n }
    })
    if (st.phase === 'plane' && st.soldiers > 0) break
    await sleep(300)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 400; i++) {
    const s = await page.evaluate(() => window.__gameRef?.current?.player?.state)
    if (s === 'ground') break
    await sleep(300)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z); g.player.setState('ground')
    g.player.yaw = 0.8; g.player.pitch = 0
    g.update()
    for (const b of g.bots.bots) {
      if (b.id === 9 || b.id === 11 || !b.alive) continue
      b.pos.set(t.x + 250, 40, t.z + 250)
      b.waypoint = null
    }
    document.querySelectorAll('div').forEach(d => {
      if (d.childElementCount === 0 && /КУЛАКИ/.test(d.innerText || '')) {
        if (d.parentElement) d.parentElement.style.display = 'none'
      }
    })
  })
  await sleep(1500)

  // ---- ХВАТ: статичный бот в боевой стойке лицом к камере ----
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.bots.bots[9]
    const fwd = g.camera.getWorldDirection(b.mesh.position.clone())
    fwd.y = 0; fwd.normalize()
    b.alive = true; b.hp = 100
    b.pos.set(g.player.pos.x + fwd.x * 3.2, g.player.pos.y, g.player.pos.z + fwd.z * 3.2)
    b.state = 'camp'; b.stateTimer = 9999; b.waypoint = null; b.target = null
    b.speedNow = 0
    b.yaw = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z)
    g.update()
    // интервальная фиксация: camp + лицом к камере
    window.__v79hold = setInterval(() => {
      const gg = window.__gameRef.current
      const bb = gg.bots.bots[9]
      if (!bb || !bb.alive) { clearInterval(window.__v79hold); return }
      bb.state = 'camp'; bb.waypoint = null; bb.target = null; bb.speedNow = 0
      bb.yaw = Math.atan2(gg.player.pos.x - bb.pos.x, gg.player.pos.z - bb.pos.z)
    }, 90)
  })
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v79/v79_aim.jpg', quality: 80, type: 'jpeg' })

  // ---- ОГОНЬ: тот же бот, окно огня ----
  await page.evaluate(() => {
    clearInterval(window.__v79hold)
    window.__v79fire2 = setInterval(() => {
      const gg = window.__gameRef.current
      const bb = gg.bots.bots[9]
      if (!bb || !bb.alive) { clearInterval(window.__v79fire2); return }
      bb.state = 'camp'; bb.waypoint = null; bb.target = null; bb.speedNow = 0
      bb.yaw = Math.atan2(gg.player.pos.x - bb.pos.x, gg.player.pos.z - bb.pos.z)
      bb.fireT = 0.4
    }, 90)
  })
  await sleep(700)
  await page.screenshot({ path: '/home/z/my-project/download/v79/v79_fire.jpg', quality: 80, type: 'jpeg' })
  await page.evaluate(() => clearInterval(window.__v79fire2))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
