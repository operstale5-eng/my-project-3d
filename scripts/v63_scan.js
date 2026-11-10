// v63_scan.js — скан ЮЗ побережья под ПИОНЕРЛАГЕРЬ «ВЁСНА»: высоты/вода,
// изоляция от КАМЕНКА (-520,480) и ТЮРЬМА (-60,620)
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
    const rows = []
    // сетка 20м по зоне (-420..-140) x (380..560)
    for (let x = -420; x <= -140; x += 20) {
      const row = []
      for (let z = 380; z <= 560; z += 20) {
        const t = window.__terr(x, z)
        const w = window.__waterAt(x, z)
        row.push(w !== null ? 'W' : (t > 14 ? '.' : (t > 6 ? '-' : (t > 0.5 ? '=' : 'w'))))
      }
      rows.push({ x, row: row.join('') })
    }
    // точные высоты в лучших квадратах
    const pts = []
    for (const [x, z] of [[-300, 440], [-280, 460], [-260, 480], [-320, 420], [-300, 480], [-240, 500], [-280, 500], [-340, 460]]) {
      pts.push({ x, z, t: Math.round(window.__terr(x, z) * 10) / 10, w: window.__waterAt(x, z) })
    }
    return { rows, pts }
  })
  console.log('Сетка (x сверху вниз, z слева направо 520→680 шаг 20):')
  for (const r of scan.rows) console.log(`${String(r.x).padStart(5)} ${r.row}`)
  console.log('Точки:', JSON.stringify(scan.pts))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
