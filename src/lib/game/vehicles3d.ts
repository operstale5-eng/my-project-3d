// ============================================================
// vehicles3d.ts — v161 «КАК СКАЧАЛ»: транспорт в ИСХОДНОМ
// качестве. GLB в public/models/vehicles — сырые модели авторов
// (Sketchfab, CC-BY-4.0) БЕЗ оффлайн-запечки и пережима текстур.
//
// ЧТО ПРОИЗОШЛО (жалоба «транспорт выглядит как монстры»): файлы
// в public оказались raw-загрузками, а загрузчик ждал ЗАПЕЧЁННЫЕ
// (матрицы манифестов применены оффлайн v152). Raw-модели имеют
// дичь: pickup 69×27×23 м, truck 101 м, moto с полом 300×300,
// rowboat в масштабе ×500 → в игре «монстры».
//
// РЕШЕНИЕ v161: нормализация ПЕРЕНЕСЕНА В РАНТАЙМ — при загрузке
// применяем те же матрицы ориентации/масштаба из манифестов
// v147/v150 (выверены VLM-арбитражем), но:
//  • материалы — РОДНЫЕ PBR (MeshStandardMaterial с
//    metalness/roughness/normalMap/emissive), текстуры авторов
//    в исходном качестве (без q82);
//  • «мусорные» ноды (пол pPlane1_Floor у мото) — дроп по имени;
//  • колёса: по именам нод (jeep/buggy) + геометрические центры
//    из манифестов (pickup/truck/moto/bike: центр+радиус);
//  • кузов — как есть, по мешу на материал.
//
// КОНТРАКТ ИГРЫ (vehicles.ts): v.mesh.rotation.y=yaw, движение
// fwd=(sin yaw,0,cos yaw) → нос модели обязан смотреть в +Z;
// колёса: rotation.x += speed·dt/wheelR (ось вращения — X);
// передние колёса — в frontSteer-группах (rotation.y = steerVis).
// ============================================================
import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** v293: клон материала → исходный материал GLB (части с одним
 *  исходным материалом можно слить в один меш без смены вида) */
const cloneToSrc = new WeakMap<THREE.Material, THREE.Material>()

export interface VehProto {
  body: THREE.BufferGeometry | null      // v161: не используется (null), кузов = bodyParts
  bodyParts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]  // части кузова с родными материалами
  // v162: колесо = НЕСКОЛЬКО частей (покрышка+диск от разных нод
  // автора в одном кластере) + центр кластера + радиус
  wheels: { name: string; parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]; r: number; ctr: THREE.Vector3 }[]
  wheelR: number                        // медианный радиус колеса (для вращения)
}

/** kind → GLB в public/models/vehicles (СЫРЫЕ, как скачал) */
const VEH_FILES: Partial<Record<string, string>> = {
  jeep: 'jeep.glb',
  buggy: 'buggy.glb',
  pickup: 'pickup.glb',
  truck: 'truck.glb',
  moto: 'moto.glb',
  boat: 'speedboat.glb',   // v177: HQ bowrider (Marc Lauzon, CC-BY)
  rowboat: 'rowboat.glb',
  bike: 'bike.glb',
  snowmobile: 'polaris_850.glb',   // v250: Polaris 850 Rush Pro-S (geyges) — снегоход
  apc: 'btr80.glb',               // v252: БТР-80 (GameDev Nick CC-BY) — бронетранспортёр
}

/** v161: параметры нормализации каждого вида — из манифестов
 *  запечки v147/v150 (матрицы ориентации подобраны VLM по
 *  контакт-листам, targetL — длина в метрах). Центры/радиусы
 *  колёс заданы в СЫРОЙ системе GLB (как в манифестах) */
interface VehFix {
  orient: number[]          // матрица 4×4 (three.js fromArray, column-major)
  targetL: number           // длина по Z после ориентации, м
  drop?: RegExp             // мусорные ноды (пол у мото)
  wheelsByName?: boolean    // колёса ищем по именам нод
  wheelsGeo?: { c: number[]; r: number }[]  // геометрические колёса
  wheelsIn?: 'raw' | 'final' | 'oriented' // система координат центров/радиусов колёс
}

