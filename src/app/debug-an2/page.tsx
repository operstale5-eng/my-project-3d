'use client'
// v196 ПРОВЕРКА АН-2: правильная ориентация (крылья по Z, нос -X),
// масштаб ×1.7, 1 винт. Рендер в 4 ракурсах для VLM-пруфа.
declare global { interface Window { __an2?: any } }
import { useEffect, useRef } from 'react'

export default function An2Page() {
  const ref = useRef<HTMLPreElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const out = (s: string) => { if (ref.current) ref.current.textContent += s + '\n'; console.log('[an2-page]', s) }
    ;(async () => {
      const THREE = await import('three')
      const { getGLTFLoader } = await import('@/lib/game/gltfLoaders')
      const loader = getGLTFLoader()
      const cv = canvasRef.current!
      const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true })
      renderer.setSize(1200, 700)
      const scene = new THREE.Scene()
      scene.background = new THREE.Color(0x87a8c8)
      const cam = new THREE.PerspectiveCamera(50, 12 / 7, 0.1, 600)
      scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x556644, 1.4))
      const sun = new THREE.DirectionalLight(0xffffff, 2.2)
      sun.position.set(40, 60, 30)
      scene.add(sun)
      const grid = new THREE.GridHelper(80, 40)
      scene.add(grid)
      const res = await fetch('/models/vehicles/an2.glb')
      const buf = await res.arrayBuffer()
      out('glb ' + (buf.byteLength / 1024).toFixed(0) + 'КБ')
      const g = await new Promise<{ scene: any }>((resolve, reject) => {
        loader.parse(buf, '', (gg: any) => resolve(gg), (e: any) => reject(e))
      })
      // === v196-ИТОГ: сцена GLB УЖЕ правильно ориентирована ===
      // (узлы Sketchfab содержат корневую матрицу: фюзеляж по X,
      // колёса вниз, крылья по Z). Никакого поворота НЕ нужно —
      // rotation.y в v195 разворачивал борт поперёк курса, а
      // rotation.x в v196-черновике клал на бок. Только масштаб:
      const S = 1.7
      const root = new THREE.Group()
      root.add(g.scene)
      root.scale.setScalar(S)
      // === v197 ПРОВЕРКА ВЫРЕЗА: как в Plane.bakeExterior — запечь
      // GLB в один меш с vertexColors и вырезать середину (зона
      // грузового отсека). Камера ПОСАЖЕНА ВНУТРЬ отсека — кадр
      // «глазами десантника» (раньше борта GLB закрывали обзор).
      const { mergeGeometries: mergeG } = await import('three/examples/jsm/utils/BufferGeometryUtils.js')
      const bake = (src: any): any => {
        const T = THREE as any
        const parts: any[] = []
        src.updateMatrixWorld(true)
        src.traverse((o: any) => { if (o.isMesh && o.visible !== false && o.geometry?.attributes?.position) parts.push(o) })
        const geos: any[] = []
        for (const m of parts) {
          const std = Array.isArray(m.material) ? m.material[0] : m.material
          const geo = m.geometry.clone()
          for (const an of ['position', 'normal']) {
            const at = geo.attributes[an]
            if (at && !(at.array instanceof Float32Array)) {
              const sa = at.array, k = at.normalized ? (sa instanceof Int8Array ? 1 / 127 : sa instanceof Uint8Array ? 1 / 255 : 1 / 32767) : 1
              const f32 = new Float32Array(at.count * at.itemSize)
              for (let i = 0; i < f32.length; i++) f32[i] = sa[i] * k
              geo.setAttribute(an, new T.BufferAttribute(f32, at.itemSize))
            }
          }
          geo.applyMatrix4(m.matrixWorld)
          const n = geo.attributes.position.count
          if (!geo.attributes.normal) geo.computeVertexNormals()
          const col = std.color ?? { r: 0.8, g: 0.8, b: 0.8 }
          const arr = new Float32Array(n * 3)
          for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b }
          geo.setAttribute('color', new T.BufferAttribute(arr, 3))
          for (const key of Object.keys(geo.attributes)) if (key !== 'position' && key !== 'normal' && key !== 'color') geo.deleteAttribute(key)
          geo.clearGroups()
          geos.push(geo)
        }
        let merged = geos.length === 1 ? geos[0] : mergeG(geos, false)
        if (!merged) return null
        merged = merged.clone()
        if (merged.index) merged = merged.toNonIndexed()
        const pos = merged.attributes.position
        const keep = new Uint8Array(pos.count)
        const mx = 7.2 / S, my = 1.5 + 1.15 / S, mz = 2.25 / S
        for (let i = 0; i < pos.count; i++) {
          keep[i] = (Math.abs(pos.getX(i)) < mx && Math.abs(pos.getY(i)) < my && Math.abs(pos.getZ(i)) < mz) ? 0 : 1
        }
        const idx: number[] = []
        for (let t = 0; t < pos.count; t += 3) if (keep[t] && keep[t + 1] && keep[t + 2]) idx.push(t, t + 1, t + 2)
        const cut = new T.BufferGeometry()
        for (const key of ['position', 'normal', 'color'] as const) {
          const s2 = merged.attributes[key], item = s2.itemSize, sa = s2.array
          const o2 = new Float32Array(idx.length * item)
          for (let i = 0; i < idx.length; i++) for (let k = 0; k < item; k++) o2[i * item + k] = sa[idx[i] * item + k]
          cut.setAttribute(key, new T.BufferAttribute(o2, item))
        }
        const mesh = new T.Mesh(cut, new T.MeshLambertMaterial({ vertexColors: true }))
        return mesh
      }
      const bb = new THREE.Box3().setFromObject(root)
      const c = bb.getCenter(new THREE.Vector3())
      const sz = bb.getSize(new THREE.Vector3())
      root.position.set(-c.x, -c.y + 1.15, -c.z)
      // v197: вместо сырой сцены — запечённый меш с вырезом
      const baked = bake(g.scene)
      if (baked) { root.remove(g.scene); root.add(baked) }
      // внутренний борт-цилиндр (как в игре: снаружи цел, изнутри
      // FrontSide невидим) + кольца отсека для масштаба
      const hull = new THREE.Mesh(
        new THREE.CylinderGeometry(2.35, 2.35, 15, 20, 1, true),
        new THREE.MeshLambertMaterial({ color: 0x9aa0a8, side: THREE.FrontSide }))
      hull.rotation.z = Math.PI / 2
      hull.position.set(-0.4, 1.15, 0)
      root.add(hull)
      // где нос? ищем винт: подмигиваем — вершины с X у краёв
      let noseX = 0
      g.scene.traverse(o => {
        const m = o as any
        if (m.isMesh && m.geometry?.attributes?.position && !noseX) {
          const wp = new THREE.Vector3()
          const pos = m.geometry.getAttribute('position')
          // узкий по X + широкий по Y/Z = лопасть винта
          let mx = -1e9, mn = 1e9, my = 0
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i); if (x > mx) mx = x; if (x < mn) mn = x
            const yy = Math.abs(pos.getY(i)); if (yy > my) my = yy
          }
          if (mx - mn < 1.5 && my > 2.5) { m.getWorldPosition(wp); noseX = wp.x; out(`винт-узел найден, мировой X=${wp.x.toFixed(1)} (нос ${wp.x < 0 ? '−X ✓' : '+X — нужен разворот 180°'})`) }
        }
      })
      scene.add(root)
      // винт-диск у носа (как в игре)
      const prop = new THREE.Group()
      const dark = new THREE.MeshLambertMaterial({ color: 0x22262c })
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), dark)
      prop.add(hub)
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.85, 0.09), dark)
        const ang = (b / 4) * Math.PI * 2
        blade.rotation.x = ang
        const dir = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), ang)
        blade.position.copy(dir.multiplyScalar(0.95))
        prop.add(blade)
      }
      prop.position.set(-sz.x / 2 - 0.55, 1.15, 0)
      scene.add(prop)
      out(`bbox после поворота: ${sz.x.toFixed(1)}(длина) × ${sz.y.toFixed(1)}(высота) × ${sz.z.toFixed(1)}(размах)`)
      window.__an2 = { size: [sz.x, sz.y, sz.z] }
      const views: [number[], number[], string][] = [
        [[2.2, 0.9, 0], [8, 1.15, 0], 'ИЗНУТРИ-отсека (глаза десантника)'],
        [[30, 9, 34], [0, 2.5, 0], 'сбоку'],
        [[0, 20, 52], [0, 2.5, 0], 'спереди-сверху'],
        [[-40, 12, -10], [0, 2.5, 0], 'сзади-сбоку'],
        [[38, 26, 2], [0, 2.5, 0], 'сверху'],
      ]
      for (const [pos, look, name] of views) {
        cam.position.set(pos[0], pos[1], pos[2])
        cam.lookAt(look[0], look[1], look[2])
        renderer.render(scene, cam)
        await new Promise(r => setTimeout(r, 250))
        prop.rotation.x += 0.6
        renderer.render(scene, cam)
        out(`кадр ${name} готов`)
        await new Promise(r => setTimeout(r, name.startsWith('ИЗНУТРИ') ? 25000 : 6000))
      }
      out('КОНЕЦ')
    })()
  }, [])
  return (
    <div style={{ background: '#181818', color: '#eee', fontFamily: 'monospace', fontSize: 13 }}>
      <canvas ref={canvasRef} width={1200} height={700} style={{ display: 'block' }} />
      <pre ref={ref} style={{ padding: 10, whiteSpace: 'pre-wrap' }} />
    </div>
  )
}
