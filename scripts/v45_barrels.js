// v45_barrels.js — проверка: не стоят ли бочки/пропсы на линии уток ТИРа
// и в зоне аттракционов (VLM: «утка слилась с бочкой»)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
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
  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    const TIR = { x: 100, z: 469.5, ducks: [[93, 481.5], [96.5, 486.5], [100, 483], [103.5, 487.5], [107, 482]] }
    const out = { barrels: [], crates: [], carWrecks: [], loot: [] }
    for (const b of g.barrels.barrels) {
      if (Math.hypot(b.x - 120, b.z - 490) < 60) out.barrels.push({ x: +b.x.toFixed(1), z: +b.z.toFixed(1), d: +Math.hypot(b.x - TIR.x, b.z - TIR.z).toFixed(1) })
    }
    for (const l of g.loot.entities) {
      if (Math.hypot(l.pos.x - 120, l.pos.z - 490) < 55) out.loot.push({ x: +l.pos.x.toFixed(1), z: +l.pos.z.toFixed(1), it: l.item.kind })
    }
    return out
  })
  console.log(JSON.stringify(res, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
