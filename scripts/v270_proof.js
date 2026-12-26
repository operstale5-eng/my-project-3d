// v270_proof.js — пруфы: (1) вёсла у ГЛБ-лодки стоят у борта (багфикс
// v270-1: прошлый фокус уводил их при лодке вдали от 0,0), (2) угли
// у костра SIGNAL, (3) реген HP в зоне костра + campfireRest HUD.
// Уроки v269: сразу жать «ИГРАТЬ СЕЙЧАС» (lite-кит не грузится),
// evaluate — короткими порциями, вёсла НЕ занимать (крашлось).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http'), fs = require('fs'), path = require('path')
const srv = http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html'
  const f = 'desktop-web' + p
  if (fs.existsSync(f) && !fs.statSync(f).isDirectory()) {
    res.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html')
    fs.createReadStream(f).pipe(res); return
  }
  res.statusCode = 404; res.end()
}).listen(13930)
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const b = await chromium.launch({
    headless: true,
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2048'],
  })
  const p = await b.newPage({ viewport: { width: 560, height: 380 } })
  const errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  await p.goto('http://localhost:13930/#probe?lite=3&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
  console.log('goto ок')
  await sleep(8000)
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).scrollIntoViewIfNeeded().catch(() => {})
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000, force: true })
  console.log('клик старт ок')
  await sleep(1500)
  const sk = p.getByRole('button', { name: /ВЫСАДКА|ИГРАТЬ СЕЙЧАС/ })
  if (await sk.count()) { await sk.first().click({ timeout: 8000 }).catch(() => {}); console.log('скип ок') }
  // дождаться 'plane' (evaluate может отвечаться долго — мир строится)
  let ph = ''
  for (let i = 0; i < 480; i++) {
    try { ph = await Promise.race([p.evaluate(() => window.__gameRef?.current?.phase ?? '...'), sleep(4000).then(() => 'T')]) } catch { ph = 'E' }
    if (i % 40 === 0) console.log('фаза', i, ':', ph)
    if (ph === 'plane') break
    await sleep(250)
  }
  console.log('фаза:', ph)
  // прыжок + приземление мгновенно
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.player.setState('ground'); g.player.grounded = true
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.matchTime = 300
  })
  console.log('прыжок ок')
  await sleep(1000)

  // ---- (1) вёсла у ГЛБ-лодки: мировые позиции относительно лодки ----
  const oars = await p.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'rowboat')
    if (!v) return { why: 'лодки нет' }
    if (!v.oars) return { why: 'oars нет' }
    const T = window.__THREE
    const L = v.oars.L.getWorldPosition(new T.Vector3())
    const R = v.oars.R.getWorldPosition(new T.Vector3())
    const c = v.mesh.position
    return {
      boat: { x: Math.round(c.x), z: Math.round(c.z), yaw: Math.round(v.mesh.rotation.y * 57.3) },
      L: { dx: +(L.x - c.x).toFixed(2), dz: +(L.z - c.z).toFixed(2), y: +L.y.toFixed(2) },
      R: { dx: +(R.x - c.x).toFixed(2), dz: +(R.z - c.z).toFixed(2) },
    }
  }).catch(e => ({ err: String(e).slice(0, 90) }))
  console.log('ВЁСЛА:', JSON.stringify(oars))

  // ---- (2) угли у костра SIGNAL (эмиссивные меши у 502.5,-228.5) ----
  const embers = await p.evaluate(() => {
    const g = window.__gameRef.current
    let n = 0, emiss = 0
    g.scene.traverse(o => {
      if (!o.isMesh) return
      if (Math.hypot(o.position.x - 502.5, o.position.z - -228.5) < 1.2 && o.position.y < 40) {
        const m = o.material
        if (m && m.emissive && m.emissiveIntensity >= 0.5) { n++; emiss = +m.emissiveIntensity.toFixed(2) }
      }
    })
    return { embers: n, emissiveIntensity: emiss }
  }).catch(e => ({ err: String(e).slice(0, 90) }))
  console.log('УГЛИ:', JSON.stringify(embers))

  // ---- (3) реген HP у костра: телепорт игрока к SIGNAL-костру ----
  const hp0 = await p.evaluate(() => {
    const g = window.__gameRef.current
    g.player.hp = 50
    g.player.pos.set(503.5, g.groundH ? g.groundH(503.5, -227.5) : 8, -227.5)
    const gh = typeof window.__probeGroundH === 'function' ? window.__probeGroundH(503.5, -227.5) : null
    return { hp: g.player.hp, x: g.player.pos.x, z: g.player.pos.z, gh }
  }).catch(e => ({ err: String(e).slice(0, 90) }))
  console.log('у костра:', JSON.stringify(hp0))
  await sleep(2500)
  const hp1 = await p.evaluate(() => {
    const g = window.__gameRef.current
    return {
      hp: Math.round(g.player.hp),
      resting: g.campfireResting,
      warm: +g.player.campfireWarm.toFixed(2),
    }
  }).catch(e => ({ err: String(e).slice(0, 90) }))
  console.log('после 2.5с:', JSON.stringify(hp1))
  // подальше от костра — флаг должен погаснуть (грейс 1.2с)
  const far = await p.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(600, g.player.pos.y, 100)
    return 'ok'
  })
  await sleep(1800)
  const hp2 = await p.evaluate(() => ({
    hp: Math.round(window.__gameRef.current.player.hp),
    resting: window.__gameRef.current.campfireResting,
    warm: +window.__gameRef.current.player.campfireWarm.toFixed(2),
  })).catch(e => ({ err: String(e).slice(0, 90) }))
  console.log('вдали 1.8с:', JSON.stringify(hp2))

  console.log('ошибки:', errors.length ? errors.slice(0, 4) : 'нет')
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
