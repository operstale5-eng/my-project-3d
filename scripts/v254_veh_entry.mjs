// v254_veh_entry.mjs — браузерный разбор колёс настоящим кодом игры
// (vehicles3d.ts → loadVehicles/buildVehicleModel). Собирается esbuild
// в public/_v254_veh_probe.js (IIFE, three внутри) и открывается
// скриптом v254_veh_browser.mjs. Результат — window.__probeOut (текст).
import * as THREE from 'three'
import * as V from '../src/lib/game/vehicles3d.ts'

function fmt(n) { return Number.isFinite(n) ? n.toFixed(3) : String(n) }

async function run() {
  const out = []
  const t0 = performance.now()
  const ok = await V.loadVehicles()
  out.push(`машины загружены: ${ok} за ${Math.round(performance.now() - t0)} мс; виды: ${V.vehicleModelKinds().join(', ')}`)
  for (const kind of V.vehicleModelKinds()) {
    const built = V.buildVehicleModel(kind)
    if (!built) { out.push(`${kind}: нет модели`); continue }
    built.group.updateMatrixWorld(true)
    // bbox кузова (меши вне колёсных групп)
    const bbBody = new THREE.Box3()
    const bodyLow = []
    built.group.traverse((o) => {
      if (!o.isMesh) return
      let inWheel = false
      for (const w of built.wheels) { let p = o; while (p) { if (p === w) { inWheel = true; break } p = p.parent } if (inWheel) break }
      if (inWheel) return
      o.geometry.computeBoundingBox()
      bbBody.union(o.geometry.boundingBox)
      const pa = o.geometry.attributes.position; if (!pa || pa.count === 0) { o.geometry.dispose(); return }
      bodyLow.push([o.name, o.geometry.boundingBox.min.y, o.geometry.boundingBox.max.y, pa.count])
    })
    const sb = bbBody.getSize(new THREE.Vector3())
    out.push(`\n=== ${kind}: wheelR(физика)=${fmt(built.wheelR)} | колёсных групп ${built.wheels.length}, рулевых ${built.frontSteer.length}`)
    out.push(`  кузов: X ${fmt(bbBody.min.x)}..${fmt(bbBody.max.x)} Y ${fmt(bbBody.min.y)}..${fmt(bbBody.max.y)} Z ${fmt(bbBody.min.z)}..${fmt(bbBody.max.z)} | мешей кузова ${bodyLow.length}`)
    const lowB = bodyLow.filter(b => b[1] < built.wheelR * 0.6).sort((a, b) => a[1] - b[1]).slice(0, 8)
    if (lowB.length) out.push('  части кузова ниже 0.6·wheelR: ' + lowB.map(b => `${b[0]}[${b[3]}v] y ${fmt(b[1])}..${fmt(b[2])}`).join(' ; '))
    built.wheels.forEach((w, i) => {
      const parts = []
      let gMinY = 1e9, gMaxY = -1e9, gMinX = 1e9, gMaxX = -1e9, gMinZ = 1e9, gMaxZ = -1e9
      for (const m of w.children) {
        if (!m.isMesh) continue
        if (!m.geometry.attributes.position || m.geometry.attributes.position.count === 0) continue
        m.geometry.computeBoundingBox()
        const b = m.geometry.boundingBox
        gMinY = Math.min(gMinY, b.min.y); gMaxY = Math.max(gMaxY, b.max.y)
        gMinX = Math.min(gMinX, b.min.x); gMaxX = Math.max(gMaxX, b.max.x)
        gMinZ = Math.min(gMinZ, b.min.z); gMaxZ = Math.max(gMaxZ, b.max.z)
        parts.push(`${m.geometry.attributes.position.count}v`)
      }
      const isFront = built.frontSteer.some(s => s.children.includes(w))
      const wp = w.getWorldPosition(new THREE.Vector3())
      out.push(`  колесо ${i}${isFront ? '(рулевое)' : ''}: центр локально (${fmt(w.position.x)}, ${fmt(w.position.y)}, ${fmt(w.position.z)}) мир y=${fmt(wp.y)} | Y ${fmt(gMinY)}..${fmt(gMaxY)} (низ в мире ${fmt(wp.y + gMinY)}) | X ${fmt(gMinX)}..${fmt(gMaxX)} | Z ${fmt(gMinZ)}..${fmt(gMaxZ)} | части: ${parts.join(',')}`)
    })
  }
  window.__probeOut = out.join('\n')
  await renderSheets()
}

