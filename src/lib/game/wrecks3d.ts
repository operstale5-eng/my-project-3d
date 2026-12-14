// ============================================================
// wrecks3d.ts — v222 «БИТЫЕ МАШИНЫ»: фоновые развалины как
// СКАЧАННЫЕ raw-scan модели (Sketchfab CC-BY → рехостинг
// Objaverse-HF, uid совпадают — тот же канал, что парк машин
// игрока и природа v173). БЕЗ клонов jeep/pickup из автопарка.
//
// ЗАЧЕМ: репорт юзера — «фоновые машины не должны быть как клоны
// наших, а скачать битые непригодные для использования машины
// по графике как наши, но не в прямом смысле». Раньше развалины
// строились buildVehicleModel('jeep'|'pickup') — тот же GLB, что
// у ездящих машин, только перекрашенный в уголь: «клоны наших».
// Теперь 5 настоящих raw-scan развалин (Destroyed Car 01/03/06/07,
// Destroyed Cars) — фотограмметрия, как парк, но ДРУГИЕ машины.
//
// Нормализация — как у парка (v161 «КАК СКАЧАЛ»):
//  • bbox-пивот: центр XZ, низ на 0;
//  • масштаб по целевой длине (targetL, м) — сканы в сантиметрах;
//  • материал — родной PBR автора (MeshStandardMaterial), текстуры
//    уже WebP ≤2048 на этапе сжатия Draco (v222).
// Коллизии/свет: колайдер — бокс по bbox, castShadow=true.
// ============================================================
import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'

export interface WreckProto {
  parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]
  size: THREE.Vector3      // bbox после нормализации (м)
  targetL: number          // фактическая длина после масштаба (м)
}

const WRECK_FILES: Record<string, string> = {
  wreck_sedan_burnt: 'wreck_sedan_burnt.glb',     // Destroyed Car 07 (Raw Scan)
  wreck_hatch_rusted: 'wreck_hatch_rusted.glb',   // Destroyed Car 03 (Raw Scan)
  wreck_sedan_flat: 'wreck_sedan_flat.glb',       // Destroyed Car 1 (Raw Scan)
  // v228: wreck_pair_stack («Destroyed Cars») УДАЛЁН по репорту
  // «удали эту текстуру»: скан внутри содержит ЦЕЛУЮ СВАЛКУ из
  // 10-20 корпусов (VLM по рендеру), а не «пару машин» — как
  // одна развалина он выглядел гигантской кучей у деревень
  // (скрин юзера: Луговое). Файл GLB удалён из public/models.
  wreck_sedan_crushed: 'wreck_sedan_crushed.glb', // Destroyed Car 06 (Raw Scan)
}

/** v222: целевая длина/ширина каждой развалины в метрах (по типажу
 *  легковушки; сканы — сантиметры, масштаб честный по bbox) */
const WRECK_TARGET: Record<string, number> = {
  wreck_sedan_burnt: 4.4,
  wreck_hatch_rusted: 4.1,
  wreck_sedan_flat: 4.2,
  // v228: pair_stack удалён (см. WRECK_FILES)
  wreck_sedan_crushed: 4.3,
}

const protos = new Map<string, WreckProto>()
let wreckPromise: Promise<boolean> | null = null
const wreckCbs: (() => void)[] = []

export function wrecksReady(): boolean { return protos.size > 0 }
export function onWrecksLoaded(cb: () => void): void {
  if (wrecksReady()) { cb(); return }
  wreckCbs.push(cb)
}

