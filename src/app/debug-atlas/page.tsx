'use client'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
// диагностика: window.__pair/__dbg — синхронизация с внешним скринщиком
declare global { interface Window { __pair?: any; __dbg?: any } }
// v195 ДИАГНОСТИКА БЕЛЫХ МОДЕЛЕЙ v2: пара оригинал|упаковка,
// метка в DOM (для синхронного скрина), данные pack в window.__dbg.
import { useEffect, useRef } from 'react'

const MODELS = [
  { key: 'pine_lod2', file: 'pine_lod2.glb' },
  { key: 'pine_lod', file: 'pine_scan_lod.glb' },
  { key: 'pine_hero', file: 'pine_scan.glb' },
  { key: 'tree_scan', file: 'tree_scan_lod.glb' },
  { key: 'oak_group_lod', file: 'oak_group_lod.glb' },
  { key: 'birch_lod', file: 'birch_scan_lod.glb' },
  { key: 'bush_lod3', file: 'bush_lod3.glb' },
  { key: 'grass_lod', file: 'grass_lod.glb' },
  { key: 'fern_beech', file: 'fern_beech.glb' },
  { key: 'fern_polypody', file: 'fern_polypody.glb' },
  { key: 'fern_grass', file: 'fern_grass.glb' },
  { key: 'rock_sf_mossy', file: 'rock_mossy.glb' },
  { key: 'rock_sf_park', file: 'rock_park.glb' },
  { key: 'rock_sf_forest', file: 'rock_forest.glb' },
]

export default function DebugAtlasPage() {
  const ref = useRef<HTMLPreElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const out = (s: string) => {
      if (ref.current) ref.current.textContent += s + '\n'
      console.log('[atlas-dbg-page]', s)
    }
    ;(async () => {
      const THREE = await import('three')
      const { getGLTFLoader } = await import('@/lib/game/gltfLoaders')
      const nature = await import('@/lib/game/nature')
      const loader = getGLTFLoader()
      const cv = canvasRef.current!
      const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true })
      renderer.setSize(1280, 720)
      const scene = new THREE.Scene()
      scene.background = new THREE.Color(0x445566)
      const cam = new THREE.PerspectiveCamera(50, 1280 / 720, 0.1, 2000)
      const sun = new THREE.DirectionalLight(0xffffff, 2.6)
      sun.position.set(30, 60, 20)
      scene.add(sun)
      scene.add(new THREE.HemisphereLight(0xbcd7ff, 0x445533, 1.1))
      scene.add(new THREE.GridHelper(60, 30, 0x333333, 0x222222))
      // глобальный статус для внешнего опроса
      window.__pair = { key: '', done: 0, total: MODELS.length }
      for (const m of MODELS) {
        window.__pair.key = m.key
        out(`-- ${m.key} --`)
        try {
          const res = await fetch(`/models/nature/${m.file}`)
          const buf = await res.arrayBuffer()
          const g = await new Promise<{ scene: any }>((resolve, reject) => {
            const tm = setTimeout(() => reject(new Error('parse timeout')), 120000)
            loader.parse(buf, '', gg => { clearTimeout(tm); resolve(gg) }, e => { clearTimeout(tm); reject(e) })
          })
          const orig = g.scene
          const bb = new THREE.Box3().setFromObject(orig)
          const sz = bb.getSize(new THREE.Vector3())
          const hh = Math.max(0.1, sz.y)
          // v195-2: НЕ масштабировать до pack — packModel печёт matrixWorld
          // в геометрию, двойной масштаб ломал пары («комки»/«гиганты»).
          // Порядок: pack ПЕРВЫМ (без трансформа), потом обоим scale.
          const packed = await nature._debugPack(orig.clone())
          orig.scale.setScalar(12 / hh)
          orig.position.set(-8, 0, 0)
          scene.add(orig)
          const dbg: Record<string, unknown> = { key: m.key, size: [sz.x, sz.y, sz.z] }
          if (packed) {
            const pm = packed
            const mesh = new THREE.Mesh(pm.geo, pm.mat)
            mesh.scale.setScalar(12 / hh)
            mesh.position.set(8, 0, 0)
            scene.add(mesh)
            // данные упаковки
            const pos = pm.geo.getAttribute('position')
            const uv = pm.geo.getAttribute('uv')
            const col = pm.geo.getAttribute('color')
            dbg.tris = pm.geo.index ? pm.geo.index.count / 3 : pos.count / 3
            if (uv) {
              let mn = [9, 9], mx = [-9, -9]
              for (let i = 0; i < uv.count; i++) {
                const a = uv.getX(i), b = uv.getY(i)
                if (a < mn[0]) mn[0] = a; if (a > mx[0]) mx[0] = a
                if (b < mn[1]) mn[1] = b; if (b > mx[1]) mx[1] = b
              }
              dbg.uv = [mn.map(v => +v.toFixed(3)), mx.map(v => +v.toFixed(3))]
              let nan = 0
              for (let i = 0; i < uv.count; i++) if (!isFinite(uv.getX(i)) || !isFinite(uv.getY(i))) nan++
              dbg.uvNaN = nan
            }
            if (col) dbg.vcol = [col.getX(0), col.getY(0), col.getZ(0)]
            dbg.map = !!pm.mat.map
            dbg.alphaTest = pm.mat.alphaTest
          } else dbg.pack = 'NULL'
          window.__dbg = dbg
          cam.position.set(0, 9, 34)
          cam.lookAt(0, 6, 0)
          renderer.render(scene, cam)
          await new Promise(r => setTimeout(r, 300))
          renderer.render(scene, cam)
          out(`пара ${m.key} ГОТОВА`)
          // держим 12с — внешний скринщик успеет
          await new Promise(r => setTimeout(r, 12000))
          scene.remove(orig)
          scene.children.slice().forEach(c => { if (c !== scene.children[0]) try { scene.remove(c) } catch { } })
          // почистить всё кроме grid/lights: пересоздать просто
          out(`кадр ${m.key} держится`)
        } catch (e) {
          out(`FAIL ${m.key}: ${String(e).slice(0, 140)}`)
          await new Promise(r => setTimeout(r, 3000))
        }
        window.__pair.done++
      }
      window.__pair.key = 'КОНЕЦ'
      out('КОНЕЦ')
    })()
  }, [])
  return (
    <div style={{ background: '#1a1a1a', color: '#eee', fontFamily: 'monospace', fontSize: 13 }}>
      <canvas ref={canvasRef} width={1280} height={720} style={{ display: 'block' }} />
      <pre ref={ref} style={{ padding: 10, whiteSpace: 'pre-wrap' }} />
    </div>
  )
}