const VEH_FIX: Record<string, VehFix> = {
  // HUMMER H2 (Peter_D): длина 6.79 по Y в raw → ориентация G
  jeep: {
    orient: [-0.999434, 0.033537, 0.002622, 0, 0.033574, 0.999312, 0.01578, 0, -0.002091, 0.015859, -0.999872, 0, 0, 0, 0, 1],
    targetL: 4.5,
    wheelsByName: true,
  },
  // BMW M3 NFS (memoov): кандидат E ≈ тождественная (нос +Z)
  buggy: {
    orient: [0.999987, -0.004676, 0.001959, 0, 0.004761, 0.998951, -0.045553, 0, -0.001744, 0.045561, 0.99896, 0, 0, 0, 0, 1],
    targetL: 3.4,
    wheelsByName: true,
  },
  // Chevy Silverado (David_Holiday): кандидат E; колёса в манифесте
  // найдены УЖЕ ПОСЛЕ ориентации+масштаба → система ФИНАЛЬНАЯ (метры)
  pickup: {
    orient: [0.005905, 0.0072, 0.999957, 0, 0.002887, 0.99997, -0.007217, 0, -0.999978, 0.002929, 0.005884, 0, 0, 0, 0, 1],
    targetL: 5.2,
    wheelsIn: 'final',
    wheelsGeo: [
      { c: [0.716, 0.35, 1.755], r: 0.354 },
      { c: [-0.731, 0.375, 1.78], r: 0.354 },
      { c: [0.716, 0.335, -1.61], r: 0.355 },
      { c: [-0.733, 0.34, -1.575], r: 0.354 },
    ],
  },
  // Kenworth T800 (David_Holiday): E, 6 колёс. v165 БАГФИКС «двойной
  // orient»: манифест УЖЕ в системе после ориентации (замер плотности
  // вершин: ~1500 у каждого центра при МАSШТАБЕ+СДВИГЕ, почти ноль при
  // повторном orient) → wheelsIn 'oriented' — только масштаб+сдвиг.
  // v162: длина по ФИЗИЧЕСКОМУ колесу: r_raw=5.02 при реальном
  // 0.53 м → масштаб 0.1056 → честная длина 77.43·0.1056 = 8.2 м
  // (v161 брал 6.3 → «самосвал маленький»)
  truck: {
    orient: [0.860569, 0, 0.509333, 0, -0.002274, 0.99999, 0.003842, 0, -0.509328, -0.004465, 0.860561, 0, 0, 0, 0, 1],
    targetL: 8.2,
    wheelsIn: 'oriented',
    wheelsGeo: [
      { c: [10.0, 4.96, 28.19], r: 5.02 },
      { c: [-10.0, 4.96, 28.19], r: 5.02 },
      { c: [8.1, 4.96, -28.91], r: 5.02 },
      { c: [11.7, 4.96, -28.91], r: 5.02 },
      { c: [-8.1, 4.96, -28.91], r: 5.02 },
      { c: [-11.7, 4.96, -28.91], r: 5.02 },
    ],
  },
  // Harley Breakout (FWSean): C, пол дропнут, 2 колеса в СЫРОЙ системе
  moto: {
    orient: [-0.999698, -0.024417, -0.002743, 0, -0.024563, 0.990321, 0.136606, 0, -0.000619, 0.136632, -0.990622, 0, 0, 0, 0, 1],
    targetL: 2.2,
    drop: /pPlane1|Floor/i,
    wheelsGeo: [
      { c: [-0.9586, 45.4981, -110.203], r: 35.5237 },
      { c: [1.9619, 43.4848, 78.7392], r: 33.8553 },
    ],
  },
  // v177 «HQ-КАТЕР»: bowrider (Marc Lauzon «My Speed Boat», CC-BY,
  // 63 меша: корпус/кокпит/кресла/руль/приборка/подвесной мотор).
  // Видимая геометрия: длина Z 8.4 у.е. (нос +Z: лобовое стекло
  // z≈+0.9, мотор z≈−0.3), ширина ≈3.8 у.е. (1:2.2 — честный
  // bowrider), высота 2.7 у.е. → ориентация ТОЖДЕСТВЕННАЯ, при
  // targetL 4.9 получаем 4.9×2.2×1.6 м. ДРОП-ДЕФЕКТЫ АВТОРА:
  //  • MeRockNRollinKeyObject — скрытый дубль корпуса в полном
  //    масштабе (73 у.е. длиной, Z −82..−9);
  //  • BoatFlipSwitch* — тумблеры-«небоскрёбы» (высота 6.2 у.е.
  //    при корпусе 2.7 → столб +2.5 м над катером);
  //  • BoatProp_ChromeRing — хром-винт с размахом лопастей ±3.3 у.е.
  //    (±1.9 м — «крылья» по бокам кормы)
  boat: {
    orient: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    targetL: 4.9,
    drop: /KeyObject|FlipSwitch|Prop_ChromeRing/i,
  },
  // вельбот (wsrttys): A, raw-масштаб ×500
  rowboat: {
    orient: [-0.39281376649156197, 0.040077643699601484, 0.9187443209784757, 0, 0.0955324997265931, 0.9954229753635147, -0.0025771329879212762, 0, -0.9146424910043822, 0.08675760827695017, -0.3948445656905539, 0, 0, 0, 0, 1],
    targetL: 3.4,
  },
  // велосипед «Украина» (oksana_grym): C, 2 колеса в СЫРОЙ системе
  bike: {
    orient: [-0.9997, -0.0228, 0.0029, 0.0, -0.0228, 0.9997, -0.0039, 0.0, -0.0028, -0.004, -1.0, 0.0, 0.0, 0.0, 0.0, 1.0],
    targetL: 2.05,
    wheelsGeo: [
      { c: [0.0, -2.625, -6.015], r: 3.625 },
      { c: [0.0, -2.625, 5.691], r: 3.625 },
    ],
  },
  // v250 «СНЕГОХОД»: Polaris 850 Rush Pro-S (geyges).
  // v251 ФИКС «ЕДЕТ ЗАДОМ НАПЕРЁД» (репорт юзера со скрина): v250
  // крутила модель 180° вокруг Y, опираясь на верхний вид VLM —
  // на деле нос (фара/лыжи) БЫЛ в +Z, разворот делал его хвостом
  // вперёд. Разворот снят: ориентация тождественная. Колёс НЕТ
  // (2 лыжи + гусеница) — wheelsGeo не задаём. Длина честная 3.0 м.
  snowmobile: {
    orient: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    targetL: 3.0,
  },
  // v252 «БТР-80» (выбор юзера, GameDev Nick CC-BY, 107К трис):
  // контакт-лист — нос модели В −Z (лобовой лист от красной стрелки)
  // → разворот 180° по Y даёт нос +Z. Колёса — ОДНА нода Wheels на
  // все 8: режется кластерным сплитом v162/v164 автоматически
  // (wheelsByName). Честная длина корпуса 7.6 м.
  apc: {
    orient: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1],
    targetL: 7.6,
    wheelsByName: true,
  },
}

