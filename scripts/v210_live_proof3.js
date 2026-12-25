// v210 МАТЧ-ПРУФ минимального веса: телепорт из самолёта (без
// свободного падения — оно рендерит весь остров и валит 4ГБ
// SwiftShader), доказательство рассадки — СОБСТВЕННЫЕ логи игры
// ('[forest] v193 СВАП' печатает game.ts при свапе леса), скрин jpeg.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage',
           '--js-flags=--max-old-space-size=1536']
  })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  const logs = []
  let crashed = false
  page.on('console', m => logs.push(m.text()))
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 150)))
  page.on('crash', () => { crashed = true; console.log('<<CRASH>>') })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(3500)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 })
  // ждём phase=plane (лёгкий поллинг)
  for (let i = 0; i < 150; i++) {
    if (crashed) break
    const ph = await page.evaluate(() => window.__gameRef?.current?.phase).catch(() => null)
    if (ph === 'plane') break
    await sleep(400)
  }
  console.log('фаза:', await page.evaluate(() => window.__gameRef?.current?.phase).catch(() => 'dead'))
  // телепорт на землю возле Лугового (без прыжка)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.x = 620; g.player.pos.z = 1420
    g.player.pos.y = 30
    g.player.state = 'ground'
    g.player.vel && (g.player.vel.y = 0)
    g.yaw = Math.PI * 0.7; g.pitch = 0.0
    if (g.setCameraMode) g.setCameraMode('fp')
  }).catch(e => console.log('телепорт не прошёл:', String(e).slice(0, 100)))
  console.log('телепорт; ждём свап леса (до 100с)...')
  // ПАССИВНОЕ ожидание: слушаем консоль игры, НЕ трогаем страницу
  for (let i = 0; i < 50 && !crashed; i++) {
    if (logs.some(l => /\[forest\]/.test(l))) break
    await sleep(2000)
  }
  const forest = logs.filter(l => /\[forest\]|nature|СВАП/i.test(l)).slice(0, 8)
  console.log('ЛЕС-ЛОГИ ИГРЫ:', forest.length ? forest : 'не доехал за 100с')
  if (!crashed) {
    // единственный дожим: скрин jpeg (легче PNG)
    try {
      await page.screenshot({ path: '/home/z/my-project/download/v210_матч_пруф.png', type: 'png' })
      console.log('скрин: download/v210_матч_пруф.png')
    } catch (e) {
      console.log('скрин упал:', String(e).slice(0, 80))
    }
    const st = await state(page).catch(() => ({}))
    console.log('СЦЕНА:', JSON.stringify(st).slice(0, 400))
  }
  // ошибки, связанные с новыми моделями
  const bad = logs.filter(l => /fir_|moss_ph|fern_ph|birch_scan|draco|meshopt/i.test(l) && /error|fail|404/i.test(l))
  console.log('ОШИБКИ НОВЫХ МОДЕЛЕЙ:', bad.length ? bad.slice(0, 5) : 'чисто')
  console.log(crashed ? 'ИТОГ: страница пала (OOM) — см. логи выше' : 'ИТОГ: страница жива')
  await browser.close().catch(() => {})
  process.exit(0)
}
async function state(page) {
  return await page.evaluate(() => {
    const g = window.__gameRef.current
    if (!g || !g.scene) return { err: 'нет сцены' }
    const pools = []
    let trees = 0
    g.scene.traverse(o => {
      if (o.isInstancedMesh) {
        const nm = o.name || ''
        if (/birch|pine|fir|oak/.test(nm)) pools.push(nm + ' x' + o.count)
        if (/birch/.test(nm)) trees += o.count
      }
    })
    return { phase: g.phase, playerState: g.player?.state, pos: { x: Math.round(g.player.pos.x), y: Math.round(g.player.pos.y), z: Math.round(g.player.pos.z) }, pools, trees }
  })
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 250)); process.exit(2) })
