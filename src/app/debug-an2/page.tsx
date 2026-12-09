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
      const bb = new THREE.Box3().setFromObject(root)
      const c = bb.getCenter(new THREE.Vector3())
      const sz = bb.getSize(new THREE.Vector3())
      root.position.set(-c.x, -c.y + 1.15, -c.z)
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
        await new Promise(r => setTimeout(r, 6000))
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
