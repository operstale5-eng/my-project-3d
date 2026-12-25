// v276_sky_probe.js — ПРОФ «ЧТО В НЕБЕ над ветропарком»: телепорт
// на Т3 (как скрин юзера: МЕСТО «ВЕТРОПАРК „СЕВЕРНЫЙ“», взгляд на юг,
// там 3 тёмных параллелограмма), скрин + обход сцены: все меши выше
// 20 м в конусе взгляда юга, их имена/размеры/дистанции — опознаём.
// Заодно: (2) зимний режим: setWinter доступен? (3) персонаж в TP:
// playerChar.visible и клип swim/openDoor (репорт: «не видно при
// анимациях, которые ты сейчас сделал»).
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
}).listen(13941)
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2560'] })
  const p = await b.newPage({ viewport: { width: 640, height: 400 } })
  p.on('pageerror', e => console.log('PAGEERR', String(e).slice(0, 150)))
  await p.goto('http://localhost:13941/#probe?lite=6&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
  await sleep(9000)
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000, force: true }).catch(e => console.log('клик-фолбэк:', e.message.slice(0, 80)))
  await sleep(2500)
  let ph = ''
  for (let i = 0; i < 300; i++) {
    try { ph = await p.evaluate(() => window.__gameRef?.current?.phase ?? '...') } catch { ph = 'E' }
    if (ph === 'plane') break
    await sleep(250)
  }
  console.log('фаза:', ph)
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.player.setState('ground'); g.player.grounded = true
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
  })
  await sleep(1200)

  // ==== телепорт: Т3 флагман ветропарка (42,-550), взгляд на ЮГ ====
  const sky = await p.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(42, 16.5, -548)
    g.player.grounded = true
    g.player.setState('ground')
    // южнее = +z; yaw так, чтобы смотреть на +z
    g.player.yaw = Math.PI
    g.camMode = 'fp'
    // отодвинем камеру от турбины: чуть юго-восточнее Т3
    return { ok: true }
  })
  console.log('телепорт:', JSON.stringify(sky))
  await sleep(2500)

  const inv = await p.evaluate(() => {
    const g = window.__gameRef.current
    const u = g.player.pos
    const mkV = () => new u.constructor()
    const seen = new Map()
    g.scene.traverse(o => {
      const m = o
      if (!m.isMesh || !m.visible) return
      const wp = mkV(); m.getWorldPosition(wp)
      const d = Math.hypot(wp.x - u.x, wp.z - u.z)
      if (d > 700 || wp.y < 22) return
      const key = (m.name || 'anon') + '|' + (m.parent?.name ?? '') + '|' + Math.round(wp.x / 50) + ',' + Math.round(wp.z / 50)
      if (!seen.has(key)) seen.set(key, { name: m.name || 'anon', parent: m.parent?.name ?? '', d: Math.round(d), x: Math.round(wp.x), y: Math.round(wp.y), z: Math.round(wp.z) })
    })
    return [...seen.values()].sort((a, b) => a.d - b.d).slice(0, 50)
  })
  console.log('=== ОБЪЕКТЫ В НЕБЕ (выше 18м, до 700м):', inv.length)
  for (const o of inv) console.log(`  d=${String(o.d).padStart(4)}м (${o.x},${o.y},${o.z}) size=${o.sx}×${o.sy}×${o.sz} | ${o.name} ← ${o.parent}`)

  // скрин: взгляд на юг (как у юзера) — jpeg дешевле для swiftshader
  await p.evaluate(() => { window.__gameRef.current.player.yaw = Math.PI })
  await sleep(900)
  try { await p.screenshot({ path: '/tmp/v276_sky_south.jpg', type: 'jpeg', quality: 70 }) } catch (e) { console.log('скрин упал (ок):', e.message.slice(0, 60)) }

  // ==== (2) зима: есть ли сеттер и что происходит ====
  const winter = await p.evaluate(() => {
    const g = window.__gameRef.current
    return {
      hasSetWinter: typeof window.__winterSet === 'function',
      winterMode: g.winterMode ?? null,
      freeMode: g.freeMode ?? null,
      mode: g.settings?.mode ?? null,
    }
  })
  console.log('ЗИМА:', JSON.stringify(winter))

  // ==== (3) персонаж в TP при swim ====
  const tp = await p.evaluate(() => {
    const g = window.__gameRef.current
    const r = { camMode: g.camMode, charVisible: g.playerChar?.visible ?? null, animCurrent: g.playerCharAnim?.current ?? null, oneShot: g.playerOneShot ?? null }
    // включим 3-е лицо и посмотрим тело
    g.camMode = 'tp'
    return r
  })
  await sleep(800)
  const tp2 = await p.evaluate(() => {
    const g = window.__gameRef.current
    return { camMode: g.camMode, charVisible: g.playerChar?.visible ?? null, animCurrent: g.playerCharAnim?.current ?? null }
  })
  console.log('ПЕРСОНАЖ:', JSON.stringify(tp), '→', JSON.stringify(tp2))
  await p.screenshot({ path: '/tmp/v276_tp_body.png' })

  // swim-тест: телепорт в глубокую воду
  await p.evaluate(() => {
    const g = window.__gameRef.current
    // у южного берега ветропарка глубокая вода (море южнее z>-500)
    g.player.pos.set(42, 2, -430)
    g.player.yaw = Math.PI
  })
  await sleep(1200)
  const swim = await p.evaluate(() => {
    const g = window.__gameRef.current
    const ws = g.player.pos.y
    return {
      pos: g.player.pos.toArray().map(v => +v.toFixed(1)),
      state: g.player.state,
      charVisible: g.playerChar?.visible ?? null,
      animCurrent: g.playerCharAnim?.current ?? null,
      actions: g.playerCharAnim ? Object.keys(g.playerCharAnim.actions) : [],
    }
  })
  console.log('SWIM:', JSON.stringify(swim))
  await p.screenshot({ path: '/tmp/v276_swim.png' })

  await b.close(); srv.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
