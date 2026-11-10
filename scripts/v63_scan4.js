// v63_scan4.js — точный скан места лагеря (-280,-290): высоты, деревья, дороги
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
    const g = window.__gameRef.current
    const pts = []
    for (let dx = -60; dx <= 60; dx += 15) {
      const row = []
      for (let dz = -60; dz <= 60; dz += 15) {
        const t = window.__terr(-280 + dx, -290 + dz)
        row.push(String(Math.round(t)).padStart(3))
      }
      pts.push(row.join(' '))
    }
    // деревья рядом? собрать позиции статичных мешей деревьев в радиусе 70
    let trees = 0
    const w = g.world
    if (w && w.staticRoot) {
      w.staticRoot.traverse(o => {
        if (o.userData && o.userData.tree) trees++
      })
    }
    // дороги: есть ли в мире маркеры дорог? проверим groundHeight vs terrainHeight (дороги поднимают?)
    return { pts, trees }
  })
  console.log('Высоты (x: -340..-220, z: -350..-230 шаг 15):')
  for (const r of scan.pts) console.log(r)
  console.log('tree userData-метки:', scan.trees)
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
