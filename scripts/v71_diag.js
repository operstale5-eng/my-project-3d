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
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const cn = window.__cn
    const dump = (x, z) => cn(x, z)
      .filter(c => c.y1 > 6.5 && c.y1 < 9)
      .map(c => ({ cx: c.cx, cz: c.cz, y1: +c.y1.toFixed(2), hx: c.hx, hz: c.hz, kind: c.kind, stair: !!c.stair }))
    // дверь караулки: обходим 4 стороны
    const p = g.player
    const labels = []
    for (const [dx, dz] of [[0, -2.2], [0, 2.2], [-2.6, 0], [2.6, 0]]) {
      p.pos.set(-623.5 + dx, 6.5, -117.5 + dz)
      p.vel.set(0, 0, 0); p.state = 'ground'; p.grounded = true
      g.update()
      const l = String(g.interactLabel())
      if (l && l !== 'null') labels.push(`(${dx},${dz}): ${l.slice(0, 40)}`)
    }
    return {
      ramp: dump(-589.5, -106),
      bench: dump(-587.2, -110.6),
      corner: dump(-580, -91),
      labels,
      towns: g.world.towns.length,
      layouts: 0,
    }
  })
  console.log(JSON.stringify(r, null, 1).slice(0, 2000))
  fs.writeFileSync('/tmp/v71_diag.log', JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1) })
