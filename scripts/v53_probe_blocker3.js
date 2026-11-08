// ============================================================
// v53_probe_blocker3.js — кто пушит: проверяем и static, и
// dynamic коллайдеры ПОЛНЫМ replicated applyCollider,
// включая цилиндры (у них нет step-up исключения!)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

function applyReplica(c, pos, radius, height, feetY, groundY) {
  // точная копия applyCollider из physics.ts — возвращает
  // {wall:bool, push:[dx,dz]} для АНАЛИЗА (не мутирует pos)
  if (c.kind === 'box') {
    const hx = c.hx, hz = c.hz
    if (feetY + height < c.y0 || feetY > c.y1 - 0.05) return null
    const px = pos.x - c.cx, pz = pos.z - c.cz
    const dx = px - Math.max(-hx, Math.min(hx, px))
    const dz = pz - Math.max(-hz, Math.min(hz, pz))
    const distSq = dx * dx + dz * dz
    if (distSq < radius * radius) {
      if (c.y1 <= feetY + 0.8 && c.y1 > groundY) return { wall: false, why: 'stepUp' }
      if (distSq > 0.000001) {
        const dist = Math.sqrt(distSq)
        const push = (radius - dist) / dist
        return { wall: true, push: [dx * push, dz * push], why: 'box-wall' }
      }
      return { wall: true, push: [0, 0], why: 'inside' }
    }
    return null
  }
  const r = c.r + radius
  const dx = pos.x - c.cx, dz = pos.z - c.cz
  const distSq = dx * dx + dz * dz
  if (distSq < r * r && feetY < c.y1 && feetY + height > c.y0) {
    const dist = Math.max(0.001, Math.sqrt(distSq))
    return { wall: true, push: [dx / dist * (r - dist), dz / dist * (r - dist)], why: 'CYL-WALL (нет step-up!)' }
  }
  return null
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)))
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
  })
  console.log('state:', await page.evaluate(() => window.__gameRef.current.player.state))

  // реплицируем full resolveCollisions со сканом static+dynamic
  const out = await page.evaluate((cfg) => {
    const applyReplica = (c, pos, radius, height, feetY, groundY) => {
      if (c.kind === 'box') {
        const hx = c.hx, hz = c.hz
        if (feetY + height < c.y0 || feetY > c.y1 - 0.05) return null
        const px = pos.x - c.cx, pz = pos.z - c.cz
        const dx = px - Math.max(-hx, Math.min(hx, px))
        const dz = pz - Math.max(-hz, Math.min(hz, pz))
        const distSq = dx * dx + dz * dz
        if (distSq < radius * radius) {
          if (c.y1 <= feetY + 0.8 && c.y1 > groundY) return { wall: false, why: 'stepUp' }
          if (distSq > 0.000001) {
            const dist = Math.sqrt(distSq)
            const push = (radius - dist) / dist
            return { wall: true, push: [dx * push, dz * push], why: 'box-wall' }
          }
          return { wall: true, push: [0, 0], why: 'inside' }
        }
        return null
      }
      const r = c.r + radius
      const dx = pos.x - c.cx, dz = pos.z - c.cz
      const distSq = dx * dx + dz * dz
      if (distSq < r * r && feetY < c.y1 && feetY + height > c.y0) {
        const dist = Math.max(0.001, Math.sqrt(distSq))
        return { wall: true, push: [dx / dist * (r - dist), dz / dist * (r - dist)], why: 'CYL-WALL' }
      }
      return null
    }
    const pos = { x: cfg.px, y: cfg.py, z: cfg.pz }
    const log = []
    const groundY = window.__gh(pos.x, pos.z, cfg.py)
    const R = 0.4, H = 1.8
    const all = []
    for (const c of window.__cn(pos.x, pos.z)) all.push({ src: 'static', c })
    for (const c of window.__dc || []) {
      if (Math.abs(pos.x - c.cx) > 30 || Math.abs(pos.z - c.cz) > 30) continue
      all.push({ src: 'DYN', c })
    }
    log.push({ t: 'groundHeight', v: +groundY.toFixed(2), near: window.__cn(pos.x, pos.z).length, dyn: (window.__dc || []).length })
    for (const { src, c } of all) {
      const res = applyReplica(c, pos, R, H, cfg.py, groundY)
      if (res && res.wall) {
        log.push({
          t: 'PUSH', src, kind: c.kind, cx: +c.cx.toFixed(2), cz: +c.cz.toFixed(2),
          y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), hx: c.hx, hz: c.hz, r: c.r,
          push: res.push.map(v => +v.toFixed(3)), why: res.why,
          vehicle: !!c.vehicle, barrel: !!c.barrel,
        })
      }
    }
    return log
  }, { px: -254.46, py: 27.4, pz: -286.6 })
  console.log('=== СТРЕЛА full scan (после 1-го подтакта) ===')
  for (const l of out) console.log(JSON.stringify(l))

  // и для Т3 у подножия
  const outB = await page.evaluate((cfg) => {
    const applyReplica = (c, pos, radius, height, feetY, groundY) => {
      if (c.kind === 'box') {
        const hx = c.hx, hz = c.hz
        if (feetY + height < c.y0 || feetY > c.y1 - 0.05) return null
        const px = pos.x - c.cx, pz = pos.z - c.cz
        const dx = px - Math.max(-hx, Math.min(hx, px))
        const dz = pz - Math.max(-hz, Math.min(hz, pz))
        const distSq = dx * dx + dz * dz
        if (distSq < radius * radius) {
          if (c.y1 <= feetY + 0.8 && c.y1 > groundY) return { wall: false, why: 'stepUp' }
          if (distSq > 0.000001) {
            const dist = Math.sqrt(distSq)
            const push = (radius - dist) / dist
            return { wall: true, push: [dx * push, dz * push], why: 'box-wall' }
          }
          return { wall: true, push: [0, 0], why: 'inside' }
        }
        return null
      }
      const r = c.r + radius
      const dx = pos.x - c.cx, dz = pos.z - c.cz
      const distSq = dx * dx + dz * dz
      if (distSq < r * r && feetY < c.y1 && feetY + height > c.y0) {
        const dist = Math.max(0.001, Math.sqrt(distSq))
        return { wall: true, push: [dx / dist * (r - dist), dz / dist * (r - dist)], why: 'CYL-WALL' }
      }
      return null
    }
    const pos = { x: cfg.px, y: cfg.py, z: cfg.pz }
    const log = []
    const groundY = window.__gh(pos.x, pos.z, cfg.py)
    const R = 0.4, H = 1.8
    const all = []
    for (const c of window.__cn(pos.x, pos.z)) all.push({ src: 'static', c })
    for (const c of window.__dc || []) {
      if (Math.abs(pos.x - c.cx) > 30 || Math.abs(pos.z - c.cz) > 30) continue
      all.push({ src: 'DYN', c })
    }
    log.push({ t: 'groundHeight', v: +groundY.toFixed(2), near: window.__cn(pos.x, pos.z).length, dyn: (window.__dc || []).length })
    for (const { src, c } of all) {
      const res = applyReplica(c, pos, R, H, cfg.py, groundY)
      if (res && res.wall) {
        log.push({
          t: 'PUSH', src, kind: c.kind, cx: +c.cx.toFixed(2), cz: +c.cz.toFixed(2),
          y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), hx: c.hx, hz: c.hz, r: c.r,
          push: res.push.map(v => +v.toFixed(3)), why: res.why, vehicle: !!c.vehicle,
        })
      }
    }
    return log
  }, { px: 40.6, py: 13, pz: -547.8 })
  console.log('=== Т3 full scan ===')
  for (const l of outB) console.log(JSON.stringify(l))
  console.log('ERRORS:', errs.length ? errs.slice(0, 6) : 'none')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
