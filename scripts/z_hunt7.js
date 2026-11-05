// ============================================================
// ОХОТА НА «Z» v7: матрица разрешений окна.
//  1920×1080 · 1366×768 · 1024×768 · 800×600 · 1600×900
//  Каждый размер: обычный вид + (для двух) наблюдатель.
// Ищем перенос чипов/переукладку HUD с одиночной буквой.
// Запуск: node scripts/z_hunt7.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/zhunt'
const SIZES = [
  [1920, 1080], [1600, 900], [1366, 768], [1024, 768], [800, 600],
]

async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const errors = []
  for (const [w, h] of SIZES) {
    const tag = `${w}x${h}`
    const page = await browser.newPage({ viewport: { width: w, height: h } })
    page.on('pageerror', e => errors.push(tag + ':' + String(e).slice(0, 120)))
    await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
    await sleep(4500)
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
    for (let i = 0; i < 200; i++) {
      if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
      await sleep(400)
    }
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    for (let i = 0; i < 200; i++) {
      if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
      await sleep(300)
    }
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
      g.weather.foggy = false; g.weather.active = false
      if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
      g.matchTime = 60
      // ПНВ в рюкзаке — чип «N ночник» тоже в ряду (самый длинный ряд)
      g.player.inv.pnv = true
    })
    await sleep(900)
    await page.screenshot({ path: `${OUT}/26_ground_${tag}.jpg`, type: 'jpeg', quality: 84 })
    console.log('снимок: 26_ground_' + tag)
    if (w === 1024 || w === 800) {
      fs.writeFileSync(`${OUT}/text_26_${tag}.txt`, await page.evaluate(() => document.body.innerText))
    }
    await page.close()
  }
  console.log('ошибок страницы:', errors.length, errors.slice(0, 4))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
