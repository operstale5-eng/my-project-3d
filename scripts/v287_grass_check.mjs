// v287_grass_check.mjs — диагностика «ПОЛОСЫ НА ТРАВЕ»: живой
// UV/атлас-зонд grass_lod.glb (пакуется в атлас, 15К инстансов).
// Прогоняет ТОТ же packModel-пайплайн nature.ts в Node (canvas-мок)
// и отвечает:
//   1) какие UV у травинок (тайлинг/целые/шкала-65535?);
//   2) сколько ТЕКСТУР у grass_lod и их размеры (атлас делит полки?);
//   3) после ремапа — попадают ли UV всех мешей в СВОЮ клетку
//      (полосы = соседняя клетка атласа, если травинка сэмплит
//      чужую полку — например текстуру земли/камня);
//   4) aspect-ratio клеток: травяная текстура НЕ квадратная при
//      упаковке → трава растянута в полосы.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ROOT = '/home/z/my-project'

const ENTRY = `
// canvas-мок (как v286_kit_check)
;(globalThis as any).document = {
  createElementNS: (_n: string, t: string) => mkCanvas(t),
  createElement: (t: string) => mkCanvas(t),
}
function mkCanvas(tag: string) {
  const el: any = { tagName: tag, style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, removeEventListener() {}, width: 0, height: 0, src: '' }
  if (tag === 'canvas') {
    el.width = 0; el.height = 0
    el.getContext = (_k: string) => {
      const px: any = new Proxy({}, { get: (_t, p) => (typeof p === 'string' ? (() => {}) : undefined) })
      return {
        fillRect() {}, clearRect() {}, drawImage() {}, beginPath() {}, clip() {}, save() {}, restore() {},
        moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, fill() {}, arc() {}, rect() {},
        bezierCurveTo() {}, quadraticCurveTo() {}, arcTo() {}, ellipse() {}, setLineDash() {},
        translate() {}, rotate() {}, scale() {}, setTransform() {}, clipPath: null,
        getImageData: (x: number, y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
        putImageData() {}, createLinearGradient: () => ({ addColorStop() {} }), createPattern: () => ({}),
        measureText: () => ({ width: 0 }), fillText() {}, strokeText() {},
        fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', globalCompositeOperation: 'source-over',
      }
    }
    el.toDataURL = () => 'data:image/png;base64,'
  }
  return el
}
;(globalThis as any).self = globalThis
;(globalThis as any).window = globalThis
;(globalThis as any).Request = class { url: string; constructor(u: string) { this.url = u } }
;(globalThis as any).ProgressEvent = class { constructor(_t: string, _i: any) {} }
;(globalThis as any).fetch = async (u: any) => {
  const url = typeof u === 'string' ? u : (u?.url ?? String(u))
  const p = ${JSON.stringify(ROOT + '/public')} + decodeURIComponent(url.split('?')[0])
  if (!existsSync(p)) throw new Error('нет файла ' + url)
  const data = readFileSync(p)
  const rs = () => new ReadableStream({ start: (c: any) => { c.enqueue(new Uint8Array(data)); c.close() } })
  return {
    status: 200, statusText: 'OK', url,
    headers: { get: () => String(data.byteLength) },
    body: { getReader: () => rs().getReader() },
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  }
}
import { readFileSync, existsSync } from 'node:fs'

// заглушки природы, которых нет в бандле — не нужны: возьмём ТОЛЬКО
// парсер GLB + упаковщик. Импортируем модуль целиком (он самодостаточен).
import * as nature from ${JSON.stringify(ROOT + '/src/lib/game/nature')}
import * as THREE from 'three'

async function main() {
  const buf = readFileSync(${JSON.stringify(ROOT + '/public/models/nature/grass_lod.glb')})
  // публичного парсера нет — грузим через внутренний GLTFLoader из three
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const loader = new GLTFLoader()
  // Node без Worker: DRACOLoader с js-декодером через eval контекста.
  // Приём из decoder_test_v179.js: draco_decoder.js (emscripten) грузится
  // в этом же контексте, DRACOLoader использует его через decoderPath.
  const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js')
  const draco = new DRACOLoader()
  draco.setDecoderPath('/home/z/my-project/node_modules/three/examples/jsm/libs/draco/')
  draco.setDecoderConfig({ type: 'js' })
  // Worker-мок: DRACOLoader в js-режиме всё равно зовёт Worker — подменяем
  // на синхронный вызов через createDecoderModule (emscripten без worker)
  const fs = await import('node:fs')
  const code = fs.readFileSync('/home/z/my-project/node_modules/three/examples/jsm/libs/draco/draco_decoder.js', 'utf-8')
  const mod: any = await new Promise((res) => {
    const g: any = globalThis
    ;(g as any).DracoDecoderModule = (opts: any) => { res(opts.wasmBinary ? opts : null) }
    // eslint-disable-next-line no-eval
    eval(code + '; DracoDecoderModule({ wasmBinary: undefined, onModuleInitialized: (m: any) => res(m) })')
  })
  ;(globalThis as any).Worker = class {
    onmessage: any
    constructor(_u: string) {}
    postMessage() {}
    addEventListener(_t: string, f: any) { this.onmessage = f }
    terminate() {}
  }
  loader.setDRACOLoader(draco)
  const g = await new Promise<any>((res, rej) => loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej))
  const root = g.scene
  root.updateMatrixWorld(true)

  // 1) СЫРЫЕ UV и текстуры травинок
  console.log('=== grass_lod: сырые данные ===')
  const texSizes = new Map<string, string>()
  let mi = 0
  root.traverse((o: any) => {
    const m = o as any
    if (!m.isMesh || !m.geometry?.attributes?.position) return
    const uv = m.geometry.attributes.uv
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mat of mats) {
      const std = mat as any
      const im = std.map?.image
      const key = im ? (im.width + 'x' + im.height) : 'без текстуры'
      texSizes.set(key, (texSizes.get(key) ?? '') + (std.map?.name || std.name || '?') + ' | ')
    }
    if (uv && mi < 4) {
      const u = uv.array as Float32Array
      let mnU = Infinity, mxU = -Infinity, mnV = Infinity, mxV = -Infinity, intU = 0, intV = 0
      for (let i = 0; i < u.length; i += 2) {
        if (u[i] < mnU) mnU = u[i]; if (u[i] > mxU) mxU = u[i]
        if (u[i + 1] < mnV) mnV = u[i + 1]; if (u[i + 1] > mxV) mxV = u[i + 1]
        if (Math.abs(u[i] - Math.round(u[i])) < 0.005) intU++
        if (Math.abs(u[i + 1] - Math.round(u[i + 1])) < 0.005) intV++
      }
      console.log('меш#' + mi + ' uv: U[' + mnU.toFixed(2) + ',' + mxU.toFixed(2) + '] V[' + mnV.toFixed(2) + ',' + mxV.toFixed(2) + '] целых ' + Math.round(100 * intU / (u.length / 2)) + '%/' + Math.round(100 * intV / (u.length / 2)) + '%')
      mi++
    }
  })
  for (const [sz, names] of texSizes) console.log('текстура ' + sz + ': ' + names.slice(0, 80))

  // 2) что выдаёт packModel (если экспортирован) — иначе зондаем место
  const packFn = (nature as any).packModel ?? (nature as any).__packModel
  console.log('packModel экспортирован:', typeof packFn)
  console.log('ключи nature-экспорта c pack/atlas:', Object.keys(nature).filter((k: string) => /pack|atlas|place|proto/i.test(k)).join(', '))
}
main().catch((e: any) => { console.log('CRASH ' + e); process.exit(1) })
`

const tmp = mkdtempSync(join(tmpdir(), 'v287g-'))
writeFileSync(join(tmp, 'entry.ts'), ENTRY)
await build({
  entryPoints: [join(tmp, 'entry.ts')],
  bundle: true, format: 'esm', platform: 'node', target: 'es2022',
  outfile: join(tmp, 'b.mjs'), logLevel: 'error',
  alias: { three: ROOT + '/node_modules/three' },
})
const { spawnSync } = await import('node:child_process')
const res = spawnSync('node', [join(tmp, 'b.mjs')], { stdio: 'inherit', cwd: ROOT })
process.exit(res.status ?? 1)
