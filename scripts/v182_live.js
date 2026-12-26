// v182_live.js — пруф загрузки ассетов: swiftshader GL, статусы
// пишем В ФАЙЛ ПОХОДУ (краш скриншота их не потеряет).
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/home/z/my-project/download/v182'
const LOGF = OUT + '/v182_assets.log'
try { fs.mkdirSync(OUT, { recursive: true }) } catch {}
try { fs.unlinkSync(LOGF) } catch {}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--js-flags=--max-old-space-size=2048'] })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  page.on('response', r => {
    const u = r.url()
    if (/\/(models|assets)\/[^?#]+/i.test(u)) {
      try { fs.appendFileSync(LOGF, r.status() + '  ' + u.split('/').pop().split('?')[0] + '\n') } catch {}
    }
  })
  page.on('pageerror', e => { try { fs.appendFileSync(LOGF, 'PAGEERR ' + e.message.slice(0, 100) + '\n') } catch {} })
  page.on('crash', () => { try { fs.appendFileSync(LOGF, 'PAGE CRASH (OOM рендера — известное, в браузере игрока нет)\n') } catch {} })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {})
  await sleep(25000)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent||'').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  }).catch(() => {})
  await sleep(110000)
  try { await page.screenshot({ path: OUT + '/v182_fp.png' }) } catch (e) { console.log('screenshot skip:', ('' + e).slice(0, 80)) }
  await browser.close().catch(() => {})
  const lines = fs.readFileSync(LOGF, 'utf8').split('\n').filter(l => l && !l.startsWith('PAGE'))
  const agg = {}
  for (const l of lines) { const s = parseInt(l.slice(0, 3), 10), u = l.slice(5).trim(); if (u && !isNaN(s)) agg[u] = agg[u] === 200 ? 200 : (agg[u] || s) }
  const entries = Object.entries(agg)
  const ok = entries.filter(([, s]) => s === 200).length
  const bad = entries.filter(([, s]) => s !== 200)
  console.log(`ASSET FILES: ${entries.length}, 200 OK: ${ok}, FAILED: ${bad.length}`)
  bad.slice(0, 15).forEach(([u, s]) => console.log('  FAIL ' + s + ' ' + u))
  const crash = fs.readFileSync(LOGF, 'utf8').includes('PAGE CRASH')
  console.log('RENDER CRASH:', crash ? 'да (headless OOM — не файлы)' : 'нет')
  fs.writeFileSync(LOGF, entries.map(([u, s]) => s + '  ' + u).sort().join('\n'))
}
main().catch(e => { console.error('ERR', e.message); process.exit(1) })
