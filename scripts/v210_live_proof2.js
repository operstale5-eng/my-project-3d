// v210 LIVE-ПРУФ лайт: матч → скрин леса → какие пулы birch в сцене.
// БЕЗ перф-замера (v209-пруфы так выживали в 4ГБ; перф отдам отдельно).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=1024']
  })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  const logs = []
  page.on('console', m => logs.push(m.text()))
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 150)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  // v210: понижаем качество до low ДО матча (рассадка/тени/даль
  // прорисовки меньше — шанс выжить в 4ГБ headless)
  await page.evaluate(() => {
    const st = window.__zstore || null
    try {
      // GameShell монтирует стор глобально? проверим через zustand-присутствие
      const btns = document.querySelectorAll('button')
      console.log('КНОПКИ ДО:', [...btns].slice(0, 6).map(b => b.textContent.slice(0, 18)).join(' | '))
    } catch (e) { console.log('кнопки: ' + e) }
  })
  // «НАСТРОЙКИ»-вкладка: quality low через UI
  try {
    await page.getByRole('button', { name: /НАСТРОЙ/i }).click({ timeout: 8000 })
    await page.getByRole('button', { name: /^НИЗ/i }).click({ timeout: 8000 })
    console.log('качество: низкое')
    await page.getByRole('button', { name: /НАЧАТЬ МАТЧ|ИГРАТЬ|В БОЙ/i }).click({ timeout: 8000 })
      .catch(() => page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 8000 }))
  } catch (e) {
    console.log('UI-путь качества не прошёл (' + String(e).slice(0, 80) + ') — стартую как есть')
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 })
  }
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  console.log('фаза plane ok')
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  // ждём земли с редким поллингом (каждый evaluate — риск, но 1 раз в 2с)
  for (let i = 0; i < 90; i++) {
    const st = await page.evaluate(() => window.__gameRef?.current?.player?.state)
    if (st === 'ground') break
    await sleep(2000)
  }
  console.log('на земле')

  // не ждём пулы циклом — снимем сразу и ещё раз через 40с
  const state = async () => await page.evaluate(() => {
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
    return { phase: g.phase, pools, trees, ver: (document.querySelector('[class*=version]')?.textContent || '').slice(0, 30) }
  })
  let s1 = await state()
  console.log('СЦЕНА-1:', JSON.stringify(s1).slice(0, 400))
  // ждём свапа леса (рассадка после P0) — до 60с
  for (let i = 0; i < 30; i++) {
    const t = (await state()).trees
    if (t > 0) break
    await sleep(2000)
  }
  const s2 = await state()
  console.log('СЦЕНА-2:', JSON.stringify(s2).slice(0, 400))
  await page.screenshot({ path: '/home/z/my-project/download/v210_лес_скрин.png' })
  console.log('скрин: v210_лес_скрин.png')
  // консоль-хвост по лесу
  const forest = logs.filter(l => /forest|nature|СВАП|birch/i.test(l)).slice(0, 6)
  console.log('ЛЕС-ЛОГИ:', forest.length ? forest : 'тихо')
  const errs = logs.filter(l => /PAGEERROR/i.test(l)).slice(0, 4)
  console.log('JS-ОШИБКИ:', errs.length ? errs : 'чисто')
  await browser.close()
  process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 250)); process.exit(2) })
