// Снимки экранов ВНЕ боя: главное меню, экран смерти (без скрытия оверлеев)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  fs.mkdirSync('/tmp/zhunt', { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 120)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.screenshot({ path: '/tmp/zhunt/10_menu.jpg', type: 'jpeg', quality: 84 })
  console.log('снимок меню')
  const dom = await page.evaluate(() => document.body.innerText)
  fs.writeFileSync('/tmp/zhunt/text_10_menu.txt', dom)
  // матч до смерти: экран «ВЫ ПОВЕРЖЕНЫ» (мышь НЕ захватываем — видно подсказку захвата)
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
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    g.matchTime = 60
  })
  await sleep(600)
  // подсказка захвата мыши (овелей не скрыт!) — снимок ДО смерти
  await page.screenshot({ path: '/tmp/zhunt/11_mouse_unlocked.jpg', type: 'jpeg', quality: 84 })
  console.log('снимок с подсказкой захвата мыши')
  const dom2 = await page.evaluate(() => document.body.innerText)
  fs.writeFileSync('/tmp/zhunt/text_11_unlocked.txt', dom2)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.hp = 0
    g.player.takeDamage(9999)
    g.endMatch(false)
  })
  await sleep(2000)
  await page.screenshot({ path: '/tmp/zhunt/12_end_screen.jpg', type: 'jpeg', quality: 84 })
  console.log('снимок экрана смерти')
  const dom3 = await page.evaluate(() => document.body.innerText)
  fs.writeFileSync('/tmp/zhunt/text_12_end.txt', dom3)
  console.log('ошибок:', errs.length, errs.slice(0, 3))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
