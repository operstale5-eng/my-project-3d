// v273_probe.js — ПРОФ headless (шаблон v270_proof): проверяем
// (1) ВЕРТОЛЁТ: захват ротора по имени hind_blade_spin (v266-патч
//     матчил /hind_blad/i — БЕЗ «е» — и «несущим» назначался
//     ХВОСТОВОЙ huey_prop); ротор крутится вокруг мировой [0,1,0];
// (2) ЗАЗОРЫ: bbox каждого SF-пропа над meshHeight у точки —
//     «висит в 1+ м» = дефект (репорт: кран/резервуар/качалки);
// (3) ДВЕРИ: у rural_house (66,200) — можно ли войти (проём в
//     коллайдере по СТОРОНЕ двери, а модель повёрнута yaw=0.25:
//     проём в мировых осях не совпадает с дверью модели).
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
}).listen(13933)
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2560'] })
  const p = await b.newPage({ viewport: { width: 560, height: 380 } })
  const errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await p.goto('http://localhost:13933/#probe?lite=6&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
  console.log('goto ок')
  await sleep(9000)
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).scrollIntoViewIfNeeded().catch(() => {})
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000, force: true })
  console.log('клик старт ок')
  await sleep(1500)
  const sk = p.getByRole('button', { name: /ВЫСАДКА|ИГРАТЬ СЕЙЧАС/ })
  if (await sk.count()) { await sk.first().click({ timeout: 8000 }).catch(() => {}); console.log('скип ок') }
  let ph = ''
  for (let i = 0; i < 480; i++) {
    try { ph = await Promise.race([p.evaluate(() => window.__gameRef?.current?.phase ?? '...'), sleep(4000).then(() => 'T')]) } catch { ph = 'E' }
    if (i % 40 === 0) console.log('фаза', i, ':', ph)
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
    // (телепорт у фермы)
  })
  await sleep(1200)

  // ==== (1) ВЕРТОЛЁТ: ротор ====
  const heli = await p.evaluate(async () => {
    const g = window.__gameRef.current
    const h = g.heli
    if (!h) return { err: 'нет heli' }
    // заглушен: двигатель включим через внутренности — просто прочитаем узлы
    const out = { loaded: h.loaded }
    const scene = window.__gameRef.current ? h : null
    // найдём holder в сцене: объект с именем мешей ротора
    const THREE = window.THREE
    if (!THREE) return { ...out, err: 'нет THREE' }
    // обойти group: приватное поле нет доступа — но модель видна из сцены
    // (heli.group не экспортирован; используем scene traverse по позиции 115,-190)
    const sceneObj = g.scene
    let rotorNode = null, tailNode = null
    sceneObj.traverse(o => {
      if (o.name && /hind_blade_spin/i.test(o.name)) rotorNode = o
      if (o.name && /huey_prop/i.test(o.name)) tailNode = o
    })
    out.rotorName = rotorNode?.name ?? null
    out.tailName = tailNode?.name ?? null
    if (rotorNode) {
      out.posY = +rotorNode.getWorldPosition(new THREE.Vector3()).y.toFixed(2)
      // СПИН-ПРУФ: update() применяет кватернион из rotorT КАЖДЫЙ кадр
      // (независимо от engineOn — тот лишь растит rotorT). Пишем rotorT
      // напрямую и берём два отсчёта кватерниона через 2 кадра.
      const hAny = h
      const q0 = rotorNode.quaternion.clone()
      hAny.rotorT = 1.7
      await new Promise(r => setTimeout(r, 120))
      const q1 = rotorNode.quaternion.clone()
      out.spinDelta = +q0.angleTo(q1).toFixed(4)
      // ось вращения: нормаль звезды в мире должна быть [0,1,0] (вверх)
      // (пруф v266); проверим через матрицу ноды в мире
      const wp = new THREE.Vector3(); rotorNode.getWorldPosition(wp)
      out.rotorWorldY = +wp.y.toFixed(2)
      out.heliGroundY = 9.0
      out.rotorAboveRoof = +(wp.y - h.group.position.y).toFixed(2)
      // хвостовой
      if (tailNode) {
        const tp = new THREE.Vector3(); tailNode.getWorldPosition(tp)
        out.tailWorldY = +tp.y.toFixed(2)
        out.tailBehind = +(wp.distanceTo(tp)).toFixed(2)
      }
    }
    return out
  })
  console.log('HELI:', JSON.stringify(heli))

  // ==== (2) ЗАЗОРЫ моделей ====
  const gaps = await p.evaluate(() => {
    const g = window.__gameRef.current
    const list = window.__sf249_3
    if (!list) return { err: 'нет __sf249_3' }
    const meshH = g.world.meshHeight
    const out = list.map(s => ({ key: s.key, x: s.x, z: s.z, sole: +s.y.toFixed(2), ground: +g.world.meshHeight(s.x, s.z).toFixed(2), gap: +(s.y - g.world.meshHeight(s.x, s.z)).toFixed(2), warn: s.warn }))
    return { count: out.length, worst: out.filter(o => o.gap > 0.8).sort((a, b) => b.gap - a.gap).slice(0, 14), gaps: out }
  })
  console.log('GAPS>0.8м:', JSON.stringify(gaps.worst ?? gaps, null, 1))

  // ==== (3) ДВЕРИ: rural_house (66,200) — вход ====
  const door = await p.evaluate(() => {
    const g = window.__gameRef.current
    const THREE = window.THREE
    const list = window.__sf249_3 
    const rh = list?.find(s => s.key === 'rural_house_sf')
    if (!rh) return { err: 'rural_house не в списке' }
    const meshH = g.world.meshHeight
    // дом: bbox в мире — найдём группу по позиции
    const scene = g.scene
    let house = null
    scene.traverse(o => { if (o.name === 'worldprop:rural_house_sf' && !house) house = o })
    if (!house) return { err: 'группа дома не найдена' }
    house.updateMatrixWorld(true)
    const bb = new THREE.Box3().setFromObject(house)
    const c = bb.getCenter(new THREE.Vector3())
    const sz = bb.getSize(new THREE.Vector3())
    // дверь по коду — сторона +z локально; модель повёрнута yaw 0.25:
    // проверим: есть ли свободный проход (нет коллайдера) в точке
    // «перед дверью» в МИРОВОМ +Z от центра
    // проверка через floorHeight: пол внутри дома — есть ли пол?
    return {
      bbox: { c: [c.x, c.y, c.z], sz: [sz.x, sz.y, sz.z] },
      sole: +bb.min.y.toFixed(2), ground: +meshH(c.x, c.z).toFixed(2),
      doorWorldZ: +bb.max.z.toFixed(2),
      warn: window.__sf249_3.find(s => s.key === 'rural_house_sf')?.warn,
    }
  })
  console.log('DOOR:', JSON.stringify(door))

  console.log('ERRORS:', errors.slice(0, 6))
  await b.close(); srv.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
