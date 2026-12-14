// v180.3 АУДИТ РЕАЛЬНОЙ ИГРЫ: грузим :3000 в headless chromium,
// собираем console errors + network fails (404/500), ждём мира,
// делаем скриншоты. Отчёт: JSON в /tmp/game_audit_report.json
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')

;(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  const fails = [], errs = [], ok200 = []
  p.on('response', r => {
    const u = r.url()
    if (!u.includes('localhost:3000')) return
    if (r.status() >= 400) fails.push(`${r.status()} ${u.replace('http://localhost:3000', '')}`)
    else if (/\.(glb|fbx|hdr|ktx2|wasm|bin)$/i.test(u)) ok200.push(`${r.status()} ${u.split('/').pop()} ${Math.round((r.headers()['content-length'] || 0) / 1024)}КБ`)
  })
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)) })
  p.on('pageerror', e => errs.push('PAGE: ' + String(e).slice(0, 200)))

  console.log('загрузка игры...')
  await p.goto('http://localhost:3000/', { timeout: 60000, waitUntil: 'domcontentloaded' })
  // ждём канвас и мир (30 сек — прогруз моделей)
  for (const wait of [10, 20, 30, 45, 60]) {
    await p.waitForTimeout(wait === 10 ? 10000 : (wait - [10,20,30,45][[10,20,30,45,60].indexOf(wait)-1]) * 1000)
    const canvas = await p.$('canvas')
    if (canvas) {
      // клик = захват мыши, старт input (не обязательно для загрузки)
    }
  }
  await p.screenshot({ path: '/tmp/game_60s.png' })
  // ещё 30 сек: лут/боты/транспорт спавнятся по таймерам
  await p.waitForTimeout(30000)
  await p.screenshot({ path: '/tmp/game_90s.png' })
  const state = await p.evaluate(() => ({
    title: document.title,
    hasCanvas: !!document.querySelector('canvas'),
    loaderText: (document.querySelector('[class*=load]')?.textContent || '').slice(0, 120),
  })).catch(() => ({}))

  fs.writeFileSync('/tmp/game_audit_report.json', JSON.stringify({
    state, fails: [...new Set(fails)], errs: [...new Set(errs)].slice(0, 20),
    assetsOK: ok200.length, assetsList: [...new Set(ok200)].slice(0, 60),
  }, null, 2))
  console.log('ОШИБКИ СЕТИ (404/5xx):', [...new Set(fails)].length)
  ;[...new Set(fails)].slice(0, 30).forEach(f => console.log('  ', f))
  console.log('CONSOLE ERRORS:', [...new Set(errs)].length)
  ;[...new Set(errs)].slice(0, 12).forEach(e => console.log('  ', e))
  console.log('АССЕТОВ ЗАГРУЖЕНО:', ok200.length)
  await b.close()
})()
