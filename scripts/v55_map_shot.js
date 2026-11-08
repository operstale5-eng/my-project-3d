// рендер карты высот в PNG
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } })
  await page.goto('file:///tmp/v55_map.html')
  await sleep(1500)
  await page.screenshot({ path: '/home/z/my-project/download/v55_map_probe.png' })
  await browser.close()
  console.log('shot saved')
}
main()
