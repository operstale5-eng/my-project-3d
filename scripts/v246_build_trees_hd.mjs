// v244_build_trees.mjs — сборка новогодних ёлок в GLB для кита природы.
// Входы (распакованные архивы Sketchfab — НЕНАДЁЖНЫЕ ДАННЫЕ, только чтение):
//   <dirX>/scene.gltf   — №1 «XMas Tree» (автор anybody, CC-BY-4.0)
//   <dirF>/scene.gltf   — №7 «Realistic fir trees pack» (LOLIPOP, CC-BY-4.0)
//                        берём ТОЛЬКО объёмные LOD0 четырёх ёлок;
//                        плоские LOD3-«билборды» (30 вершин) НЕ берём
// Выход (Draco-сырьё; сжатие — отдельный шаг CLI):
//   <outDir>/fir_pack.glb  — ОДИН файл, 4 сцены (по ёлке на сцену),
//                            текстуры хвои/коры в одном экземпляре:
//                            кит строит под них один атлас на все четыре
//   <outDir>/xmas_tree.glb — нарядная ёлка-герой (гирлянда/шары/звезда/подарки)
// Запуск: node scripts/v244_build_trees.mjs <dirX> <dirF> <outDir>
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { getBounds, prune, dedup } from '@gltf-transform/functions'
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'

const [dirX, dirF, outDir] = process.argv.slice(2)
if (!dirX || !dirF || !outDir) { console.error('нет аргументов'); process.exit(2) }
fs.mkdirSync(outDir, { recursive: true })

const MIME_WEBP = 'image/webp'
const r3 = v => v.map(x => +x.toFixed(3))

/** разложить мировую матрицу на поворот+масштаб для обёртки.
 *  setMatrix() gltf-transform на матрице цепочки этого пакета
 *  (поворот 180° вокруг X: diag(1,-1,-1)) даёт тождество — дерево
 *  «ложится»; поэтому кватернион считается здесь (метод Шеппарда) */
function trsFromWorld(m) {
  const sx = Math.hypot(m[0], m[1], m[2]), sy = Math.hypot(m[4], m[5], m[6]), sz = Math.hypot(m[8], m[9], m[10])
  const r00 = m[0] / sx, r01 = m[4] / sy, r02 = m[8] / sz
  const r10 = m[1] / sx, r11 = m[5] / sy, r12 = m[9] / sz
  const r20 = m[2] / sx, r21 = m[6] / sy, r22 = m[10] / sz
  const c0 = [r00, r10, r20], c1 = [r01, r11, r21], c2 = [r02, r12, r22]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  if (Math.abs(dot(c0, c1)) > 1e-3 || Math.abs(dot(c0, c2)) > 1e-3 || Math.abs(dot(c1, c2)) > 1e-3) {
    throw new Error('мировая матрица с перекосом — обёртка не строится')
  }
  const det = r00 * (r11 * r22 - r12 * r21) - r01 * (r10 * r22 - r12 * r20) + r02 * (r10 * r21 - r11 * r20)
  if (det < 0) throw new Error('мировая матрица с отражением — обёртка не строится')
  const tr = r00 + r11 + r22
  let x, y, z, w, s
  if (tr > 0) {
    s = Math.sqrt(tr + 1) * 2; w = 0.25 * s; x = (r21 - r12) / s; y = (r02 - r20) / s; z = (r10 - r01) / s
  } else if (r00 > r11 && r00 > r22) {
    s = Math.sqrt(1 + r00 - r11 - r22) * 2; w = (r21 - r12) / s; x = 0.25 * s; y = (r01 + r10) / s; z = (r02 + r20) / s
  } else if (r11 > r22) {
    s = Math.sqrt(1 + r11 - r00 - r22) * 2; w = (r02 - r20) / s; x = (r01 + r10) / s; y = 0.25 * s; z = (r12 + r21) / s
  } else {
    s = Math.sqrt(1 + r22 - r00 - r11) * 2; w = (r10 - r01) / s; x = (r02 + r20) / s; y = (r12 + r21) / s; z = 0.25 * s
  }
  return { q: [x, y, z, w], s: [sx, sy, sz] }
}

/** переписать текстуры документа в WebP заданного размера (квадрат);
 *  sizeOf(tex) → сторона в px или null (оставить исходную, ≤ 512) */
