// v86_shot_cabin.js — салон: скриншот после стабилизации (640x360 —
// как выжившие прогоны; 1024x576 ронял рендер-процесс по памяти)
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
    while (Date.now() - t0 < 120000) {
      if (await page.evaluate(() => window.__gameRef?.current?.phase === 'plane')) break
      await sleep(250)
    }
  }
  {
    const t0 = Date.now()
    while (Date.now() - t0 < 25000) {
      if (await page.evaluate(() => {
        const g = window.__gameRef.current
        const b0 = g.bots.bots[0]
        return b0 && b0.mesh.userData && b0.mesh.userData.soldier
      })) break
      await sleep(500)
    }
  }
  await sleep(2500)
  await page.screenshot({ path: `${OUT}/v86_cabin_fp.png` })
  console.log('cabin ok')
  await browser.close()
}
main().catch(e => { console.error('FATAL', e.message); process.exit(1) })
