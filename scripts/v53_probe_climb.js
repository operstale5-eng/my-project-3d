// ============================================================
// v53_probe_climb.js — живой пробник ЛЕСТНИЦ:
//  A. Башня «СТРЕЛА» (метео): 19 ступеней × 0.3, R=1.25
//  B. Турбина Т3 (ветропарк): 44 ступени × 0.6, R=2.65
// Симулируем игрока: W зажат, yaw доводится на следующий
// центр ступени (как человек, идущий вверх по спирали).
// Фиксируем: старт Y, макс Y, «застревания» (Y не растёт
// при движении), выталкивания (горизонтальный дрейф от оси).
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v53'
fs.mkdirSync(DIR, { recursive: true })

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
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
  })
  console.log('state:', await page.evaluate(() => window.__gameRef.current.player.state))

  // ---------- A. «СТРЕЛА» ----------
  // ZIPLINE-константы мира (world.ts): анкер за краем палубы
  const A = { ax: -252.1, ay: 33.25, az: -283.7, bx: -152, by: 17.7, bz: -188 }
  console.log('zipline A/B:', JSON.stringify(A))
  const L = Math.hypot(A.bx - A.ax, A.bz - A.az)
  const ux = (A.bx - A.ax) / L, uz = (A.bz - A.az) / L
  const TC = { x: A.ax - ux * 2.6, z: A.az - uz * 2.6 }
  const gyT = await page.evaluate(t => window.__terr(t.x, t.z), TC)
  console.log('СТРЕЛА tower center:', JSON.stringify(TC), 'terrain gy=', gyT)

  const resA = await page.evaluate(cfg => {
    const climbFn = (cfg) => {
      const g = window.__gameRef.current
      const p = g.player
      g.debugSkipRender = true
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      const out = { frames: [], stuckAt: null, maxR: 0, wallHits: 0 }
      const sx = cfg.cx + Math.cos(cfg.a0) * cfg.R
      const sz = cfg.cz + Math.sin(cfg.a0) * cfg.R
      p.pos.set(sx, cfg.gy + 0.05, sz)
      p.vel.set(0, 0, 0); p.grounded = true
      p.driving = false; p.riding = false; p.manning = false
      p.prone = false; p.crouched = false; p.hp = 100
      p.keys['KeyW'] = true; p.keys['ShiftLeft'] = false
      let lastY = p.pos.y, stuck = 0
      const preX = p.pos.x, preZ = p.pos.z
      for (let f = 0; f < cfg.frames; f++) {
        const idx = Math.max(0, Math.min(cfg.N, Math.round((p.pos.y - cfg.gy) / cfg.rise)))
        const ni = Math.min(idx + 1, cfg.N)
        const na = cfg.a0 + ni * cfg.DA
        const tx = cfg.cx + Math.cos(na) * cfg.R
        const tz = cfg.cz + Math.sin(na) * cfg.R
        const dx = tx - p.pos.x, dz = tz - p.pos.z
        const L2 = Math.hypot(dx, dz) || 1
        p.yaw = Math.atan2(-dx / L2, -dz / L2)
        const prePX = p.pos.x, prePZ = p.pos.z
        g.update()
        // выталкивание: игрока сдвинуло НЕ в сторону цели
        const drift = Math.hypot(p.pos.x - prePX - (dx / L2) * 0.27, p.pos.z - prePZ - (dz / L2) * 0.27)
        if (drift > 0.12) out.wallHits++
        const r = Math.hypot(p.pos.x - cfg.cx, p.pos.z - cfg.cz)
        out.maxR = Math.max(out.maxR, r)
        if (f % 15 === 0) out.frames.push({ f, y: +p.pos.y.toFixed(2), r: +r.toFixed(2) })
        if (p.pos.y <= lastY + 0.001) stuck++; else { stuck = 0; lastY = p.pos.y }
        if (stuck > 25 && out.stuckAt === null) out.stuckAt = { f, y: +p.pos.y.toFixed(2) }
        if (p.pos.y >= cfg.gy + cfg.topY - 0.05) { out.reached = f; break }
      }
      out.endY = +p.pos.y.toFixed(2); out.targetY = +(cfg.gy + cfg.topY).toFixed(2)
      out.hp = p.hp; out.x = +p.pos.x.toFixed(1); out.z = +p.pos.z.toFixed(1)
      out.startD = +Math.hypot(preX - cfg.cx, preZ - cfg.cz).toFixed(2)
      p.keys['KeyW'] = false
      g.clock.getDelta = orig; g.debugSkipRender = false
      return out
    }
    return climbFn(cfg)
  }, { cx: TC.x, cz: TC.z, gy: gyT, R: 1.25, a0: -2.33, DA: Math.PI * 2 / 19, N: 19, rise: 0.3, topY: 6.0, frames: 400 })
  console.log('=== A. «СТРЕЛА» climb ===')
  console.log(JSON.stringify(resA, null, 1))

  // ---------- B. Турбина Т3 ----------
  const T3 = { x: 42, z: -550 }
  const gyB = 13
  const resB = await page.evaluate(cfg => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const out = { frames: [], stuckAt: null, maxR: 0, wallHits: 0 }
    const sx = cfg.cx + Math.cos(cfg.a0) * (cfg.R + 0.9)
    const sz = cfg.cz + Math.sin(cfg.a0) * (cfg.R + 0.9)
    p.pos.set(sx, cfg.gy + 0.05, sz)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.keys['KeyW'] = true; p.keys['ShiftLeft'] = false
    let lastY = p.pos.y, stuck = 0
    for (let f = 0; f < cfg.frames; f++) {
      const idx = Math.max(0, Math.min(cfg.N, Math.round((p.pos.y - cfg.gy) / cfg.rise)))
      const ni = Math.min(idx + 1, cfg.N)
      const na = cfg.a0 + ni * cfg.DA
      const tx = cfg.cx + Math.cos(na) * cfg.R
      const tz = cfg.cz + Math.sin(na) * cfg.R
      const dx = tx - p.pos.x, dz = tz - p.pos.z
      const L2 = Math.hypot(dx, dz) || 1
      p.yaw = Math.atan2(-dx / L2, -dz / L2)
      const prePX = p.pos.x, prePZ = p.pos.z
      g.update()
      const drift = Math.hypot(p.pos.x - prePX - (dx / L2) * 0.27, p.pos.z - prePZ - (dz / L2) * 0.27)
      if (drift > 0.12) out.wallHits++
      const r = Math.hypot(p.pos.x - cfg.cx, p.pos.z - cfg.cz)
      out.maxR = Math.max(out.maxR, r)
      if (f % 25 === 0) out.frames.push({ f, y: +p.pos.y.toFixed(2), r: +r.toFixed(2) })
      if (p.pos.y <= lastY + 0.001) stuck++; else { stuck = 0; lastY = p.pos.y }
      if (stuck > 25 && out.stuckAt === null) out.stuckAt = { f, y: +p.pos.y.toFixed(2) }
      if (p.pos.y >= cfg.gy + cfg.topY - 0.05) { out.reached = f; break }
    }
    out.endY = +p.pos.y.toFixed(2); out.targetY = +(cfg.gy + cfg.topY).toFixed(2)
    out.hp = p.hp; out.x = +p.pos.x.toFixed(1); out.z = +p.pos.z.toFixed(1)
    p.keys['KeyW'] = false
    g.clock.getDelta = orig; g.debugSkipRender = false
    return out
  }, { cx: T3.x, cz: T3.z, gy: gyB, R: 2.65, a0: Math.PI / 2 + 0.35, DA: Math.PI * 2 * 1.5 / 44, N: 44, rise: 0.6, topY: 26.4, frames: 900 })
  console.log('=== B. Турбина Т3 climb ===')
  console.log(JSON.stringify(resB, null, 1))

  console.log('ERRORS:', errs.length ? errs.slice(0, 5) : 'none')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
