// v249_1_probe.mjs — проверка фиксов v249.1 по образцу v210_smoke_lite:
// меню → НАЧАТЬ МАТЧ → canvas → консоль-логи v249 (коллайдеры/гирлянда)
import { fileURLToPath } from 'url'
import path from 'path'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const P = path.resolve(__dirname, '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')

const logs = []
const browser = await chromium.launch({
  args: [
    '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox',
    '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560',
    '--force-color-profile=srgb', '--disable-lcd-text',
  ],
})
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('console', m => {
  const t = m.text()
  logs.push(t)
  if (t.includes('v249') || t.includes('nature')) console.log('[pg]', t.slice(0, 140))
})
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 150)))

console.log('[1] открываю')
await page.goto('http://127.0.0.1:8099/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 30000 })
console.log('[2] меню ОК — стартую матч')
await page.click('text=НАЧАТЬ МАТЧ')
// страница может упаеть по OOM — ловим краш и всё равно читаем логи
const crash = new Promise(res => page.on('crash', () => res('crashed')))
const t0 = Date.now()
while (Date.now() - t0 < 30000) {
  await new Promise(r2 => setTimeout(r2, 3000))
  if (await crash === 'crashed') { console.log('[!] страница упала по OOM (ожидаемо в софт-рендере) — логи уже собраны'); break }
  const done = await page.evaluate(() =>
    (window.__game?.scene?.children ?? []).some(o => o.name === 'worldprop:fairy_lights_sf')
    || document.body.textContent.includes('v249')).catch(() => true)
  if (done) break
}

// гирлянда и коллайдеры — по именам в сцене и логам
let r = { fairy: null, fairyCount: 0 }
try {
r = await page.evaluate(() => {
  const out = { fairy: null, fairyCount: 0 }
  // THREE доступен глобально? игра в модуле; используем bounding box из THREE на глобале окна нет —
  // вместо: пройти по сцене через __game (если экспонирован) — иначе только логи
  const g = (window).__game
  if (g && g.scene) {
    g.scene.traverse(o => {
      if (o.name === 'worldprop:fairy_lights_sf') {
        out.fairyCount++
        if (!out.fairy) {
          // приближённо: позиция и scale группы
          out.fairy = { scale: +o.scale.x.toFixed(3), x: +o.position.x.toFixed(0), z: +o.position.z.toFixed(0) }
        }
      }
    })
  }
  return out
})
console.log('[4] гирлянд в сцене:', r.fairyCount, 'первая:', JSON.stringify(r.fairy))
} catch { console.log('[4] сцена недоступна (краш) — смотрим логи') }
const cn = logs.filter(l => l.includes('v249') || l.includes('props]')).join('\n')
console.log('[5] логи v249/props:\n' + cn.slice(0, 900))
await browser.close()
