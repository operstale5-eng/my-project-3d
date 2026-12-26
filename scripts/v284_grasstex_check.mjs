// v284: smoke-проверка makeGrassDetailTexture — рендер в реальном
// 2D-canvas (node без DOM — эмулируем минимальный canvas с честной
// растеризацией через собственный упрощённый контекст НЕ вариант;
// вместо этого проверяем ЧАСТЬ, которую можно проверить в Node:
// сборку бандла, экспорт функции, вызов с canvas-stub (травинки
// рисуются в прокси-контекст — считаем вызовы операций), и что
// loadPhotoTexture('dirt_ground_diff.webp') теперь возвращает
// CanvasTexture (а не TextureLoader-текстуру), т.е. ветка v284
// действительно переключила землю на детальную текстуру.
const ops = []
const ctx2dStub = new Proxy({}, {
  get(_, k) {
    if (k === 'canvas') return { width: 512, height: 512 }
    if (k === 'createLinearGradient') return () => ({ addColorStop: () => { ops.push('grad-stop') } })
    if (k === 'globalAlpha' || k === 'fillStyle' || k === 'strokeStyle' || k === 'lineWidth' || k === 'font') return 0
    return (...a) => { ops.push(String(k)) }
  },
  set() { return true },
})
globalThis.document = {
  createElement(tag) {
    if (tag === 'canvas') return { width: 512, height: 512, getContext: () => ctx2dStub, style: {} }
    return { style: {} }
  },
  createElementNS(_ns, tag) {
    if (tag === 'img') {
      const img = { width: 0, height: 0, onload: null, onerror: null,
        addEventListener() {}, removeEventListener() {}, decode: async () => {} }
      Object.defineProperty(img, 'src', { get() { return '' }, set() { if (this.onload) setTimeout(this.onload, 1) } })
      Object.defineProperty(img, 'complete', { get() { return true } })
      return img
    }
    return { style: {} }
  },
}
globalThis.self = globalThis

const m = await import('/home/z/my-project/scripts/.build/tex_v284.mjs')
const t = m.makeGrassDetailTexture(8)
console.log('[v284-C] makeGrassDetailTexture →', t.constructor.name, '| wrap:', t.wrapS === 1000 ? 'RepeatWrapping' : t.wrapS, '| colorSpace:', t.colorSpace)
const strokes = ops.filter(o => o === 'stroke').length
const quads = ops.filter(o => o === 'quadraticCurveTo').length
const stones = ops.filter(o => o === 'fillRect').length
console.log(`[v284-C] травинки: ${strokes} штрихов (корень+изгиб), ${quads} квадратичных кривых, ${stones} камешков/заливок`)
console.log(strokes > 1000 && quads > 1500 ? '[v284-C] УСПЕХ: процедурные травинки рисуются' : '[v284-C] ПРОВАЛ: штрихов мало')
// ветка dirt_ground_diff в loadPhotoTexture → CanvasTexture
const t2 = m.loadPhotoTexture('dirt_ground_diff.webp', m.makeGroundDetailTexture)
console.log('[v284-C] loadPhotoTexture(dirt_ground_diff) →', t2.constructor.name, t2.constructor.name === 'CanvasTexture' ? '(детальная v284 — ОК)' : '(фото — ветка НЕ сработала)')
process.exit(strokes > 1000 && t2.constructor.name === 'CanvasTexture' ? 0 : 1)
