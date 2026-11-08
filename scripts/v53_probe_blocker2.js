// ============================================================
// v53_probe_blocker2.js — точная реплика субтактов updateGround
// с НАСТОЯЩИМ resolveCollisions: на каждом подтакте печатаем
// кто и насколько сдвинул игрока.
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

  const out = await page.evaluate(cfg => {
    // позиция-вектор, как у игрока (THREE.Vector3 совместим по полям)
    const pos = { x: cfg.px, y: cfg.py, z: cfg.pz }
    const log = []
    const gh0 = window.__gh(pos.x, pos.z, pos.y)
    log.push({ t: 'groundHeight@start', v: +gh0.toFixed(3) })
    // 2 подтакта по 0.1375 (speed 5.5 · dt 0.05 / 2)
    const mv = { x: cfg.dirX * 0.1375, z: cfg.dirZ * 0.1375 }
    for (let s = 0; s < 2; s++) {
      pos.x += mv.x
      pos.z += mv.z
      const preX = pos.x, preZ = pos.z
      const res = window.__rc2(pos, 0.4, 1.8, cfg.py)
      const dx = pos.x - preX, dz = pos.z - preZ
      log.push({
        t: 'substep ' + s, movedTo: [+pos.x.toFixed(3), +pos.z.toFixed(3)],
        push: [+dx.toFixed(3), +dz.toFixed(3)], hit: res.hit, groundY: +res.groundY.toFixed(2),
      })
      if (Math.abs(dx) > 1e-4 || Math.abs(dz) > 1e-4) {
        // кто это сделал: пересканируем всех рядом
        const near = window.__cn(pos.x, pos.z)
        const R = 0.4, feetY = cfg.py, groundY = res.groundY
        for (const c of near) {
          if (feetY + 1.8 < c.y0 || feetY > c.y1 - 0.05) continue
          if (c.kind === 'box') {
            const px = pos.x - c.cx, pz = pos.z - c.cz
            const qx = px - Math.max(-c.hx, Math.min(c.hx, px))
            const qz = pz - Math.max(-c.hz, Math.min(c.hz, pz))
            if (qx * qx + qz * qz < R * R) {
              const stepUp = c.y1 <= feetY + 0.8 && c.y1 > groundY
              log.push({ t: '  touching box', cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), stepUpExempt: stepUp, dist: +Math.hypot(qx, qz).toFixed(3) })
            }
          } else {
            const dx2 = pos.x - c.cx, dz2 = pos.z - c.cz
            const rr = c.r + R
            if (dx2 * dx2 + dz2 * dz2 < rr * rr && feetY < c.y1 && feetY + 1.8 > c.y0) {
              log.push({ t: '  touching cyl', cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), r: c.r, dist: +Math.hypot(dx2, dz2).toFixed(3) })
            }
          }
        }
      }
    }
    // floorHeight после движения
    const fh = window.__fh ? window.__fh(pos.x, pos.z, cfg.py) : null
    log.push({ t: 'floorHeight@end', v: fh !== null ? +fh.toFixed(3) : 'n/a' })
    return log
  }, {
    // СТРЕЛА stuck: идём на восток (к оси башни/ступеням)
    px: -254.6, py: 27.4, pz: -286.6, dirX: 1, dirZ: 0,
  })
  console.log('=== СТРЕЛА substep trace ===')
  for (const l of out) console.log(JSON.stringify(l))
  console.log('ERRORS:', errs.length ? errs.slice(0, 6) : 'none')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
