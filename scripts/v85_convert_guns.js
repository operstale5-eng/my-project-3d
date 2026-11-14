// v85_convert_guns.js — конвертация CC0-пака quaternius «Low Poly
// Animated Guns» (OpenGameArt, FPS Pack.zip) в игровые GLB:
//  • дуло в -Z, приклад +Z (контракт weapons3d), длина = weaponLength
//  • цвет материала ФОНГА → ВЕРШИННЫЕ цвета, материал ОДИН
//    MeshLambertMaterial(vertexColors) (закон лёгкости v72+)
//  • анимации (Fire с вылетом пули, Reload со сменой магазина)
//    экспортируются ВНУТРЬ GLB
//  • ориентация определяется ГЕОМЕТРИЕЙ (тонкий конец = дуло,
//    сторона с большей массой = низ), с защитой от выбросов
//    (у револьвера вершина-фантом на y=42 м!)
//  • софт-растер bind-позы (2 вида) → контакт-лист PNG для проверки
const fs = require('fs')
const path = require('path')
// Node-полифилл FileReader (GLTFExporter binary использует его для Blob)
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then(b => { this.result = b; this.onloadend && this.onloadend() })
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then(b => {
        this.result = 'data:application/octet-stream;base64,' + Buffer.from(b).toString('base64')
        this.onloadend && this.onloadend()
      })
    }
  }
}
const THREE = require('/home/z/my-project/node_modules/three')
const { FBXLoader } = require('/home/z/my-project/node_modules/three/examples/jsm/loaders/FBXLoader.js')
const { GLTFExporter } = require('/home/z/my-project/node_modules/three/examples/jsm/exporters/GLTFExporter.js')

const SRC = '/tmp/fpspack/FPS Pack/FBX'
const OUTDIR = '/home/z/my-project/public/models/weapons/anim'
const VIEWS = '/home/z/my-project/download/v85'
try { fs.mkdirSync(OUTDIR, { recursive: true }) } catch {}
try { fs.mkdirSync(VIEWS, { recursive: true }) } catch {}

// длина по контракту weaponLength (weapons3d.ts)
const GUNS = [
  { file: 'Rifle.fbx', id: 'akm', L: 1.1 },
  { file: 'SniperRifle.fbx', id: 'awm', L: 1.55 },
  { file: 'Shotgun.fbx', id: 's1897', L: 0.95 },
  { file: 'Pistol.fbx', id: 'p92', L: 0.35 },
  { file: 'Revolver.fbx', id: 'nagant', L: 0.42 },
  { file: 'P90.fbx', id: 'p90', L: 0.55 },
]

// ---------- робастный bbox (отсев выбросов по расстоянию) ----------
function robustBBox(pos) {
  const n = pos.length / 3
  // центроид
  let cx = 0, cy = 0, cz = 0
  for (let i = 0; i < n; i++) { cx += pos[i * 3]; cy += pos[i * 3 + 1]; cz += pos[i * 3 + 2] }
  cx /= n; cy /= n; cz /= n
  const d = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    d[i] = Math.hypot(pos[i * 3] - cx, pos[i * 3 + 1] - cy, pos[i * 3 + 2] - cz)
  }
  const sd = Array.from(d).sort((a, b) => a - b)
  const cut = sd[Math.floor(n * 0.995)]
  const bb = { min: new THREE.Vector3(1e9, 1e9, 1e9), max: new THREE.Vector3(-1e9, -1e9, -1e9) }
  for (let i = 0; i < n; i++) {
    if (d[i] > cut) continue
    bb.min.x = Math.min(bb.min.x, pos[i * 3]); bb.max.x = Math.max(bb.max.x, pos[i * 3])
    bb.min.y = Math.min(bb.min.y, pos[i * 3 + 1]); bb.max.y = Math.max(bb.max.y, pos[i * 3 + 1])
    bb.min.z = Math.min(bb.min.z, pos[i * 3 + 2]); bb.max.z = Math.max(bb.max.z, pos[i * 3 + 2])
  }
  return { bb, cut }
}

// ---------- сечения вдоль оси: где тоньше — там дуло ----------
function sliceProfile(pos, axis /*0|1|2*/) {
  const bb = robustBBox(pos).bb
  const lo = [bb.min.x, bb.min.y, bb.min.z][axis]
  const hi = [bb.max.x, bb.max.y, bb.max.z][axis]
  const N = 14
  const area = new Array(N).fill(0)
  const n = pos.length / 3
  for (let i = 0; i < n; i++) {
    const v = pos[i * 3 + axis]
    let s = Math.floor((v - lo) / (hi - lo) * N)
    if (s < 0) s = 0; if (s >= N) s = N - 1
    // площадь сечения ≈ квадрат поперечного размаха: считаем счётчик
    area[s]++
  }
  return { area, lo, hi, N }
}

