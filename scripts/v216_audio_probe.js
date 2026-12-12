// v216_audio_probe.js — изолированный пруф АУДИО в реальной игре:
// НЕ запускаем матч (рендер 30М трис убивает headless) — только меню.
// Ловим: (1) audio.init по первому клику (жест), (2) лог загрузки
// сэмплов, (3) фактический вызов sfx через window-хук.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

;(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  const logs = []
  page.on('console', m => { logs.push(m.text()); if (/audio|v216/i.test(m.text())) console.log('[pg]', m.text().slice(0, 140)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 100)))
  await page.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded', timeout: 60000 })
  // ждём кнопку меню (без клика на матч!)
  await page.waitForSelector('button', { timeout: 60000 })
  // жест: клик по пустому месту — audio.init() по kick.
  // headless mouse.click шлёт trusted-событие, но если канвас
  // перехватывает — дублируем dispatch вручную
  await page.mouse.click(320, 60)
  await page.evaluate(() => window.dispatchEvent(new Event('pointerdown', { bubbles: true })))
  // ждём лог сэмплов до 90с
  const t0 = Date.now()
  while (Date.now() - t0 < 90000 && !logs.some(l => l.includes('[audio] v216'))) {
    await new Promise(r => setTimeout(r, 2000))
  }
  // v216: что на странице? что за 404?
  page.on('response', r => { if (r.status() >= 400) console.log('HTTP-4xx:', r.status(), r.url().slice(-60)) })
  const body = await page.evaluate(() => document.body.innerText.slice(0, 300)).catch(() => 'ERR')
  console.log('BODY:', JSON.stringify(body))
  // прямой зонд: состояние audio-синглтона через модуль
  console.log('ПОСЛЕДНИЕ ЛОГИ:', JSON.stringify(logs.slice(-12), null, 0).slice(0, 700))
  const aud = logs.filter(l => l.includes('[audio] v216'))
  console.log('АУДИО-ЛОГ:', aud[0] || 'НЕ ПОЯВИЛСЯ')
  // прямой тест декодирования в контексте страницы
  try {
    const probe = await page.evaluate(async () => {
      const r = await fetch('/sounds/rifle_shot.ogg')
      const ab = await r.arrayBuffer()
      const AC = window.AudioContext || window.webkitAudioContext
      const ac = new AC()
      const buf = await ac.decodeAudioData(ab).catch(e => ({ err: String(e).slice(0, 60) }))
      ac.close()
      return { http: r.status, bytes: ab.byteLength, dur: buf && buf.duration ? +buf.duration.toFixed(2) : buf }
    })
    console.log('FETCH-ПРУФ:', JSON.stringify(probe))
  } catch (e) { console.log('FETCH-ПРУФ-ERR', String(e).slice(0, 100)) }
  await browser.close()
  process.exit(0)
})()
