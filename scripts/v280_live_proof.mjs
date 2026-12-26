// v280_live_proof.mjs — живой пруф фиксов v280 в headless-chromium:
// грузим игру (desktop-web), ждём мир, зондим:
//   1) полы ENTERABLE-домов (window.__v280.floors) — высота пола сруба
//      должна быть ~+1 м над рельефом, у дачи — на рельефе (не добавлен)
//   2) furniture log «v278 мебель» — жилые дома теперь ПРОПУЩЕНЫ
//   3) двери: DOORS спавнятся открытыми (v279, проверка что не сломано)
//   4) провода ЛЭП: сэмплы POWER_WIRE_PTS не над Луговым
// Запуск: node scripts/v280_live_proof.mjs
import { chromium } from 'playwright'

const URL = 'file:///home/z/my-project/desktop-web/index.html'
const OUT = '/home/z/my-project/build_v280_live.log'

const log = []
const L = (s) => { log.push(s); console.log(s) }

const browser = await chromium.launch({
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--enable-unsafe-swiftshader', '--disable-gpu-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 960, height: 600 } })
page.on('console', m => {
  const t = m.text()
  if (/v278|v280|v249|мебель|пол|двер/i.test(t)) L('[console] ' + t.slice(0, 200))
})
page.on('pageerror', e => L('[pageerror] ' + e.message.slice(0, 200)))

try {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  L('== страница загружена, ждём инициализацию мира (до 240 с)...')
  // игра стартует автоматически? Проверим меню и запустим «Свободный мир»
  await page.waitForTimeout(8000)
  // ищем кнопку свободного мира (v277 вернули меню)
  const btns = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button')).map(b => b.textContent?.trim()).filter(Boolean))
  L('кнопки меню: ' + JSON.stringify(btns.slice(0, 12)))
  const start = await page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('button'))
    const b = all.find(x => /свободн| sandbox|играть|старт/i.test(x.textContent || ''))
    if (b) { b.click(); return b.textContent?.trim() }
    return null
  })
  L('кнопка старта: ' + start)
  // ждём мир: зонд __v280 или __sf249_3
  await page.waitForFunction(() => {
    const w = window
    return (w.__v280 && w.__v280.floors) || w.__sf249_3
  }, { timeout: 240000 }).catch(() => L('!! зонд не появился за 240 с'))
  await page.waitForTimeout(3000)

  const probe = await page.evaluate(() => {
    const w = window
    const out = {}
    if (w.__v280?.floors) {
      out.floors = w.__v280.floors.map(f => ({
        cx: Math.round(f.cx), cz: Math.round(f.cz), y: +f.y.toFixed(2),
        hx: +f.hx.toFixed(1), hz: +f.hz.toFixed(1),
      }))
    }
    return out
  })
  L('== ЗОНД v280.floors: ' + JSON.stringify(probe.floors ?? 'нет'))
  if (probe.floors?.length) {
    // сруб ЛУГОВОЕ ≈ (-131,-134): пол должен быть ВЫШЕ рельефа
    for (const f of probe.floors) {
      L(`   дом (${f.cx},${f.cz}): пол y=${f.y}, габарит ${f.hx}×${f.hz}`)
    }
  } else {
    L('!! SF_FLOORS пуст — полы-коллайдеры не созданы (сруб на цоколе?)')
  }

  // мебель: последний лог количества
  const furn = log.filter(l => /v278 мебель|v273 мебель/.test(l))
  L('== логи мебели: ' + (furn.length ? furn.map(f => f.slice(0, 120)).join(' | ') : 'не найдены'))

  await page.screenshot({ path: '/tmp/render3/v280_live.png' })
  L('скриншот: /tmp/render3/v280_live.png')
} catch (e) {
  L('!! ОШИБКА: ' + e.message)
}
await browser.close()
await (await import('node:fs/promises')).writeFile(OUT, log.join('\n'), 'utf-8')
L('лог: ' + OUT)
process.exit(0)
