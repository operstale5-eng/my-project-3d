'use client'
// v195 ПРОВЕРКА АН-2: грузим GLB, нормируем как в Plane, рендерим.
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
      const cam = new THREE.PerspectiveCamera(50, 12 / 7, 0.1, 500)
      scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x556644, 1.4))
      const sun = new THREE.DirectionalLight(0xffffff, 2.2)
      sun.position.set(40, 60, 30)
      scene.add(sun)
      const grid = new THREE.GridHelper(60, 30)
      scene.add(grid)
      const res = await fetch('/models/vehicles/an2.glb')
      const buf = await res.arrayBuffer()
      out('glb ' + (buf.byteLength / 1024).toFixed(0) + 'КБ')
      const g = await new Promise((resolve, reject) => {
        loader.parse(buf, '', gg => resolve(gg), e => reject(e))
      })
      // нормировка как в Plane (18.1 м размах, нос -X, центр 0,1.1)
      const bb = new THREE.Box3().setFromObject(g.scene)
      const sz = bb.getSize(new THREE.Vector3())
      const spanZ = Math.max(sz.x, sz.z)
      const s = 18.1 / spanZ
      const root = new THREE.Group()
      root.add(g.scene)
      g.scene.rotation.y = -Math.PI / 2
      g.scene.scale.setScalar(s)
      const bb2 = new THREE.Box3().setFromObject(root)
      const c = bb2.getCenter(new THREE.Vector3())
      g.scene.position.set(-c.x, -c.y + 1.6, -c.z)
      scene.add(root)
      window.__an2 = { size: [sz.x, sz.y, sz.z], scale: s }
      out(`bbox GLB: ${sz.x.toFixed(1)}x${sz.y.toFixed(1)}x${sz.z.toFixed(1)} → scale ${s.toFixed(3)}`)
      // рендер: три ракурса
      const views: [number[], number[], string][] = [
        [[26, 8, 30], [0, 2, 0], 'сбоку'],
        [[0, 14, 42], [0, 2, 0], 'спереди-сверху'],
        [[-34, 10, -6], [0, 2, 0], 'сзади-сбоку'],
      ]
      let i = 0
      for (const [pos, look, name] of views) {
        cam.position.set(pos[0], pos[1], pos[2])
        cam.lookAt(look[0], look[1], look[2])
        renderer.render(scene, cam)
        await new Promise(r => setTimeout(r, 250))
        renderer.render(scene, cam)
        out(`кадр ${name} готов`)
        window.__an2.view = name
        await new Promise(r => setTimeout(r, 5000))
        i++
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
