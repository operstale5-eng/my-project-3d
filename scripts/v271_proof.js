// v271_proof.js — пруф возврата дома на ферму «ЗАРЕЧЬЕ»:
// (1) rural_house стоит на (66,200), (2) под ним каменный цоколь,
// (3) коллайдер в списке SF с y0 у земли, (4) зазор подошва-земля
// по краям мал (не «врос» и не «висит»).
// Уроки: quality=low, вьюпорт 560×380, сразу жать старт.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http'), fs = require('fs')
const srv = http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html'
  const f = 'desktop-web' + p
  if (fs.existsSync(f) && !fs.statSync(f).isDirectory()) {
    res.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : 'text/html')
    fs.createReadStream(f).pipe(res); return
  }
  res.statusCode = 404; res.end()
}).listen(13932)
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2048'] })
  const p = await b.newPage({ viewport: { width: 560, height: 380 } })
  const errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  await p.goto('http://localhost:13932/#probe?lite=3&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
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
  await sleep(1200)
  // (1)+(4): дом ищем по позиции (66,200) — bbox-группа; зазор по краям
  const house = await p.evaluate(() => {
    const g = window.__gameRef.current
    const T = window.__THREE
    const W = g.world
    let found = null
    // поиск группы в радиусе 3 м от (66,200) с высотой ~4-5 м
    g.scene.traverse(o => {
      if (found || !o.isObject3D) return
      const d = Math.hypot(o.position.x - 66, o.position.z - 200)
      if (d < 3 && o.position.y > 5 && o.position.y < 40) {
        const bb = new T.Box3().setFromObject(o)
        const h = bb.max.y - bb.min.y
        if (h > 3 && h < 7) found = { y: +o.position.y.toFixed(2), h: +h.toFixed(2) }
      }
    })
    // рельеф: 5 точек опорного прямоугольника
    const mh = (x, z) => g.world.meshHeight(x, z)
    const pts = [[66, 200], [61, 196], [71, 196], [61, 204], [71, 204]]
    const hs = pts.map(([x, z]) => +mh(x, z).toFixed(2))
    const sole = found ? found.y : null
    const gaps = hs.map(h => sole !== null ? +(sole - h).toFixed(2) : null)
    return { found, hs, gaps, meshY66: +mh(66, 200).toFixed(2) }
  }).catch(e => ({ err: String(e).slice(0, 90) }))
  console.log('ДОМ:', JSON.stringify(house))
  // (2): цоколь — меши в сцене у (66,200) ниже подошвы
  const plinth = await p.evaluate(() => {
    const g = window.__gameRef.current
    const T = window.__THREE
    let n = 0, info = null
    g.scene.traverse(o => {
      if (!o.isMesh) return
      const d = Math.hypot(o.position.x - 66, o.position.z - 200)
      if (d < 4 && o.position.y < 10 && o.position.y > 0) {
        const bb = new T.Box3().setFromObject(o)
        if (bb.min.y < 6.5 && bb.max.y > 7 && bb.max.y - bb.min.y > 0.05 && bb.max.y - bb.min.y < 3) {
          n++
          info = { y: +o.position.y.toFixed(2), h: +(bb.max.y - bb.min.y).toFixed(2), w: +(bb.max.x - bb.min.x).toFixed(1) }
        }
      }
    })
    return { plinths: n, info }
  }).catch(e => ({ err: String(e).slice(0, 90) }))
  console.log('ЦОКОЛЬ:', JSON.stringify(plinth))
  // (3): коллайдер SF-списка
  const sf = await p.evaluate(() => {
    const g = window.__gameRef.current
    const key = 'rural_house_sf'
    // sfList — внутренний массив; ищем через console-лог или прямой доступ:
    let hit = null
    try {
      const lst = g.sfList ?? g._sfList ?? null
      if (lst) hit = lst.find(s => s.key === key) ?? null
    } catch {}
    return hit ? { y0: +hit.y.toFixed(2), warn: hit.warn } : { note: 'sfList недоступен напрямую' }
  }).catch(e => ({ err: String(e).slice(0, 90) }))
  console.log('SF-КОЛЛАЙДЕР:', JSON.stringify(sf))
  // рендер-кадр не нужен; ошибки страницы:
  console.log('ошибки:', errors.length ? errors.slice(0, 3) : 'нет')
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