/** кэш прототипов: kind → прототип */
const protos = new Map<string, VehProto>()
let loader: GLTFLoader | null = null
let vehPromise: Promise<boolean> | null = null
const vehCbs: (() => void)[] = []

/** колесо ли нода */
function isWheelName(n: string): boolean {
  return /rc_wheel|wheel|tire/i.test(n)
}

/** v161: материал автора — клон РОДНОГО PBR (MeshStandardMaterial
 *  с metalness/roughness/normalMap/emissive как задал автор).
 *  Прозрачность стёкол сохраняется, текстуры — исходного качества */
function authorMat(m: THREE.Material | THREE.Material[]): THREE.Material {
  const src = Array.isArray(m) ? m[0] : m
  const out = src.clone()
  cloneToSrc.set(out, src)
  const std = out as unknown as { map?: THREE.Texture | null }
  if (std.map) std.map.colorSpace = THREE.SRGBColorSpace
  out.side = THREE.FrontSide
  return out
}

/** разобрать загруженный GLB на прототип (v161: рантайм-нормализация) */
function parseProto(kind: string, scene: THREE.Object3D): VehProto | null {
  const fix = VEH_FIX[kind]
  if (!fix) return null
  scene.updateMatrixWorld(true)
  const orient = new THREE.Matrix4().fromArray(fix.orient)

  // ---- 1) собрать геометрию в мировых координатах СЫРОГО GLB ----
  interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; name: string; wheelish: boolean }
  const parts: Part[] = []
  const seenGeo = new Set<THREE.BufferGeometry>()
  scene.traverse((o: THREE.Object3D) => {
    const mesh = o as THREE.Mesh
    if (!(mesh as unknown as { isMesh?: boolean }).isMesh) return
    if (fix.drop && fix.drop.test(mesh.name)) return       // пол/мусор
    if (seenGeo.has(mesh.geometry)) return                 // инстансы не дублируем
    seenGeo.add(mesh.geometry)
    const g = mesh.geometry.clone()
    g.applyMatrix4(mesh.matrixWorld)                       // мировые координаты GLB
    if (!g.attributes.normal) g.computeVertexNormals()
    const mat = authorMat(mesh.material)
    parts.push({ geo: g, mat, name: mesh.name, wheelish: isWheelName(mesh.name) })
  })
  if (!parts.length) return null

  // ---- 2) применить ориентацию + масштаб + центрирование ----
  // v162: ЧЕСТНЫЙ bbox — по вершинам ПОСЛЕ ориентации (AABB(AABB)
  // раздувается до 21.5% у truck → масштаб врал, самосвал был
  // маленьким). Считаем по геометрии частей после applyMatrix4.
  for (const p of parts) p.geo.applyMatrix4(orient)
  const bbO = new THREE.Box3()
  const v = new THREE.Vector3()
  for (const p of parts) {
    const pa = p.geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i)
      bbO.expandByPoint(v)
    }
  }
  const rawL = bbO.max.z - bbO.min.z
  if (!Number.isFinite(rawL) || rawL <= 0) return null
  const s = fix.targetL / rawL
  const c = bbO.getCenter(new THREE.Vector3())
  const M = new THREE.Matrix4()
    .makeTranslation(-c.x * s, -bbO.min.y * s, -c.z * s)
    .multiply(new THREE.Matrix4().makeScale(s, s, s))
  for (const p of parts) p.geo.applyMatrix4(M)

  // ---- 3) колёса ----
  // v254 «ЧЕСТНЫЕ КОЛЁСА» (репорт: «у БТРа колесо крутится с частями»,
  // «у всех, кроме хаммера, низ колёс неполный», «у БМВ диск и
  // покрышка разъезжаются на повороте и на подъёме»). Один алгоритм
  // для всех машин:
  //  1) стартовые оси: по именам нод (XZ-кластеры вершин) или по
  //     манифестным центрам v147/v150;
  //  2) ФИТ ОСИ по вершинам: шина — кольцо вокруг оси X. Вокруг
  //     истинной оси вершины лежат на радиусе R во всех 12 секторах,
  //     вокруг смещённой — снизу или сверху «пусто»; из равных
  //     берётся ось с МИНИМАЛЬНЫМ R (центр не уезжает вверх в крыло).
  //     Так исправлен манифест мото: задняя ось была на 20 см выше
  //     истины → низ шины не захватывался и оставался в кузове;
  //  3) захват ТРЕУГОЛЬНИКОВ в цилиндр колеса: радиус ≤ 1.04·R,
  //     ширина — полоса протектора по X (+1.2 см на ступицу). Ось,
  //     рычаги и стойки ОСТАЮТСЯ В КУЗОВЕ: прежний срез «всё ближе
  //     1.15 м от центра» тащил их в колесо (БТР крутил рычаги
  //     подвески, wheelR=1.14 при шине 0.65; БМВ — ось). Низ шины
  //     больше не отваливается: старый захват требовал центроид
  //     треугольника в 0.8·R — нижний сегмент шины оставался статичным
  //     в кузове (pickup/мото/велосипед: захвачено 0.82–0.89 R);
  //  4) шина+диск+ступица одного колеса — ОДНА группа с общим
  //     центром (у БМВ они были разными группами с отдельной
  //     подвеской — «диски и покрышки отделяются»). Радиус у каждого
  //     колеса свой (userData.wheelR) — физика ставит колесо на землю
  //     и крутит по нему.
  const wheels: VehProto['wheels'] = []
  const bodyParts: VehProto['bodyParts'] = []
  // под-геометрия по списку вершинных индексов (тройки = треугольники;
  // единый путь для индексных и «сырых» мешей)
  const buildSub = (src: THREE.BufferGeometry, vi: number[]): THREE.BufferGeometry | null => {
    if (!vi.length) return null
    const used: number[] = []
    const remap = new Map<number, number>()
    const idxOut: number[] = new Array(vi.length)
    for (let i = 0; i < vi.length; i++) {
      const old = vi[i]
      let m = remap.get(old)
      if (m === undefined) { m = used.length; used.push(old); remap.set(old, m) }
      idxOut[i] = m
    }
    const out = new THREE.BufferGeometry()
    for (const key of Object.keys(src.attributes)) {
      const attr = src.attributes[key] as THREE.BufferAttribute
      const ArrCtor = (attr.array as unknown as Float32Array).constructor as new (n: number) => ArrayLike<number> & ArrayLike<number>
      const arr = new ArrCtor(used.length * attr.itemSize) as unknown as number[]
      for (let i = 0; i < used.length; i++)
        for (let k = 0; k < attr.itemSize; k++)
          arr[i * attr.itemSize + k] = attr.array[used[i] * attr.itemSize + k]
      out.setAttribute(key, new (attr.constructor as new (a: unknown, is: number) => THREE.BufferAttribute)(arr, attr.itemSize))
    }
    out.setIndex(idxOut)
    return out
  }
  interface Fit { ctr: THREE.Vector3; r: number; hw: number }
  const fits: Fit[] = []
  // кандидаты на геометрию колёс: по именам нод — только «колёсные»
  // ноды, по манифесту — все части (шины у автора живут в узлах кузова)
  const cand: Part[] = fix.wheelsByName ? parts.filter(p => p.wheelish) : fix.wheelsGeo ? parts : []
  const seeds: { x: number; y: number; z: number; rG: number; cols: number[] }[] = []
  const vpos = new THREE.Vector3()
  if (fix.wheelsByName) {
    const CL = rawL * s   // длина машины в метрах — порог кластера
    // v164: порог ≤1.15 м — больше диаметра колеса, но меньше колеи и
    // базы → каждая нода режется на честные колеса (не «бочкой»)
    const CLW = Math.min(CL * 0.8, 1.15)
    const bins = new Map<string, { sx: number; sz: number; n: number }>()
    for (const p of cand) {
      const pa = p.geo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < pa.count; i++) {
        vpos.fromBufferAttribute(pa, i)
        const key = `${Math.round(vpos.x / 0.5)},${Math.round(vpos.z / 0.5)}`
        const b = bins.get(key) || { sx: 0, sz: 0, n: 0 }
        b.sx += vpos.x; b.sz += vpos.z; b.n++
        bins.set(key, b)
      }
    }
    const cls: { cx: number; cz: number; n: number }[] = []
    for (const b of bins.values()) {
      const cx = b.sx / b.n, cz = b.sz / b.n
      const near = cls.find(cl => Math.hypot(cl.cx - cx, cl.cz - cz) < CLW)
      if (near) { near.cx = (near.cx * near.n + cx * b.n) / (near.n + b.n); near.cz = (near.cz * near.n + cz * b.n) / (near.n + b.n); near.n += b.n }
      else cls.push({ cx, cz, n: b.n })
    }
    for (const cl of cls) {
      // стартовый Y и радиус — по ВЕРТИКАЛИ кластера: рычаги тянут
      // кластер по XZ, но не ниже/выше шины
      let yMin = Infinity, yMax = -Infinity
      for (const p of cand) {
        const pa = p.geo.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < pa.count; i++) {
          vpos.fromBufferAttribute(pa, i)
          if (Math.hypot(vpos.x - cl.cx, vpos.z - cl.cz) < CLW) {
            if (vpos.y < yMin) yMin = vpos.y
            if (vpos.y > yMax) yMax = vpos.y
          }
        }
      }
      const rG = (yMax - yMin) / 2
      if (!(rG > 0.05)) continue
      seeds.push({ x: cl.cx, y: (yMin + yMax) / 2, z: cl.cz, rG, cols: [Math.max(1.6 * rG, 0.9)] })
    }
  } else if (fix.wheelsGeo) {
    // v165 «ЖИВЫЕ КОЛЁСА». Система координат центров: pickup —
    // ФИНАЛЬНАЯ (метры), truck — 'oriented' (после ориентации, БЕЗ
    // повторного orient — v165 фикс двойного поворота), moto/bike —
    // СЫРАЯ (orient + масштаб + сдвиг).
    const WC = fix.wheelsGeo.map((w) => {
      let cw: THREE.Vector3
      let r: number
      if (fix.wheelsIn === 'final') {
        r = w.r
        cw = new THREE.Vector3(w.c[0], w.c[1], w.c[2])
      } else if (fix.wheelsIn === 'oriented') {
        r = w.r * s
        cw = new THREE.Vector3(w.c[0], w.c[1], w.c[2]).applyMatrix4(M)
      } else {
        r = w.r * s
        cw = new THREE.Vector3(w.c[0], w.c[1], w.c[2]).applyMatrix4(orient).applyMatrix4(M)
      }
      return { cw, r }
    })
    // центр и радиус — ИЗ МАНИФЕСТА (выверены по запечённым моделям
    // v147/v150: низ шин стоит на y=0): поиски «кольца» вокруг колеса
    // здесь ловят крыло и раму — колесо у автора живёт в узлах кузова
    for (const w of WC) seeds.push({ x: w.cw.x, y: w.cw.y, z: w.cw.z, rG: w.r, cols: [] })
  }
  const SEC = 12
  for (const seed of seeds) {
    const colR = (col: number) => {
      const px: number[] = [], py: number[] = [], pz: number[] = []
      for (const p of cand) {
        const pa = p.geo.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < pa.count; i++) {
          vpos.fromBufferAttribute(pa, i)
          if (Math.hypot(vpos.x - seed.x, vpos.z - seed.z) < col) { px.push(vpos.x); py.push(vpos.y); pz.push(vpos.z) }
        }
      }
      return { px, py, pz }
    }
    let best = { cy: seed.y, cz: seed.z, r: seed.rG, cover: 1 }
    let col = { px: [] as number[], py: [] as number[], pz: [] as number[] }
    for (const cr of seed.cols) {
      const c = colR(cr)
      if (c.px.length < 40) continue
      col = c
      // кольцо вокруг оси (cy, cz): R — медиана максимумов радиуса по
      // 12 секторам (крыло/соседнее колесо портят 1–2 сектора — медиана
      // их не замечает), cover — доля секторов, где кольцо есть
      const evalC = (px: number[], py: number[], pz: number[], cy: number, cz: number): { r: number; cover: number } | null => {
        const mx = new Float64Array(SEC)
        const cnt = new Uint16Array(SEC)
        for (let i = 0; i < px.length; i++) {
          const dy = py[i] - cy, dz = pz[i] - cz
          const rad = Math.sqrt(dy * dy + dz * dz)
          let an = Math.atan2(dz, dy) / (Math.PI * 2) + 0.5
          if (an >= 1) an -= 1
          const s = Math.min(SEC - 1, Math.floor(an * SEC))
          cnt[s]++
          if (rad > mx[s]) mx[s] = rad
        }
        const m: number[] = []
        for (let s = 0; s < SEC; s++) if (cnt[s] > 0) m.push(mx[s])
        if (m.length < SEC - 2) return null
        m.sort((a, b) => a - b)
        const r = m[Math.floor(m.length / 2)]
        if (r < 0.35 * seed.rG || r > 1.6 * seed.rG) return null
        let cov = 0
        for (let s = 0; s < SEC; s++) if (cnt[s] > 0 && mx[s] >= r * 0.9) cov++
        return { r, cover: cov / SEC }
      }
      const sweep = (y0: number, y1: number, ys: number, z0: number, z1: number, zs: number) => {
        for (let cy = y0; cy <= y1 + 1e-9; cy += ys) {
          for (let cz = z0; cz <= z1 + 1e-9; cz += zs) {
            const e = evalC(c.px, c.py, c.pz, cy, cz)
            if (!e) continue
            if (e.cover > best.cover + 1e-6 || (Math.abs(e.cover - best.cover) <= 1e-6 && e.r < best.r - 1e-4)) best = { cy, cz, r: e.r, cover: e.cover }
          }
        }
      }
      // грубый проход, затем точный вокруг лучшего
      const st = seed.rG / 10
      sweep(seed.y - 0.8 * seed.rG, seed.y + 0.4 * seed.rG, st, seed.z - 0.45 * seed.rG, seed.z + 0.45 * seed.rG, st)
      const fs = seed.rG / 60
      sweep(best.cy - st, best.cy + st, fs, best.cz - st, best.cz + st, fs)
      if (best.cover >= 0.9) break      // кольцо полное — шире не нужно
    }
    if (!col.px.length) col = colR(1.25 * best.r)
    const px = col.px, py = col.py, pz = col.pz
    if (seed.cols.length && best.cover < 0.6) continue   // кольца здесь нет (лишний центр)
    // полоса протектора по X: перцентили 3/97 кольцевых вершин
    // (радиус ≥0.8R — ось/рычаги у ступицы в них не попадают; крыло
    // шире шины не более чем на 2–3 см и отсекается радиусом при захвате)
    const ring: number[] = []
    for (let i = 0; i < px.length; i++) if (Math.hypot(py[i] - best.cy, pz[i] - best.cz) >= best.r * 0.8) ring.push(px[i])
    let hw = 0.3 * best.r
    let cx = seed.x
    if (ring.length >= 24) {
      ring.sort((a, b) => a - b)
      const lo = ring[Math.floor(ring.length * 0.03)], hi = ring[Math.min(ring.length - 1, Math.floor(ring.length * 0.97))]
      hw = Math.min(Math.max((hi - lo) / 2, 0.12 * best.r), 1.2 * best.r)
      cx = (lo + hi) / 2
    }
    fits.push({ ctr: new THREE.Vector3(cx, best.cy, best.cz), r: best.r, hw })
  }
  // v254 «ОСИ УРОВНЕНЫ»: оси одной машины обязаны лежать на одной
  // горизонтали. У мото ориентация из манифеста наклоняла модель на 7°
  // носом вниз (задняя ось на 20 см выше передней — колесо висело), у
  // БМВ автор задрал нос на 3° (передние шины в 9 см над землёй).
  // Доворачиваем все части вокруг передней оси и заново ставим модель
  // на землю (min y = 0). Джип (перекос осей 1.9% — ниже порога 2.5%)
  // не трогаем
  if (fits.length >= 2) {
    const zf = Math.max(...fits.map(f => f.ctr.z)), zr = Math.min(...fits.map(f => f.ctr.z))
    const meanY = (z: number) => { const a = fits.filter(f => Math.abs(f.ctr.z - z) < 0.3); return a.reduce((q, f) => q + f.ctr.y, 0) / a.length }
    const yf = meanY(zf)
    const dy = meanY(zr) - yf, dz = zr - zf
    if (dz < -0.3 && Math.abs(dy) > 0.025 * Math.abs(dz)) {
      let phi = Math.atan2(dy, dz)
      if (phi > Math.PI / 2) phi -= Math.PI
      if (phi < -Math.PI / 2) phi += Math.PI
      if (Math.abs(phi) < 0.3) {
        // Rx = T(ось) · Rx(φ) · T(−ось)
        const Rx = new THREE.Matrix4().makeTranslation(0, yf, zf)
          .multiply(new THREE.Matrix4().makeRotationX(phi))
          .multiply(new THREE.Matrix4().makeTranslation(0, -yf, -zf))
        for (const p of parts) p.geo.applyMatrix4(Rx)
        const bb2 = new THREE.Box3()
        const vv = new THREE.Vector3()
        for (const p of parts) {
          const pa = p.geo.attributes.position as THREE.BufferAttribute
          for (let i = 0; i < pa.count; i++) { vv.fromBufferAttribute(pa, i); bb2.expandByPoint(vv) }
        }
        const T = new THREE.Matrix4().makeTranslation(0, -bb2.min.y, -(bb2.min.z + bb2.max.z) / 2)
        for (const p of parts) p.geo.applyMatrix4(T)
        for (const f of fits) { f.ctr.applyMatrix4(Rx); f.ctr.applyMatrix4(T) }
      }
    }
  }
  for (let i = 0; i < fits.length; i++) {
    const f = fits[i]
    // ось не у земли — не колесо (баранка в «колёсной» ноде и пр.);
    // для манифестных центров правило не действует — центрам верим
    if (fix.wheelsByName && Math.abs(f.ctr.y - f.r) > 0.35 * f.r + 0.05) { fits.splice(i, 1); i--; continue }
    for (let j = 0; j < i; j++) {
      const g = fits[j]
      if (Math.abs(f.ctr.y - g.ctr.y) < 0.2 * f.r && Math.abs(f.ctr.z - g.ctr.z) < 0.2 * f.r && Math.abs(f.ctr.x - g.ctr.x) < 0.3) { fits.splice(i, 1); i--; break }
    }
  }
  // захват треугольников: треугольник идёт колесу, если ВСЕ три
  // вершины в его цилиндре (v167: «мостики» кузова к колесу
  // отсекаются). Остатки частей — в кузов
  const wheelAcc: { geo: THREE.BufferGeometry; mat: THREE.Material }[][] = fits.map(() => [])
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3()
  const inCyl = (v: THREE.Vector3, f: Fit) => {
    const dy = v.y - f.ctr.y, dz = v.z - f.ctr.z
    const rad = Math.sqrt(dy * dy + dz * dz)
    if (rad > f.r * 1.03 + 0.01) return false
    const dx = Math.abs(v.x - f.ctr.x)
    return dx <= f.hw + 0.012 || (dx <= f.hw + 0.04 && rad >= f.r * 0.55)
  }
  for (const p of cand) {
    const pa = p.geo.attributes.position as THREE.BufferAttribute
    const ia = p.geo.index ? (p.geo.index.array as ArrayLike<number>) : null
    const triN = ia ? Math.floor(ia.length / 3) : Math.floor(pa.count / 3)
    if (triN === 0) { bodyParts.push({ geo: p.geo, mat: p.mat }); continue }
    const buckets: number[][] = fits.map(() => [])
    const restT: number[] = []
    for (let t = 0; t < triN; t++) {
      const a = ia ? ia[t * 3] : t * 3
      const b = ia ? ia[t * 3 + 1] : t * 3 + 1
      const c = ia ? ia[t * 3 + 2] : t * 3 + 2
      A.fromBufferAttribute(pa, a); B.fromBufferAttribute(pa, b); C.fromBufferAttribute(pa, c)
      let hit = -1
      for (let wi = 0; wi < fits.length; wi++) {
        const f = fits[wi]
        if (inCyl(A, f) && inCyl(B, f) && inCyl(C, f)) { hit = wi; break }
      }
      if (hit >= 0) buckets[hit].push(a, b, c)
      else restT.push(a, b, c)
    }
    for (let wi = 0; wi < fits.length; wi++) {
      const g = buckets[wi].length >= 9 ? buildSub(p.geo, buckets[wi]) : null
      if (g) wheelAcc[wi].push({ geo: g, mat: p.mat })
      else if (buckets[wi].length) for (let k = 0; k < buckets[wi].length; k += 3) restT.push(buckets[wi][k], buckets[wi][k + 1], buckets[wi][k + 2])
    }
    const rest = buildSub(p.geo, restT)
    if (rest) bodyParts.push({ geo: rest, mat: p.mat })
  }
  for (let wi = 0; wi < fits.length; wi++) {
    if (!wheelAcc[wi].length) continue
    wheels.push({ name: `wheel_${wheels.length}`, parts: wheelAcc[wi], r: fits[wi].r, ctr: fits[wi].ctr.clone() })
  }
  for (const p of parts) if (!cand.includes(p)) bodyParts.push({ geo: p.geo, mat: p.mat })

  // v293 «МЕНЬШЕ ВЫЗОВОВ»: слить части кузова с общим исходным
  // материалом. Группировка — по ИСХОДНОМУ материалу (клоны разные,
  // но рисуют одинаково) + по набору атрибутов и наличию индекса
  // (mergeGeometries требует одинаковых). Нужен материал (прозрачное
  // стекло и т.п.) остаётся своим мешем — порядок и вид не меняются
  const groups = new Map<string, typeof bodyParts>()
  for (const p of bodyParts) {
    const src = cloneToSrc.get(p.mat) ?? p.mat
    const sig = src.uuid + '|' + (p.geo.index ? 'i' : 'n') + '|'
      + Object.keys(p.geo.attributes).sort().join(',')
    let g = groups.get(sig)
    if (!g) { g = []; groups.set(sig, g) }
    g.push(p)
  }
  const merged: VehProto['bodyParts'] = []
  for (const g of groups.values()) {
    if (g.length < 2) { merged.push(...g); continue }
    const geo = mergeGeometries(g.map(p => p.geo), false)
    if (geo) merged.push({ geo, mat: g[0].mat })
    else merged.push(...g)   // разнобой атрибутов — оставляем как было
  }
  bodyParts.length = 0
  bodyParts.push(...merged)
  const rs = wheels.map(w => w.r).sort((a, b) => a - b)
  const wheelR = rs.length ? rs[Math.floor(rs.length / 2)] : 0
  return { body: null, bodyParts, wheels, wheelR }
}

