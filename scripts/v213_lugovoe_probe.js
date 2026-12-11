// v213_lugovoe_probe.js — живой вид с точки юзера (Луговое, 4 ракурса),
// high-качество как у юзера; цель: поймать «бумажные» прототипы в кадре
// и замерить рендер-раскладку (renderMs уже пишется в __perf).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  const logs = []
  page.on('console', m => { const t = m.text(); logs.push(t); if (/nature|atlas-dbg|forest/i.test(t)) console.log('[pg]', t.slice(0, 200)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 250)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  // СВОБОДНЫЙ МИР (high-качество — как у юзера; меню стартует с дефолтом)
  try { await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 20000 }) }
  catch { console.log('КНОПКА НЕ НАЙДЕНА:', logs.slice(-3).join('/').slice(0, 150)); await browser.close(); process.exit(1) }
  // ждём ground (посадка) + кит
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase === 'playing').catch(() => false)) break; await sleep(500) }
  console.log('фаза:', await page.evaluate(() => window.__gameRef?.current?.phase).catch(() => null))
  // ждём кит природы (P0-готовность) до 120с
  const t0 = Date.now()
  while (Date.now() - t0 < 100000 && !logs.some(l => l.includes('v193 СВАП'))) await sleep(4000)
  await sleep(3000)
  const info = await page.evaluate(() => {
    const g = window.__gameRef.current
    const i = g.renderer.info.render
    return { calls: i.calls, tris: i.triangles, perf: window.__perf || null, renderScale: g.renderScale, pos: { x: +g.player.pos.x.toFixed(0), z: +g.player.pos.z.toFixed(0) } }
  }).catch(e => String(e))
  console.log('ИНФО:', JSON.stringify(info))
  // 4 ракурса: поворачиваем yaw игрока, скриним
  const shots = []
  for (const [name, yaw] of [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]]) {
    await page.evaluate(y => { const g = window.__gameRef.current; g.player.yaw = y; g.player.pitch = 0 }, yaw)
    await sleep(1200)
    const buf = await page.screenshot({ type: 'jpeg', quality: 50 })
    require('fs').writeFileSync('download/v213_shots/lugovoe_' + name + '.jpg', buf)
    shots.push(name)
  }
  console.log('СКРИНЫ:', shots.join(','))
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
