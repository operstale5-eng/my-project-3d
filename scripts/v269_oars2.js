// лёгкий: старт матча (quality=low чтобы быстрее), прыжок+ground,
// у rowboat: v.oars есть? мировое смещение вёсла от центра лодки по X
// и по Z (осевые проверки фикса v269: вдоль Z, у борта по X)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http'), fs = require('fs'), path = require('path')
const srv = http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html'
  const f = 'desktop-web' + p
  if (fs.existsSync(f) && !fs.statSync(f).isDirectory()) {
    res.setHeader('content-type', path.extname(p) === '.js' ? 'text/javascript' : path.extname(p) === '.css' ? 'text/css' : 'text/html')
    fs.createReadStream(f).pipe(res); return
  }
  res.statusCode = 404; res.end()
}).listen(13920)
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=1536'] })
  const p = await b.newPage({ viewport: { width: 480, height: 300 } })
  const errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  await p.goto('http://localhost:13920/#probe?lite=3&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
  await sleep(9000)
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 15000, force: true }).catch(() => p.keyboard.press('Enter').catch(() => {}))
  await sleep(1500)
  const sk = p.getByRole('button', { name: /ВЫСАДКА|ИГРАТЬ СЕЙЧАС/ })
  if (await sk.count()) await sk.first().click({ timeout: 8000 }).catch(() => {})
  for (let i = 0; i < 360; i++) {
    const ph = await p.evaluate(() => window.__gameRef?.current?.phase ?? null).catch(() => null)
    if (ph === 'plane') break
    await sleep(400)
  }
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.player.setState('ground'); g.player.grounded = true
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.matchTime = 300
  })
  await sleep(1200)
  const res = await p.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(x => x.kind === 'rowboat')
    if (!v) return { why: 'лодки нет' }
    if (!v.oars) return { why: 'oars нет' }
    const T = window.__THREE
    const L = v.oars.L.getWorldPosition(new T.Vector3())
    const R = v.oars.R.getWorldPosition(new T.Vector3())
    const c = v.mesh.position
    // вёсла у бортов: смещение от центра лодки в МИРЕ
    return {
      boatAt: { x: Math.round(c.x), z: Math.round(c.z) },
      L: { dx: Math.round((L.x - c.x) * 100) / 100, dz: Math.round((L.z - c.z) * 100) / 100, y: Math.round(L.y * 100) / 100 },
      R: { dx: Math.round((R.x - c.x) * 100) / 100, dz: Math.round((R.z - c.z) * 100) / 100 },
      shaftAxis: 'Z', rot: { y: v.oars.L.rotation.y, z: v.oars.L.rotation.z },
    }
  }).catch(e => ({ err: String(e).slice(0, 100) }))
  console.log('ВЁСЛА:', JSON.stringify(res))
  console.log('ошибки:', errors.length ? errors.slice(0, 3) : 'нет')
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
