// v285-диагностика (часть 2): изображения/самплеры/материалы в GLB,
// устойчиво к JSON-хвостам Sketchfab (как trimGlbJsonTail в weapons3d).
import { readFileSync, readdirSync } from 'node:fs'

function glbJson(buf) {
  const dv = new DataView(buf)
  if (dv.getUint32(0, true) !== 0x46546c67) return null
  const len = dv.getUint32(12, true)
  const bytes = new Uint8Array(buf, 20, len)
  // обрезаем хвост: парная '}' на верхнем уровне (учёт строк/эскейпов)
  let depth = 0, end = -1, inStr = false, esc = false
  for (let i = 0; i < bytes.length; i++) {
    const ch = bytes[i]
    if (esc) { esc = false; continue }
    if (ch === 0x5c) { esc = true; continue }
    if (ch === 0x22) { inStr = !inStr; continue }
    if (inStr) continue
    if (ch === 0x7b) depth++
    else if (ch === 0x7d) { depth--; if (depth === 0) { end = i; break } }
  }
  const slice = end >= 0 ? bytes.subarray(0, end + 1) : bytes
  return JSON.parse(new TextDecoder().decode(slice))
}

function imgSize(view, mime) {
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

const ALL = []
function report(path) {
  const f = readFileSync(path)
  const buf = f.buffer.slice(f.byteOffset, f.byteOffset + f.length)
  const j = glbJson(buf)
  if (!j) { console.log(`${path}: не GLB`); return }
  const binStart = 20 + ((j.buffers?.[0]?.byteLength ?? 0) ? Math.ceil((12 + 8 + j.buffers[0].byteLength) / 4) * 4 : 0)
  const imgs = j.images ?? []
  const sizes = []
  for (const im of imgs) {
    if (im.bufferView === undefined) { sizes.push('(внеш.)'); continue }
    const bv = j.bufferViews[im.bufferView]
    const abs = 20 + (j.buffers[0].byteOffset ?? 0) + (bv.byteOffset ?? 0)
    const view = new Uint8Array(buf, abs, Math.min(bv.byteLength, 40))
    sizes.push(`${(im.mimeType ?? '?').replace('image/', '')}:${JSON.stringify(imgSize(view, im.mimeType))}`)
  }
  const samplers = (j.samplers ?? []).map(s => `mag=${s.magFilter ?? 'dflt'} min=${s.minFilter ?? 'dflt'}`)
  const mats = (j.materials ?? []).length
  const exts = new Set()
  for (const m of j.materials ?? []) for (const e of Object.keys(m.extensions ?? {})) exts.add(e)
  const name = path.split('/').pop()
  ALL.push({ name, imgs: imgs.length, sizes, samplers: samplers.join(' | ') || 'НЕТ', mats, exts: [...exts].join(',') || '-' })
}

const animDir = '/home/z/my-project/public/models/weapons/anim'
for (const f of readdirSync(animDir).filter(f => f.endsWith('.glb')).sort()) report(`${animDir}/${f}`)
const wDir = '/home/z/my-project/public/models/weapons'
for (const f of readdirSync(wDir).filter(f => f.endsWith('.glb')).sort()) report(`${wDir}/${f}`)

for (const r of ALL) {
  console.log(`${r.name}: img=${r.imgs} mats=${r.mats} ext=[${r.exts}]`)
  console.log(`   sizes: ${r.sizes.slice(0, 10).join(', ')}${r.sizes.length > 10 ? ` (+${r.sizes.length - 10})` : ''}`)
  console.log(`   samplers: ${r.samplers}`)
}
