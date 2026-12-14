// v233_proof.js — браузерный пруф оптимизации v233 (метод v210):
// кнопка «НАЧАТЬ МАТЧ» → прыжок → земля → счётчик GLB-запросов,
// FPS, Draco-предметы в луте, скриншот кадра игры.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=1024', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 480 } })
  const errors = []
  page.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 110)))
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 110)) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 })
  console.log('матч запущен')
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 300; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.player?.state) === 'ground') break
    await sleep(300)
  }
  await sleep(12000) // прогрузка лута/моделей на земле
  const stats = await page.evaluate(() => {
    const g = window.__gameRef?.current
    const res = { phase: g?.phase, playerState: g?.player?.state, renderPct: g?.renderPct ?? null }
    const c = document.querySelector('canvas')
    if (c) res.canvas = { w: c.width, h: c.height }
    const glb = performance.getEntriesByType('resource').filter(r => r.name.includes('.glb'))
    res.glbRequests = glb.length
    res.glbFailed = glb.filter(r => r.transferSize === 0 && r.decodedBodySize === 0).length
    // FPS из отладки игры, если есть
    if (g && typeof g.getStats === 'function') res.gameStats = g.getStats()
    return res
  })
  await page.screenshot({ path: '/tmp/v233_proof2.png' })
  console.log(JSON.stringify(stats, null, 1))
  console.log('ошибки:', errors.length ? errors.slice(0, 8) : 'нет')
  await browser.close()
})().catch(e => { console.error('FAIL', String(e).slice(0, 200)); process.exit(1) })
