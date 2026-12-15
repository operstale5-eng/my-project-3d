// v236_cam.js — живой пруф камеры от 3-го лица: старт матча → прыжок →
// [X] до «ПОГОНЯ» → проверка тела (playerChar), скрины fp/tp.
// Использует уже работающий dev-сервер на 127.0.0.1:3000.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=1024', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 120)))
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 120)) })
  await page.goto('http://127.0.0.1:8090', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 30000 })
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  console.log('фаза:', await page.evaluate(() => window.__gameRef?.current?.phase))
  await page.evaluate(() => window.__gameRef.current.jumpFromPlane())
  for (let i = 0; i < 300; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.player?.state) === 'ground') break
    await sleep(300)
  }
  console.log('на земле, состояние:', await page.evaluate(() => window.__gameRef?.current?.player?.state))
  await sleep(3000)
  // что с телом и реальными стволами до переключения
  const before = await page.evaluate(() => {
    const g = window.__gameRef.current
    return {
      camMode: g.camMode,
      playerChar: !!g.playerChar,
      charVisible: g.playerChar?.visible ?? null,
      heads: g.playerCharHeads?.length ?? 0,
      realGuns: (window.__realGunsProbe?.() ?? null),
    }
  })
  console.log('до [X]:', JSON.stringify(before))
  await page.screenshot({ path: '/tmp/v236_fp.png' })
  // жмём X (цикл fp → tp)
  await page.keyboard.press('x')
  await sleep(1500)
  const after = await page.evaluate(() => {
    const g = window.__gameRef.current
    return {
      camMode: g.camMode,
      charVisible: g.playerChar?.visible ?? null,
      charChildren: g.playerChar?.children?.length ?? 0,
    }
  })
  console.log('после [X]:', JSON.stringify(after))
  await sleep(1200)
  await page.screenshot({ path: '/tmp/v236_tp.png' })
  // ещё раз X — орбита
  await page.keyboard.press('x')
  await sleep(1500)
  console.log('ещё [X]:', await page.evaluate(() => window.__gameRef?.current?.camMode))
  await page.screenshot({ path: '/tmp/v236_orbit.png' })
  console.log('ошибок JS:', errors.length, errors.slice(0, 6))
  await browser.close()
})().catch(e => { console.error('СРЫВ:', e); process.exit(1) })
