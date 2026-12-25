// v236_camgate.mjs — зачем: на headless вкладка с тяжёлым рендером
// умирает по OOM, а «НАЧАТЬ МАТЧ» так и не дошёл до кнопки входа.
// Ловим консоль страницы в ФАЙЛ и давим источник раздувания памяти:
// ставим quality=low (до старта) и уменьшаем дальность. Это
// диагностический прогон: смотрим, доходит ли до LoadingScreen.
import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=1024', '--disable-dev-shm-usage', '--memory-pressure-off'] })
const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
page.on('pageerror', e => console.log('PAGEERR:', String(e).slice(0, 150)))
await page.goto('http://127.0.0.1:8090/', { waitUntil: 'domcontentloaded', timeout: 60000 })
await sleep(2500)
// вписываем low-качество в localStorage ДО матча (если движок его читает)
await page.evaluate(() => { try { localStorage.setItem('sr_quality', 'low'); localStorage.setItem('sr_settings', JSON.stringify({ quality: 'low' })) } catch (e) { } })
await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 })
log('матч запущен')
const enter = page.getByRole('button', { name: /ИГРАТЬ СЕЙЧАС|ВЫСАДКА/ })
let entered = false
for (let i = 0; i < 150 && !entered; i++) {
  try { await enter.click({ timeout: 2000 }); entered = true } catch { await sleep(1000) }
  if (i % 20 === 19) log('...ждём кнопку', i + 1)
}
log(entered ? 'вошли в матч' : 'кнопка входа не появилась')
if (entered) {
  for (let i = 0; i < 60; i++) {
    const st = await page.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null)
    if (st === 'ground') break
    await sleep(1000)
  }
  const info = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { phase: g.phase, state: g.player.state, camMode: g.camMode, playerChar: !!g.playerChar }
  }).catch(e => ({ crash: String(e).slice(0, 80) }))
  log('старт:', JSON.stringify(info))
  await sleep(2000)
  await page.keyboard.press('x')
  await sleep(2000)
  const tp = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { camMode: g.camMode, charVisible: g.playerChar?.visible ?? null }
  }).catch(e => ({ crash: String(e).slice(0, 80) }))
  log('после X:', JSON.stringify(tp))
  await page.screenshot({ path: '/tmp/v236_tp.png', type: 'jpeg', quality: 55 }).catch(e => log('скрин:', String(e).slice(0, 60)))
}
await browser.close().catch(() => { })
