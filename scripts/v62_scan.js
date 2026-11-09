// v62_scan.js — скан восточного берега под новую вышку: печать
// высот terrainHeight по сетке (вода < 0.8), выбор сухого холма
// с изоляцией от чужих flat-кругов (Аэродром flat150/Дубки flat130)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  const grid = await page.evaluate(() => {
    const out = []
    for (let x = 380; x <= 620; x += 20) {
      for (let z = -400; z <= -60; z += 20) {
        out.push({ x, z, h: Math.round(window.__terr(x, z) * 10) / 10 })
      }
    }
    return out
  })
  //ASCII-карта высот (строки = z от -400 до -60, колонки x 380..620)
  const xs = [...new Set(grid.map(p => p.x))].sort((a, b) => a - b)
  const zs = [...new Set(grid.map(p => p.z))].sort((a, b) => a - b)
  for (const z of zs) {
    let row = `z=${String(z).padStart(5)}  `
    for (const x of xs) {
      const p = grid.find(g => g.x === x && g.z === z)
      const h = p.h
      row += h < 0.8 ? ' ~~ ' : h < 6 ? ` ${String(Math.round(h)).padStart(2)} ` : h < 12 ? ` ${String(Math.round(h)).padStart(2)}*` : `<${String(Math.round(h)).padStart(2)}`
    }
    console.log(row)
  }
  console.log('колонки x:', xs.join(' '))
  await browser.close()
}

main().catch(e => { console.error('SCAN FAIL:', e); process.exit(1) })