// ---------- визуальный контакт-лист: захваченная геометрия колёс — КРАСНАЯ, остальное — серое
async function renderSheets() {
  const kinds = V.vehicleModelKinds().filter(k => (V.buildVehicleModel(k)?.wheels.length ?? 0) > 0)
  const CW = 820, CH = 260, cols = 2
  const rows = Math.ceil(kinds.length / cols)
  const mk = (name) => {
    const wrap = document.createElement('div')
    wrap.className = 'sheet ' + name
    wrap.style.cssText = 'position:relative;width:' + (CW * cols) + 'px;height:' + (CH * rows) + 'px'
    const gl = document.createElement('canvas'); gl.width = CW * cols; gl.height = CH * rows
    const lab = document.createElement('canvas'); lab.width = CW * cols; lab.height = CH * rows
    lab.style.cssText = 'position:absolute;left:0;top:0'
    wrap.append(gl, lab); document.body.appendChild(wrap)
    return { wrap, gl, lab }
  }
  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1.6)
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(5, 9, 4)
  const red = new THREE.MeshStandardMaterial({ color: 0xd02020, roughness: 0.6, metalness: 0.1 })
  const grey = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.8 })
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x5a7a44, roughness: 1 }))
  ground.rotation.x = -Math.PI / 2
  for (const [name, eye] of [['side', [1, 0.12, 0]], ['iso', [0.75, 0.42, 0.8]]]) {
    const { wrap, gl, lab } = mk(name)
    const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(1); renderer.setScissorTest(true)
    const ctx = lab.getContext('2d')
    kinds.forEach((kind, i) => {
      const built = V.buildVehicleModel(kind)
      const scene = new THREE.Scene(); scene.background = new THREE.Color(0xdfe8f2)
      scene.add(hemi, sun, ground, built.group)
      built.group.updateMatrixWorld(true)
      const wheelSet = new Set(); for (const w of built.wheels) w.traverse(o => { if (o.isMesh) wheelSet.add(o) })
      built.group.traverse(o => { if (o.isMesh) { o.material = wheelSet.has(o) ? red : grey; o.castShadow = false } })
      const bb = new THREE.Box3().setFromObject(built.group)
      const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3())
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200)
      const ext = Math.max(sz.z, sz.y * (CW / CH) * 0.95) * 0.56
      cam.left = -ext; cam.right = ext; cam.top = ext * CH / CW; cam.bottom = -ext * CH / CW
      cam.position.copy(c).addScaledVector(new THREE.Vector3(...eye).normalize(), 60)
      cam.lookAt(c)
      const col = i % cols, row = Math.floor(i / cols)
      const x0 = col * CW, y0 = gl.height - (row + 1) * CH
      renderer.setViewport(x0, y0, CW, CH); renderer.setScissor(x0, y0, CW, CH)
      renderer.render(scene, cam)
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(col * CW, row * CH, CW, 26)
      ctx.fillStyle = '#fff'; ctx.font = '16px sans-serif'
      ctx.fillText(`${kind} — wheelR=${built.wheelR.toFixed(3)}, групп ${built.wheels.length}; красное = геометрия, отданная колёсам`, col * CW + 8, row * CH + 18)
    })
    renderer.dispose()
  }
  window.__sheets = true
}
run().catch((e) => { window.__probeOut = 'ERROR ' + ((e && e.stack) || e) })
