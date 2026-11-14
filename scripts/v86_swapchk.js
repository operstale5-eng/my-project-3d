// v86_swapchk.js — ДИАГНОСТИКА ЗАГРУЗКИ: что висит в промисах.
// loadRealGuns обрабатывает ОБЕ группы; если buildAnimGunFromFBX
// кинул — весь Promise.all отклоняется (catch внутри per-id есть) —
// нет, catch на каждый id есть. НО: buildAnimGunFromFBX теперь МОЖЕТ
// кидать СИНХРОННО выше try (как? внутри try). Проверим состояние:
// realGunsReady + какие прототипы в кэше (через бенчмарк bots):
// смотрим mesh.userData у первого бота + тайминг.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  page.on('console', m => { if (m.type() === 'error') console.log('CON:', m.text().slice(0, 200)) })
  page.on('pageerror', e => console.log('PAGE:', e.message.slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(15000)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  // полл: солдеры появились?
  const t0 = Date.now()
  let soldiered = false
  while (Date.now() - t0 < 90000) {
    const st = await page.evaluate(() => {
      const g = window.__gameRef?.current
      if (!g || !g.bots) return 'na'
      const b0 = g.bots.bots[0]
      return b0 && b0.mesh.userData && b0.mesh.userData.soldier ? 'yes' : 'no'
    })
    if (st === 'yes') { soldiered = true; break }
    await sleep(1000)
  }
  console.log('soldiers swapped:', soldiered, 'after', Math.round((Date.now() - t0) / 1000) + 's')
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
