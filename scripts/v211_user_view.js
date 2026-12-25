// v211_user_view.js — РЕШАЮЩИЙ эксперимент на бандле (3311, что у юзера):
// НАЧАТЬ МАТЧ → прыжок → приземление → ждём свап леса ([forest]) →
// скрин юзер-вида → VLM сравнит со скрином юзера.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const URL = process.argv[2] || 'http://127.0.0.1:3311/'

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2300'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const logs = []
  page.on('console', m => { const t = m.text(); logs.push(t); if (t.includes('[forest]') || t.includes('atlas-dbg')) console.log('[pg]', t.slice(0, 220)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  try { await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 }) }
  catch { console.log('КНОПКА НЕ НАЙДЕНА'); await browser.close(); process.exit(1) }
  // ждём фазу plane
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'plane') break; await sleep(400) }
  console.log('фаза:', await page.evaluate(() => window.__gameRef?.current?.phase).catch(() => null))
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 400; i++) { if (await page.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null) === 'ground') break; await sleep(300) }
  console.log('игрок:', await page.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null))
  // ждём свап леса (P0-готовность) — до 6 мин
  const t0 = Date.now()
  while (Date.now() - t0 < 360000 && !logs.some(l => l.includes('[forest]'))) await sleep(3000)
  const forestLog = logs.find(l => l.includes('[forest]'))
  console.log('forest:', forestLog ? forestLog.slice(0, 200) : 'НЕ ДОЖДАЛИСЬ за 6 мин')
  await sleep(3000)
  // скрин юзер-вида (длинный таймаут: SwiftShader медленный)
  try {
    await page.screenshot({ path: '/home/z/my-project/download/v211_user_view.png', timeout: 120000, animations: 'disabled' })
    console.log('скрин: download/v211_user_view.png')
  } catch (e) { console.log('скрин не удался:', String(e).slice(0, 150)) }
  // пулы деревьев возле спавна
  const pools = await page.evaluate(() => {
    const g = window.__gameRef?.current
    if (!g) return null
    const p = g.player.pos
    const out = []
    g.scene.traverse(o => {
      if (!o.isInstancedMesh) return
      const nm = (o.name || '').toLowerCase()
      if (!/birch|pine|bush|grass|oak|fir|fern/.test(nm)) return
      const m = new THREE.Matrix4()
      let px = 0, pz = 0, n = 0
      const cnt = Math.min(o.count, 64)
      for (let i = 0; i < cnt; i++) { o.getMatrixAt(i, m); const v = new THREE.Vector3().setFromMatrixPosition(m); px += v.x; pz += v.z; n++ }
      if (n) { px /= n; pz /= n }
      out.push({ name: o.name, count: o.count, dist: Math.round(Math.hypot(px - p.x, pz - p.z)) })
    })
    return { spawn: { x: Math.round(p.x), z: Math.round(p.z) }, pools: out.sort((a, b) => a.dist - b.dist).slice(0, 20) }
  }).catch(e => String(e))
  console.log('SPAWN+POOLS:', JSON.stringify(pools)?.slice(0, 900))
  console.log('ПЕРФ:', JSON.stringify(await page.evaluate(() => window.__perf || null).catch(() => null)))
  const atlasWarns = logs.filter(l => l.includes('atlas-dbg')).slice(0, 5)
  console.log('ATLAS-WARN:', atlasWarns.length ? atlasWarns.join(' | ').slice(0, 400) : 'нет')
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
