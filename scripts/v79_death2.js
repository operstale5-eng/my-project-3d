// v79_death2.js — траектория смерти: семплы каждый секунду после killBot
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(15000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 200; i++) {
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
    const b = g.bots.bots[9]
    b.alive = true; b.hp = 100
    b.pos.set(g.player.pos.x + 3.5, g.player.pos.y, g.player.pos.z + 3.5)
    b.state = 'camp'; b.stateTimer = 999; b.waypoint = null; b.target = null
    b.yaw = 0
    g.update()
    g.bots.killBot(b, 'ТЕСТ', 'тест')
  })
  for (const t of [500, 1500, 2500, 3500, 4600, 6000]) {
    await sleep(t === 500 ? 500 : 1000)
    const r = await page.evaluate(() => {
      const g = window.__gameRef.current
      const b = g.bots.bots[9]
      const s = b.mesh.userData.soldier
      b.mesh.updateMatrixWorld(true)
      const V = g.player.pos.constructor
      const mp = b.mesh.getWorldPosition(new V())
      const hips = b.mesh.getObjectByName('mixamorigHips')
      const d = s.actions.death
      return {
        hips: hips ? +hips.getWorldPosition(new V()).sub(mp).y.toFixed(2) : null,
        clip: s.current, played: s.deathPlayed, playing: s.playing,
        dTime: +d.time.toFixed(2), dW: +d.getEffectiveWeight().toFixed(2),
        dRun: d.isRunning(), dPaused: d.paused,
        dTS: +d.timeScale.toFixed(2),
      }
    })
    console.log(`t=${t}:`, JSON.stringify(r))
  }
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
