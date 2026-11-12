// v77_yaw.js — вызовы/треугольники при разных yaw в свободном мире
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'playing') break
    await sleep(300)
  }
  await sleep(2000)
  for (const yaw of [null, 0, 1.1, 2.2, 3.3, 4.4]) {
    const r = await page.evaluate(y => {
      const g = window.__gameRef.current
      if (y !== null) { g.player.yaw = y; g.player.pitch = 0.05 }
      g.update()
      return { yaw: y === null ? 'spawn' : y, calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }
    }, yaw)
    await sleep(700)
    console.log(JSON.stringify(r))
  }
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
