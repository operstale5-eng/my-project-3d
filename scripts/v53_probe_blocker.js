// ============================================================
// v53_probe_blocker.js — кто именно выталкивает игрока
// на лестницах «СТРЕЛА» (метео) и Т3 (ветропарк)?
// Воспроизводим кадр застревания, печатаем все коллайдеры
// в 2 м с вердиктом applyCollider (стена/ступень/пол).
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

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

  // ---------- диагностика в точке застревания ----------
  const diag = await page.evaluate(cfg => {
    const g = window.__gameRef.current
    const p = g.player
    // поставить игрока в точку застревания
    p.pos.set(cfg.px, cfg.py, cfg.pz)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.keys['KeyW'] = true
    p.yaw = cfg.yaw
    const near = window.__cn(cfg.px, cfg.pz)
    const R = 0.4, H = 1.8, feetY = cfg.py
    const groundY = window.__terr(cfg.px, cfg.pz)
    const verdicts = []
    for (const c of near) {
      // вертикальный гейт тела
      if (feetY + H < c.y0 || feetY > c.y1 - 0.05) continue
      let dist = 0
      if (c.kind === 'box') {
        const px = cfg.px - c.cx, pz = cfg.pz - c.cz
        const dx = px - Math.max(-c.hx, Math.min(c.hx, px))
        const dz = pz - Math.max(-c.hz, Math.min(c.hz, pz))
        dist = Math.hypot(dx, dz)
        if (dist < R) {
          const stepUp = c.y1 <= feetY + 0.8 && c.y1 > groundY
          verdicts.push({ kind: 'box', cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), hx: c.hx, hz: c.hz, dist: +dist.toFixed(2), WALL: !stepUp })
        }
      } else {
        const dx = cfg.px - c.cx, dz = cfg.pz - c.cz
        dist = Math.hypot(dx, dz)
        if (dist < c.r + R) {
          verdicts.push({ kind: 'box', cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), r: c.r, dist: +dist.toFixed(2), WALL: true })
        }
      }
    }
    // floorHeight: что видно как пол
    let best = groundY
    const floors = []
    for (const c of near) {
      if (c.kind !== 'box') continue
      if (Math.abs(cfg.px - c.cx) < c.hx && Math.abs(cfg.pz - c.cz) < c.hz) {
        if (c.y1 <= feetY + 0.7 && c.y1 > best) { best = c.y1; floors.push({ cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y1: +c.y1.toFixed(2) }) }
      }
    }
    // один кадр вперёд — куда сдвинет
    const preX = p.pos.x, preZ = p.pos.z
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    p.keys['KeyW'] = false
    return {
      collidersNearCount: near.length,
      verdicts,
      floors,
      groundY: +groundY.toFixed(2),
      floorH: +best.toFixed(2),
      after: { x: +(p.pos.x - preX).toFixed(2), y: +p.pos.y.toFixed(2), z: +(p.pos.z - preZ).toFixed(2) },
    }
  }, {
    // СТРЕЛА: точка застревания из пробы
    px: -254.6, py: 27.4, pz: -286.6, yaw: -2.0,
  })
  console.log('=== СТРЕЛА stuck (-254.6, 27.4, -286.6) ===')
  console.log(JSON.stringify(diag, null, 1))

  // ---------- Т3: точка у подножия (не поднялся ВООБЩЕ) ----------
  const diagB = await page.evaluate(cfg => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(cfg.px, cfg.py, cfg.pz)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.keys['KeyW'] = true
    p.yaw = cfg.yaw
    const near = window.__cn(cfg.px, cfg.pz)
    const R = 0.4, H = 1.8, feetY = cfg.py
    const groundY = window.__terr(cfg.px, cfg.pz)
    const verdicts = []
    for (const c of near) {
      if (feetY + H < c.y0 || feetY > c.y1 - 0.05) continue
      if (c.kind === 'box') {
        const px = cfg.px - c.cx, pz = cfg.pz - c.cz
        const dx = px - Math.max(-c.hx, Math.min(c.hx, px))
        const dz = pz - Math.max(-c.hz, Math.min(c.hz, pz))
        const dist = Math.hypot(dx, dz)
        if (dist < R) {
          const stepUp = c.y1 <= feetY + 0.8 && c.y1 > groundY
          verdicts.push({ kind: 'box', cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), hx: c.hx, hz: c.hz, dist: +dist.toFixed(2), WALL: !stepUp })
        }
      } else {
        const dx = cfg.px - c.cx, dz = cfg.pz - c.cz
        const dist = Math.hypot(dx, dz)
        if (dist < c.r + R) {
          verdicts.push({ kind: 'cyl', cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), r: c.r, dist: +dist.toFixed(2), WALL: true })
        }
      }
    }
    let best = groundY
    const floors = []
    for (const c of near) {
      if (c.kind !== 'box') continue
      if (Math.abs(cfg.px - c.cx) < c.hx && Math.abs(cfg.pz - c.cz) < c.hz) {
        if (c.y1 <= feetY + 0.7 && c.y1 > best) { best = c.y1; floors.push({ cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y1: +c.y1.toFixed(2) }) }
      }
    }
    const preX = p.pos.x, preZ = p.pos.z
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    p.keys['KeyW'] = false
    return { collidersNearCount: near.length, verdicts, floors, groundY: +groundY.toFixed(2), floorH: +best.toFixed(2), after: { x: +(p.pos.x - preX).toFixed(2), y: +p.pos.y.toFixed(2), z: +(p.pos.z - preZ).toFixed(2) } }
  }, {
    // Т3: подножие, идём к первой ступени (a0=1.921, старт юго-восток)
    px: 42 + Math.cos(1.921) * 3.5, py: 13, pz: -550 + Math.sin(1.921) * 3.5, yaw: Math.PI / 2 + 0.35 + Math.PI / 2,
  })
  console.log('=== Т3 base ===')
  console.log(JSON.stringify(diagB, null, 1))
  console.log('ERRORS:', errs.length ? errs.slice(0, 6) : 'none')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
