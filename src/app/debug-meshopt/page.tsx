'use client'
// Тест MeshoptDecoder: резолвится ли .ready в бандле Next.js
import { useEffect, useRef } from 'react'

export default function DebugMeshoptPage() {
  const ref = useRef<HTMLPreElement>(null)
  useEffect(() => {
    const out = (s: string) => {
      if (ref.current) ref.current.textContent += s + '\n'
      console.log('[dbg-mesh]', s)
    }
    out('старт ' + new Date().toLocaleTimeString())
    ;(async () => {
      const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js')
      out('MeshoptDecoder импортирован')
      out('supported=' + (MeshoptDecoder as unknown as { supported: boolean }).supported)
      const t = performance.now()
      let settled = false
      await Promise.race([
        (MeshoptDecoder as unknown as { ready: Promise<void> }).ready.then(() => { settled = true }),
        new Promise<void>(r => setTimeout(r, 15000)),
      ])
      if (settled) out('MeshoptDecoder.ready РЕШИЛСЯ за ' + ((performance.now() - t) / 1000).toFixed(2) + 's')
      else out('!!! MeshoptDecoder.ready НЕ решил за 15с — ЭТО ОН')
    })()
  }, [])
  return (
    <div style={{ background: '#222', color: '#eee', fontFamily: 'monospace', fontSize: 13, minHeight: '100vh' }}>
      <pre ref={ref} />
    </div>
  )
}
