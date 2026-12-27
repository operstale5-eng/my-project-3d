// v180.3: стартуем игру в headless — ищем стартовый экран, кликаем,
// ждём canvas, скриншоты + все сетевые ошибки
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')

;(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-web-security'] })
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  const fails = [], errs = [], loaded = []
  p.on('response', r => {
    const u = r.url()
    if (!u.includes('localhost:3000')) return
    if (r.status() >= 400) fails.push(`${r.status()} ${u.replace('http://localhost:3000', '')}`)
    else if (/\.(glb|fbx|hdr|ktx2|wasm|bin)$/i.test(u)) loaded.push(u.split('/').pop())
  })
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)) })
  p.on('pageerror', e => errs.push('PAGE: ' + String(e).slice(0, 200)))

  await p.goto('http://localhost:3000/', { timeout: 60000, waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(8000)

  // что в DOM?
  const dom = await p.evaluate(() => {
    const btns = [...document.querySelectorAll('button, [role=button], a')].map(e => e.textContent.trim().slice(0, 40)).filter(Boolean)
    const texts = [...document.querySelectorAll('h1,h2,h3,div,span,p')].map(e => e.textContent.trim()).filter(t => t.length > 3 && t.length < 80).slice(0, 15)
    return { btns, texts, canvas: !!document.querySelector('canvas') }
  })
  console.log('DOM:', JSON.stringify(dom, null, 1).slice(0, 1200))

  // кликаем все кнопки с типичными словами
  for (const word of ['СТАРТ', 'НАЧАТЬ', 'ИГРАТЬ', 'start', 'play', 'ВОЙТИ', 'ГОТОВ']) {
    const el = await p.$(`text=${word}`).catch(() => null)
    if (el) { await el.click().catch(() => {}); console.log('кликнул:', word); break }
  }
  // клик по центру (захват мыши)
  await p.mouse.click(640, 360)
  await p.waitForTimeout(20000)
  const hasCanvas = await p.evaluate(() => !!document.querySelector('canvas'))
  console.log('canvas после клика:', hasCanvas)
  if (hasCanvas) {
    await p.screenshot({ path: '/tmp/game_live1.png' })
    await p.waitForTimeout(25000)
    await p.screenshot({ path: '/tmp/game_live2.png' })
    // проверка мира: сколько 3D-объектов реально в сцене
    const world = await p.evaluate(() => {
      const c = document.querySelector('canvas')
      return { w: c?.width, h: c?.height }
    })
    console.log('canvas size:', JSON.stringify(world))
  }
  fs.writeFileSync('/tmp/game_audit2.json', JSON.stringify({
    fails: [...new Set(fails)], errs: [...new Set(errs)].slice(0, 25),
    loaded: [...new Set(loaded)], loadedCount: loaded.length,
  }, null, 2))
  console.log('СЕТЕВЫЕ ОШИБКИ:', [...new Set(fails)].length)
  ;[...new Set(fails)].slice(0, 25).forEach(f => console.log('  ', f))
  console.log('CONSOLE:', [...new Set(errs)].length)
  ;[...new Set(errs)].slice(0, 10).forEach(e => console.log('  ', e))
  console.log('ЗАГРУЖЕНО АССЕТОВ:', new Set(loaded).size)
  await b.close()
})()
