// v85_raster2.ts — софт-растер (painter) PROTO и CLONE анимированного
// АК-М: вид сбоку (+X→право=+Z... экран X = +Z, экран Y = +Y) и сверху.
// Показывает, что реально рисует геометрия со скиннингом.
import { buildAnimGunFromFBX } from '../src/lib/game/weapons3d'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import * as THREE from 'three'
import { readFileSync, writeFileSync } from 'fs'
import { deflateSync } from 'zlib'

const W = 512, H = 256

function raster(obj: THREE.Object3D, name: string, eye: 'side' | 'top') {
  obj.updateMatrixWorld(true)
  const mesh = obj.getObjectByName('merged') as THREE.Mesh
  const geo = mesh.geometry
  const pos = geo.attributes.position.array
  const mw = mesh.matrixWorld.elements
  const idx = geo.index ? geo.index.array : null
  const triCount = (idx ? idx.length : pos.length / 3) / 3
  // проекция
  const proj = (x: number, y: number, z: number) => {
    const wx = mw[0] * x + mw[4] * y + mw[8] * z + mw[12]
    const wy = mw[1] * x + mw[5] * y + mw[9] * z + mw[13]
    const wz = mw[2] * x + mw[6] * y + mw[10] * z + mw[14]
    return eye === 'side' ? [wx, wy, wz] : [wx, -wz, wy]
  }
  const tris: { pts: number[][]; depth: number; col: number[] }[] = []
  // цвета вершин
  const colArr = geo.attributes.color?.array
  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx[t * 3] : t * 3, i1 = idx ? idx[t * 3 + 1] : t * 3 + 1, i2 = idx ? idx[t * 3 + 2] : t * 3 + 2
    const p0 = proj(pos[i0 * 3], pos[i0 * 3 + 1], pos[i0 * 3 + 2])
    const p1 = proj(pos[i1 * 3], pos[i1 * 3 + 1], pos[i1 * 3 + 2])
    const p2 = proj(pos[i2 * 3], pos[i2 * 3 + 1], pos[i2 * 3 + 2])
    const c0 = colArr ? [colArr[i0 * 3] * 255, colArr[i0 * 3 + 1] * 255, colArr[i0 * 3 + 2] * 255] : [150, 150, 150]
    tris.push({ pts: [p0, p1, p2], depth: (p0[2] + p1[2] + p2[2]) / 3, col: c0 })
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9
  for (const tr of tris) for (const p of tr.pts) {
    minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0])
    minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1])
  }
  const sx = (maxX - minX) || 1, sy = (maxY - minY) || 1
  const sc = Math.min((W - 30) / sx, (H - 30) / sy)
  const px = (p: number[]) => [
    Math.round((p[0] - minX) * sc + (W - sx * sc) / 2),
    Math.round((p[1] - minY) * sc + (H - sy * sc) / 2),
  ]
  const img = new Uint8Array(W * H * 3).fill(24)
  tris.sort((a, b) => a.depth - b.depth)
  for (const tr of tris) {
    const [x0, y0] = px(tr.pts[0]), [x1, y1] = px(tr.pts[1]), [x2, y2] = px(tr.pts[2])
    const yA = Math.max(0, Math.min(y0, y1, y2)), yB = Math.min(H - 1, Math.max(y0, y1, y2))
    for (let yy = yA; yy <= yB; yy++) {
      const xs: number[] = []
      if ((yy >= y0 && yy < y1) || (yy >= y1 && yy <= y0)) xs.push(x0 + (x1 - x0) * (yy - y0) / (y1 - y0 || 1))
      if ((yy >= y1 && yy < y2) || (yy >= y2 && yy <= y1)) xs.push(x1 + (x2 - x1) * (yy - y1) / (y2 - y1 || 1))
      if ((yy >= y2 && yy < y0) || (yy >= y0 && yy <= y2)) xs.push(x2 + (x0 - x2) * (yy - y2) / (y0 - y2 || 1))
      if (xs.length >= 2) {
        const xa = Math.round(Math.min(...xs)), xb = Math.round(Math.max(...xs))
        for (let xx = Math.max(0, xa); xx <= Math.min(W - 1, xb); xx++) {
          const j = (yy * W + xx) * 3
          img[j] = tr.col[0]; img[j + 1] = tr.col[1]; img[j + 2] = tr.col[2]
        }
      }
    }
  }
  // PNG
  const raw = Buffer.alloc((W * 3 + 1) * H)
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0
    for (let x = 0; x < W; x++) {
      const j = (y * W + x) * 3
      raw[y * (W * 3 + 1) + 1 + x * 3] = img[j]
      raw[y * (W * 3 + 1) + 1 + x * 3 + 1] = img[j + 1]
      raw[y * (W * 3 + 1) + 1 + x * 3 + 2] = img[j + 2]
    }
  }
  const ctab = new Uint32Array(256)
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; ctab[n] = c >>> 0 }
  const crc32 = (buf: Buffer) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = ctab[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
    return Buffer.concat([len, td, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2
  writeFileSync(`/home/z/my-project/download/v85/${name}`, Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]))
  console.log(`${name}: bbox x=[${minX.toFixed(2)}..${maxX.toFixed(2)}] y=[${minY.toFixed(2)}..${maxY.toFixed(2)}] tris=${triCount}`)
}

const buf = readFileSync('/home/z/my-project/public/models/weapons/anim/akm.fbx')
const proto = buildAnimGunFromFBX('akm', new Uint8Array(buf).buffer)!
raster(proto, 'r2_proto_side.png', 'side')
raster(proto, 'r2_proto_top.png', 'top')
const cl = cloneSkinned(proto)
raster(cl, 'r2_clone_side.png', 'side')
raster(cl, 'r2_clone_top.png', 'top')
