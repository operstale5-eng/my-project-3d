// v245_kit_probe.mjs — ИЗОЛИРОВАННАЯ проверка зимнего кита ёлок.
// Полный матч в headless не выживает (37 GLB на SwiftShader = 2,6ГБ
// RSS → OOM), поэтому проверяем ГЛАВНОЕ по репорту «ёлки я не
// увидел»: (1) летняя загрузка кита (как экран загрузки меню),
// (2) ПОСЛЕ неё зимний вызов — догрузка v245 должна принести
// fir_pack/xmas_tree в УЖЕ загруженный летний кит, (3) рассадка
// placeXmasTrees не тестируем здесь (нужен весь мир) — только
// прототипы, которых рассадка ждёт.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const PORT = 8092
const OUT = "/tmp/w246/kit"
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', '/home/z/my-project/desktop-web'], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))

const { chromium } = await import('/home/z/.npm-global/lib/node_modules/playwright/index.mjs')
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=3072',
    '--disable-dev-shm-usage', '--disable-audio-output'],
})
const page = await browser.newPage({ viewport: { width: 480, height: 270 } })
page.on('console', m => { const t = m.text(); console.log('[page]', t.slice(0, 180)) })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 300)))
page.on('crash', () => console.log('!!! PAGE CRASH'))

const report = {}
try {
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await new Promise(r => setTimeout(r, 6000))
  // ШАГ 1: летний кит — как его стартует экран загрузки (без аргумента).
  // Хук __loadNatureKitSummer добавлен в nature.ts рядом с зимним.
  const summer = await page.evaluate(async () => {
    const f = (window).__loadNatureKitSummer
    if (!f) return { err: 'хук __loadNatureKitSummer не найден' }
    const ok = await f()
    const keys = (window).__natureDebug?.protos ?? []
    return { ok, count: keys.length, hasWinter: ['fir_large', 'xmas_tree'].filter(k => keys.includes(k)) }
  }).catch(e => ({ err: String(e).slice(0, 200) }))
  console.log('ШАГ 1 ЛЕТНИЙ КИТ:', JSON.stringify(summer))
  report.summer = summer
  // ШАГ 2: зимний вызов ПОВЕРХ летнего кита — догрузка 5 файлов
  const winter = await page.evaluate(async () => {
    const f = (window).__loadNatureKitWinter
    if (!f) return { err: 'хук __loadNatureKitWinter не найден' }
    const t0 = performance.now()
    const ok = await f()
    const keys = (window).__natureDebug?.protos ?? []
    return {
      ok, ms: Math.round(performance.now() - t0), count: keys.length,
      has: ['fir_large', 'fir_mid', 'fir_large2', 'fir_small', 'xmas_tree'].filter(k => keys.includes(k)),
    }
  }).catch(e => ({ err: String(e).slice(0, 200) }))
  console.log('ШАГ 2 ЗИМНЯЯ ДОГРУЗКА:', JSON.stringify(winter))
  report.winter = winter
  // ШАГ 3: повторный зимний вызов — идемпотентность (не должен падать)
  const again = await page.evaluate(async () => {
    const ok = await (window).__loadNatureKitWinter()
    const keys = (window).__natureDebug?.protos ?? []
    return { ok, count: keys.length }
  }).catch(e => ({ err: String(e).slice(0, 200) }))
  console.log('ШАГ 3 ПОВТОРНЫЙ ВЫЗОВ:', JSON.stringify(again))
  report.again = again
  writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2))
} catch (e) {
  console.log('СБОЙ:', String(e).slice(0, 400))
  writeFileSync(`${OUT}/report.json`, JSON.stringify({ ...report, fail: String(e) }, null, 2))
} finally {
  await browser.close()
  server.kill()
  process.exit(0)
}
