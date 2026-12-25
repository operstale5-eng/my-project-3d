// v271_diag.js — почему loadProps/loadWorldProps не завершается:
// слушаем ВСЮ консоль, все network-ответы .glb, и через 60 с снимаем
// performance-ресурсы (какие URL висят в загрузке) + состояние игры.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http'), fs = require('fs')
const srv = http.createServer((req, res) => {
  const t0 = Date.now()
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html'
  const f = 'desktop-web' + p
  if (fs.existsSync(f) && !fs.statSync(f).isDirectory()) {
    res.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html')
    fs.createReadStream(f).pipe(res)
    if (p.endsWith('.glb')) console.log(`[srv] ${p} ${fs.statSync(f).size}Б за ${Date.now() - t0}мс`)
    return
  }
  res.statusCode = 404; res.end()
}).listen(13935)
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
  const p = await b.newPage({ viewport: { width: 560, height: 380 } })
  const consoleMsgs = []
  p.on('console', m => consoleMsgs.push(`${m.type()}: ${m.text().slice(0, 160)}`))
  p.on('pageerror', e => consoleMsgs.push(`PAGEERROR: ${String(e).slice(0, 200)}`))
  p.on('response', r => { if (r.url().includes('.glb') || r.url().includes('.wasm')) consoleMsgs.push(`RESP ${r.status()} ${r.url().slice(-50)}`) })
  p.on('response', r => { if (r.status() === 404) consoleMsgs.push(`404! ${r.url().slice(-60)}`) })
  p.on('requestfailed', r => consoleMsgs.push(`FAIL ${r.failure()?.errorText} ${r.url().slice(-50)}`))
  await p.goto('http://localhost:13935/#probe?lite=6&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
  await sleep(6000)
  try {
    await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 15000, force: true })
    consoleMsgs.push('UI: клик НАЧАТЬ МАТЧ ok')
  } catch (e) { consoleMsgs.push('UI: клик FAIL ' + String(e).slice(0, 80)) }
  await sleep(2000)
  try {
    const sk = p.getByRole('button', { name: /ВЫСАДКА|ИГРАТЬ СЕЙЧАС/ })
    if (await sk.count()) { await sk.first().click({ timeout: 8000, force: true }); consoleMsgs.push('UI: скип ok') }
    else consoleMsgs.push('UI: кнопки скипа НЕТ')
  } catch (e) { consoleMsgs.push('UI: скип FAIL ' + String(e).slice(0, 80)) }
  await sleep(90000)
  // БЕЗ финального evaluate (Target crashed) — только консоль
  console.log('=== ВСЕГО СООБЩЕНИЙ:', consoleMsgs.length)
  console.log('=== [props]/draco/wasm:')
  for (const m of consoleMsgs) if (/props|колесо|окно дерево|draco|wasm|коллайдер|мировые здания/i.test(m)) console.log('  *', m)
  console.log('=== ПЕРВЫЕ 12:')
  for (const m of consoleMsgs.slice(0, 12)) console.log('  ^', m)
  console.log('=== ПОСЛЕДНИЕ 12:')
  for (const m of consoleMsgs.slice(-12)) console.log('  $', m)
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
