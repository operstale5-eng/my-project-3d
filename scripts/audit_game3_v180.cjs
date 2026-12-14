// v180.3: стартуем игру, ждём мир, скриншоты (без ожидания шрифтов —
// screenshots({ timeout }) на каждый), полный сетевой отчёт
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')

;(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  const fails = [], errs = [], loaded = []
  p.on('response', r => {
    const u = r.url()
    if (!u.includes('localhost:3000')) return
    if (r.status() >= 400) fails.push(`${r.status()} ${u.replace('http://localhost:3000', '')}`)
    else if (/\.(glb|fbx|hdr|ktx2|wasm|bin)$/i.test(u)) loaded.push(`${u.split('/').pop()} ${Math.round(Number(r.headers()['content-length']||0)/1048576*10)/10}МБ`)
  })
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)) })
  p.on('pageerror', e => errs.push('PAGE: ' + String(e).slice(0, 160)))

  await p.goto('http://localhost:3000/', { timeout: 60000, waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(6000)
  await p.click('text=НАЧАТЬ МАТЧ').catch(e => console.log('клик:', e.message.slice(0, 60)))
  console.log('матч запущен, ждём мир...')
  // 100 секунд: мир грузится потоково
  for (const t of [20, 40, 60, 80, 100]) {
    await p.waitForTimeout(t === 20 ? 20000 : 20000)
    await p.screenshot({ path: `/tmp/game_t${t}.png`, timeout: 15000 }).catch(e => console.log(`скрин ${t}с:`, e.message.slice(0, 40)))
    const st = await p.evaluate(() => ({ canvas: !!document.querySelector('canvas') }))
    console.log(`${t}с: canvas=${st.canvas}`)
  }
  fs.writeFileSync('/tmp/game_audit3.json', JSON.stringify({
    fails: [...new Set(fails)], errs: [...new Set(errs)].slice(0, 25),
    loadedCount: new Set(loaded).size, loaded: [...new Set(loaded)],
  }, null, 2))
  console.log('=== СЕТЕВЫЕ ОШИБКИ:', [...new Set(fails)].length, '===')
  ;[...new Set(fails)].slice(0, 25).forEach(f => console.log('  ', f))
  console.log('=== CONSOLE ERRORS:', [...new Set(errs)].length, '===')
  ;[...new Set(errs)].slice(0, 12).forEach(e => console.log('  ', e))
  console.log('=== 3D-АССЕТОВ ЗАГРУЖЕНО:', new Set(loaded).size, '===')
  ;[...new Set(loaded)].slice(0, 45).forEach(l => console.log('  ', l))
  await b.close()
})()
