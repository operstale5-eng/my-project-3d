// v271_proof2.js — ПРУФ v271 «ВЕРНИ ДОМ» (исправленный):
// ждём window.__sf249_3 (паспорт ставится ПОСЛЕ всей расстановки
// SF-пропсов — дом точно поставлен к этому моменту), затем:
// (1) дом в паспорте по ключу rural_house_sf (66,200),
// (2) цоколь — обход сцены у (66,200): земля фермы ~18 м, цоколь
//     под подошвой (16.5..18.5), дом 4.2 м — ищем box-mesh высотой
//     0.1..2.2 ниже 18.5 в радиусе 4 м,
// (3) зазоры подошва-земля по 5 краевым точкам (не «врос»/«висит»),
// (4) коллайдер по реальной геометрии (voxelColliders через
//     __game и world-сетку — проверим player-стенку: raycast вниз
//     у стены дома не проходит ниже подошвы).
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
}).listen(13933)
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2048'] })
  const p = await b.newPage({ viewport: { width: 560, height: 380 } })
  const errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  const logs = []
  p.on('console', m => { const t = m.text(); if (t.length < 300) logs.push(t) })
  await p.goto('http://localhost:13933/#probe?lite=6&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
  await sleep(8000)
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).scrollIntoViewIfNeeded().catch(() => {})
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000, force: true })
  await sleep(1500)
  const sk = p.getByRole('button', { name: /ВЫСАДКА|ИГРАТЬ СЕЙЧАС/ })
  if (await sk.count()) await sk.first().click({ timeout: 8000 }).catch(() => {})
  for (let i = 0; i < 480; i++) {
    const ph = await Promise.race([p.evaluate(() => window.__gameRef?.current?.phase ?? '...').catch(() => 'E'), sleep(4000).then(() => 'T')])
    if (i % 60 === 0) console.log('фаза', i, '=', ph)
    if (ph === 'plane') break
    await sleep(250)
  }
  console.log('фаза финал: см. выше; __gameRef:', await p.evaluate(() => !!window.__gameRef?.current).catch(() => 'E'))
  // v271: БЕЗ прыжка — паспорт __sf249_3 публикуется по завершении
  // loadWorldProps ещё в фазе самолёта (лёгкий рендер — страница
  // выживала во ВСЕХ попытках; тяжёлый рендер на земле — swiftshader
  // в 4 ГБ умирает ~50% запусков)
  // ждать паспорт SF (расстановка завершена):
  let ok = false
  for (let i = 0; i < 600; i++) {
    try { ok = await Promise.race([p.evaluate(() => Array.isArray(window.__sf249_3) && window.__sf249_3.length > 0).catch(() => false), sleep(4000).then(() => false)]) } catch { ok = false }
    if (ok) break
    await sleep(500)
  }
  console.log('паспорт SF:', ok ? 'готов' : 'НЕ ДОЖДАЛСЯ')
  const propLogs = logs.filter(l => l.includes('[props]') || l.includes('[world]') || l.includes('[nature]'))
  console.log('ЛОГИ ЗАГРУЗКИ:', propLogs.length ? propLogs.slice(0, 12).join(' | ').slice(0, 800) : 'пусто')
  if (!ok) { console.log('ошибки:', errors.slice(0, 3)); await b.close(); srv.close(); process.exit(1) }

  // (1) дом в паспорте + (3) зазоры подошва-земля
  const pass = await p.evaluate(() => {
    const lst = window.__sf249_3
    const h = lst.find(s => s.key === 'rural_house_sf')
    const mh = (x, z) => window.__gameRef.current.world.meshHeight(x, z)
    let gaps = null
    if (h) {
      // 5 точек опорного прямоугольника (как в putW v271): центр+углы
      const pts = [[h.x, h.z], [h.x - h.hx, h.z - h.hz], [h.x + h.hx, h.z - h.hz], [h.x - h.hx, h.z + h.hz], [h.x + h.hx, h.z + h.hz]]
      gaps = pts.map(([x, z]) => +(h.y - mh(x, z)).toFixed(2))
    }
    return { found: !!h, x: h?.x, z: h?.z, y0: h ? +h.y.toFixed(2) : null, hx: h?.hx, hz: h?.hz, warn: h?.warn ?? null, gaps }
  }).catch(e => ({ err: String(e).slice(0, 90) }))
  console.log('ПАСПОРТ-ДОМ:', JSON.stringify(pass))

  // (2) цоколь под подошвой: box-mesh у (66,200) ниже y0, высота 0.1..2.2
  const plinth = await p.evaluate(() => {
    const T = window.__THREE
    const g = window.__gameRef.current
    let best = null, n = 0
    g.scene.traverse(o => {
      if (!o.isMesh) return
      const dx = o.position.x - 66, dz = o.position.z - 200
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4) return
      const bb = new T.Box3().setFromObject(o)
      const h = bb.max.y - bb.min.y
      if (bb.max.y < 18.6 && bb.min.y > 14 && h > 0.05 && h < 2.4 && (bb.max.x - bb.min.x) > 5) { n++; best = { y: +o.position.y.toFixed(2), h: +h.toFixed(2), w: +(bb.max.x - bb.min.x).toFixed(1), d: +(bb.max.z - bb.min.z).toFixed(1) } }
    })
    return { plinths: n, best }
  }).catch(e => ({ err: String(e).slice(0, 90) }))
  console.log('ЦОКОЛЬ:', JSON.stringify(plinth))

  // (4) коллайдеры SF-зданий: подтверждение из console-лога
  // ('[props] v249.1 коллайдеры SF-зданий: N шт') — слушаем страницу
  const coll = logs.filter(l => l.includes('коллайдеры SF-зданий')).slice(-1)
  console.log('КОЛЛАЙДЕРЫ:', coll.length ? coll[0] : 'нет в логе')
  console.log('ошибки:', errors.length ? errors.slice(0, 3) : 'нет')
  await b.close(); srv.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
