// v86_fp_shot.js — короткая сессия: FP-кадр вьюмодели АК-М после
// снижения надбавки 1.35→1.1 (кадр в салоне, оружие в руках игрока)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/home/z/my-project/download/v86'
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  page.on('crash', () => console.log('CRASHED'))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  {
    const t0 = Date.now()
    while (Date.now() - t0 < 60000) {
      if (await page.evaluate(() => window.__gameRef?.current?.phase === 'plane')) break
      await sleep(250)
    }
  }
  await sleep(14000)
  await page.screenshot({ path: `${OUT}/v86_cabin_fp2.png` })
  console.log('ok')
  await browser.close()
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1) })
