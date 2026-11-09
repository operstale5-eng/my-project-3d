// v60_perf_probe.js — диагностика производительности: ПОЧЕМУ 100 → 40-70 ФПС
// Меряет БЕЗ зависимости от GPU (headless SwiftShader):
//  1) draw calls / треугольники НА КАДР (renderer.info, автоReset off)
//  2) видимые меши по кластерам материалов (фрустум ручным Gribb-Hartmann)
//     → главные цели для статического батчинга
//  3) JS-брейкдаун по подсистемам (обёртки update, рендер выключен)
//  4) рост кучи (MB/с) — темп аллокаций → GC-фризы
//  5) счётчик теневых кастеров/ресиверов
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const OUT = process.argv[2] || 'download/v60/perf_baseline.json'
const VIEWPOINTS = [
  { name: 'парк_на_город', x: 140, z: 473, yaw: 0.29 },
  { name: 'холм_панорама', x: -300, z: 200, yaw: -2.2 },
]

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--enable-precise-memory-info', '--use-gl=swiftshader', '--disable-gpu-sandbox'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  // прыжок + мгновенная высадка в парке (типичный mid-game вид)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(140, window.__terr(140, 473) + 0.1, 473)
    p.hp = 100
    g.windOn = false
    g.debugSkipRender = true // ботам дать десантироваться без рендера
  })
  console.log('ожидание десанта ботов (логика без рендера, 20 с)...')
  await sleep(20000)

  const result = { errs: errs.length, viewpoints: [], js: {}, heap: {}, scene: {} }

  // ---------- 3) JS-брейкдаун (рендер выключен, 300 кадров) ----------
  console.log('JS-брейкдаун 200 кадров...', new Date().toISOString())
  result.js = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const wrap = (obj, name, acc, key) => {
      if (!obj || typeof obj[name] !== 'function') return
      const orig = obj[name].bind(obj)
      obj[name] = function (...a) {
        const t0 = performance.now()
        const r = orig(...a)
        acc[key] = (acc[key] || 0) + (performance.now() - t0)
        return r
      }
    }
    const acc = {}
    const subs = [
      ['player', g.player], ['bots', g.bots], ['vehicles', g.vehicles],
      ['fauna', g.fauna], ['birds', g.birds], ['butterflies', g.butterflies],
      ['fishing', g.fishing], ['tir', g.tir], ['rides', g.rides],
      ['cable', g.cable], ['drezina', g.drezina], ['trike', g.trike],
      ['zipline', g.zipline], ['zone', g.zone], ['barrels', g.barrels],
      ['loot', g.loot], ['airdrop', g.airdrop], ['cargoPlane', g.cargoPlane],
    ]
    for (const [k, o] of subs) wrap(o, 'update', acc, k)
    for (const k of ['updateTurrets', 'updateGrenades', 'updateRockets', 'updateBolts', 'updateRedZoneBombs', 'updateFireZones', 'updateMines', 'update'])
      wrap(g, k, acc, k)
    // общий апдейт и счётчик кадров
    let frames = 0, t0 = performance.now()
    await new Promise(res => {
      const tick = () => { frames++; if (frames >= 200) res(); else requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    })
    const wall = (performance.now() - t0) / 1000
    const out = { frames, wallMsPerFrame: (performance.now() - t0) / frames }
    for (const k in acc) out[k] = acc[k] / frames
    // восстановить методы (чтобы не влиять дальше)
    return out
  })

  // ---------- 1)+2)+5) рендер ВКЛ: draw calls + кластеры + сцена ----------
  for (const vp of VIEWPOINTS) {
    console.log(' viewpoint:', vp.name, new Date().toISOString())
    const r = await page.evaluate(async vp => {
      const g = window.__gameRef.current
      const p = g.player
      p.pos.set(vp.x, window.__terr(vp.x, vp.z) + 0.1, vp.z)
      p.yaw = vp.yaw; p.pitch = 0
      g.debugSkipRender = false
      const r = g.renderer
      r.info.autoReset = false
      // 1.5 с рендера на разгон/шейдеры, потом чистый замер 60 кадров
      await new Promise(res => setTimeout(res, 1500))
      r.info.reset()
      let frames = 0, t0 = performance.now()
      await new Promise(res => {
        const tick = () => { frames++; if (frames >= 60) res(); else requestAnimationFrame(tick) }
        requestAnimationFrame(tick)
      })
      const wall = performance.now() - t0
      const info = {
        calls: r.info.render.calls / frames,
        triangles: r.info.render.triangles / frames,
        points: r.info.render.points / frames,
        lines: r.info.render.lines / frames,
        fpsHeadless: frames / (wall / 1000),
        msPerFrame: wall / frames,
      }
      r.info.autoReset = true

      // ---- сцена: кластеры видимых мешей (фрустум вручную) ----
      const cam = g.camera
      cam.updateMatrixWorld()
      const m = new Float64Array(16)
      const pm = cam.projectionMatrix.elements, vm = cam.matrixWorldInverse.elements
      // proj*view
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          let s = 0
          for (let k = 0; k < 4; k++) s += pm[k * 4 + i] * vm[j * 4 + k]
          m[j * 4 + i] = s
        }
      // плоскости Gribb-Hartmann: row_i ± row_w
      const planes = []
      for (let s = 0; s < 2; s++)
        for (let i = 0; i < 3; i++) {
          const w = s ? -1 : 1
          planes.push([m[i*4]+w*m[12], m[i*4+1]+w*m[13], m[i*4+2]+w*m[14], m[i*4+3]+w*m[15]])
        }
      const boxInFrustum = (minx, miny, minz, maxx, maxy, maxz) => {
        for (const pl of planes) {
          const px = pl[0] > 0 ? maxx : minx, py = pl[1] > 0 ? maxy : miny, pz = pl[2] > 0 ? maxz : minz
          if (pl[0]*px + pl[1]*py + pl[2]*pz + pl[3] < 0) return false
        }
        return true
      }
      const clusters = new Map()
      let meshes = 0, visible = 0, cast = 0, recv = 0, trisAll = 0, trisVis = 0
      const applyMat = (e, x, y, z) =>
        [e[0]*x+e[4]*y+e[8]*z+e[12], e[1]*x+e[6]*y+e[9]*z+e[13], e[2]*x+e[5]*y+e[10]*z+e[14]]
      g.scene.traverse(o => {
        if (!o.isMesh) return
        meshes++
        if (o.castShadow) cast++
        if (o.receiveShadow) recv++
        const geo = o.geometry
        let tris = 0
        if (geo.index) tris = geo.index.count / 3
        else if (geo.attributes.position) tris = geo.attributes.position.count / 3
        trisAll += tris
        if (!geo.boundingBox) geo.computeBoundingBox()
        const bb = geo.boundingBox, e = o.matrixWorld.elements
        const c8 = [
          applyMat(e, bb.min.x, bb.min.y, bb.min.z), applyMat(e, bb.max.x, bb.min.y, bb.min.z),
          applyMat(e, bb.min.x, bb.max.y, bb.min.z), applyMat(e, bb.max.x, bb.max.y, bb.min.z),
          applyMat(e, bb.min.x, bb.min.y, bb.max.z), applyMat(e, bb.max.x, bb.min.y, bb.max.z),
          applyMat(e, bb.min.x, bb.max.y, bb.max.z), applyMat(e, bb.max.x, bb.max.y, bb.max.z),
        ]
        let minx = 1e9, miny = 1e9, minz = 1e9, maxx = -1e9, maxy = -1e9, maxz = -1e9
        for (const c of c8) {
          if (c[0] < minx) minx = c[0]; if (c[1] < miny) miny = c[1]; if (c[2] < minz) minz = c[2]
          if (c[0] > maxx) maxx = c[0]; if (c[1] > maxy) maxy = c[1]; if (c[2] > maxz) maxz = c[2]
        }
        if (boxInFrustum(minx, miny, minz, maxx, maxy, maxz)) {
          visible++; trisVis += tris
          const key = o.material.uuid
          let c = clusters.get(key)
          if (!c) {
            c = { n: 0, tris: 0, type: o.material.type, color: o.material.color ? '#' + o.material.color.getHexString() : '', map: !!o.material.map, name: o.name || (o.parent && o.parent.name) || '' }
            clusters.set(key, c)
          }
          c.n++; c.tris += tris
        }
      })
      const top = [...clusters.values()].sort((a, b) => b.n - a.n).slice(0, 30)
      return { info, scene: { meshes, visible, cast, recv, trisAll: Math.round(trisAll), trisVis: Math.round(trisVis) }, top }
    }, vp)
    result.viewpoints.push({ name: vp.name, ...r })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  }

  // ---------- 4) куча: рост за 10 с ----------
  console.log('рост кучи 6 с...')
  result.heap = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const t0 = performance.now()
    const h0 = performance.memory ? performance.memory.usedJSHeapSize : 0
    await new Promise(res => setTimeout(res, 6000))
    const h1 = performance.memory ? performance.memory.usedJSHeapSize : 0
    return { mbStart: +(h0 / 1048576).toFixed(1), mbEnd: +(h1 / 1048576).toFixed(1), mbPerSec: +(((h1 - h0) / 1048576) / ((performance.now() - t0) / 1000)).toFixed(2) }
  })

  result.errs = errs.length
  result.errList = errs.slice(0, 5)
  require('fs').mkdirSync('download/v60', { recursive: true })
  require('fs').writeFileSync(OUT, JSON.stringify(result, null, 1))
  console.log(JSON.stringify({ js: result.js, heap: result.heap, vp: result.viewpoints.map(v => ({ name: v.name, info: v.info, scene: v.scene, top5: v.top.slice(0, 5) })), errs: result.errList }, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
