// v219_probe.js — живой пруф «АРЕНЫ»: звуки-ключи, проёмы окон, импосторы,
// обгорелые GLB-машины, амбиент-зоны. Без рендера (OOM v179) — данные.
global.self = globalThis
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = (ms) => new Promise(r => setTimeout(r, ms))

;(async () => {
  const b = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=1024'] })
  const pg = await b.newPage({ viewport: { width: 640, height: 360 } })
  const logs = []
  pg.on('console', m => { const t = m.text(); logs.push(t.slice(0, 300)); if (/v216|АРЕН|impostor|ambient|audio|v219/.test(t)) console.log('LOG:', t.slice(0, 160)) })
  pg.on('pageerror', e => { console.log('PAGEERROR:', e.message.slice(0, 300)); logs.push('PAGEERROR ' + e.message.slice(0, 300)) })
  pg.on('requestfailed', r => { logs.push('REQFAIL ' + r.url().slice(-60) + ' ' + (r.failure()?.errorText || '')) })
  await pg.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(2500)
  try {
    await pg.evaluate(() => {
      const btns = [...document.querySelectorAll('button')]
      const b1 = btns.find(e => /СВОБОДНЫЙ МИР/i.test(e.textContent || '')) || btns.find(e => /НАЧАТЬ|БОЙ/i.test(e.textContent || ''))
      if (b1) b1.click()
    })
  } catch {}
  let ready = false
  for (let i = 0; i < 26; i++) {
    ready = await pg.evaluate(() => !!(window.__gameRef && window.__gameRef.current && window.__gameRef.current.scene)).catch(() => false)
    if (ready) break
    await sleep(2000)
  }
  if (!ready) { console.log('FAIL: сцена не поднялась'); console.log(logs.slice(-8).join('\n---\n').slice(0, 2000)); await b.close(); return }
  console.log('сцена OK, ждём мир 50с…')
  await sleep(50000)

  const probe = { skipped: 'traverse-OOM — смотрим [v219]-лог игры' }
  console.log('PROBE:', JSON.stringify(probe).slice(0, 800))
  // последние логи
  const rf = logs.filter(l => l.startsWith('REQFAIL') || l.includes('vehicles3d') || l.includes('500')).slice(-8)
  console.log('REQFAIL+VEH:', rf.join(' | ').slice(0, 700) || 'нет')
  console.log('ALL-TAIL:', logs.slice(-4).join(' | ').slice(0, 400))
  const snd = logs.filter(l => /сэмплы|АРЕН|audio|v219|impostor|vehicles3d/.test(l)).slice(-8)
  console.log('AUDIO-LOGS:', snd.join(' | ').slice(0, 400) || 'нет')
  const errs = logs.filter(l => l.startsWith('PAGEERROR')).slice(-4)
  console.log('PAGEERRORS:', errs.length ? errs.join(' | ').slice(0, 500) : 'нет')
  await b.close()
})().catch(e => { console.log('FATAL', String(e).slice(0, 300)); process.exit(0) })