/** готов ли автопарк (зонды/тесты) */
export function vehiclesReady(): boolean {
  return protos.size > 0
}

/** колбэк по готовности моделей */
export function onVehiclesLoaded(cb: () => void): void {
  if (vehiclesReady()) { cb(); return }
  vehCbs.push(cb)
}

/** загрузить все GLB транспорта (однократно) */
export function loadVehicles(): Promise<boolean> {
  if (vehPromise) return vehPromise
  const kinds = Object.keys(VEH_FILES)
  if (typeof window === 'undefined' || kinds.length === 0) {
    vehPromise = Promise.resolve(false)
    return vehPromise
  }
  vehPromise = (async () => {
    if (!loader) loader = getGLTFLoader()
    let ok = 0
    // v219 «АРЕНА»: ПАРАЛЛЕЛЬНАЯ загрузка (как nature v179.1) —
    // сеть перекрывается с Draco-парсингом; последовательный цикл
    // в headless растягивался на минуты (jeep-парс блокировал старт)
    const L = loader!
    const results = await Promise.allSettled(kinds.map(kind =>
      L.loadAsync('/models/vehicles/' + VEH_FILES[kind]).then(g => ({ kind, g }))))
    for (const r of results) {
      if (r.status !== 'fulfilled') { console.warn('[vehicles3d] load fail', (r.reason as Error)?.message?.slice(0, 80)); continue }
      try {
        const { kind, g } = r.value
        const proto = parseProto(kind, g.scene)
        if (proto && proto.bodyParts.length + proto.wheels.length > 0) { protos.set(kind, proto); ok++ }
        else console.warn('[vehicles3d] no meshes in', VEH_FILES[kind])
      } catch (e) {
        console.warn('[vehicles3d] parse fail', (e as Error).message?.slice(0, 80))
      }
    }
    for (const cb of vehCbs) { try { cb() } catch (e) { console.warn(e) } }
    vehCbs.length = 0
    return ok > 0
  })()
  return vehPromise
}

