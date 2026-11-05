// Пробник: что реально в DOM/сторе после endMatch
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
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
  await page.evaluate(() => {
    const g = window.__gameRef.current
    window.__realTakeDamage = g.player.takeDamage
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.matchTime = 60
  })
  await sleep(600)
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = window.__realTakeDamage
    g.player.hp = 0
    g.player.takeDamage(9999)
    g.endMatch(false)
    return { phase: g.phase, result: !!g.result }
  })
  console.log('endMatch:', JSON.stringify(r))
  await sleep(2000)
  const dom = await page.evaluate(() => ({
    hasSpectateBtn: document.body.innerText.includes('НАБЛЮДАТЬ'),
    hasEndScreen: document.body.innerText.includes('ВЫ ПОВЕРЖЕНЫ'),
    bodyStart: document.body.innerText.slice(0, 400),
  }))
  console.log('DOM:', JSON.stringify(dom, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
