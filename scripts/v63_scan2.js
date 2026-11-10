// v63_scan2.js — скан 4 зон-кандидатов под лагерь
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  const scan = await page.evaluate(() => {
    const zones = {
      west: { x0: -700, x1: -520, z0: 250, z1: 460 },   // за КАМЕНКОЙ к МАЯКУ
      north: { x0: -60, x1: 260, z0: -640, z1: -470 },  // север между ВЕТРОПАРКОМ и ДУБКИ
      east: { x0: 560, x1: 720, z0: -260, z1: -40 },    // восток за АЭРОДРОМОМ
      south: { x0: -260, x1: -60, z0: 250, z1: 420 },   // лес между ГЭС и ТЮРЬМОЙ
    }
    const out = {}
    for (const [name, { x0, x1, z0, z1 }] of Object.entries(zones)) {
      const rows = []
      for (let x = x0; x <= x1; x += 20) {
        const row = []
        for (let z = z0; z <= z1; z += 20) {
          const t = window.__terr(x, z)
          const w = window.__waterAt(x, z)
          row.push(w !== null && t < 0.5 ? 'W' : (t > 16 ? '.' : (t > 7 ? '-' : (t > 1.5 ? '=' : 'w'))))
        }
        rows.push(`${String(x).padStart(5)} ${row.join('')}`)
      }
      out[name] = rows
    }
    return out
  })
  for (const [name, rows] of Object.entries(scan)) {
    console.log(`=== ${name} ===`)
    for (const r of rows) console.log(r)
  }
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
