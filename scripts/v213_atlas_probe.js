// v213_atlas_probe.js — зонд «бумажных» деревьев: ждём [atlas-dbg]
// варнинги (прототипы, уходящие в белые клетки) + счётчики рассадки.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2048'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  const found = { atlas: [], nature: [], perf: null, errors: [] }
  page.on('console', m => {
    const t = m.text()
    if (t.includes('[atlas-dbg]')) { found.atlas.push(t); console.log('[ATLAS]', t.slice(0, 250)) }
    if (t.includes('[nature]')) { found.nature.push(t.slice(0, 150)); console.log('[NAT]', t.slice(0, 150)) }
    if (/error|fail/i.test(t) && !t.includes('favicon')) found.errors.push(t.slice(0, 120))
  })
  page.on('pageerror', e => { found.errors.push(String(e).slice(0, 150)); console.log('PAGEERROR:', String(e).slice(0, 150)) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  // СВОБОДНЫЙ МИР
  try { await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 20000 }) }
  catch { console.log('КНОПКА НЕ НАЙДЕНА'); await browser.close(); process.exit(1) }
  // кит природы грузится ~10-30с; ждём до 150с, ловим варнинги
  const t0 = Date.now()
  while (Date.now() - t0 < 150000) {
    await sleep(5000)
    if (found.nature.some(l => l.includes('v212') || l.includes('v193'))) break
  }
  await sleep(5000)
  const stats = await page.evaluate(() => {
    const g = window.__gameRef?.current
    return {
      protos: (() => { try { return Object.keys(window.__natProtos || {}) } catch { return null } })(),
      counts: (() => { try { return JSON.stringify(window.__natInstCounts ? window.__natInstCounts() : null) } catch { return null } })(),
      info: (() => { try { const i = g.renderer.info.render; return { calls: i.calls, tris: i.triangles } } catch { return null } })(),
      perf: window.__perf || null,
    }
  }).catch(e => String(e))
  console.log('STATS:', JSON.stringify(stats).slice(0, 600))
  console.log('ИТОГ atlas-варнингов:', found.atlas.length)
  console.log('ОШИБКИ:', found.errors.length ? found.errors.slice(0, 3).join(' | ').slice(0, 250) : 'чисто')
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