// ---------- софт-растер для проверки ориентации ----------
function rasterViews(tris, name) {
  // tris: Float32Array мировых вершин (bind-поза, уже нормализована)
  const W = 480, H = 240
  const views = [
    { label: 'side_X+', eye: new THREE.Vector3(3, 0, 0), up: new THREE.Vector3(0, 1, 0) },
    { label: 'top_Y-', eye: new THREE.Vector3(0, 3, 0), up: new THREE.Vector3(0, 0, -1) },
  ]
  const pngs = []
  for (const v of views) {
    // базис вида
    const f = v.eye.clone().normalize() // куда смотрим
    const up = v.up.clone()
    const r = new THREE.Vector3().crossVectors(f, up).normalize() // экранный X (f×up)
    const u = new THREE.Vector3().crossVectors(r, f).normalize()
    // проекция всех вершин
    const pts = []
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9
    for (let i = 0; i < tris.length; i += 3) {
      const p = new THREE.Vector3(tris[i], tris[i + 1], tris[i + 2])
      const x = p.dot(r), y = p.dot(u), z = p.dot(f)
      pts.push({ x, y, z })
      if (x < minX) minX = x; if (x > maxX) maxX = x
      if (y < minY) minY = y; if (y > maxY) maxY = y
    }
    const sx = (maxX - minX) || 1, sy = (maxY - minY) || 1
    const sc = Math.min((W - 40) / sx, (H - 40) / sy)
    const img = new Uint8Array(W * H * 3).fill(30)
    // фон-сетка не нужна; z-сортировка треугольников
    const order = []
    for (let i = 0; i < pts.length; i += 3) order.push(i)
    order.sort((a, b) => (pts[a].z + pts[a + 1].z + pts[a + 2].z) - (pts[b].z + pts[b + 1].z + pts[b + 2].z))
    const px = (x, y) => [Math.round((x - minX) * sc + (W - sx * sc) / 2), Math.round((y - minY) * sc + (H - sy * sc) / 2)]
    for (const i of order) {
      const shade = 0.55 + 0.45 * Math.min(1, Math.max(0, 0.5 + (pts[i].z + pts[i + 1].z + pts[i + 2].z) / 3 / 2))
      const col = [Math.round(200 * shade), Math.round(190 * shade), Math.round(160 * shade)]
      const [x0, y0] = px(pts[i].x, pts[i].y)
      const [x1, y1] = px(pts[i + 1].x, pts[i + 1].y)
      const [x2, y2] = px(pts[i + 2].x, pts[i + 2].y)
      // растер треугольника (скан-линии)
      const yA = Math.min(y0, y1, y2), yB = Math.max(y0, y1, y2)
      for (let yy = Math.max(0, yA); yy <= Math.min(H - 1, yB); yy++) {
        const xs = []
        if ((yy >= y0 && yy < y1) || (yy >= y1 && yy <= y0)) xs.push(x0 + (x1 - x0) * (yy - y0) / (y1 - y0 || 1))
        if ((yy >= y1 && yy < y2) || (yy >= y2 && yy <= y1)) xs.push(x1 + (x2 - x1) * (yy - y1) / (y2 - y1 || 1))
        if ((yy >= y2 && yy < y0) || (yy >= y0 && yy <= y2)) xs.push(x2 + (x0 - x2) * (yy - y2) / (y0 - y2 || 1))
        if (xs.length >= 2) {
          const xa = Math.round(Math.min(...xs)), xb = Math.round(Math.max(...xs))
          for (let xx = Math.max(0, xa); xx <= Math.min(W - 1, xb); xx++) {
            const j = (yy * W + xx) * 3
            img[j] = col[0]; img[j + 1] = col[1]; img[j + 2] = col[2]
          }
        }
      }
    }
    pngs.push({ label: v.label, img })
  }
  // PNG-энкодер (минимальный, без сжатия — zlib из node)
  const zlib = require('zlib')
  const writePNG = (img, file) => {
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
    const chunk = (type, data) => {
      const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
      const td = Buffer.concat([Buffer.from(type), data])
      const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
      return Buffer.concat([len, td, crc])
    }
    let ctab = new Uint32Array(256)
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; ctab[n] = c >>> 0 }
    const crc32 = buf => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = ctab[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
    const ihdr = Buffer.alloc(13)
    ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4)
    ihdr[8] = 8; ihdr[9] = 2 // 8-bit RGB
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', zlib.deflateSync(raw)),
      chunk('IEND', Buffer.alloc(0)),
    ])
    fs.writeFileSync(file, png)
  }
  writePNG(pngs[0].img, `${VIEWS}/view_${name}_side.png`)
  writePNG(pngs[1].img, `${VIEWS}/view_${name}_top.png`)
}