export function loadWrecks(): Promise<boolean> {
  if (wreckPromise) return wreckPromise
  if (typeof window === 'undefined') { wreckPromise = Promise.resolve(false); return wreckPromise }
  wreckPromise = (async () => {
    const L = getGLTFLoader()
    const kinds = Object.keys(WRECK_FILES)
    const results = await Promise.allSettled(kinds.map(k =>
      L.loadAsync('/models/wrecks/' + WRECK_FILES[k]).then(g => ({ k, g }))))
    let ok = 0
    for (const r of results) {
      if (r.status !== 'fulfilled') { console.warn('[wrecks3d] load fail', (r.reason as Error)?.message?.slice(0, 80)); continue }
      try {
        const { k, g } = r.value
        const parts: WreckProto['parts'] = []
        g.scene.updateMatrixWorld(true)
        g.scene.traverse(o => {
          const m = o as THREE.Mesh
          if (!(m as unknown as { isMesh?: boolean }).isMesh) return
          const geo = (m.geometry as THREE.BufferGeometry).clone().applyMatrix4(m.matrixWorld)
          const mat = m.material as THREE.Material
          if (!geo.attributes.position || geo.attributes.position.count < 50) return
          if (!geo.attributes.normal) geo.computeVertexNormals()
          parts.push({ geo, mat })
        })
        if (!parts.length) { console.warn('[wrecks3d] no meshes in', k); continue }

        // v224 ФИКС «СЕРОЕ ПЯТНО-ТЕКСТУРА» (репорт: «на 2 скриншоте
        // нужно удалить эту текстуру»): фотоскан захватил ЗЕМЛЮ, на
        // которой лежали машины (на скрине юзера — серая плита с
        // рваными краями под кучей кузовов у Приморска). Диагностика
        // v224_render (гистограмма Y): pair_stack — 62.6% вершин в
        // нижних 25 см; рендер+VLM подтвердил «серое пятно с рваными
        // краями больше следа машины» на газоне. ЛЕЧЕНИЕ: вырезаем
        // из геометрии «землю» — треугольники НИЖЕ 18% высоты bbox И
        // горизонтальные (|ny|>0.75): плоскость грунта. Кузов/колёса
        // отвесны, случайно наклонные детали не задеваем.
        {
          const bb0 = new THREE.Box3()
          for (const p of parts) { p.geo.computeBoundingBox(); bb0.union(p.geo.boundingBox!) }
          const H0 = Math.max(0.01, bb0.max.y - bb0.min.y)
          const yCut = bb0.min.y + 0.18 * H0
          for (const p of parts) {
            const geo = p.geo
            const pos = geo.attributes.position as THREE.BufferAttribute
            const nor = geo.attributes.normal as THREE.BufferAttribute
            const idx = geo.index
            const triCount = idx ? idx.count / 3 : pos.count / 3
            if (triCount < 10) continue
            const keep: number[] = []
            for (let t = 0; t < triCount; t++) {
              const i0 = idx ? idx.getX(t * 3) : t * 3
              const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1
              const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
              const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3
              const ny = (nor.getY(i0) + nor.getY(i1) + nor.getY(i2)) / 3
              if (!(cy < yCut && Math.abs(ny) > 0.75)) keep.push(i0, i1, i2)
            }
            const cut = triCount - keep.length / 3
            if (cut > 0 && keep.length >= 30) {
              geo.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1))
              console.log(`[wrecks3d] v224 ${k}: вырезана земля ${cut} трис из ${triCount} (${(100 * cut / triCount).toFixed(1)}%)`)
            }
          }
        }
        // v161-нормализация: пивот (центр XZ, низ Y=0), масштаб по targetL
        const bb = new THREE.Box3()
        for (const p of parts) { p.geo.computeBoundingBox(); bb.union(p.geo.boundingBox!) }
        const rawSize = bb.getSize(new THREE.Vector3())
        // v223 ФИКС «НЕКОТОРЫЕ ФОНОВЫЕ МАШИНЫ МАЛЕНЬКИЕ»: масштаб шёл
        // только по длине (max(x,z) bbox). У битых raw-scan сканы
        // «распластаны» (высота кузова в сырых единицах 7-8 при
        // длине 25-30) → масштаб по длине давал ЛИЛИПУТОВ:
        // live-замер v223: sedan_flat H=0.95 м, pair_stack H=0.78 м
        // (ниже крыши настоящей). Решение: ДВЕ опоры и максимум:
        //  (а) длина: targetL по max(x,z) — как v222;
        //  (б) высота: ЧЕСТНАЯ целевая высота по типажу битой
        //      машины (крыша осела после аварии/пожара, но машина
        //      не блин): обгорелая 1.9, ржавый хэтч 1.5, плоская
        //      1.25, пара кучей 1.05 (скан сам плашмя — из него
        //      не сделать стопку без искажения), смятая 1.35.
        // Ограничение: итоговая длина ≤ 1.3·targetL (не автобус).
        const WRECK_HTARGET: Record<string, number> = {
          wreck_sedan_burnt: 1.90,
          wreck_hatch_rusted: 1.50,
          wreck_sedan_flat: 1.25,
          // v228: pair_stack удалён (см. WRECK_FILES)
          wreck_sedan_crushed: 1.35,
        }
        // Опора-1 (длина): как v222
        const rawL = Math.max(rawSize.x, rawSize.z)
        const kByL = (WRECK_TARGET[k] || 4.2) / Math.max(0.01, rawL)
        // Опора-2 (высота): целевая H / сырая H
        const targetH = WRECK_HTARGET[k] ?? 1.4
        const kByH = targetH / Math.max(0.01, rawSize.y)
        // берём БОЛЬШИЙ (не уменьшаем кузов ниже правды), затем
        // ограничиваем длину (не автобус)
        let k2 = Math.max(kByL, kByH)
        const Lmax = (WRECK_TARGET[k] || 4.2) * 1.3
        if (rawL * k2 > Lmax) k2 = Lmax / Math.max(0.01, rawL)
        console.log(`[wrecks3d] ${k}: raw ${rawSize.x.toFixed(0)}x${rawSize.y.toFixed(0)}x${rawSize.z.toFixed(0)} | kL=${kByL.toFixed(3)} kH=${kByH.toFixed(3)} → k=${k2.toFixed(3)}`)
        const ctr = bb.getCenter(new THREE.Vector3())
        // v222: сначала масштаб, потом репивот (центр XZ, низ на 0)
        const fix2 = new THREE.Matrix4().makeScale(k2, k2, k2).multiply(new THREE.Matrix4().makeTranslation(-ctr.x, -bb.min.y, -ctr.z))
        for (const p of parts) p.geo.applyMatrix4(fix2)
        const bb2 = new THREE.Box3()
        for (const p of parts) { p.geo.computeBoundingBox(); bb2.union(p.geo.boundingBox!) }
        protos.set(k, {
          parts,
          size: bb2.getSize(new THREE.Vector3()),
          targetL: bb2.getSize(new THREE.Vector3()).z,
        })
        ok++
      } catch (e) {
        console.warn('[wrecks3d] parse fail', (e as Error).message?.slice(0, 80))
      }
    }
    console.log(`[wrecks3d] v222 raw-scan развалины: ${ok}/${kinds.length} загружено`)
    for (const cb of wreckCbs) { try { cb() } catch (e) { console.warn(e) } }
    wreckCbs.length = 0
    return ok > 0
  })()
  return wreckPromise
}

/** собрать экземпляр развалины: группа + мешы с родным PBR */
export function buildWreckModel(kind: string): THREE.Group | null {
  const proto = protos.get(kind)
  if (!proto) return null
  const g = new THREE.Group()
  g.name = 'wreck'
  for (const p of proto.parts) {
    const m = new THREE.Mesh(p.geo, p.mat)
    m.name = 'wreckPart'
    m.castShadow = true
    m.receiveShadow = true
    g.add(m)
  }
  return g
}

export function wreckKinds(): string[] { return [...protos.keys()] }
