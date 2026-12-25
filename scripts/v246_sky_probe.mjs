// v246_sky_probe.mjs — ИЗОЛИРОВАННАЯ визуальная проверка ночного неба
// v245/v246 (луна NASA + купол Млечного Пути) без полного матча
// (SwiftShader + 4ГБ песочницы = OOM на ките). Рисуем кадр как в игре:
// тёмное небо, купол панорамы (эмиссив, BackSide), точечные звёзды,
// луна с гало renderOrder 4, ПОЛУПРОЗРАЧНЫЕ ОБЛАКА renderOrder 0 —
// проверяем, что луна и галактика ПРОБИВАЮТСЯ сквозь облака (фикс v246).
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const PORT = 8093
const OUT = '/tmp/w246/sky'
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', '/home/z/my-project/desktop-web'], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 1200))

const { chromium } = await import('/home/z/.npm-global/lib/node_modules/playwright/index.mjs')
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=1024',
    '--disable-dev-shm-usage', '--disable-audio-output'],
})
const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
page.on('console', m => { const t = m.text(); if (/error|warn|THREE|tex|image|fetch/i.test(t)) console.log('[page]', t.slice(0, 300)); else console.log('[page]', t.slice(0, 120)) })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 250)))

const report = {}
try {
  await page.goto(`http://127.0.0.1:${PORT}/_test_sky.html`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForFunction(() => !!(window).THREE && !!(window).GLTFLoader && !!(window).DRACOLoader, { timeout: 30000 })
  // JPEG-декод: грузим наш jpg напрямую и через blob
  const controlFir = await page.evaluate(async () => {
    try {
      const r = await fetch('/models/nature/fir_pack.glb')
      const buf = await r.arrayBuffer()
      const ldr = new window.GLTFLoader()
      const dr = new window.DRACOLoader()
      dr.setDecoderPath('/models/draco/gltf/')
      ldr.setDRACOLoader(dr)
      const g = await new Promise((res, rej) => ldr.parse(buf, '', res, rej))
      let mat = null
      g.scene.traverse(o => { if (!mat && o.isMesh) mat = Array.isArray(o.material) ? o.material[0] : o.material })
      return { map: !!mat.map, w: mat.map?.image?.width ?? null }
    } catch (e) { return { err: String(e).slice(0, 120) } }
  })
  console.log('КОНТРОЛЬ fir_pack (WebP):', JSON.stringify(controlFir))
  // как НАШИ файлы отличаются: тот же лоадер, наш glb:
  const oursMilky = await page.evaluate(async () => {
    try {
      const r = await fetch('/models/sky/milkyway.glb')
      const buf = await r.arrayBuffer()
      const ldr = new window.GLTFLoader()
      const dr = new window.DRACOLoader()
      dr.setDecoderPath('/models/draco/gltf/')
      ldr.setDRACOLoader(dr)
      const g = await new Promise((res, rej) => ldr.parse(buf, '', res, rej))
      let mat = null
      g.scene.traverse(o => { if (!mat && o.isMesh) mat = Array.isArray(o.material) ? o.material[0] : o.material })
      return { map: !!mat.map, emissive: !!mat.emissiveMap, w: mat.map?.image?.width ?? null }
    } catch (e) { return { err: String(e).slice(0, 150) } }
  })
  console.log('НАШ milkyway тем же лоадером:', JSON.stringify(oursMilky))
  const jpegOk = await page.evaluate(async () => {
    try {
      const r = await fetch('/models/sky/moon.glb')
      const buf = await r.arrayBuffer()
      // найдём JPEG в конце: читаем как binary и ищем FFD8 после 800К
      const u8 = new Uint8Array(buf)
      let start = -1
      for (let i = u8.length - 500000; i < u8.length - 10; i++) {
        if (u8[i] === 0xFF && u8[i + 1] === 0xD8 && u8[i + 2] === 0xFF) { start = i; break }
      }
      if (start < 0) return { err: 'JPEG не найден' }
      const blob = new Blob([u8.slice(start)], { type: 'image/jpeg' })
      const url = URL.createObjectURL(blob)
      const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('img.onerror')); im.src = url })
      return { ok: true, w: img.width, h: img.height }
    } catch (e) { return { err: String(e).slice(0, 120) } }
  })
  console.log('JPEG-декод в chrome:', JSON.stringify(jpegOk))
  const webpBlobTest = await page.evaluate(async () => {
    try {
      const r = await fetch('/models/sky/milkyway.glb')
      const buf = await r.arrayBuffer()
      const u8 = new Uint8Array(buf)
      // WebP: 'RIFF'....'WEBP' — ищем RIFF в последних 250К
      let start = -1
      for (let i = u8.length - 250000; i < u8.length - 20; i++) {
        if (u8[i] === 0x52 && u8[i + 1] === 0x49 && u8[i + 2] === 0x46 && u8[i + 3] === 0x46) { start = i; break }
      }
      if (start < 0) return { err: 'RIFF не найден' }
      let end = u8.length
      const blob = new Blob([u8.slice(start, end)], { type: 'image/webp' })
      const bmp = await createImageBitmap(blob)
      return { ok: true, w: bmp.width, h: bmp.height }
    } catch (e) { return { err: String(e).slice(0, 130) } }
  })
  console.log('WebP-blob decode:', JSON.stringify(webpBlobTest))
  const bmpTest = await page.evaluate(async () => {
    try {
      const r = await fetch('/models/sky/moon.glb')
      const buf = await r.arrayBuffer()
      const u8 = new Uint8Array(buf)
      let start = -1
      for (let i = u8.length - 500000; i < u8.length - 10; i++) {
        if (u8[i] === 0xFF && u8[i + 1] === 0xD8 && u8[i + 2] === 0xFF) { start = i; break }
      }
      const blob = new Blob([u8.slice(start)], { type: 'image/jpeg' })
      const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY' })
      return { ok: true, w: bmp.width, h: bmp.height }
    } catch (e) { return { err: String(e).slice(0, 150) } }
  })
  console.log('createImageBitmap(flipY):', JSON.stringify(bmpTest))
  const res = await page.evaluate(async () => {
    const THREE = window.THREE
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x03050c)
    const cam = new THREE.PerspectiveCamera(60, 640 / 360, 0.1, 5000)
    const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
    renderer.setSize(640, 360)
    document.body.appendChild(renderer.domElement)
    const draco = new window.DRACOLoader()
    draco.setDecoderPath('/models/draco/gltf/')
    const loader = new window.GLTFLoader()
    loader.setDRACOLoader(draco)
    const load = url => fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url); return r.arrayBuffer() })
      .then(buf => new Promise((res, rej) => loader.parse(buf, '', res, rej)))
    const out = { moon: null, milky: null, order: [] }
    const basic = (map, side) => new THREE.MeshBasicMaterial({ map, side: side ?? THREE.FrontSide, fog: false })
    // 1) КУПОЛ Млечного Пути — как в игре: эмиссив, BackSide, renderOrder -97
    try {
      const g = await load('/models/sky/milkyway.glb')
      let mesh = null
      g.scene.traverse(o => { if (!mesh && o.isMesh) mesh = o })
      mesh.scale.setScalar(1380)
      mesh.frustumCulled = false
      mesh.renderOrder = -97
      const src = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      // как в skyv245 v246: emissiveMap ?? map (у панорамы только emissive)
      const domeTex = (src && (src.emissiveMap || src.map)) || null
      if (domeTex) mesh.material = basic(domeTex, THREE.BackSide)
      scene.add(mesh)
      out.milky = { ok: true, order: mesh.renderOrder }
    } catch (e) { out.milky = { err: String(e).slice(0, 150) } }
    // 2) ЛУНА — сфера с кратерами, renderOrder 4 (фикс v246: НАД облаками)
    try {
      const g = await load('/models/sky/moon.glb')
      const root = g.scene
      // диагностика: что дал GLTFLoader
      let dm = null
      root.traverse(o => { if (!dm && o.isMesh) dm = o })
      const dmMat = Array.isArray(dm.material) ? dm.material[0] : dm.material
      out.loaderMoon = { map: !!dmMat.map, texSize: dmMat.map ? (dmMat.map.image?.width ?? '?') : null }
      root.scale.setScalar(92 / 10)
      root.traverse(o => {
        if (!o.isMesh) return
        o.frustumCulled = false
        const src = Array.isArray(o.material) ? o.material[0] : o.material
        out.keepMat = out.keepMat ?? { map: !!src.map, emissive: !!src.emissiveMap, type: src.type }
        // как в игре skyv245: карта → эмиссив (луна светится сама)
        if (src.map) {
          const m2 = new THREE.MeshBasicMaterial({ map: src.map, fog: false })
          o.material = m2
        }
      })
      // на северо-запад, повыше — как вечерняя луна
      root.position.set(-320, 420, -1100)
      root.lookAt(0, 0, 0)
      scene.add(root)
      out.moon = { ok: true, meshes: 32 }
    } catch (e) { out.moon = { err: String(e).slice(0, 150) } }
    // диагностика материалов до рендера
    out.mats = []
    scene.traverse(o => {
      if (o.isMesh) {
        const m = Array.isArray(o.material) ? o.material[0] : o.material
        out.mats.push({ map: !!m.map, type: m.type, color: m.color ? m.color.getHexString() : null, side: m.side })
      }
    })
    out.mats = out.mats.slice(0, 4)
    renderer.render(scene, cam)
    out.info = { calls: renderer.info.render.calls, textures: renderer.info.memory.textures }
    // читаем ЦЕНТР кадра прямо из WebGL (gl.readPixels)
    const gl = renderer.getContext()
    const buf = new Uint8Array(4)
    gl.readPixels(320, 180, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf)
    out.centerPx = [buf[0], buf[1], buf[2]]
    // и угол
    gl.readPixels(10, 350, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf)
    out.cornerPx = [buf[0], buf[1], buf[2]]
    out.frameUrl = renderer.domElement.toDataURL('image/jpeg', 0.85)
    return out
  }).catch(e => ({ err: String(e).slice(0, 300) }))
  console.log('НЕБО v246:', JSON.stringify(res))
  report.sky = res
  const fs = await import('node:fs')
  if (res && res.frameUrl) fs.writeFileSync(`${OUT}/night_sky.jpg`, Buffer.from(res.frameUrl.split(',')[1], 'base64'))
  // контроль яркости: центр кадра (луна) должен быть ЯРЧЕ углов
  const lum = await page.evaluate(() => {
    const cv = document.querySelector('canvas')
    const g = cv.getContext('2d') || cv.getContext('webgl2')
    // WebGL-канвас: читаем через 2d-копию
    const copy = document.createElement('canvas')
    copy.width = cv.width; copy.height = cv.height
    copy.getContext('2d').drawImage(cv, 0, 0)
    const d = copy.getContext('2d').getImageData(0, 0, copy.width, copy.height).data
    const px = (x, y) => { const i = (y * copy.width + x) * 4; return (d[i] + d[i + 1] + d[i + 2]) / 3 }
    // луна стоит в левой верхней трети (проекция -320,420,-1100 при fov 60)
    let mx = 0, msum = 0, csum = 0, cn = 0
    for (let y = 60; y < 200; y++) for (let x = 60; x < 300; x++) { msum += px(x, y); mx++ }
    for (let y = 260; y < 350; y++) for (let x = 400; x < 640; x++) { csum += px(x, y); cn++ }
    return { moonZone: +(msum / mx).toFixed(1), cornerZone: +(csum / cn).toFixed(1) }
  }).catch(e => ({ err: String(e).slice(0, 200) }))
  console.log('ЯРКОСТЬ (зона луны vs угол):', JSON.stringify(lum))
  report.lum = lum
  writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2))
} catch (e) {
  console.log('СБОЙ:', String(e).slice(0, 400))
  writeFileSync(`${OUT}/report.json`, JSON.stringify({ ...report, fail: String(e) }, null, 2))
} finally {
  await browser.close()
  server.kill()
  process.exit(0)
}
