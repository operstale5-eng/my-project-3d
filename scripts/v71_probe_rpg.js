const fs = require('fs')
const LOG = '/tmp/v71_rpg.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.jumpFromPlane(); g.debugSkipRender = true
    p.state = 'ground'; p.grounded = true; p.hp = 100
    p.inv.slots[0].weaponId = 'rpg7'
    p.inv.activeSlot = 0
    p.inv.slots[0].mag = 1
    p.inv.ammo['rocket'] = 5
    p.fireCooldown = 0; p.reloadTimer = 0
    const b = g.bots.bots.find(x => x.alive)
    if (!b) return { setup: false }
    const py = window.__terr(-84, 234) + 0.02
    const by = window.__terr(-84, 226.5)
    p.pos.set(-84, py, 234)
    p.yaw = 0
    const bC = by + 1.0
    p.pitch = -Math.atan2(py + 1.6 - bC, 234 - 226.5)
    b.pos.set(-84, by, 226.5)
    b.state = 'ground'; b.hp = 200; b.target = null
    // ФРИЗ: waypoint = собственные ноги, таймеры большие — не уходит
    b.waypoint = b.pos.clone()
    b.stateTimer = 99
    b.aimTimer = 99
    const vest = b.vestLevel
    const hp0 = b.hp
    p.tryFire()
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 40; i++) {
      b.pos.set(-84, by, 226.5)          // держим бот на месте КАЖДЫЙ кадр
      g.update()
    }
    g.clock.getDelta = orig
    return { setup: true, dmg: hp0 - b.hp, vest, bx: +b.pos.x.toFixed(1) }
  })
  log(JSON.stringify(r))
  console.log('RPG:', JSON.stringify(r))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