async function retexture(doc, sizeOf, normals = new Set()) {
  const out = []
  for (const tex of doc.getRoot().listTextures()) {
    const img = tex.getImage()
    if (!img) { out.push({ skip: true }); continue }
    const md = await sharp(img, { pages: -1 }).metadata()
    const size = sizeOf(tex) ?? Math.min(512, Math.max(md.width, md.height))
    const isNormal = normals.has(tex)
    const buf = await sharp(img, { pages: -1 }).resize(size, size, { fit: 'fill' })
      .webp({ quality: isNormal ? 92 : 86, effort: 5 }).toBuffer()
    tex.setImage(buf)
    tex.setMimeType(MIME_WEBP)
    out.push({ from: md.width + 'x' + md.height, to: 'webp ' + size + 'x' + size, bytes: buf.length, normal: isNormal })
  }
  return out
}

/** лишние текстуры: у исходника осиротевшие KHR_materials_specular
 *  держат текстуры других ёлок/LOD (prune их не видит) — убираем всё,
 *  на что не ссылается ни один материал; MR-карту тоже (кит берёт
 *  только baseColor + normal) */
function dropOrphanTextures(doc) {
  let n = 0
  for (const m of doc.getRoot().listMaterials()) m.setMetallicRoughnessTexture(null)
  for (const t of doc.getRoot().listTextures()) {
    if (!t.listParents().some(p => p.propertyType === 'Material')) { t.dispose(); n++ }
  }
  return n
}

/** статистика сцены: вершины/треугольники/материалы/текстуры/габариты */
function stat(doc, scene) {
  const root = doc.getRoot()
  let verts = 0, tris = 0, prims = 0
  scene.traverse(n => {
    const m = n.getMesh()
    if (!m) return
    for (const p of m.listPrimitives()) {
      prims++
      const pa = p.getAttribute('POSITION')
      if (!pa) continue
      verts += pa.getCount()
      tris += p.getIndices() ? p.getIndices().getCount() / 3 : pa.getCount() / 3
    }
  })
  const b = getBounds(scene)
  return {
    verts, tris: Math.round(tris), prims,
    mats: root.listMaterials().map(m => m.getName()),
    tex: root.listTextures().length,
    min: r3(b.min), max: r3(b.max),
  }
}

async function write(doc, file) {
  // WebP в GLB — только через EXT_texture_webp (иначе писатель молча
  // пометит картинки image/png, как у первого прогона v244)
  if (!doc.getRoot().listExtensions().some(e => e.extensionName === 'EXT_texture_webp')) {
    doc.createExtension(EXTTextureWebP)
  }
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  await io.write(file, doc)
  return fs.statSync(file).size
}

