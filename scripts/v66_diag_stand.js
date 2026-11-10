// v66_diag_stand.js — почему игрок проваливается на 15-м: тикаем
// физику по 100 мс и смотрим pos/state/vel + __fh в точке.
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
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    p.pos.set(478, 10.5, 428)
    g.matchTime = 210
  })
  await sleep(2000)
  const trace = []
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(476.5, 54.2, 425.8)
    p.vel.set(0, 0, 0)
    p.grounded = true
  })
  for (let i = 0; i < 8; i++) {
    await sleep(100)
    const st = await page.evaluate(() => {
      const g = window.__gameRef.current, p = g.player
      return {
        y: +p.pos.y.toFixed(2), x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2),
        state: p.state, grounded: p.grounded, vy: +p.vel.y.toFixed(2),
        fh: +window.__fh(476.5, 425.8, 54).toFixed(2),
        fhHere: +window.__fh(p.pos.x, p.pos.z, p.pos.y + 0.5).toFixed(2),
      }
    })
    trace.push(st)
    console.log(JSON.stringify(st))
  }
  await browser.close()
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