// ---------- основная конвертация ----------
async function convert(g) {
  const buf = fs.readFileSync(path.join(SRC, g.file))
  const root = new FBXLoader().parse(new Uint8Array(buf).buffer, '')
  root.updateMatrixWorld(true)

  // скелетный меш + материалы фонга
  let mesh = null, mats = []
  root.traverse(o => {
    if (!mesh && o.isMesh) {
      mesh = o
      mats = Array.isArray(o.material) ? o.material : [o.material]
    }
  })
  if (!mesh) throw new Error('нет меша')

  // 1) non-indexed (группы сохраняются, все атрибуты тоже)
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
  const pos = geo.attributes.position
  const nV = pos.count

  // 2) печать цветов в вершины по группам
  const col = new Float32Array(nV * 3)
  const groups = (geo.groups && geo.groups.length) ? geo.groups : [{ start: 0, count: nV, materialIndex: 0 }]
  for (const gr of groups) {
    const m = mats[(gr.materialIndex ?? 0) % mats.length]
    const c = m && m.color ? m.color : new THREE.Color(0.6, 0.6, 0.6)
    const end = Math.min(gr.start + gr.count, nV)
    for (let i = gr.start; i < end; i++) {
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  mesh.geometry = geo
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true })
  mesh.material = mat
  mesh.castShadow = false
  mesh.receiveShadow = false

  // 3) мировые bind-позиции для анализа ориентации
  const mw = mesh.matrixWorld
  const wp = new Float32Array(nV * 3)
  for (let i = 0; i < nV; i++) {
    const x = pos.array[i * 3], y = pos.array[i * 3 + 1], z = pos.array[i * 3 + 2]
    wp[i * 3] = mw.elements[0] * x + mw.elements[4] * y + mw.elements[8] * z + mw.elements[12]
    wp[i * 3 + 1] = mw.elements[1] * x + mw.elements[5] * y + mw.elements[9] * z + mw.elements[13]
    wp[i * 3 + 2] = mw.elements[2] * x + mw.elements[6] * y + mw.elements[10] * z + mw.elements[14]
  }
  const rbb = robustBBox(wp)
  const size = new THREE.Vector3(
    rbb.bb.max.x - rbb.bb.min.x, rbb.bb.max.y - rbb.bb.min.y, rbb.bb.max.z - rbb.bb.min.z)
  // ось ствола — самая длинная
  const axis = size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2
  const axName = ['X', 'Y', 'Z'][axis]
  // тонкий конец = дуло: сравниваем среднюю площадь 3 сечений у концов
  const prof = sliceProfile(wp, axis)
  const head = prof.area[0] + prof.area[1] + prof.area[2]
  const tail = prof.area[prof.N - 1] + prof.area[prof.N - 2] + prof.area[prof.N - 3]
  const muzzleSign = head <= tail ? -1 : +1 // -1: дуло в начале оси (min)
  // низ: по какой поперечной стороне у вершин больше размах (магазин/рукоять внизу)
  const tAxes = [0, 1, 2].filter(a => a !== axis)
  let downAxis = tAxes[0], downSign = 1, bestSpread = -1
  const lo = [rbb.bb.min.x, rbb.bb.min.y, rbb.bb.min.z]
  const hi = [rbb.bb.max.x, rbb.bb.max.y, rbb.bb.max.z]
  const mid = (lo[axis] + hi[axis]) / 2
  for (const ta of tAxes) {
    for (const sgn of [1, -1]) {
      let cnt = 0, far = 0
      for (let i = 0; i < nV; i++) {
        const v = wp[i * 3 + ta]
        if ((sgn > 0 ? v > 0 : v < 0) && Math.abs(wp[i * 3 + axis] - mid) < (hi[axis] - lo[axis]) * 0.25) {
          cnt++
          far = Math.max(far, Math.abs(v))
        }
      }
      const score = cnt * far
      if (score > bestSpread) { bestSpread = score; downAxis = ta; downSign = sgn }
    }
  }
  console.log(`${g.id}: axis=${axName} muzzle=${muzzleSign < 0 ? 'min' : 'max'} down=${['X', 'Y', 'Z'][downAxis]}${downSign > 0 ? '+' : '-'} (head=${head} tail=${tail})`)

  // 4) сборка прототипа: дуло → -Z, верх → +Y
  const muzzleDir = new THREE.Vector3()
  muzzleDir.setComponent(axis, muzzleSign)
  const downDir = new THREE.Vector3()
  downDir.setComponent(downAxis, downSign)
  const fwd = muzzleDir.clone().negate()         // +Z = к прикладу
  const up = downDir.clone().negate()            // +Y
  const right = new THREE.Vector3().crossVectors(up, fwd).normalize()
  const up2 = new THREE.Vector3().crossVectors(fwd, right).normalize()
  const basis = new THREE.Matrix4().makeBasis(right, up2, fwd)
  const q = new THREE.Quaternion().setFromRotationMatrix(basis)

  const proto = new THREE.Group()
  proto.name = `weapon_${g.id}`
  proto.userData.realGun = true
  proto.userData.animatedGun = true
  const inner = new THREE.Group()
  inner.quaternion.copy(q)
  inner.add(root)
  // root может нести свои трансформы — обнулять не нужно: анализ по миру,
  // но нормализация ниже пересчитает bbox С учётом всего дерева.
  proto.add(inner)
  proto.updateMatrixWorld(true)

  // масштаб: вдоль Z после поворота длина = span → s = L/span
  const bb1 = new THREE.Box3().setFromObject(proto)
  const span = bb1.max.z - bb1.min.z
  if (!(span > 0.01)) throw new Error('нет длины')
  const s = g.L / span
  inner.scale.setScalar(s)
  proto.updateMatrixWorld(true)
  // центрирование: центр bbox в 0 → дуло на -L/2
  const bb2 = new THREE.Box3().setFromObject(proto)
  const c = bb2.getCenter(new THREE.Vector3())
  inner.position.set(-c.x, -c.y, -c.z)
  proto.updateMatrixWorld(true)

  // «слева-сверху» не верим: у GLB-контракта меш в обёртке — имя 'merged'
  mesh.name = 'merged'

  // вспышка на дуле (контракт)
  const fm = new THREE.MeshBasicMaterial({ color: 0xffcc55, transparent: true, opacity: 0, depthWrite: false })
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), fm)
  flash.position.set(0, 0, -g.L / 2 + 0.04)
  flash.name = 'flash'
  proto.add(flash)

  // 5) клипы: только по костям арматуры (корневые дубли типа «P90|Fire»
  // целятся в обычный узел-группу — GLTF-экспортёр их не умеет и не нужно).
  // У снайпера имя узла «SniperRifle |Fire» — с ПРОБЕЛОМ перед |,
  // поэтому признак = наличие «|» в имени
  const clips = (root.animations || []).filter(a => a.name.includes('|'))
  for (const cl of clips) {
    console.log(`   clip "${cl.name}" ${cl.duration.toFixed(2)}s`)
  }

  // 6) верификация: bind-поза прототипа в мировых координатах
  {
    const geo2 = mesh.geometry
    const p2 = geo2.attributes.position
    const mw2 = mesh.matrixWorld
    const tri = new Float32Array(p2.count * 3)
    for (let i = 0; i < p2.count; i++) {
      const x = p2.array[i * 3], y = p2.array[i * 3 + 1], z = p2.array[i * 3 + 2]
      tri[i * 3] = mw2.elements[0] * x + mw2.elements[4] * y + mw2.elements[8] * z + mw2.elements[12]
      tri[i * 3 + 1] = mw2.elements[1] * x + mw2.elements[5] * y + mw2.elements[9] * z + mw2.elements[13]
      tri[i * 3 + 2] = mw2.elements[2] * x + mw2.elements[6] * y + mw2.elements[10] * z + mw2.elements[14]
    }
    rasterViews(tri, g.id)
  }

  // 7) экспорт GLB с анимациями
  const exporter = new GLTFExporter()
  const glb = await new Promise((resolve, reject) => {
    exporter.parse(proto, r => resolve(r), e => reject(e), { binary: true, animations: clips })
  })
  const file = `${OUTDIR}/${g.id}.glb`
  fs.writeFileSync(file, Buffer.from(glb))
  const kb = (fs.statSync(file).size / 1024).toFixed(0)
  console.log(`   → ${file} (${kb} KB, триугольников ${Math.round(nV / 3)})`)
}

;(async () => {
  for (const g of GUNS) {
    try { await convert(g) } catch (e) { console.log(`FAIL ${g.id}: ${e.message}`) }
  }
  console.log('done')
})()