/** собрать ИГРОВУЮ модель транспорта из прототипа:
 *  group + wheels (для вращения) + frontSteer (передние, для руления).
 *  v147: материалы КЛОНИРУЮТСЯ на машину (взрыв → обгорание color·0.28
 *  не перекрашивает весь автопарк; у текстурных меняется color-тинт) */
export function buildVehicleModel(kind: string): {
  group: THREE.Group
  wheels: THREE.Object3D[]
  frontSteer: THREE.Group[]
  wheelR: number
} | null {
  const proto = protos.get(kind)
  if (!proto) return null
  const group = new THREE.Group()
  const wheels: THREE.Object3D[] = []
  const frontSteer: THREE.Group[] = []

  // bbox кузова: перед/зад определяем по z колёс (передние дальше вперёд)
  const bb = new THREE.Box3()
  for (const p of proto.bodyParts) {
    p.geo.computeBoundingBox()
    bb.union(p.geo.boundingBox!)
  }
  const front = bb.max.z
  // v254: самая передняя ось — по z колёс
  let frontAxleZ = -Infinity
  for (const w of proto.wheels) if (w.ctr.z > frontAxleZ) frontAxleZ = w.ctr.z

  for (const p of proto.bodyParts) {
    const m = new THREE.Mesh(p.geo, p.mat.clone())
    m.name = 'bodyTex'
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
  }

  for (const w of proto.wheels) {
    const ctr = w.ctr.clone()
    // v165: «переднее» = ближе к переднему краю, И в передней
    // ПОЛОВИНЕ базы (иначе заднее колесо мото/велосипеда попадало
    // в frontSteer и вертелось с рулём)
    // v254: рулевые — колёса передних осей в носовой половине (не
    // дальше 1.5 м от самой передней оси: у БТР-80 рулят 1-я и 2-я
    // оси — как у настоящей машины; прежнее «ближе 1.2 м к краю
    // кузова» оставляло БТР без рулевых вовсе)
    const isFront = ctr.z > frontAxleZ - 1.5 && ctr.z > 0.1
    // v162: колесо = контейнер-группа на месте кластера + внутри
    // 1+ мешей-частей (покрышка/диск), геометрия каждой части
    // центрирована в общий центр — вращение вокруг оси колеса
    const wheelGroup = new THREE.Group()
    for (const part of w.parts) {
      const geo = part.geo.clone()
      geo.translate(-ctr.x, -ctr.y, -ctr.z)
      const m = new THREE.Mesh(geo, part.mat.clone())
      const hidden = (part.mat as unknown as { visible?: boolean }).visible === false
      m.castShadow = !hidden
      wheelGroup.add(m)
    }
    wheelGroup.position.copy(ctr)
    // v254: радиус этого колеса — физика ставит его на землю и крутит по нему
    wheelGroup.userData.wheelR = w.r
    if (isFront) {
      const sg = new THREE.Group()
      sg.position.copy(ctr)
      wheelGroup.position.set(0, 0, 0)
      sg.add(wheelGroup)
      group.add(sg)
      frontSteer.push(sg)
    } else {
      group.add(wheelGroup)
    }
    wheels.push(wheelGroup)
  }
  return { group, wheels, frontSteer, wheelR: proto.wheelR }
}

