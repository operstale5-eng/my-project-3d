// v213_forest_stats.js — после удаления birch_scan: проверить
// рассадку (только хвойные?), свап страховки, трис/кадр. Выход
// сразу после свапа — НЕ ждём скринов (OOM). Только консоль+числа.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2304'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  const logs = []
  page.on('console', m => { const t = m.text(); logs.push(t); if (/forest|nature|atlas/i.test(t)) console.log('[pg]', t.slice(0, 160)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  try { await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 20000 }) }
  catch { console.log('КНОПКА НЕ НАЙДЕНА'); await browser.close(); process.exit(1) }
  const t0 = Date.now()
  while (Date.now() - t0 < 200000) {
    await sleep(5000)
    if (logs.some(l => l.includes('v193 СВАП') || l.includes('v193:'))) break
  }
  await sleep(4000)
  const info = await page.evaluate(() => {
    const g = window.__gameRef.current
    const i = g.renderer.info.render
    return { calls: i.calls, tris: i.triangles, perf: window.__perf || null, freePhase: g.phase, scale: g.renderScale }
  }).catch(e => 'EVAL-FAIL: ' + String(e).slice(0, 100))
  console.log('СТАТЫ:', JSON.stringify(info))
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
