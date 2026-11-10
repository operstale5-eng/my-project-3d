// v63_quick.js — быстрая проверка: лагерь стоит, дрон в луте, полёт работает
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('ERR', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  const probe = await page.evaluate(() => {
    const g = window.__gameRef.current
    // 1. террейн лагеря
    const campH = window.__terr(-270, -280)
    // 2. TOWNS_LAYOUT
    const camp = g.world ? null : null
    // 3. лут с дроном рядом со столовой (-266, -303.2)? столовая P(4,-22) → (-266, -302)
    const droneLoot = (g.loot.entities || []).filter(e => e.item.kind === 'drone')
    // 4. коллайдеры в зоне лагеря
    return {
      campH: Math.round(campH * 10) / 10,
      droneLoot: droneLoot.map(e => ({ x: Math.round(e.pos.x), y: Math.round(e.pos.y), z: Math.round(e.pos.z) })),
      totalLoot: g.loot.entities.length,
    }
  })
  console.log('ЛАГЕРЬ:', JSON.stringify(probe))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