/** список готовых видов (зонды) */
export function vehicleModelKinds(): string[] {
  return [...protos.keys()]
}

/** радиус колеса вида (для vehicles.ts: честное вращение) */
export function vehicleWheelR(kind: string): number | null {
  const p = protos.get(kind)
  return p ? p.wheelR : null
}

/** v152R: апгрейд УЖЕ заспавненных машин до GLB-вида (грузы пришли
 *  после конструктора Game). Для каждой машины: убрать старую группу
 *  из сцены, собрать GLB-вид, поставить на то же место/курс, вернуть
 *  свежие ссылки wheels/frontSteer/wheelR — физика/коллайдер не трогаем.
 *  Возвращает число обновлённых машин. */
export function upgradeVehiclesToGLB(
  entries: { kind: string; mesh: THREE.Group; pos: THREE.Vector3; yaw: number; scene: THREE.Scene }[],
): { upgraded: number; wheels: THREE.Object3D[]; frontSteer: THREE.Group[]; wheelR: number }[] {
  const out: { upgraded: number; wheels: THREE.Object3D[]; frontSteer: THREE.Group[]; wheelR: number }[] = []
  for (const e of entries) {
    const built = buildVehicleModel(e.kind)
    if (!built) { out.push({ upgraded: 0, wheels: [], frontSteer: [], wheelR: 0 }); continue }
    // группа машины ОСТАЁТСЯ в сцене (ссылка в Vehicle/коллайдерах):
    // очищаем процедурный контент и наполняем GLB-контентом на месте,
    // трансформ (позиция/курс/видимость) сохраняется
    const pos = e.mesh.position.clone()
    const yaw = e.mesh.rotation.y
    e.mesh.clear()
    for (const ch of [...built.group.children]) e.mesh.add(ch)
    e.mesh.position.copy(pos)
    e.mesh.rotation.y = yaw
    e.mesh.visible = true
    // v258: чехлы фар/поворотников сняты — переносить нечего
    out.push({ upgraded: 1, wheels: built.wheels, frontSteer: built.frontSteer, wheelR: built.wheelR })
  }
  return out
}
