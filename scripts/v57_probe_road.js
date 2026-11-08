// v57_probe_road.js — диагностика Ф4.2: почему джип не едет по цепочке дорог
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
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
    g.zone.state = 'final'; g.zone.radius = 9999; g.zone.center.set(0, 0)
    g.zone.updateRed = () => {}
    g.player.pos.set(600, 30, 600)
  })

  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.botDriver)
    if (!jeep) return { setup: false }
    const roads = window.__roads || []
    // (та же цепочка, что в bigtest — по hw и направлению)
    function chainFrom(seg) {
      const used = new Set([seg])
      const pts = [[seg.ax, seg.az], [seg.bx, seg.bz]]
      let cur = seg, len = Math.hypot(seg.bx - seg.ax, seg.bz - seg.az)
      let dirx = seg.bx - seg.ax, dirz = seg.bz - seg.az
      const dl = Math.hypot(dirx, dirz) || 1
      dirx /= dl; dirz /= dl
      for (let k = 0; k < 120; k++) {
        let best = null, bd = 30
        for (const rr of roads) {
          if (used.has(rr) || rr.hw !== seg.hw) continue
          const dd = Math.hypot(rr.ax - cur.bx, rr.az - cur.bz)
          if (dd < bd) {
            const nx = rr.bx - rr.ax, nz = rr.bz - rr.az
            const nl = Math.hypot(nx, nz) || 1
            if ((nx * dirx + nz * dirz) / nl > 0.5) { bd = dd; best = rr }
          }
        }
        if (!best) break
        len += Math.hypot(best.bx - best.ax, best.bz - best.az)
        pts.push([best.bx, best.bz])
        used.add(best)
        cur = best
      }
      return { pts, len, hw: seg.hw }
    }
    let best = null
    for (const seg of roads) {
      if (seg.hw < 3.5) continue
      const c = chainFrom(seg)
      if (!best || c.len > best.len) best = c
    }
    const wpts = best.pts
    const start = wpts[0]
    // диагностика стартовой точки
    const cn = (window.__cn(start[0], start[1]) || [])
    const cnNear = cn.filter(c => Math.hypot(c.cx - start[0], c.cz - start[1]) < 5)
    jeep.pos.set(start[0], window.__terr(start[0], start[1]) + 0.05, start[1])
    jeep.yaw = Math.atan2(wpts[1][0] - start[0], wpts[1][1] - start[1])
    jeep.speed = 0; jeep.occupied = false
    const entered = g.vehicles.enter(jeep, p)
    p.state = 'ground'; p.hp = 100
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    p.keys['KeyW'] = true
    const trace = []
    for (let i = 0; i < 120; i++) {
      jeep.yaw = Math.atan2(wpts[1][0] - jeep.pos.x, wpts[1][1] - jeep.pos.z)
      g.update()
      if (i % 20 === 0) trace.push({ i, speed: +jeep.speed.toFixed(1), y: +jeep.pos.y.toFixed(2), hp: jeep.hp, occupied: jeep.occupied })
    }
    p.keys['KeyW'] = false
    g.vehicles.exitPlayer(jeep, p)
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return {
      setup: true, entered, chainLen: Math.round(best.len), pts: wpts.length,
      start: [+start[0].toFixed(0), +start[1].toFixed(0)],
      terr: +window.__terr(start[0], start[1]).toFixed(2),
      cnTotal: cn.length, cnNear: cnNear.length,
      cnNearXY: cnNear.slice(0, 4).map(c => [+c.cx.toFixed(0), +c.cz.toFixed(0), c.kind]),
      jeepHp: jeep.hp, trace, driving: p.driving,
    }
  })
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}

main().catch(e => { console.error('FATAL:', e); process.exit(1) })
