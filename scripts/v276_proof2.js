// v276_proof2.js — РАЗДЕЛЁННЫЙ пруф (браузер живёт):
// ЧАСТЬ A: обычный матч (лёгкий) — тело в FP при oneShot/плавании + вьюмодель + стая.
// ЧАСТЬ B: зима — только старт из меню + winterMode (без телепортов/скринов:
// рендер зимнего мира валит swiftshader по памяти; юзер на реальном GPU увидит).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http'), fs = require('fs'), path = require('path')
const srv = http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html'
  const f = 'desktop-web' + p
  if (fs.existsSync(f) && !fs.statSync(f).isDirectory()) {
    res.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : p.endsWith('.glb') ? 'model/gltf-binary' : p.endsWith('.wasm') ? 'application/wasm' : 'text/html')
    fs.createReadStream(f).pipe(res); return
  }
  res.statusCode = 404; res.end()
}).listen(13961)
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function startGame(p, mode) {
  // mode: 'br' | 'winter' — кликаем нужную кнопку в меню (DOM-фолбэк)
  await p.goto('http://localhost:13961/#probe?lite=6&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
  await sleep(9000)
  const label = mode === 'winter' ? 'ЗИМНИЙ МИР' : 'НАЧАТЬ МАТЧ'
  await p.evaluate(l => {
    for (const b of document.querySelectorAll('button')) {
      if (b.textContent && b.textContent.includes(l)) { b.click(); break }
    }
  }, label)
  let ph = ''
  for (let i = 0; i < 600; i++) {
    try { ph = await p.evaluate(() => window.__gameRef?.current?.phase ?? '...') } catch { ph = 'E' }
    if (ph === 'plane' || ph === 'active') break
    await sleep(250)
  }
  return ph
}

async function main() {
  // ======== ЧАСТЬ A: обычный матч ========
  let b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2200'] })
  let p = await b.newPage({ viewport: { width: 480, height: 320 } })
  p.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 100)))
  const ph = await startGame(p, 'br')
  console.log('A: фаза', ph)
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.player.setState('ground'); g.player.grounded = true
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
  })
  await sleep(1500)
  // кит тела (Swat+клипы) грузится асинхронно — ждём до 4 мин
  for (let i = 0; i < 240; i++) {
    const has = await p.evaluate(() => !!window.__gameRef?.current?.playerCharAnim).catch(() => false)
    if (has) break
    await sleep(1000)
  }
  console.log('A: тело загружено')

  // SF-клипы загрузились?
  const clips = await p.evaluate(() => {
    const g = window.__gameRef.current
    const a = g.playerCharAnim?.actions ?? {}
    return { swim: !!a.swim, openDoor: !!a.openDoor, pickUp: !!a.pickUp, pushButton: !!a.pushButton }
  })
  console.log('A: SF-клипы:', JSON.stringify(clips))

  // (2) FP + oneShot (дверь)
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.camMode = 'fp'
    g.player.pos.set(42, 16, -500); g.player.yaw = Math.PI
    g.playOneShot('openDoor', 4.0)
  })
  await sleep(900)
  const door = await p.evaluate(() => {
    const g = window.__gameRef.current
    return {
      camMode: g.camMode, oneShot: g.playerOneShot ?? null,
      charVisible: g.playerChar?.visible ?? null,
      vmVisible: g.player?.viewModel?.visible ?? null,
      anim: g.playerCharAnim?.current ?? null,
    }
  })
  console.log('A: FP oneShot дверь:', JSON.stringify(door))

  // (3) плавание FP: море южнее
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.playerOneShot = null; g.playerOneShotT = 0
    g.player.pos.set(42, 1.0, -420)
  })
  await sleep(1400)
  const swim = await p.evaluate(() => {
    const g = window.__gameRef.current
    return {
      y: +g.player.pos.y.toFixed(1),
      swim: g.playerSwimming ?? null,
      charVisible: g.playerChar?.visible ?? null,
      anim: g.playerCharAnim?.current ?? null,
      vmVisible: g.player?.viewModel?.visible ?? null,
    }
  })
  console.log('A: FP плавание:', JSON.stringify(swim))
  try { await p.screenshot({ path: '/tmp/v276_fp_swim.jpg', type: 'jpeg', quality: 55 }); console.log('скрин плавания снят') } catch (e) { console.log('скрин упал (ок)') }

  // (4) стая над ветропарком
  const flock = await p.evaluate(() => {
    const g = window.__gameRef.current
    const bs = g.world?.birds
    if (!bs) return { err: 'нет BirdSystem' }
    const arr = bs.birds ?? []
    return {
      total: arr.length,
      windfarm: arr.filter(bb => Math.hypot(bb.pos.x - 40, bb.pos.z + 555) < 90).length,
    }
  })
  console.log('A: стая птиц:', JSON.stringify(flock))
  await b.close()

  // ======== ЧАСТЬ B: зима из меню (данные, без рендера мира) ========
  b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2200'] })
  p = await b.newPage({ viewport: { width: 480, height: 320 } })
  p.on('pageerror', e => console.log('PAGEERR-B', String(e).slice(0, 100)))
  const phB = await startGame(p, 'winter')
  console.log('B: фаза зимы', phB)
  // читаем СРАЗУ (до OOM рендера): зимние флаги
  const w = await p.evaluate(() => {
    const g = window.__gameRef?.current
    if (!g) return { err: 'нет игры' }
    return { winterMode: g.winterMode, freeMode: g.freeMode, phase: g.phase }
  }).catch(e => ({ err: String(e).slice(0, 80) }))
  console.log('B: ЗИМА:', JSON.stringify(w))
  await b.close(); srv.close()
  console.log('ПРУФ ЗАВЕРШЁН')
}
main().catch(e => { console.error('FATAL', e.message?.slice(0, 150)); process.exit(1) })
