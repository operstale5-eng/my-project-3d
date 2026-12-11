// v214_proof.js — живой пруф возврата деревьев: свап масс-леса,
// трис/кадр (бюджет!), скрин юзерского вида (Луговое, поляны).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2304'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  const logs = []
  page.on('console', m => { const t = m.text(); logs.push(t); if (/forest|nature|atlas/i.test(t)) console.log('[pg]', t.slice(0, 170)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  try { await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 20000 }) }
  catch { console.log('КНОПКА НЕ НАЙДЕНА'); await browser.close(); process.exit(1) }
  // ждём свап (или провала) до 200с
  const t0 = Date.now()
  while (Date.now() - t0 < 200000) {
    await sleep(5000)
    if (logs.some(l => l.includes('v193 СВАП') || l.includes('v193:'))) break
  }
  await sleep(12000)
  const info = await page.evaluate(() => {
    const g = window.__gameRef.current
    const i = g.renderer.info.render
    return { calls: i.calls, tris: i.triangles, perf: window.__perf || null, phase: g.phase }
  }).catch(e => 'EVAL-FAIL: ' + String(e).slice(0, 100))
  console.log('СТАТЫ:', JSON.stringify(info).slice(0, 300))
  // скрины 4 ракурсов юзерского вида — по одному в JPEG (мягкий формат)
  fs.mkdirSync('download/v214_proof', { recursive: true })
  const angs = [['N', 0], ['E', 1.57], ['S', 3.14], ['W', -1.57]]
  for (const [nm, yaw] of angs) {
    try {
      await page.evaluate(y => { const g = window.__gameRef.current; g.player.yaw = y; g.player.pitch = 0 }, yaw)
      await sleep(4000)
      const buf = await page.screenshot({ type: 'jpeg', quality: 45 })
      fs.writeFileSync(`download/v214_proof/view_${nm}.jpg`, buf)
      console.log('скрин', nm, buf.length, 'Б')
    } catch (e) { console.log('скрин', nm, 'FAIL', String(e).slice(0, 80)) }
  }
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
