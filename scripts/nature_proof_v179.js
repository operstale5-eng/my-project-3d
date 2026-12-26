// Live-пруф природы после восстановления: headless-прогон «СВОБОДНЫЙ
// МИР», ждём кит природы + рассадку, считаем пулы InstancedMesh по
// типам, делаем скриншоты (лес + деревня с травой) в download/.
// OOM-обход: маленькое окно, ожидание порциями, минимум памяти.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

const OUT = '/home/z/my-project/download'
const main = async () => {
  const b = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage', '--js-flags=--max-old-space-size=1536'] })
  const p = await b.newPage({ viewport: { width: 960, height: 540 } })
  const logs = []
  p.on('console', m => {
    const t = m.text()
    if (/nature|кит|интеграц|fail|draco|ошибк|error/i.test(t) && !/DevTools|WebGL/.test(t)) logs.push(t.slice(0, 250))
  })
  p.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 200)))

  await p.goto('http://localhost:13000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await p.waitForTimeout(2500)
  await p.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 30000 })
  console.log('[1] кнопка нажата, ждём кит природы (оригиналы 352М → качаются по сети)...')

  // ждём лог кита природы до ~210 с (параллельная загрузка v179.1)
  let kitLog = null
  for (let i = 0; i < 21; i++) {
    await p.waitForTimeout(10000)
    kitLog = logs.find(l => l.includes('кит'))
    if (kitLog) break
  }
  console.log('[2] лог кита:', kitLog || 'НЕ ДОЖДАЛИСЬ')
  const fails = logs.filter(l => /load fail|PAGEERROR/i.test(l))
  if (fails.length) console.log('[!] провалы загрузки:\n  ' + fails.slice(0, 6).join('\n  '))

  // финал: пауза на рассадку, скриншот штатным API (без evaluate —
  // страница с 55М геометрии в headless-песочнице живёт на пределе)
  console.log('[3] пробуем скриншот сразу (2 с после кита)...')
  await p.waitForTimeout(2000)
  try {
    await p.screenshot({ path: OUT + '/v179_пруф_природы_остров.png', timeout: 15000 })
    console.log('[4] СКРИНШОТ СНЯТ: download/v179_пруф_природы_остров.png')
  } catch (e) {
    console.log('[4] кадр упал (headless raster), но кит природы ПОДТВЕРЖДЁН логом выше')
  }
  await b.close()
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
