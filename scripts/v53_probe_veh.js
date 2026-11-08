// v53_probe_veh.js — кто наезжает: лог машин вокруг метео в момент цикла
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    g.player.takeDamage = () => 0
    g.player.onFallDamage = () => 0
  })
  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const cfg = { cx: -253.979, cz: -285.497, R: 1.25, a0: -2.33, DA: Math.PI * 2 / 19 }
    p.pos.set(cfg.cx + Math.cos(cfg.a0) * cfg.R, 26.52, cfg.cz + Math.sin(cfg.a0) * cfg.R)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.keys['KeyW'] = true
    let curYaw = 0
    const vehAt = []
    for (let f = 0; f < 40; f++) {
      const curA = Math.atan2(p.pos.z - cfg.cz, p.pos.x - cfg.cx)
      const targetA = curA + cfg.DA
      const tx = cfg.cx + Math.cos(targetA) * cfg.R
      const tz = cfg.cz + Math.sin(targetA) * cfg.R
      const dx = tx - p.pos.x, dz = tz - p.pos.z
      const L2 = Math.hypot(dx, dz) || 1
      const wantYaw = Math.atan2(-dx / L2, -dz / L2)
      let dY = wantYaw - curYaw
      while (dY > Math.PI) dY -= Math.PI * 2
      while (dY < -Math.PI) dY += Math.PI * 2
      curYaw += Math.max(-0.55, Math.min(0.55, dY))
      p.yaw = curYaw
      const preR = Math.hypot(p.pos.x - cfg.cx, p.pos.z - cfg.cz)
      g.update()
      const r = Math.hypot(p.pos.x - cfg.cx, p.pos.z - cfg.cz)
      if (r - preR > 0.3) {
        // скачок: логируем все машины в 40 м
        const vs = []
        for (const v of g.vehicles.vehicles) {
          const d = Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z)
          if (d < 40) vs.push({ x: +v.pos.x.toFixed(1), z: +v.pos.z.toFixed(1), y: +v.pos.y.toFixed(1), d: +d.toFixed(1), hp: v.hp, dr: v.driver ? 'bot' : '—' })
        }
        vehAt.push({ f, r: +r.toFixed(2), preR: +preR.toFixed(2), y: +p.pos.y.toFixed(2), vehs: vs })
      }
    }
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return vehAt
  })
  for (const v of out) console.log(JSON.stringify(v))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
