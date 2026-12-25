// v285-диагностика: что лежит в anim/*.glb — картинки/самплеры/размеры
// и есть ли текстуры в REAL_GUN GLB и FBX (для решения о HQ-луте).
import { readFileSync, readdirSync } from 'node:fs'

function glbJson(buf) {
  const dv = new DataView(buf)
  if (dv.getUint32(0, true) !== 0x46546c67) return null
  const len = dv.getUint32(12, true)
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len)))
}

function imgSize(view, mime) {
  // WebP/JPEG/PNG грубый размер из заголовка — по возможности
  try {
    if (mime === 'image/jpeg') {
      let i = 2
      while (i < view.length - 9) {
        if (view[i] !== 0xff) { i++; continue }
        const m = view[i + 1]
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
          return { h: (view[i + 5] << 8) | view[i + 6], w: (view[i + 7] << 8) | view[i + 8] }
        }
        i += 2 + ((view[i + 2] << 8) | view[i + 3])
      }
    } else if (mime === 'image/png') {
      return { w: (view[16] << 24 | view[17] << 16 | view[18] << 8 | view[19]) >>> 0, h: (view[20] << 24 | view[21] << 16 | view[22] << 8 | view[23]) >>> 0 }
    } else if (mime === 'image/webp') {
      const fmt = String.fromCharCode(view[12], view[13], view[14])
      if (fmt === 'VP8X') {
        const w = 1 + (view[24] | view[25] << 8 | view[26] << 16)
        const h = 1 + (view[27] | view[28] << 8 | view[29] << 16)
        return { w, h }
      }
      if (fmt === 'VP8 ') return { w: view[26] | view[27] << 8, h: view[28] | view[29] << 8 }
      if (fmt === 'VP8L') {
        const b = view[21] | view[22] << 8 | view[23] << 16 | view[24] << 24
        return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }
      }
    }
  } catch { /* ignore */ }
  return null
}

function report(path) {
  const buf = readFileSync(path).buffer.slice(readFileSync(path).byteOffset, readFileSync(path).byteOffset + readFileSync(path).length)
  const j = glbJson(buf)
  if (!j) { console.log(`${path}: не GLB`); return }
  const imgs = j.images ?? []
  const sizes = []
  for (const im of imgs) {
    if (im.bufferView === undefined) { sizes.push('(внешний файл)'); continue }
    const bv = j.bufferViews[im.bufferView]
    const off = 20 + j.buffers[0].byteLength ? (bv.byteOffset ?? 0) : 0
    const start = (j.json ? 0 : 0) + (bv.byteOffset ?? 0)
    const view = new Uint8Array(buf, 20 + (j.buffers?.[0]?.byteOffset ?? 0) + start, Math.min(bv.byteLength, 64))
    sizes.push(`${im.mimeType ?? '?'} ${JSON.stringify(imgSize(view, im.mimeType))}`)
  }
  const samplers = (j.samplers ?? []).map(s => `${s.magFilter ?? 'dflt(9728? nearest?)'} / ${s.minFilter ?? 'dflt'}`)
  const materials = (j.materials ?? []).map(m => {
    const ext = Object.keys(m.extensions ?? {})
    return `${m.name ?? '?'}${ext.length ? ' ext:' + ext.join(',') : ''}`
  })
  console.log(`${path.split('/').pop()}: images=${imgs.length} [${sizes.join(', ')}]`)
  console.log(`   samplers: ${samplers.length ? samplers.join(' | ') : 'НЕТ (three default: linear+mipmap linear)'}`)
  console.log(`   materials(${materials.length}): ${materials.slice(0, 6).join(', ')}${materials.length > 6 ? ' …' : ''}`)
}

const animDir = '/home/z/my-project/public/models/weapons/anim'
for (const f of readdirSync(animDir).filter(f => f.endsWith('.glb')).sort()) report(`${animDir}/${f}`)
console.log('\n--- REAL_GUN GLB (корень weapons/) ---')
const wDir = '/home/z/my-project/public/models/weapons'
for (const f of readdirSync(wDir).filter(f => f.endsWith('.glb')).sort()) report(`${wDir}/${f}`)

console.log('\n--- FBX: ссылки на текстуры ---')
for (const f of readdirSync(animDir).filter(f => f.endsWith('.fbx')).sort()) {
  const s = readFileSync(`${animDir}/${f}`)
  const str = s.toString('latin1')
  const hits = str.match(/[\w./\\-]+\.(png|jpg|jpeg|tga|bmp|webp)/gi) ?? []
  const hasTextureNode = /Texture|Video|SourceObj.*Texture/i.test(str.slice(0, 20000))
  console.log(`${f}: файловых ссылок=${hits.length}${hits.length ? ' [' + [...new Set(hits)].slice(0, 5).join(', ') + ']' : ''}, FBX-Video/Texture узлы=${hasTextureNode}`)
}
