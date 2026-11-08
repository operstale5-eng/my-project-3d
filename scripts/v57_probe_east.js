// v57_probe_east.js — кто бьёт водителя при восточной атаке озера:
// покадровый наблюдатель hp + позиция в момент урона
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
    g.zone.state = 'final'; g.zone.radius = 9999; g.zone.center.set(-104, 164)
    g.zone.updateRed = () => {}
    g.player.pos.set(600, 30, 600)
    for (const b of g.bots.bots) if (b.alive) { b.pos.set(500, 40, 500); b.state = 'roam'; b.target = null; b.stateTimer = 999 }
    for (const v of g.vehicles.vehicles) { if (v.botDriver) v.botDriver = null }
  })

  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    const jeep = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.botDriver)
    if (!jeep) return { setup: false }
    jeep.pos.set(-56, window.__terr(-56, 164) + 0.05, 164)
    jeep.yaw = -Math.PI / 2 // на запад, в озеро
    jeep.speed = 14; jeep.occupied = false
    g.vehicles.enter(jeep, p)
    p.state = 'ground'; p.hp = 100
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    p.keys['KeyW'] = true
    const hits = []
    let prevHp = 100
    for (let i = 0; i < 160; i++) {
      g.update()
      if (p.hp < prevHp - 0.01) {
        hits.push({
          i, hp: +p.hp.toFixed(1), dmg: +(prevHp - p.hp).toFixed(1),
          x: +jeep.pos.x.toFixed(1), y: +jeep.pos.y.toFixed(2), z: +jeep.pos.z.toFixed(1),
          speed: +jeep.speed.toFixed(1), jeepHp: jeep.hp,
          ws: window.__waterAt(jeep.pos.x, jeep.pos.z),
          terr: +window.__terr(jeep.pos.x, jeep.pos.z).toFixed(2),
          // фауна рядом?
          animals: g.fauna.animals.filter(a => a.alive && Math.hypot(a.pos.x - jeep.pos.x, a.pos.z - jeep.pos.z) < 8)
            .map(a => ({ kind: a.kind, d: +Math.hypot(a.pos.x - jeep.pos.x, a.pos.z - jeep.pos.z).toFixed(1) })),
        })
      }
      prevHp = p.hp
    }
    p.keys['KeyW'] = false
    g.vehicles.exitPlayer(jeep, p)
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { setup: true, hits, finalHp: +p.hp.toFixed(1), minY: +jeep.pos.y.toFixed(2) }
  })
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}

main().catch(e => { console.error('FATAL:', e); process.exit(1) })
