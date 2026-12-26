// v270_rest.js — live-пруф «ОТДЫХ У КОСТРА»: реген HP + флаги
// (без traverse сцены — только чтение полей, мгновенно)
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
}).listen(13931)
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2048'] })
  const p = await b.newPage({ viewport: { width: 560, height: 380 } })
  const errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  await p.goto('http://localhost:13931/#probe?lite=3&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
  await sleep(8000)
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).scrollIntoViewIfNeeded().catch(() => {})
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000, force: true })
  await sleep(1500)
  const sk = p.getByRole('button', { name: /ВЫСАДКА|ИГРАТЬ СЕЙЧАС/ })
  if (await sk.count()) await sk.first().click({ timeout: 8000 }).catch(() => {})
  for (let i = 0; i < 480; i++) {
    const ph = await Promise.race([p.evaluate(() => window.__gameRef?.current?.phase ?? '...').catch(() => 'E'), sleep(4000).then(() => 'T')])
    if (ph === 'plane') break
    await sleep(250)
  }
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.player.setState('ground'); g.player.grounded = true
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.matchTime = 300
  })
  await sleep(800)
  // телепорт к костру SIGNAL (502.5,-228.5): groundHeight через игру
  const t = await p.evaluate(() => {
    const g = window.__gameRef.current
    const d = Math.hypot(g.campfire.pos.x - g.player.pos.x, g.campfire.pos.z - g.player.pos.z)
    // поставить игрока В 3 м от центра костра
    const px = g.campfire.pos.x + 3, pz = g.campfire.pos.z + 0.5
    const py = g.player.pos.y
    g.player.pos.set(px, py, pz)
    g.player.hp = 52
    return { campfirePos: { x: g.campfire.pos.x, z: g.campfire.pos.z }, restRadius: g.campfire.restRadius, dist: +d.toFixed(1), hp: g.player.hp }
  })
  console.log('костёр:', JSON.stringify(t))
  await sleep(2600)
  const r1 = await p.evaluate(() => {
    const g = window.__gameRef.current
    return { hp: Math.round(g.player.hp), resting: g.campfireResting, warm: +g.player.campfireWarm.toFixed(2), hudRest: g.getHudData ? g.getHudData().campfireRest : 'n/a' }
  })
  console.log('после 2.6с у костра:', JSON.stringify(r1))
  // уйти далеко — грейс 1.2с, флаг гаснет, HP стоит
  await p.evaluate(() => { window.__gameRef.current.player.pos.set(600, window.__gameRef.current.player.pos.y, 100) })
  await sleep(2000)
  const r2 = await p.evaluate(() => {
    const g = window.__gameRef.current
    return { hp: Math.round(g.player.hp), resting: g.campfireResting, warm: +g.player.campfireWarm.toFixed(2) }
  })
  console.log('вдали 2с:', JSON.stringify(r2))
  console.log('ошибки:', errors.length ? errors.slice(0, 3) : 'нет')
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
