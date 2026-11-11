const fs = require('fs')
const LOG = '/tmp/v71_mine.log'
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
  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane(); g.debugSkipRender = true
    const pl = g.player
    pl.state = 'ground'; pl.grounded = true; pl.hp = 100; pl.vel.set(0, 0, 0)
    pl.pos.set(-602, window.__terr(-602, -106) + 1.72, -106)
    g.update()
    g.loot.spawn({ kind: 'mine', amount: 1 }, pl.pos.x + 0.6, pl.pos.y + 0.1, pl.pos.z, 'military')
    const label = g.interactLabel()
    const e = g.loot.entities[g.loot.entities.length - 1]
    e.alive = false; g.loot.scene.remove(e.mesh)
    return { label: String(label), pos: { x: +pl.pos.x.toFixed(1), y: +pl.pos.y.toFixed(1) } }
  })
  log(JSON.stringify(out))
  console.log('лейбл мины:', JSON.stringify(out))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
