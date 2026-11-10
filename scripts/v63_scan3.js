// v63_scan3.js — скан СЗ побережья и лесного интерьера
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
      nw: { x0: -720, x1: -560, z0: -240, z1: -60 },      // СЗ берег между МАЯКОМ и интерьером
      forest: { x0: -340, x1: -180, z0: -340, z1: -180 }, // лес Обсерватория→Приморск
      forest2: { x0: -420, x1: -280, z0: -260, z1: -100 }, // ниже карьера
      ne: { x0: 180, x1: 340, z0: -560, z1: -400 },       // между городом ДУБКИ и севером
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
