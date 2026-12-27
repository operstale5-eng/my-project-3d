// v276_proof.js — live-пруф фиксов:
// (1) ЗИМА: кнопка «ЗИМНИЙ МИР» в меню → клик → winterMode=true, снег/лёд
// (2) ТЕЛО В FP: oneShot openDoor → playerChar.visible=true в fp, vm скрыт
// (3) ПЛАВАНИЕ: телепорт в воду → playerSwimming=true, клип swim, FP-тело видно
// (4) СТАЯ над ветропарком: BirdSystem флок (40,-555) жив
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
}).listen(13955)
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2560'] })
  const p = await b.newPage({ viewport: { width: 640, height: 400 } })
  p.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 120)))
  await p.goto('http://localhost:13955/#probe?lite=6&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
  await sleep(9000)

  // ==== (1) ЗИМА из меню ====
  const winterBtn = p.getByRole('button', { name: /ЗИМНИЙ МИР/ })
  const hasWinter = await winterBtn.count()
  console.log('кнопка ЗИМНИЙ МИР в меню:', hasWinter ? 'ЕСТЬ' : 'НЕТ!')
  if (hasWinter) {
    await winterBtn.scrollIntoViewIfNeeded({ timeout: 8000 }).catch(() => {})
    await p.evaluate(() => { document.querySelector('button')?.blur(); window.scrollTo(0, document.body.scrollHeight) }).catch(() => {})
    await sleep(300)
    await winterBtn.click({ timeout: 15000, force: true }).catch(async e => {
      console.log('клик зимы упал, фолбэк DOM:', e.message.slice(0, 60))
      await p.evaluate(() => {
        for (const b of document.querySelectorAll('button')) {
          if (b.textContent && b.textContent.includes('ЗИМНИЙ МИР')) { b.click(); break }
        }
      })
    })
    await sleep(6000)
    let ph = ''
    for (let i = 0; i < 600; i++) {
      try { ph = await p.evaluate(() => window.__gameRef?.current?.phase ?? '...') } catch { ph = 'E' }
      if (ph === 'plane' || ph === 'active') break
      await sleep(250)
    }
    const w = await p.evaluate(() => {
      const g = window.__gameRef?.current
      if (!g) return { err: 'нет игры' }
      return { phase: g.phase, winterMode: g.winterMode, freeMode: g.freeMode }
    })
    console.log('ЗИМА СТАРТ:', JSON.stringify(w))
    // скрин зимнего мира
    await p.evaluate(() => {
      const g = window.__gameRef.current
      g.jumpFromPlane()
      g.player.setState('ground'); g.player.grounded = true
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
      g.player.pos.set(42, 16, -430); g.player.yaw = 0
    })
    await sleep(2500)
    try { await p.screenshot({ path: '/tmp/v276_winter.jpg', type: 'jpeg', quality: 70 }); console.log('скрин зимы снят') } catch (e) { console.log('скрин зимы упал:', e.message.slice(0, 60)) }
  }

  // ==== (2) ТЕЛО В FP при oneShot (дверь) ====
  const door = await p.evaluate(() => {
    const g = window.__gameRef.current
    g.camMode = 'fp'
    // прямое включение oneShot (как при [F] у двери)
    g.playOneShot('openDoor', 4.0)
    return { ok: true }
  })
  await sleep(700)
  const doorState = await p.evaluate(() => {
    const g = window.__gameRef.current
    return {
      camMode: g.camMode,
      charVisible: g.playerChar?.visible ?? null,
      oneShot: g.playerOneShot ?? null,
      vmVisible: g.player?.viewModel?.visible ?? null,
      animCurrent: g.playerCharAnim?.current ?? null,
      swimClipLoaded: !!(g.playerCharAnim?.actions?.swim),
      doorClipLoaded: !!(g.playerCharAnim?.actions?.openDoor),
    }
  })
  console.log('ТЕЛО FP (oneShot дверь):', JSON.stringify(doorState))
  try { await p.screenshot({ path: '/tmp/v276_fp_door.jpg', type: 'jpeg', quality: 70 }) } catch {}

  // ==== (3) ПЛАВАНИЕ: вода ====
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.playerOneShot = null; g.playerOneShotT = 0
    g.player.pos.set(42, 1.2, -420)   // южнее ветропарка — открытое море
    g.player.setState('ground'); g.player.grounded = true
  })
  await sleep(1200)
  const swim = await p.evaluate(() => {
    const g = window.__gameRef.current
    return {
      pos: g.player.pos.toArray().map(v => +v.toFixed(1)),
      playerSwimming: g.playerSwimming ?? null,
      charVisible: g.playerChar?.visible ?? null,
      animCurrent: g.playerCharAnim?.current ?? null,
      vmVisible: g.player?.viewModel?.visible ?? null,
    }
  })
  console.log('ПЛАВАНИЕ:', JSON.stringify(swim))
  try { await p.screenshot({ path: '/tmp/v276_fp_swim.jpg', type: 'jpeg', quality: 70 }) } catch {}

  // ==== (4) СТАЯ над ветропарком ====
  const flock = await p.evaluate(() => {
    const g = window.__gameRef.current
    // BirdSystem: птицы в сцене — посчитаем группы птиц у (40,-555)
    const out = { birdsNearWindfarm: 0, total: 0 }
    const u = g.player.pos
    g.scene.traverse(o => {
      // птицы: группы с 2+ детьми-боксами и телом-веретеном; проще — считаем через world.birds если есть
    })
    if (g.world?.birds) {
      out.total = g.world.birds.birds?.length ?? -1
      out.birdsNearWindfarm = (g.world.birds.birds ?? []).filter(bb => Math.hypot(bb.pos.x - 40, bb.pos.z + 555) < 90).length
    }
    return out
  })
  console.log('СТАЯ над ветропарком:', JSON.stringify(flock))

  await b.close(); srv.close()
  console.log('ПРУФ ЗАВЕРШЁН')
}
main().catch(e => { console.error('FATAL', e.message?.slice(0, 200)); process.exit(1) })
