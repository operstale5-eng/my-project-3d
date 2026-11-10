// v66_diag_push.js — карта выталкивания: __rc2 на сетке точек вокруг
// (476.5, 54.2, 425.8) — какой объём выталкивает на север/куда.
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
  const out = await page.evaluate(() => {
    const res = []
    // сетка X×Z на высоте игрока 54.2 (пол 15 = 52.5), r=0.4 как в тестах
    for (const x of [474.5, 475.5, 476.5, 477.5, 478.5]) {
      for (const z of [423.8, 424.8, 425.8, 426.8, 427.8]) {
        const pt = { x, y: 54.2, z }
        const before = { ...pt }
        window.__rc2(pt, 0.4, 52.5)
        const dx = +(pt.x - before.x).toFixed(2), dz = +(pt.z - before.z).toFixed(2), dy = +(pt.y - before.y).toFixed(2)
        if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01 || Math.abs(dy) > 0.01) res.push({ x, z, dx, dy, dz, to: [pt.x, pt.y, pt.z].map(v => +v.toFixed(2)) })
      }
    }
    // и на полу этажа (52.5, стоя)
    for (const x of [474.5, 475.5, 476.5, 477.5, 478.5]) {
      for (const z of [423.8, 424.8, 425.8, 426.8, 427.8]) {
        const pt = { x, y: 52.5, z }
        const before = { ...pt }
        window.__rc2(pt, 0.4, 52.5)
        const dx = +(pt.x - before.x).toFixed(2), dz = +(pt.z - before.z).toFixed(2), dy = +(pt.y - before.y).toFixed(2)
        if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01 || Math.abs(dy) > 0.01) res.push({ stand: true, x, z, dx, dy, dz, to: [pt.x, pt.y, pt.z].map(v => +v.toFixed(2)) })
      }
    }
    return res
  })
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
