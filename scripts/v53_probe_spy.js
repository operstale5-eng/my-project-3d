// v53_probe_spy.js — Proxy на player.pos: кто делает большие
// XZ-мутации (|Δ|>0.5)? Лог + стек вызова.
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
    // ---- Proxy-шпион ----
    const real = p.pos
    const logs = []
    const proxy = new Proxy(real, {
      set(target, prop, value) {
        if ((prop === 'x' || prop === 'z') && Math.abs(value - target[prop]) > 0.5) {
          logs.push({ prop, from: +target[prop].toFixed(2), to: +value.toFixed(2), frame: logs.length, stack: (new Error().stack || '').split('\n').slice(1, 6).join(' | ') })
        }
        target[prop] = value
        return true
      },
      get(target, prop) {
        if (prop === 'set') {
          return function (...args) {
            if (Math.abs(args[0] - target.x) > 0.5 || Math.abs(args[2] - target.z) > 0.5) {
              logs.push({ prop: 'set()', from: [+target.x.toFixed(2), +target.z.toFixed(2)], to: [+args[0]?.toFixed?.(2), +args[2]?.toFixed?.(2)], stack: (new Error().stack || '').split('\n').slice(1, 6).join(' | ') })
            }
            return target.set(...args)
          }
        }
        const v = target[prop]
        return typeof v === 'function' ? v.bind(target) : v
      },
    })
    Object.defineProperty(p, 'pos', { get: () => proxy, configurable: true })
    let curYaw = 0
    const jumps = []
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
      if (r - preR > 0.3) jumps.push({ f, preR: +preR.toFixed(2), r: +r.toFixed(2) })
    }
    p.keys['KeyW'] = false
    // вернуть обычный pos
    Object.defineProperty(p, 'pos', { value: real, writable: true, configurable: true })
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { jumps, logs: logs.slice(0, 10) }
  })
  console.log('JUMPS:', JSON.stringify(out.jumps))
  for (const l of out.logs) console.log('SPY:', JSON.stringify(l))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
