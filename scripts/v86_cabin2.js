// v86_cabin2.js — салон короткой сессией: слайд по времени внутри
// phase=plane БЕЗ ожидания свапа (свап ~11 c уже внутри 25 c
// «старт→plane»). Снимаем fp на 18 c (сидящие видны) и tp сразу.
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
  // сидячие (первые 14) + свап солдат к ~11 c — снимаем на ~15 c
  await sleep(15000)
  await page.screenshot({ path: `${OUT}/v86_cabin_fp.png` })
  console.log('fp ok')
  // TP в салоне недоступен (toggleCamera только на земле) — пропускаем
  await browser.close()
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1) })
