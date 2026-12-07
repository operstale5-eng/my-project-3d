// v184_test_nature.mjs — юнит-проверка рассадки природы.
// Собирает мини-бандл (three + world.ts), вызывает buildWorld
// в Node с DOM-stub и печатает число точек рассадки.
import { build } from 'esbuild'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = '/home/z/my-project'
const tmp = mkdtempSync(path.join(tmpdir(), 'nature-test-'))
const testOut = path.join(tmp, 'entry.bundle.mjs')

// DOM-stub: world.ts создаёт canvas-текстуры при buildWorld
const ctx2dStub = new Proxy({}, {
  get(_, k) {
    if (k === 'canvas') return { width: 1, height: 1 }
    return () => ctx2dStub
  },
})
globalThis.document = {
  createElement(tag) {
    if (tag === 'canvas') {
      const cv = { width: 1, height: 1, style: {}, addEventListener() {} }
      cv.getContext = () => ctx2dStub
      return cv
    }
    return { style: {}, appendChild() {}, addEventListener() {} }
  },
  addEventListener() {}, removeEventListener() {},
}
globalThis.window = { addEventListener() {}, devicePixelRatio: 1 }
try { globalThis.navigator = { userAgent: 'node-test' } } catch { /* node24 имеет getter — ок */ }

// entry: настоящая THREE.Scene + buildWorld
const entry = path.join(tmp, 'entry.mjs')
writeFileSync(entry, `
import * as THREE from 'three'
import { buildWorld, NATURE_SPOTS, BUSH_SPOTS, GRASS_SPOTS } from '${(ROOT + '/src/lib/game/world.ts').replaceAll('\\\\', '/')}'
export function run(quality) {
  const scene = new THREE.Scene()
  const wd = buildWorld(scene, quality)
  return { wd, NATURE_SPOTS, BUSH_SPOTS, GRASS_SPOTS }
}
`)
await build({
  entryPoints: [entry],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  outfile: testOut,
  alias: { '@': path.join(ROOT, 'src') },
  define: { 'process.env.NODE_ENV': '"production"' },
  nodePaths: [path.join(ROOT, 'node_modules')],
  absWorkingDir: ROOT,
  logLevel: 'warning',
})

const m = await import(pathToFileURL(testOut).href)
const { wd, NATURE_SPOTS, BUSH_SPOTS, GRASS_SPOTS } = m.run('medium')
console.log('NATURE_SPOTS:', NATURE_SPOTS.length)
console.log('BUSH_SPOTS:', BUSH_SPOTS.length)
console.log('GRASS_SPOTS:', GRASS_SPOTS.length)
const mh = wd.meshHeight
for (const sp of NATURE_SPOTS.slice(0, 5)) {
  console.log(`  spot (${sp.x.toFixed(0)}, ${sp.z.toFixed(0)}): h=${sp.h.toFixed(1)} meshY=${mh(sp.x, sp.z).toFixed(1)} conifer=${sp.conifer}`)
}
process.exit(0)
