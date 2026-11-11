// v71_probe_fire.js — изолированная проба dy-фильтра огня молотова:
// игрок в глухом углу (запад, без ботов), стаб takeDamage; огонь
// +4 м НИЖЕ ног / на уровне ног / +4 м ВЫШЕ головы
const fs = require('fs')
const LOG = '/tmp/v71_fire.log'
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
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane(); g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.grounded = true; p.hp = 100; p.vel.set(0, 0, 0)
    p.pos.set(-602, window.__terr(-602, -106) + 1.72, -106)   // западный пустой карман
    g.zoneDamage = () => {}
    g.update()
  })
  const res = await page.evaluate(() => {
    const g = window.__gameRef.current, pl = g.player
    const run = (dy) => {
      const stub = pl.takeDamage
      let taken = 0
      pl.takeDamage = (d) => { taken += d; pl.hp = Math.max(0, pl.hp - d); return true }
      pl.hp = 100
      const px = pl.pos.x, pz = pl.pos.z, py = pl.pos.y
      g.fireZones.push({ pos: pl.pos.clone().set(px, py + dy, pz), r: 4.4, t: 0, dur: 4, crackleT: 0 })
      const orig = g.clock.getDelta.bind(g.clock)
      g.clock.getDelta = () => 0.05
      for (let i = 0; i < 20; i++) g.update()
      g.clock.getDelta = orig
      pl.takeDamage = stub
      pl.hp = 100
      return +taken.toFixed(2)
    }
    return { below: run(-4), feet: run(0), above: run(+4) }
  })
  log(JSON.stringify(res))
  console.log('огонь:', JSON.stringify(res))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
