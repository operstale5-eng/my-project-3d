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
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export interface VehProto {
  body: THREE.BufferGeometry | null      // v161: не используется (null), кузов = bodyParts
  bodyParts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]  // части кузова с родными материалами
  // v162: колесо = НЕСКОЛЬКО частей (покрышка+диск от разных нод
  // автора в одном кластере) + центр кластера + радиус
  wheels: { name: string; parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[]; r: number; ctr: THREE.Vector3 }[]
  wheelR: number                        // медианный радиус колеса (для вращения)
}

/** v162: срезать геометрию по индексам вершин (сохраняет все
 *  атрибуты: position/normal/uv; индексность сохраняется) */
function sliceGeometry(src: THREE.BufferGeometry, idx: number[]): THREE.BufferGeometry | null {
  try {
    const out = new THREE.BufferGeometry()
    for (const key of Object.keys(src.attributes)) {
      const attr = src.attributes[key] as THREE.BufferAttribute
      const ArrCtor = (attr.array as unknown as Float32Array).constructor as new (n: number) => ArrayLike<number> & ArrayLike<number>
      const arr = new ArrCtor(idx.length * attr.itemSize) as unknown as number[]
      for (let i = 0; i < idx.length; i++) {
        for (let k = 0; k < attr.itemSize; k++) arr[i * attr.itemSize + k] = attr.array[idx[i] * attr.itemSize + k]
      }
      out.setAttribute(key, new (attr.constructor as new (a: unknown, s: number) => THREE.BufferAttribute)(arr, attr.itemSize))
    }
    if (src.index) {
      // переиндексация: старый индекс → новая позиция
      const remap = new Map<number, number>()
      idx.forEach((old, i) => remap.set(old, i))
      const oldIdx = src.index.array
      const ni: number[] = []
      let ok = true
      for (let i = 0; i < oldIdx.length; i++) {
        const m = remap.get(oldIdx[i])
        if (m === undefined) { ok = false; break }
        ni.push(m)
      }
      if (!ok) {
        // часть треугольников потерялась (кластер резал по вершинам,
        // а не по треугольникам) — неиндексированный вариант
        const pos = out.attributes.position as THREE.BufferAttribute
        void pos
        return out
      }
      out.setIndex(ni)
    }
    return out
  } catch { return null }
}

