// v69_probe2.js — что блокирует игрока на северном борту входной
// шахты (z 639.1, y 9.15) при выходе из туннеля?
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100; p.grounded = true; p.vel.set(0, 0, 0)
    p.pos.set(-64.3, 9.15, 639.15); p.yaw = 0; p.pitch = 0
    g.matchTime = 210
  })
  await sleep(1200)
  // проба: шаг на север 1 м — кто толкает?
  const probe = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.keys['KeyW'] = true
    const frames = []
    for (let f = 0; f < 10; f++) {
      g.update()
      frames.push({ x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2) })
    }
    p.keys['KeyW'] = false
    // ручной rcDbg в точке
    p.pos.set(-64.3, 9.15, 639.05)
    const r = window.__rc2(p.pos, 0.4, 1.8, p.pos.y)
    const dbg = (window).__rcDbg || []
    const pushers = r.hit ? dbg.map(c => `${c.kind}@(${c.cx.toFixed(1)},${c.cz.toFixed(1)}) y${(c.y0 || 0).toFixed(1)}..${(c.y1 || 0).toFixed(1)} hx${c.hx} hz${c.hz}${c.stair ? ' STAIR' : ''}`) : []
    return { frames, hit: r.hit, groundY: r.groundY, pushers, end: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2) } }
  })
  console.log('PROBE:', JSON.stringify(probe, null, 1))
  await browser.close()
}
main().catch(e => { console.log('FATAL', e.message); process.exit(1) })
