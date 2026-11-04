// v31: дебаг полёта болта v2 — направление, позиции покадрово.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn, spawnSync } = require('child_process')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROOT = '/home/z/my-project'
const PORT_URL = 'http://localhost:3000'
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
async function main() {
  if (await httpGet(PORT_URL) !== 200) {
    const log = fs.openSync('/tmp/v31_dbg.log', 'w')
    spawn('bun', ['run', 'dev'], { cwd: ROOT, detached: true, stdio: ['ignore', log, log] })
    const t0 = Date.now()
    while (Date.now() - t0 < 180000) {
      if (await httpGet(PORT_URL) === 200) break
      await sleep(800)
    }
  }
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('console', m => console.log('[page]', m.text().slice(0, 220)))
  await page.goto(PORT_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  console.log('landed')
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0
    pl.inv.slots[0] = { weaponId: 'crossbow', mag: 1, att: [] }
    pl.inv.ammo['bolt'] = 8
    pl.switchSlot(0)
    pl.pos.set(-60, 9.3, 612); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = 0; pl.pitch = 0.06
    window.__boltLog = []
    const origFire = g.fireBolt.bind(g)
    g.fireBolt = (origin, dir) => {
      window.__boltLog.push('FIRE origin=' + JSON.stringify(origin.toArray().map(v => +v.toFixed(2))) + ' dir=' + JSON.stringify(dir.toArray().map(v => +v.toFixed(3))))
      origFire(origin, dir)
    }
    const origUpd = g.updateBolts.bind(g)
    let n = 0
    g.updateBolts = (dt) => {
      const b = (g).bolts[0]
      if (b && n < 40) { n++; window.__boltLog.push(`upd#${n} dt=${dt.toFixed(3)} pos=${JSON.stringify(b.mesh.position.toArray().map(v => +v.toFixed(1)))} vel=${JSON.stringify(b.vel.toArray().map(v => +v.toFixed(1)))}`) }
      origUpd(dt)
    }
  })
  await sleep(800) // switchTimer выдохся
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.fireCooldown = 0
    pl.reloadTimer = 0
    pl.switchTimer = 0
    pl.healTimer = 0
    console.log('tryFire →', pl.tryFire(), 'lookDir', JSON.stringify(pl.lookDir().toArray().map(v => +v.toFixed(3))))
  })
  await sleep(3500)
  const log = await page.evaluate(() => ({
    log: window.__boltLog,
    flying: window.__gameRef.current.bolts.length,
    lootBolts: window.__gameRef.current.loot.entities.filter(x => x.item.kind === 'ammo' && x.item.id === 'bolt').map(e => e.mesh.position.toArray().map(v => +v.toFixed(1))),
    deadBots: window.__gameRef.current.bots.bots.filter(b => !b.alive).length,
  }))
  for (const l of log.log) console.log(l)
  console.log('flying:', log.flying, 'lootBolts:', JSON.stringify(log.lootBolts), 'deadBots:', log.deadBots)
  await browser.close()
  spawnSync('pkill', ['-f', 'bun run de[v]'], { stdio: 'ignore' })
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