/** kind → GLB в public/models/vehicles (СЫРЫЕ, как скачал) */
const VEH_FILES: Partial<Record<string, string>> = {
  jeep: 'jeep.glb',
  buggy: 'buggy.glb',
  pickup: 'pickup.glb',
  truck: 'truck.glb',
  moto: 'moto.glb',
  boat: 'boat.glb',
  rowboat: 'rowboat.glb',
  bike: 'bike.glb',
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
  wheelsIn?: 'raw' | 'final' // в какой системе заданы центры/радиусы колёс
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
  // Kenworth T800 (David_Holiday): E, 6 колёс в СЫРОЙ системе.
  // v162: длина по ФИЗИЧЕСКОМУ колесу: r_raw=5.02 при реальном
  // 0.53 м → масштаб 0.1056 → честная длина 77.43·0.1056 = 8.2 м
  // (v161 брал 6.3 → «самосвал маленький»)
  truck: {
    orient: [0.860569, 0, 0.509333, 0, -0.002274, 0.99999, 0.003842, 0, -0.509328, -0.004465, 0.860561, 0, 0, 0, 0, 1],
    targetL: 8.2,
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
  // катер (Blender I/O): A
  boat: {
    orient: [0.016798191457940977, -0.06584757718922742, 0.9976882866617462, 0, -0.16872825575646172, 0.9833320588332539, 0.06774096087402466, 0, -0.9855194551469415, -0.169476130027396, 0.005407853346084962, 0, 0, 0, 0, 1],
    targetL: 4.9,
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
  const wheels: VehProto['wheels'] = []
  const bodyParts: VehProto['bodyParts'] = []
  if (fix.wheelsByName) {
    // v162 КЛАСТЕРНЫЙ СПЛИТ: у автора колесо может быть ОДНОЙ нодой
    // на все 4 позиции (buggy: KIT00_FRONT_TIRE × 3 ноды, каждая
    // содержит покрышки/диски ВСЕХ колёс) — вращение такой ноды
    // целиком уносит колёса по кругу («колёса с дисками отлетели»).
    // Решение: колесные геометрии РЕЖЕМ на XZ-кластеры по вершинам
    // (порог = треть длины машины) — каждое физическое колесо
    // становится отдельным мешем (покрышка+диск вместе).
    const wheelParts = parts.filter(p => p.wheelish)
    const bodyOnly = parts.filter(p => !p.wheelish)
    const clusters: { cx: number; cz: number; items: typeof wheelParts }[] = []
    const CL = rawL * s   // длина машины в метрах — порог кластера
    const vpos = new THREE.Vector3()
    for (const p of wheelParts) {
      const pa = p.geo.attributes.position as THREE.BufferAttribute
      // вершины этой ноды по XZ-корзинам (шаг = 0.45·ширины колеса)
      const bins = new Map<string, { cx: number; cz: number; n: number }>()
      for (let i = 0; i < pa.count; i++) {
        vpos.fromBufferAttribute(pa, i)
        const key = `${Math.round(vpos.x / 0.5)},${Math.round(vpos.z / 0.5)}`
        const b = bins.get(key) || { cx: 0, cz: 0, n: 0 }
        b.cx += vpos.x; b.cz += vpos.z; b.n++
        bins.set(key, b)
      }
      // объединить корзины в кластеры (расстояние < порога).
      // v164 БАГФИКС «колёса бочкой»: порог CL·0.8 (=2.72 м у buggy)
      // БОЛЬШЕ колеи (2.4 м) → все 4 шины ноды сливались в ОДИН
      // мегакластер в центре машины → вращение вокруг корпуса,
      // wheelR=1.195 (в 2.6 раза медленнее), frontSteer пуст.
      // Теперь порог ≤1.15 м: > диаметра колеса jeep (0.98), но
      // < колеи и базы — каждая нода режется на 4 честных колеса
      const CLW = Math.min(CL * 0.8, 1.15)
      const localClusters: { cx: number; cz: number; n: number }[] = []
      for (const b of bins.values()) {
        const cx = b.cx / b.n, cz = b.cz / b.n
        const near = localClusters.find(cl => Math.hypot(cl.cx - cx, cl.cz - cz) < CLW)
        if (near) { near.cx = (near.cx * near.n + cx * b.n) / (near.n + b.n); near.cz = (near.cz * near.n + cz * b.n) / (near.n + b.n); near.n += b.n }
        else localClusters.push({ cx, cz, n: b.n })
      }
      // срезать вершины ноды по кластерам
      for (const cl of localClusters) {
        const g = p.geo.clone()
        const pa2 = g.attributes.position as THREE.BufferAttribute
        const idx: number[] = []
        const v2 = new THREE.Vector3()
        for (let i = 0; i < pa2.count; i++) {
          v2.fromBufferAttribute(pa2, i)
          if (Math.hypot(v2.x - cl.cx, v2.z - cl.cz) < CLW) idx.push(i)
        }
        if (idx.length < 24) continue   // мусорный огрызок
        const sliced = sliceGeometry(g, idx)
        if (!sliced) continue
        const ctr = new THREE.Vector3(cl.cx, 0, cl.cz)
        // центр Y возьмём по bbox среза
        sliced.computeBoundingBox()
        ctr.y = (sliced.boundingBox!.min.y + sliced.boundingBox!.max.y) / 2
        const sz = sliced.boundingBox!.getSize(new THREE.Vector3())
        const r = Math.max(sz.y, sz.z) / 2
        wheels.push({ name: `${p.name}#${wheels.length}`, parts: [{ geo: sliced, mat: p.mat }], r, ctr })
        clusters.push({ cx: cl.cx, cz: cl.cz, items: [] })
      }
    }
    for (const p of bodyOnly) bodyParts.push({ geo: p.geo, mat: p.mat })
  } else if (fix.wheelsGeo) {
    // геометрические колёса из манифеста. Система координат центров
    // зависит от вида: pickup — ФИНАЛЬНАЯ (метры, найдены после
    // запечки в v147), truck/moto/bike — СЫРАЯ (переводим: v162
    // центры теперь в СЫРОЙ СИСТЕМЕ ПОСЛЕ ОРИЕНТАЦИИ, но БЕЗ
    // масштаба/сдвига — применяем только масштаб+сдвиг).
    // Колесо автора остаётся в кузове (выглядит как есть), а для
    // вращения кладём НЕВИДИМЫЙ диск-посредник на то же место.
    for (const w of fix.wheelsGeo) {
      let cw: THREE.Vector3
      let r: number
      if (fix.wheelsIn === 'final') {
        cw = new THREE.Vector3(w.c[0], w.c[1], w.c[2])
        r = w.r
      } else {
        // сырой центр: сначала ориентация, потом масштаб+сдвиг M2
        cw = new THREE.Vector3(w.c[0], w.c[1], w.c[2]).applyMatrix4(orient).applyMatrix4(M)
        r = w.r * s
      }
      const geo = new THREE.CylinderGeometry(r, r, 0.001, 12).rotateZ(Math.PI / 2)
      const mat = new THREE.MeshBasicMaterial({ visible: false })
      wheels.push({ name: `wheel_${wheels.length}`, parts: [{ geo, mat }], r, ctr: cw })
    }
    for (const p of parts) bodyParts.push({ geo: p.geo, mat: p.mat })
  } else {
    // лодки: колёс нет
    for (const p of parts) bodyParts.push({ geo: p.geo, mat: p.mat })
  }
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
    if (!loader) loader = new GLTFLoader()
    let ok = 0
    for (const kind of kinds) {
      try {
        const g = await loader.loadAsync('/models/vehicles/' + VEH_FILES[kind])
        const proto = parseProto(kind, g.scene)
        if (proto && proto.bodyParts.length + proto.wheels.length > 0) { protos.set(kind, proto); ok++ }
        else console.warn('[vehicles3d] no meshes in', VEH_FILES[kind])
      } catch (e) {
        console.warn('[vehicles3d] load fail', kind, (e as Error).message?.slice(0, 80))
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

  for (const p of proto.bodyParts) {
    const m = new THREE.Mesh(p.geo, p.mat.clone())
    m.name = 'bodyTex'
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
  }

  for (const w of proto.wheels) {
    const ctr = w.ctr.clone()
    const isFront = ctr.z > front - 1.2 // близко к переднему краю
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
    out.push({ upgraded: 1, wheels: built.wheels, frontSteer: built.frontSteer, wheelR: built.wheelR })
  }
  return out
}
