// v212_perf_probe.js — свободный мир (как у юзера на скринах), замер
// __perf: updateMs (CPU-логика) / renderMs (GPU+теневые) / drawCalls /
// tris / programs. Выводит раскладку кадра — где 90мс при 10 FPS.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2048'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  const logs = []
  page.on('console', m => { const t = m.text(); logs.push(t); if (t.includes('[forest]') || t.includes('atlas-dbg')) console.log('[pg]', t.slice(0, 180)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  // СВОБОДНЫЙ МИР — как на скрине юзера
  try { await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 20000 }) }
  catch { console.log('КНОПКА НЕ НАЙДЕНА:', logs.slice(-4).join(' / ').slice(0, 200)); await browser.close(); process.exit(1) }
  for (let i = 0; i < 200; i++) { if (await page.evaluate(() => window.__gameRef?.current?.player?.state === 'ground').catch(() => false)) break; await sleep(500) }
  console.log('фаза:', await page.evaluate(() => window.__gameRef?.current?.phase).catch(() => null))
  await sleep(8000) // прогрев шейдеров/кит
  // ждём свап леса
  const t0 = Date.now()
  while (Date.now() - t0 < 240000 && !logs.some(l => l.includes('v193 СВАП'))) await sleep(3000)
  console.log('свап леса:', logs.some(l => l.includes('v193 СВАП')) ? 'да' : 'нет за 4 мин')
  await sleep(5000)
  const perf = await page.evaluate(() => new Promise(res => {
    const g = window.__gameRef.current
    let frames = 0; const t0 = performance.now()
    const tick = () => {
      frames++
      if (performance.now() - t0 > 3000) {
        res({
          fps: +(frames / ((performance.now() - t0) / 1000)).toFixed(1),
          __perf: window.__perf || null,
          info: (() => { try { const r = window.__gameRef.current.renderer; const i = r.info; return { calls: i.render.calls, tris: i.render.triangles, programs: i.programs.length } } catch { return null } })(),
          renderScale: g.renderScale,
          mapSize: g.sunLight?.shadow?.mapSize?.x,
        })
      } else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })).catch(e => String(e))
  console.log('ПЕРФ3С:', JSON.stringify(perf))
  const bad = logs.filter(l => /error|fail/i.test(l)).slice(0, 5)
  console.log('ОШИБКИ:', bad.length ? bad.join(' | ').slice(0, 300) : 'чисто')
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