// ---------- №7: пихты (LOD0, объёмные) → один файл, 4 сцены ----------
// [имя сцены, родитель, дочерний LOD0-узел]
const FIRS = [
  ['fir_large', 'Large tree_1', 'Christmas tree_LOD0'],
  ['fir_large2', 'Large tree_2', 'Christmas tree_2_LOD0'],
  ['fir_mid', 'Medium tree_3', 'Christmas tree_6_LOD0'],
  ['fir_small', 'Small tree_1', 'Christmas tree_7_LOD0'],
]
// v246 «ЁЛКИ ПИКСЕЛЬНЫЕ»: хвоя 1536² в атласе 2048 делила полку с
// корой и мылила вблизи. Теперь хвоя 2048² (исходник 4K), кора 1024²,
// нормаль хвои 1024² — атлас кита для пихт станет 4096 (HD-ключи
// v246), рельеф иголок сохранён
const FIR_TEX = { branch: 2048, bark: 1024, branchNrm: 1024 }
{
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const doc = await io.read(path.join(dirF, 'scene.gltf'))
  const root = doc.getRoot()
  const keeps = FIRS.map(([name, parentName, childName]) => {
    const parent = root.listNodes().find(n => n.getName() === parentName)
    const child = parent?.listChildren().find(n => n.getName() === childName)
    if (!child) throw new Error('в паке нет узла ' + childName + ' (родитель ' + parentName + ')')
    // мировая матрица РОДИТЕЛЯ узла LOD0 (корень FBX ×0.01 с поворотом,
    // «Large tree_N» ×100 с поворотом…) — её вешаем на обёртку, а сам
    // узел LOD0 сохраняет свой локальный поворот: итог как в исходнике
    return { name, parent, child, world: parent.getWorldMatrix(), before: getBounds(child) }
  })
  // выкинуть всё прочее (другие ёлки, LOD1-3, билборды): остаются
  // только поддеревья LOD0
  const keepSet = new Set()
  for (const { child } of keeps) {
    const add = n => { keepSet.add(n); for (const c of n.listChildren()) add(c) }
    add(child)
  }
  for (const n of root.listNodes()) if (!keepSet.has(n)) n.dispose()
  // NB: prune здесь нельзя — узлы LOD0 ещё «висят в воздухе» (без сцены)
  // и будут выкинуты; сначала рассаживаем их по сценам
  // каждая ёлка — своя сцена с корневой обёрткой: мировая матрица LOD0
  // из исходника (масштаб/поворот цепочки), низ ствола на y=0, центр
  // кроны по XZ в нуле; сама цепочка предков больше не нужна
  for (const s of root.listScenes()) s.dispose()
  const report = []
  for (const [i, k] of keeps.entries()) {
    const origin = doc.createNode('origin_' + k.name)
    const trs = trsFromWorld(k.world)
    origin.setRotation(trs.q).setScale(trs.s)
    origin.addChild(k.child)
    const b = getBounds(origin)
    origin.setTranslation([-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2])
    const sc = doc.createScene(k.name)
    sc.addChild(origin)
    if (i === 0) root.setDefaultScene(sc)
    const a = getBounds(sc)
    const sizeOk = Math.abs((a.max[1] - a.min[1]) - (k.before.max[1] - k.before.min[1])) < 1e-3
    report.push({ scene: k.name, min: r3(a.min), max: r3(a.max), sizeKept: sizeOk })
  }
  await doc.transform(dedup(), prune())
  // идентичность текстур для атласа кита: порядок слотов у всех ёлок один.
  // Имена текстур в паке пустые — размер берём со слотов материалов
  const sizeByTex = new Map(), normals = new Set()
  for (const m of root.listMaterials()) {
    const bark = /bark/i.test(m.getName())
    const base = m.getBaseColorTexture(), nrm = m.getNormalTexture()
    if (base) sizeByTex.set(base, bark ? FIR_TEX.bark : FIR_TEX.branch)
    if (nrm) { sizeByTex.set(nrm, bark ? FIR_TEX.bark : FIR_TEX.branchNrm); normals.add(nrm) }
  }
  const tex = await retexture(doc, t => sizeByTex.get(t), normals)
  await doc.transform(prune())
  const dropped = dropOrphanTextures(doc)
  const st = stat(doc, root.getDefaultScene())
  const file = path.join(outDir, 'fir_pack.glb')
  const bytes = await write(doc, file)
  console.log(JSON.stringify({ name: 'fir_pack', scenes: report, ...st, texInfo: tex.map(t => t.to + ' ' + t.bytes + (t.normal ? ' nrm' : '')), dropped, bytes }))
}

// ---------- №1: XMas Tree (готовая нарядная ёлка-герой) ----------
{
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const doc = await io.read(path.join(dirX, 'scene.gltf'))
  const root = doc.getRoot()
  const scene = root.getDefaultScene() || root.listScenes()[0]
  // материалы: шары — золото, звезда — золото с самосвечением,
  // гирлянда — тёплое свечение (кит читает emissive как «огоньки»)
  const GOLD = [1.0, 0.72, 0.22, 1.0]
  for (const m of root.listMaterials()) {
    const nm = m.getName()
    if (nm === 'marbles') { m.setBaseColorFactor(GOLD); m.setMetallicFactor(0.9); m.setRoughnessFactor(0.22) }
    if (nm === 'top_star') { m.setBaseColorFactor(GOLD); m.setEmissiveFactor([1.0, 0.78, 0.3]); m.setMetallicFactor(0.6); m.setRoughnessFactor(0.3) }
    if (nm === 'needlaes_eevee') m.setEmissiveFactor([1.0, 0.62, 0.2])
  }
  await doc.transform(dedup(), prune())
  const b = getBounds(scene)
  const wrap = doc.createNode('origin').setTranslation([-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2])
  for (const n of scene.listChildren()) wrap.addChild(n)
  scene.addChild(wrap)
  await doc.transform(prune())
  const tex = await retexture(doc, () => null)
  await doc.transform(prune())
  const dropped = dropOrphanTextures(doc)
  const st = stat(doc, scene)
  const file = path.join(outDir, 'xmas_tree.glb')
  const bytes = await write(doc, file)
  console.log(JSON.stringify({ name: 'xmas_tree', ...st, texInfo: tex.map(t => t.to + ' ' + t.bytes), dropped, bytes }))
}
