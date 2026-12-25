// v236_probe_cam.mjs — быстрый зонд камеры 3-го лица на статическом
// бандле (esbuild): жмём «НАЧАТЬ МАТЧ» → «ВЫСАДКА» (кнопка работает
// и до готовности — free-режим не ждёт лес), проверяем playerChar,
// [X] → tp, скрины. Запуск: node scripts/v236_probe_cam.mjs
import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=1024', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
const errors = []
page.on('pageerror', e => errors.push(String(e).slice(0, 150)))
page.on('crash', () => errors.push('PAGE CRASH'))
await page.goto('http://127.0.0.1:8090/', { waitUntil: 'domcontentloaded', timeout: 60000 })
await sleep(3000)
// держим вкладку фоновой, чтобы софт-рендер не душил OOM: throttle RAF нет, просто маленький вьюпорт
await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 })
log('матч запущен, ждём кнопку входа (до 3 мин — софт-рендер)')
const enter = page.getByRole('button', { name: /ИГРАТЬ СЕЙЧАС|ВЫСАДКА/ })
let entered = false
for (let i = 0; i < 90 && !entered; i++) {
  try { await enter.click({ timeout: 2000 }); entered = true } catch { await sleep(1000) }
}
if (!entered) log('кнопка входа так и не появилась')
for (let i = 0; i < 100; i++) {
  const st = await page.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null)
  if (st === 'ground') break
  await sleep(500)
}
const info = await page.evaluate(() => {
  const g = window.__gameRef.current
  return { phase: g.phase, state: g.player.state, camMode: g.camMode,
    playerChar: !!g.playerChar, charVisible: g.playerChar?.visible ?? null, freeMode: g.freeMode }
})
log('старт:', JSON.stringify(info))
await sleep(2500)
await page.screenshot({ path: '/tmp/v236_fp.png' })
await page.keyboard.press('x')
await sleep(2000)
const tp = await page.evaluate(() => {
  const g = window.__gameRef.current
  return { camMode: g.camMode, charVisible: g.playerChar?.visible ?? null, heads: g.playerCharHeads?.length ?? 0 }
})
log('после X:', JSON.stringify(tp))
await page.screenshot({ path: '/tmp/v236_tp.png' })
await page.keyboard.press('x')
await sleep(1800)
log('после 2X:', await page.evaluate(() => window.__gameRef?.current?.camMode))
await page.screenshot({ path: '/tmp/v236_orbit.png' })
log('ошибки JS:', errors.length, errors.slice(0, 5))
await browser.close()
