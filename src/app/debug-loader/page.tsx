'use client'
// Диагностическая страница: воспроизводим порядок загрузки ИГРЫ
// (оружие fetch ×20 + HDRI FileLoader), потом природа. Ищем зависание.
import { useEffect, useRef } from 'react'

const WEAPONS = ['m416', 'akm', 'aks74u', 'val', 'vss', 'rpk', 'sks', 'svd', 'kar98', 'awm', 'ump', 'bizon', 'uzi', 'p92', 'voron', 'nagant', 's686', 's1897', 'saiga12', 'deagle']

export default function DebugLoaderPage() {
  const ref = useRef<HTMLPreElement>(null)
  useEffect(() => {
    const out = (s: string) => {
      if (ref.current) ref.current.textContent += s + '\n'
      console.log('[dbg-load]', s)
    }
    out('старт ' + new Date().toLocaleTimeString())
    ;(async () => {
      const THREE = await import('three')
      const { getGLTFLoader } = await import('@/lib/game/gltfLoaders')
      const loader = getGLTFLoader()
      out('three+loader готовы')

      // 1) оружие — как игра: параллельные fetch
      out('-- фаза 1: 20 оружий fetch --')
      const t0 = performance.now()
      await Promise.all(WEAPONS.map(async w => {
        try {
          const r = await fetch(`/models/weapons/${w}.glb`)
          const b = await r.arrayBuffer()
          return b.byteLength
        } catch (e) { return 'fail' + String(e).slice(0, 40) }
      }))
      out(`оружие скачано: ${((performance.now() - t0) / 1000).toFixed(1)}s`)

      // 2) HDRI — FileLoader (как RGBELoader)
      out('-- фаза 2: HDRI FileLoader --')
      await new Promise<void>(res => {
        const fl = new THREE.FileLoader()
        fl.setResponseType('arraybuffer')
        const th = performance.now()
        fl.load('/assets/v180/hdri/sky_day_2k.hdr', () => {
          out(`HDRI OK: ${((performance.now() - th) / 1000).toFixed(2)}s`)
          res()
        }, undefined, e => { out('HDRI FAIL ' + String(e).slice(0, 60)); res() })
        setTimeout(() => { out('HDRI таймаут 15с!'); res() }, 15000)
      })

      // 3) природа — 37 GLB FileLoader параллельно (как loadNatureKit)
      out('-- фаза 3: 37 nature GLB через FileLoader (параллельно) --')
      const NAT = ['oak_scan', 'oak_group', 'pine_scan', 'birch_scan', 'tree_scan', 'birch_twist', 'bush_scan', 'pine_scan_lod', 'oak_scan_lod', 'tree_scan_lod', 'bush_scan_lod', 'birch_twist_lod', 'bush_lod2', 'pine_lod2', 'oak_group_lod', 'birch_scan_lod', 'bush_lod3', 'grass_lod', 'oak_group_lod2', 'birch_lod2', 'oak_wind', 'blossom_wind', 'grass_anim', 'grass_yard', 'node_oak_wind', 'node_tree_wind', 'rock_moss_set', 'rock_moss_set2', 'stones_set', 'tree_stump', 'tree_stump2', 'dead_branch', 'rock_moss_lod', 'rock_moss2_lod', 'stones_lod', 'stump_lod', 'stump2_lod']
      let nOk = 0
      const t3 = performance.now()
      await Promise.all(NAT.map(f => new Promise<void>(res => {
        const fl = new THREE.FileLoader()
        fl.setResponseType('arraybuffer')
        fl.load(`/models/nature/${f}.glb`, () => { nOk++; res() }, undefined, () => res())
      })))
      out(`nature FileLoader: ${nOk}/37 OK за ${((performance.now() - t3) / 1000).toFixed(1)}s`)

      // 4) и fetch-путь для сравнения
      out('-- фаза 4: 37 nature GLB через fetch+parse --')
      let pOk = 0, pFail = 0
      const t4 = performance.now()
      await Promise.all(NAT.map(async f => {
        try {
          const r = await fetch(`/models/nature/${f}.glb`)
          if (!r.ok) throw new Error('HTTP ' + r.status)
          const b = await r.arrayBuffer()
          await new Promise<void>((resolve, reject) => {
            const tm = setTimeout(() => reject(new Error('parse timeout')), 30000)
            loader.parse(b, '', () => { clearTimeout(tm); resolve() }, e => { clearTimeout(tm); reject(e) })
          })
          pOk++
        } catch { pFail++ }
      }))
      out(`nature fetch+parse: ${pOk} ok, ${pFail} fail за ${((performance.now() - t4) / 1000).toFixed(1)}s`)
      out('КОНЕЦ')
    })()
  }, [])
  return (
    <div style={{ background: '#222', color: '#eee', fontFamily: 'monospace', fontSize: 13, minHeight: '100vh' }}>
      <pre ref={ref} />
    </div>
  )
}
