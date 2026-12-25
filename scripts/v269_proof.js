// v269_proof.js — пруфы: (1) живой костёр у SIGNAL (PointLight>0,
// 12 спрайтов огня, дым), (2) вёсла rowboat: база в userData,
// подъём при гребле, возврат при стоянке, (3) [P] toBlob непустой.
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
}).listen(13916)
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
  const p = await b.newPage({ viewport: { width: 640, height: 360 } })
  const errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  await p.goto('http://localhost:13916/#probe?lite=3&bots=0&quality=high', { timeout: 60000, waitUntil: 'domcontentloaded' })
  await sleep(5000)
  console.log('клик...')
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 10000 })
  console.log('клик ок')
  // v269-диагноз: после «НАЧАТЬ МАТЧ» открыт LoadingScreen — при
  // lite=3 кит природы не грузится, прогресс не доходит, автогейт
  // не срабатывает; v268-зонд жал «ИГРАТЬ СЕЙЧАС». Жмём её:
  await sleep(1500)
  const skip = p.getByRole('button', { name: /ВЫСАДКА|ИГРАТЬ СЕЙЧАС/ })
  if (await skip.count()) {
    await skip.first().click({ timeout: 8000 }).catch(() => {})
    console.log('скип загрузки ок')
  }
  for (let i = 0; i < 360; i++) {
    // v269: evaluate может отвечаться минуты (мир строится в главном
    // потоке) — но он ВЕРНЁТСЯ; лог для контроля живости каждые 20 ш:
    const ph = await p.evaluate(() => window.__gameRef?.current?.phase ?? null).catch(() => null)
    if (i % 20 === 0) console.log('фаза', i, ':', ph)
    if (ph === 'plane') break
    await sleep(500)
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
  // v269: разнести на МАЛЕНЬКИЕ evaluate (большой async-traverse
  // виснет на swiftshader — сцена почти не прокачивает события).
  // Костёр:
  const fire = await p.evaluate(() => {
    const g = window.__gameRef.current
    const at = new window.__THREE.Vector3(502.5, 0, -228.5)
    let light = null, flames = 0
    g.scene.traverse(o => {
      if (o.isPointLight && Math.hypot(o.position.x - 502.5, o.position.z - -228.5) < 6) light = { i: Math.round(o.intensity * 100) / 100, d: o.distance }
      if (o.isSprite && Math.hypot(o.position.x - 502.5, o.position.z - -228.5) < 4) flames++
    })
    return { light, flames }
  }).catch(e => ({ err: String(e).slice(0, 80) }))
  console.log('костёр:', JSON.stringify(fire))
  // Вёсла: 3 маленьких шага (гребь → замер → стоп+замер)
  const vehHas = await p.evaluate(() => {
    const v = window.__gameRef.current.vehicles.vehicles.find(x => x.kind === 'rowboat')
    if (!v) return null
    if (!v.oars) return { noOars: true }
    return { base: { y: v.oars.L.position.y, z: v.oars.L.position.z } }
  }).catch(e => null)
  console.log('вёсла база:', JSON.stringify(vehHas))
  if (vehHas && vehHas.base) {
    await p.evaluate(() => {
      const v = window.__gameRef.current.vehicles.vehicles.find(x => x.kind === 'rowboat')
      if (v) { v.occupied = true; v.speed = 3.5 }
    })
    await sleep(1800)
    const rowing = await p.evaluate(() => {
      const v = window.__gameRef.current.vehicles.vehicles.find(x => x.kind === 'rowboat')
      if (!v || !v.oars) return { skip: true }
      const wp = v.oars.L.getWorldPosition(new window.__THREE.Vector3())
      return { y: Math.round(v.oars.L.position.y * 100) / 100, z: Math.round(v.oars.L.position.z * 100) / 100, lift: Math.round((v.oars.L.position.y - (v.oars.L.userData.baseY ?? 0)) * 100) / 100, offBoat: Math.round((wp.x - v.mesh.position.x) * 100) / 100 }
    }).catch(e => ({ err: String(e).slice(0, 80) }))
    console.log('вёсла гребля:', JSON.stringify(rowing))
    await p.evaluate(() => {
      const v = window.__gameRef.current.vehicles.vehicles.find(x => x.kind === 'rowboat')
      if (v) { v.occupied = false; v.speed = 0 }
    })
    await sleep(2200)
    const rested = await p.evaluate(() => {
      const v = window.__gameRef.current.vehicles.vehicles.find(x => x.kind === 'rowboat')
      if (!v || !v.oars) return { skip: true }
      return { y: Math.round(v.oars.L.position.y * 100) / 100, z: Math.round(v.oars.L.position.z * 100) / 100 }
    }).catch(e => ({ err: String(e).slice(0, 80) }))
    console.log('вёсла стоянка:', JSON.stringify(rested))
  }
  // Фото: toBlob
  const png = await p.evaluate(() => new Promise(res => {
    const cv = document.querySelector('canvas')
    cv.toBlob(bb => res(bb ? bb.size : 0), 'image/png')
  })).catch(e => 0)
  console.log('фото PNG:', png, 'байт')
  console.log('ошибки:', errors.length ? errors.slice(0, 4) : 'нет')
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
