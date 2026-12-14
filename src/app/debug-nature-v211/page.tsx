'use client'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare global { interface Window { __shots?: any; __nv211?: any } }
// /debug-nature-v211: отладка «бумажных» деревьев на ЖИВОМ пайплайне
// (loadNatureKit → packModel-атлас → placeNatureInstanced). Каждая
// модель — в линейку на земле, 2 ракурса (3/4 + фронт), кадры в
// window.__shots для внешнего скринщика (v211_live_hunt3.js).
import { useEffect, useRef } from 'react'

const SUSPECTS = [
  // P0-массовые (первые 7 — на них вся рассадка леса)
  { key: 'birch_scan', h: 15 },
  { key: 'birch_scan_lod', h: 15 },
  { key: 'bush_lod3', h: 2.2 },
  { key: 'grass_lod', h: 1.1 },
  { key: 'pine_lod', h: 12 },
  { key: 'pine_lod2', h: 11 },
  { key: 'bush_lod2', h: 3 },
  // аним-деревья (P2, но грузятся параллельно — если готовы, будут)
  { key: 'oak_wind', h: 14 },
  { key: 'node_tree_wind', h: 12 },
]

export default function Page() {
  const ref = useRef<HTMLPreElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const out = (s: string) => { if (ref.current) ref.current.textContent += s + '\n'; console.log('[nv211]', s) }
    ;(async () => {
      const THREE = await import('three')
      const nature = await import('@/lib/game/nature')
      const cv = canvasRef.current!
      const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true })
      renderer.setSize(1280, 720)
      const scene = new THREE.Scene()
      scene.background = new THREE.Color(0xdfe8f2)
      scene.add(new THREE.HemisphereLight(0xffffff, 0x556644, 1.2))
      const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(4, 8, 3); scene.add(sun)
      // «земля»-полоска под линейку
      const ground = new THREE.Mesh(
        new THREE.BoxGeometry(400, 0.5, 60),
        new THREE.MeshStandardMaterial({ color: 0x4a6b34 }),
      )
      ground.position.set(0, -0.25, 0); scene.add(ground)
      const cam = new THREE.PerspectiveCamera(50, 1280 / 720, 0.1, 2000)
      out('грузим кит природы (ждём P0 — массовые модели)…')
      let p0 = false
      nature.onNatureP0(() => { p0 = true })
      const kitPromise = nature.loadNatureKit() // без await: не ждём героев 792К
      const t0 = performance.now()
      while (!p0 && performance.now() - t0 < 240000) await new Promise(r => setTimeout(r, 500))
      out('P0: ' + p0 + ' за ' + ((performance.now() - t0) / 1000).toFixed(1) + 'с | прототипы: ' + JSON.stringify(nature.natureProtoStatus()).slice(0, 500))
      void kitPromise.then(ok => out('кит(фон): ' + ok)).catch(e => out('кит фон-ошибка: ' + e))
      // линейка: x = i*18, все на y=0
      const placed: string[] = []
      SUSPECTS.forEach((s, i) => {
        const r = nature.placeNatureInstanced(scene, s.key, i * 18, 0, 0, s.h)
        placed.push(s.key + (r ? '+ok' : '+FAIL'))
      })
      out('постановка: ' + placed.join(' '))
      nature.updateNatureCellVisibility(0, 0)
      // фото: два прохода камеры
      const shots: string[] = []
      for (const [camY, camZ, lookY] of [[26, 90, 6], [10, 60, 5]]) {
        const mid = (SUSPECTS.length - 1) * 18 / 2
        cam.position.set(mid, camY, camZ); cam.lookAt(mid, lookY, 0); cam.updateMatrixWorld(true)
        renderer.render(scene, cam)
        shots.push(renderer.domElement.toDataURL('image/jpeg', 0.85))
      }
      window.__shots = shots
      window.__nv211 = { p0, placed, proto: nature.natureProtoStatus(), counts: nature.natureInstCounts() }
      out('кадры готовы: ' + shots.length)
    })().catch(e => { out('FATAL ' + e); window.__nv211 = { fatal: String(e) } })
  }, [])
  return (
    <main style={{ fontFamily: 'monospace', padding: 8 }}>
      <canvas ref={canvasRef} width={1280} height={720} style={{ width: 960, height: 540, border: '1px solid #888' }} />
      <pre ref={ref} style={{ whiteSpace: 'pre-wrap', fontSize: 12 }} />
    </main>
  )
}
