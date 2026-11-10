// v64_diag2.js — точная диагностика L1 из v63_live: воспроизводим
// последовательность J (разряд) → K (выстрел, боты сбегаются) → L (запуск)
// с перехватом recall/despawn и стектрейсом вызывающего
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    p.pos.set(-326, window.__terr(-326, -202) + 2, -202)
    g.zone.outside = () => false
    g.matchTime = 210
    for (const b of g.bots.bots) { if (!b.alive) continue; if (Math.hypot(b.pos.x + 326, b.pos.z + 202) < 400) { b.pos.x += 600; b.target = null } }
  })
  await sleep(2000)

  // ---- J: разряд ----
  const jres = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.player.inv.droneCharge = 1.5
    g.toggleDrone()
    await new Promise(r => setTimeout(r, 2500))
    return { launched: g.drone.active === false, drones: g.player.inv.drones, charge: g.player.inv.droneCharge }
  })
  console.log('J:', JSON.stringify(jres))

  // ---- K: выстрел (ботов наводим на игрока вручную, как в тесте) ----
  const kres = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.player.inv.slots[2] = { weaponId: 'p92', mag: 15, att: [] }
    g.player.inv.ammo['9mm'] = 90
    g.player.switchSlot(2)
    await new Promise(r => setTimeout(r, 700))
    const b = g.bots.bots.find(x => x.alive)
    if (b) { b.pos.set(g.player.pos.x + 10, g.player.pos.y, g.player.pos.z); b.hp = 100; b.state = 'roam'; b.target = null }
    g.player.pitch = 0
    if (b) g.player.yaw = Math.atan2(-(b.pos.x - g.player.pos.x), -(b.pos.z - g.player.pos.z))
    const n1 = (g.effects.dmgNums || []).length
    g.player.firing = true
    g.player.tryFire()
    g.player.firing = false
    const n2 = (g.effects.dmgNums || []).length
    await new Promise(r => setTimeout(r, 1500))
    return { n1, n2, hp: Math.round(g.player.hp), botsNear: g.bots.bots.filter(x => x.alive && Math.hypot(x.pos.x - g.player.pos.x, x.pos.z - g.player.pos.z) < 60).length }
  })
  console.log('K:', JSON.stringify(kres))

  // ---- L: запуск с перехватом ----
  const lres = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const d = g.drone
    const log = []
    const proto = Object.getPrototypeOf(d)
    const oRecall = proto.recall
    proto.recall = function () { log.push('recall ← ' + (new Error().stack.split('\n').slice(1, 5).join(' ⏎ '))); return oRecall.apply(this, arguments) }
    const oDespawn = proto.despawn
    proto.despawn = function () { log.push('despawn ← ' + (new Error().stack.split('\n').slice(1, 5).join(' ⏎ '))); return oDespawn.apply(this, arguments) }
    const p = g.player
    p.inv.drones = 1
    p.inv.droneCharge = 75
    const msg = g.toggleDrone()
    const snap = []
    for (let i = 0; i < 7; i++) {
      await new Promise(r => setTimeout(r, 100))
      snap.push({ t: (i + 1) * 100, active: d.active, bat: +d.battery.toFixed(1), hp: Math.round(p.hp), phase: g.phase })
    }
    proto.recall = oRecall; proto.despawn = oDespawn
    return { msg, log, snap, txt: document.body.innerText.includes('ЗАПИСЬ') }
  })
  console.log('L msg:', lres.msg)
  console.log('L log:', lres.log.join('\n') || '(пусто)')
  for (const s of lres.snap) console.log(JSON.stringify(s))
  console.log('page errors:', errors.length ? errors.slice(0, 3) : 0)
  await browser.close()
}
main().catch(e => { console.error('ERR', e.message); process.exit(1) })
