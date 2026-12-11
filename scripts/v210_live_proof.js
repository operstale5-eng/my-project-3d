// v210 LIVE-ПРУФ «НЕ БУМАЖНЫЙ ЛЕС»: матч → зона Луговое → скрин крон
// + __perf-зонд + подсчёт инстансов birch_scan в сцене.
// Проверяет: 1) кроны объёмные на скрине (не плоские треугольники),
// 2) в лесу реально стоит birch_scan (не старый birch_lod2),
// 3) производительность (updateMs/drawCalls/tris) против 11 FPS юзера.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage']
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const logs = []
  page.on('console', m => logs.push(m.text()))
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  try {
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 })
  } catch (e) {
    console.log('КНОПКА НЕ НАЙДЕНА:', logs.slice(-5).join(' / ').slice(0, 300))
    await browser.close(); process.exit(1)
  }
  // ждём фазу plane -> прыжок -> земля
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 300; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.player?.state) === 'ground') break
    await sleep(300)
  }
  console.log('фаза:', await page.evaluate(() => window.__gameRef?.current?.phase),
    '| игрок:', await page.evaluate(() => window.__gameRef?.current?.player?.state))

  // телепорт в лес к югу от Лугового + осмотр
  const tp = await page.evaluate(() => {
    const g = window.__gameRef.current
    if (!g || !g.player) return 'нет игрока'
    // ищем спот лиственного леса подальше от дорог — любой NATURE-спот
    g.player.pos.x = 620; g.player.pos.z = 1420
    g.player.pos.y = 200
    return 'телепорт 620,1420'
  })
  console.log(tp)

  // ждём рассадку (P0-свап может занять время на headless)
  let planted = 0
  for (let i = 0; i < 60; i++) {
    planted = await page.evaluate(() => {
      let n = 0
      const g = window.__gameRef.current
      if (!g || !g.scene) return 0
      g.scene.traverse(o => { if (o.isInstancedMesh && /birch|pine|fir/.test(o.name || '')) n++ })
      return n
    })
    if (planted > 0) break
    await sleep(2000)
  }
  console.log('инстанс-пулов деревьев в сцене:', planted)

  // прицел на дерево: направляем камеру горизонтально
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.yaw = Math.PI * 0.75; g.pitch = -0.05
    if (g.setCameraMode) g.setCameraMode('fp')
  })
  await sleep(2500)
  // фиксация кадра
  await page.screenshot({ path: '/home/z/my-project/download/v210_лес_скрин.png' })
  console.log('скрин сохранён')

  // перф-зонд (как в v209)
  const perf = await page.evaluate(() => new Promise(res => {
    const g = window.__gameRef.current
    let frames = 0, t0 = performance.now()
    const tick = () => {
      frames++
      if (performance.now() - t0 > 5000) {
        const w = window
        res({ fps: +(frames / ((performance.now() - t0) / 1000)).toFixed(1), __perf: w.__perf || null })
      } else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }))
  console.log('ПЕРФ:', JSON.stringify(perf))

  // какие прототипы реально в сцене: имена InstancedMesh
  const names = await page.evaluate(() => {
    const out = []
    window.__gameRef.current.scene.traverse(o => {
      if (o.isInstancedMesh && (o.name || '').includes('birch')) out.push(o.name + ' x' + o.count)
    })
    return out
  })
  console.log('BERYOZY-пулы:', JSON.stringify(names))

  // ошибки консоли, связанные с моделями
  const bad = logs.filter(l => /birch|nature|forest|draco|meshopt/i.test(l) && /error|fail|warn/i.test(l))
  console.log('ОШИБКИ МОДЕЛЕЙ:', bad.length ? bad.slice(0, 5) : 'чисто')
  await browser.close()
  process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
