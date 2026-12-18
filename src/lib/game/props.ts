// ============================================================
// v175/v176 «ИСХОДНОЕ КАЧЕСТВО» + фикс «КОЛЕСО НЕ ЗАГРУЗИЛОСЬ»:
// HQ-пропы со Sketchfab (через download-API игрока):
//  • Колесо обозрения «Припять» (Yarik16, CC-BY, 116 нод):
//    модель = опоры/лестницы (СТАТИКА) + обод/спицы (СПИН) +
//    19 кабинок на ободе. При загрузке разделяем дерево:
//    «спин»-группа → parkAnim.wheel (вращение game.ts), опоры —
//    в сцену, кабинки — группы-обёртки gondolas[i] (контр-
//    вращение, посадка F как раньше, схема v45 сохранена).
//    ФИКС v176 (жалоба «колесо не загрузилось»): прошлая версия
//    искала кабинки по /^cab\d+/ — реальные имена cab_13 /
//    cab.001_18 НЕ матчатся → 0 кабинок → колесо молча не
//    вращалось и не сажалось. Теперь: /^cab/ + перенос корпуса
//    в обёртку на ободе.
//  • Деревянные окна (Colin.Greenall, CC-BY, «OLD PAINTED
//    WOODEN WINDOWS», 5 вариантов) — на фронтоны жилых домов
//    (там, где процедурные addWindow не ставит), норм-высота.
// ============================================================
import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'

/** колесо «Припять» (Yarik16): центры/радиусы в МОДЕЛЬНЫХ единицах
 *  (проверено пробой scripts/probe_ferris.mjs: ступица (0, 0.14, −0.04),
 *  обод r=1.57, низ опор −1.79, кабинки r≈1.475, 19 шт) */
export const FERRIS = {
  hubY: 0.14,
  rimR: 1.57,
  groundY: -1.79,
  cabR: 1.475,
  cabins: 19,
}

interface FerrisProto {
  /** вращающаяся часть: обод+спицы+кабинки (pivot в центре колеса) */
  spin: THREE.Group
  /** статика: опоры/лестницы/основание (pivot в центре колеса) */
  support: THREE.Group
  loaded: true
}

interface WindowProto {
  group: THREE.Group
  w: number
  h: number
}

let ferrisProto: FerrisProto | null = null
let windowProto: WindowProto | null = null
let propsPromise: Promise<boolean> | null = null
const propsCbs: (() => void)[] = []

export function propsReady(): boolean {
  return ferrisProto !== null || windowProto !== null
}

export function onPropsLoaded(cb: () => void): void {
  if (propsReady()) { cb(); return }
  propsCbs.push(cb)
}

/** грузить оба пропа (однократно) */
export function loadProps(): Promise<boolean> {
  if (propsPromise) return propsPromise
  if (typeof window === 'undefined') {
    propsPromise = Promise.resolve(false)
    return propsPromise
  }
  propsPromise = (async () => {
    const loader = getGLTFLoader()
    // --- колесо ---
    try {
      const g = await loader.loadAsync('/models/props/ferris_wheel.glb')
      const root = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
      const spin = new THREE.Group()    // вращается
      const support = new THREE.Group() // стоит
      // имена узлов спиц/ободов из пробы (2_117 — внешний обод
      // d=3.14; 3_116/4_118 — внутренние кольца; 6_113 — центр;
      // 1_114/bolts1_115 — ступичные болты)
      const wheelNames = new Set(['1_114', '2_117', '3_116', '4_118', '6_113', 'bolts1_115'])
      for (const o of [...root.children]) {
        const b = new THREE.Box3().setFromObject(o)
        if (b.isEmpty()) { support.add(o); continue }
        const c = b.getCenter(new THREE.Vector3())
        const s = b.getSize(new THREE.Vector3())
        const r = Math.hypot(c.x, c.y - FERRIS.hubY)   // радиус от ступицы
        if (wheelNames.has(o.name)) {
          spin.add(o)                                   // обод/спицы/ступица
        } else if (r > 1.2) {
          spin.add(o)                                   // кабинки + тяги на ободе
        } else {
          support.add(o)                                // опоры/лестницы/мотор у земли
        }
      }
      // pivot обеих групп — в ЦЕНТРЕ колеса (как у процедурного v44)
      const center = new THREE.Vector3(0, FERRIS.hubY, 0)
      const repivot = (grp: THREE.Group) => {
        const wrap = new THREE.Group()
        wrap.add(grp)
        grp.position.sub(center)
        return wrap
      }
      ferrisProto = { spin: repivot(spin), support: repivot(support), loaded: true }
      console.log('[props] колесо «Припять»:', spin.children.length, 'нод спин /', support.children.length, 'опоры')
    } catch (e) {
      console.warn('[props] колесо load fail:', (e as Error).message?.slice(0, 80))
    }
    // --- окна ---
    // v179 ФИКС «ОКНА ВИСЯТ В 3-4 М»: у GLB-меша окна origin в
    // стороне от самого переплёта (модель-сцена со смещением) —
    // клон ставился «рядом с точкой», а не В точке. Репивот:
    // обёртка переносит bbox-центр в (0,0,0), низ меша — на y=0.
    // v179 ФИКС «НЕ ПРОЗРАЧНЫЕ»: стекло модели — opaque-материал
    // (Sketchfab конвертация) → делаем полупрозрачным (opacity
    // 0.55, тёмно-синее бутылочное) + рама остаётся деревом
    try {
      const g = await loader.loadAsync('/models/props/window_wood.glb')
      const first = g.scene.getObjectByName('WINDOW1_standardSurface6_0')
      if (first) {
        // прозрачное стекло: материалы с картой в названии glass
        // ИЛИ самый гладкий/тёмный материал → PhysicalMaterial
        first.traverse(o => {
          const m = o as THREE.Mesh
          if (!m.isMesh) return
          const mats = Array.isArray(m.material) ? m.material : [m.material]
          for (const mat of mats) {
            const std = mat as THREE.MeshStandardMaterial
            const nm = (std.name || '').toLowerCase() + (std.userData?.name || '')
            if (/glass|стекл/.test(nm) || std.metalness > 0.1) {
              std.transparent = true
              std.opacity = 0.55
              std.roughness = 0.1
              std.metalness = 0
              std.depthWrite = false
              std.side = THREE.DoubleSide
              std.color.multiplyScalar(0.6)
            }
          }
        })
        // репивот: bbox-центр (x,z) и низ — в origin обёртки
        const wrap = new THREE.Group()
        wrap.add(first)
        const b = new THREE.Box3().setFromObject(wrap)
        const c = b.getCenter(new THREE.Vector3())
        first.position.sub(c)                      // центр bbox → (0,0,0)
        first.position.y += b.getSize(new THREE.Vector3()).y / 2   // низ на 0
        // замеряем уже репивоченный
        const b2 = new THREE.Box3().setFromObject(wrap)
        const s2 = b2.getSize(new THREE.Vector3())
        // v179-ФИКС «ОКНО 130 МЕТРОВ»: модель в сантиметрах (Sketchfab
        // export) — нормируем прототип к 1×1 м: тогда игровой масштаб
        // задаётся ТОЛЬКО в game.ts (targetH/targetW), сюрпризов нет
        const norm = 1 / Math.max(s2.x, s2.y)
        first.scale.setScalar(norm)
        const b3 = new THREE.Box3().setFromObject(wrap)
        const s3 = b3.getSize(new THREE.Vector3())
        windowProto = { group: wrap, w: Math.max(0.01, s3.x), h: Math.max(0.01, s3.y) }
        console.log('[props] окно дерево (репивот+норм v179):', windowProto.w.toFixed(3), '×', windowProto.h.toFixed(3))
      }
    } catch (e) {
      console.warn('[props] окно load fail:', (e as Error).message?.slice(0, 80))
    }
    for (const cb of propsCbs) { try { cb() } catch (e) { console.warn(e) } }
    propsCbs.length = 0
    return propsReady()
  })()
  return propsPromise
}

/** деревянное окно-прототип (норм-ширина прото.w) — для клонирования;
 *  null пока кит не загружен */
export function getWoodWindowProto(): { group: THREE.Group; w: number; h: number } | null {
  if (!windowProto) return null
  return { group: windowProto.group.clone(true), w: windowProto.w, h: windowProto.h }
}

// ------------------------------------------------------------
// v248 «ГОРОДСКИЕ ПРОПЫ ПОЛЬЗОВАТЕЛЯ» (PolyHaven, CC0): гидрант
// (выбор 42.1-доп), дорожный барьер (52.1), камера наблюдения
// (53.1). Прототип: репивот (низ на 0, центр XZ в 0) + нормировка
// к 1 м высоты — игровой размер задаётся в placeCityProp.
// ------------------------------------------------------------
interface CityPropProto {
  group: THREE.Group
  /** высота прототипа после нормировки к 1 м */
  h: number
  /** радиус ножевой точки (для коллайдера), м */
  r: number
}
const cityProps = new Map<string, CityPropProto>()
let cityPropsPromise: Promise<boolean> | null = null

/** грузить городские пропы (однократно, после loadProps) */
export function loadCityProps(): Promise<boolean> {
  if (cityPropsPromise) return cityPropsPromise
  if (typeof window === 'undefined') {
    cityPropsPromise = Promise.resolve(false)
    return cityPropsPromise
  }
  cityPropsPromise = (async () => {
    const loader = getGLTFLoader()
    // [ключ, файл, ножевой радиус коллайдера в масштабе 1 м]
    const defs: [string, string, number][] = [
      ['hydrant', 'fire_hydrant_ph.glb', 0.16],
      ['road_barrier', 'road_barrier_ph.glb', 0.75],
      ['security_camera', 'security_camera_ph.glb', 0.1],
    ]
    for (const [key, file, r] of defs) {
      try {
        const g = await loader.loadAsync('/models/props/' + file)
        const first = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
        const wrap = new THREE.Group()
        wrap.add(first)
        const b = new THREE.Box3().setFromObject(wrap)
        const c = b.getCenter(new THREE.Vector3())
        first.position.sub(c)
        first.position.y += b.getSize(new THREE.Vector3()).y / 2
        // нормировка к высоте 1 м (как окна v179 — сюрпризов с
        // масштабом модели нет, размер задаёт рассадка)
        const b2 = new THREE.Box3().setFromObject(wrap)
        const h = b2.getSize(new THREE.Vector3()).y
        first.scale.setScalar(1 / h)
        cityProps.set(key, { group: wrap, h: 1, r: r })
        console.log('[props] v248 city-prop', key, 'готов')
      } catch (e) {
        console.warn('[props] v248', key, 'load fail:', (e as Error).message?.slice(0, 80))
      }
    }
    return cityProps.size > 0
  })()
  return cityPropsPromise
}

export function cityPropsReady(): boolean {
  return cityProps.size > 0
}

/** клон городского пропа высотой h метров; null — не загружен.
 *  Возвращает { group, r } — r: ножевой радиус для коллайдера в метрах */
export function buildCityProp(key: string, h: number): { group: THREE.Group; r: number } | null {
  const p = cityProps.get(key)
  if (!p) return null
  const g = p.group.clone(true)
  g.scale.setScalar(h)
  g.name = 'cityprop:' + key
  g.traverse(o => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.castShadow = true
    m.receiveShadow = false
    m.frustumCulled = true
  })
  return { group: g, r: p.r * h }
}

// ------------------------------------------------------------
// v249 «ЗДАНИЯ ПОЛЬЗОВАТЕЛЯ» (Sketchfab CC-BY, выбор из каталога):
// маяк 15.2, водобашня 16.1, радиовышка 18.1, караулка 19.1,
// качалка-анимация 24.1, портовый кран 25.2, экскаватор 26.2,
// ангар 28.1, сруб 39.1, дача 14.2, контейнер 47.1, забор-ПО2
// 32.2, снегоход 41.1, дрезина 46.4, гирлянда 3.1, пляж 76.1/76.2.
// Отличие от cityProps: прототип НЕ нормируется к 1 м — модель
// ставится в МИРОВОМ масштабе по фактической высоте исходника
// (repivot: низ на 0, центр XZ в 0), отдельные ключи масштаба.
// ------------------------------------------------------------
interface WorldPropProto {
  group: THREE.Group
  /** фактический размер原型а, м (после опционального доп-масштаба) */
  size: THREE.Vector3
}
const worldProps = new Map<string, WorldPropProto>()
/** v249: анимации прототипов (клоны их не несут — берём отсюда) */
const worldPropClips = new Map<string, THREE.AnimationClip[]>()
let worldPropsPromise: Promise<boolean> | null = null

/** [ключ, файл, каталог, доп.масштаб, tint?] — масштаб <1 уменьшает
 *  модель; v249.3: 5-й элемент (необязательный) — цвет материала для
 *  БЕСТЕКСТУРНЫХ моделей («глиняный» белый → крашеный металл) */
type WorldPropDef = [string, string, string, number, number?]
const WORLD_PROP_DEFS: WorldPropDef[] = [
  ['lighthouse_sf', 'lighthouse.glb', 'buildings', 1],
  ['watertower_sf', 'water_tower.glb', 'buildings', 1],
  ['radiotower_sf', 'radio_tower.glb', 'buildings', 1],
  ['watchtower_sf', 'watch_tower.glb', 'buildings', 1],
  ['pumpjack_sf', 'pumpjack.glb', 'buildings', 1],      // АНИМ (1 клип)
  ['crane_sf', 'harbor_crane.glb', 'buildings', 1],
  ['excavator_sf', 'excavator.glb', 'vehicles', 1],
  ['hangar_sf', 'hangar.glb', 'buildings', 1],
  ['logcabin_sf', 'log_cabin.glb', 'buildings', 1],
  ['dacha_sf', 'soviet_dacha.glb', 'buildings', 1],
  ['container_sf', 'container.glb', 'props', 1],
  ['fence_sf', 'fence_po2.glb', 'props', 1],
  ['snowmobile_sf', 'snowmobile.glb', 'vehicles', 1],
  ['handcar_sf', 'handcar.glb', 'vehicles', 1],
  ['fairy_lights_sf', 'fairy_lights.glb', 'props', 1],
  ['beach_kit_sf', 'beach_kit.glb', 'props', 1],
  ['beach_umbrella_sf', 'beach_umbrella.glb', 'props', 1],
  ['oil_barrel_sf', 'oil_barrel.glb', 'props', 1],
  // v249 фауна-декор (выбор 55.1 щука / 56.1 краб)
  ['pike_sf', 'pike.glb', 'fauna', 1],
  ['crab_sf', 'crab.glb', 'fauna', 1],
  // ---- v249.3 «ДОКАЧКА ВЫБОРА ИГРОКА» (42 модели каталога v249,
  // Sketchfab CC-BY; выбор игрока: первый вариант каждой категории) ----
  // городское / советское
  ['bus_stop_sf', 'bus_stop_soviet.glb', 'props', 1],
  ['bench_sf', 'park_bench.glb', 'props', 1],
  ['garages_sf', 'garages_soviet.glb', 'buildings', 1],
  ['gasstation_sf', 'gas_station_soviet.glb', 'buildings', 1],
  ['substation_sf', 'substation_soviet.glb', 'buildings', 1],
  ['residential_sf', 'residential_old.glb', 'buildings', 1],
  ['shop_sf', 'shop_soviet.glb', 'buildings', 1],
  ['grain_elevator_sf', 'grain_elevator.glb', 'buildings', 1],
  ['old_pier_sf', 'old_pier.glb', 'buildings', 1],
  ['meteo_sf', 'meteo_station.glb', 'buildings', 1, 0xb9c2c6],   // без текстур — «крашеный металл»
  ['radiotelescope_sf', 'radio_telescope.glb', 'buildings', 1],  // v249.4: 32.2 «MM wave Solar» — 0.8 МБ, 126К трис
  ['fire_lookout_sf', 'fire_lookout.glb', 'buildings', 1],
  ['ski_gondola_sf', 'ski_gondola_station.glb', 'buildings', 1],
  ['observatory_sf', 'observatory.glb', 'buildings', 1],
  ['carousel_sf', 'carousel_xmas.glb', 'buildings', 1],        // АНИМ (1 клип)
  ['vault_door_sf', 'vault_door.glb', 'buildings', 1],          // АНИМ
  ['furniture_sf', 'furniture_soviet.glb', 'props', 1],
  ['industrial_sf', 'industrial_set.glb', 'props', 1],
  ['farm_set_sf', 'farm_set.glb', 'props', 1],
  ['snowman_sf', 'snowman.glb', 'props', 1],
  ['cones_sf', 'traffic_cones.glb', 'props', 1],
  ['xmas_decorated_sf', 'xmas_tree_decorated.glb', 'nature', 1],
  ['icicles_sf', 'icicles.glb', 'nature', 1],
  ['snow_pile_sf', 'snow_pile.glb', 'nature', 1],
  ['rock_snow_sf', 'rock_snow.glb', 'nature', 1],
  ['amanita_sf', 'amanita.glb', 'nature', 1],
  ['snow_bush_sf', 'snow_bush.glb', 'nature', 1],
  // транспорт (декор): мотоцикл с коляской, лодка, Ан-2, мотодельтаплан
  ['dnepr_sf', 'dnepr_sidecar.glb', 'vehicles', 1],
  ['fisher_boat_sf', 'fisher_boat.glb', 'vehicles', 1],
  ['an2_sf', 'an2.glb', 'vehicles', 1],
  ['paramotor_sf', 'paramotor.glb', 'vehicles', 1],
  // фауна: ворон/чайка (АНИМ-полёт), лиса стоящая, дрон, удочка (риг)
  ['raven_sf', 'raven.glb', 'fauna', 1],
  ['seagull_sf', 'seagull.glb', 'fauna', 1],
  ['fox_standing_sf', 'fox_standing.glb', 'fauna', 1],
  ['drone_sf', 'drone.glb', 'fauna', 1],
  ['fishing_rod_sf', 'fishing_rod.glb', 'items', 1],
]

/** v249.3: слушатели «прототип готов» (посадка пропов по мере
 *  загрузки — зданиям не нужно ждать всего кита) */
const onWorldPropReady: ((key: string) => void)[] = []
export function onWorldPropLoaded(fn: (key: string) => void): () => void {
  onWorldPropReady.push(fn)
  return () => { const i = onWorldPropReady.indexOf(fn); if (i >= 0) onWorldPropReady.splice(i, 1) }
}

/** грузить мировые здания (однократно) */
export function loadWorldProps(): Promise<boolean> {
  if (worldPropsPromise) return worldPropsPromise
  if (typeof window === 'undefined') {
    worldPropsPromise = Promise.resolve(false)
    return worldPropsPromise
  }
  worldPropsPromise = (async () => {
    const loader = getGLTFLoader()
    // v249.3: загрузка ПУЛОМ по 4 (как кит природы v179.1, но с лимитом):
    // 70 моделей подряд тянулись бы 30-60 с, поэтому сетевые потоки
    // перекрываются, каждое здание встаёт в мир по мере готовности.
    // Лимит 4 обязателен: полный Promise.all на 70+ моделях держит
    // одновременно все Draco-декоды и все ImageBitmap — пик памяти
    // +2 ГБ (headless-рендер падал по OOM именно здесь), на слабой
    // машине это вклад в «выкинуло из игры»
    const loadOne = async ([key, file, dir, scale, tint]: WorldPropDef) => {
      if (worldProps.has(key)) return
      try {
        const g = await loader.loadAsync(`/models/${dir}/${file}`)
        const first = g.scene.getObjectByName('GLTF_SceneRootNode') ?? g.scene
        const wrap = new THREE.Group()
        wrap.add(first)
        if (tint !== undefined) {
          first.traverse(o => {
            const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
            if (!mat) return
            for (const m of Array.isArray(mat) ? mat : [mat]) {
              const cm = m as THREE.MeshStandardMaterial
              if (cm.color && !('map' in cm && cm.map)) cm.color.setHex(tint)
            }
          })
        }
        const b = new THREE.Box3().setFromObject(wrap)
        const c = b.getCenter(new THREE.Vector3())
        first.position.sub(c)
        first.position.y += b.getSize(new THREE.Vector3()).y / 2
        if (scale !== 1) first.scale.setScalar(scale)
        wrap.updateMatrixWorld(true)
        const b2 = new THREE.Box3().setFromObject(wrap)
        worldProps.set(key, { group: wrap, size: b2.getSize(new THREE.Vector3()) })
        if (g.animations?.length) worldPropClips.set(key, g.animations)
        onWorldPropReady.forEach(fn => { try { fn(key) } catch { /* soft */ } })
      } catch (e) {
        console.warn('[props] v249', key, 'fail:', (e as Error).message?.slice(0, 70))
      }
    }
    const queue = [...WORLD_PROP_DEFS]
    const worker = async (): Promise<void> => { while (queue.length) await loadOne(queue.shift() as WorldPropDef) }
    await Promise.all([worker(), worker(), worker(), worker()])
    console.log('[props] v249 мировые здания:', worldProps.size, '/', WORLD_PROP_DEFS.length)
    return worldProps.size > 0
  })()
  return worldPropsPromise
}

/** клон мирового здания; height — ЦЕЛЕВАЯ высота в метрах (0 = как
 *  есть, в масштабе исходника). Возвращает { group, size } */
export function buildWorldProp(key: string, height = 0): { group: THREE.Group; size: THREE.Vector3 } | null {
  const p = worldProps.get(key)
  if (!p) return null
  const g = p.group.clone(true)
  // у анимированных клонов — поднять анимацию (миксеры создаёт звавший)
  if (height > 0) g.scale.setScalar(height / p.size.y)
  g.name = 'worldprop:' + key
  const size = p.size.clone()
  if (height > 0) size.multiplyScalar(height / p.size.y)
  g.traverse(o => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.castShadow = true
    m.receiveShadow = true
  })
  return { group: g, size }
}

/** есть ли прототип (для рассадки: не ставить, если не загрузился) */
export function worldPropReady(key: string): boolean {
  return worldProps.has(key)
}

/** v249: анимационный клип прототипа (для миксера клона) */
export function getWorldPropClip(key: string, idx = 0): THREE.AnimationClip | null {
  return worldPropClips.get(key)?.[idx] ?? null
}

/** колесо в масштабе мира.
 *  Возвращает { spin, support, gondolas, cabinWorldR, hubLift }:
 *   spin/support — pivot в центре колеса (позиция = ступица),
 *   gondolas[i] — группы-обёртки кабинок: pivot в ТОЧКЕ ЦЕНТРА
 *   корпуса (сиденье ниже на RIDE.wheelSeatDrop, см. rides.ts),
 *   cabinWorldR — радиус кабинок в мировых метрах,
 *   hubLift — высота ступицы НАД ЗЕМЛЁЙ в мировых метрах при
 *   данном масштабе (низ опор модели стоит на земле) */
export function buildFerrisWheel(targetR: number): {
  spin: THREE.Group
  support: THREE.Group
  gondolas: THREE.Group[]
  cabinWorldR: number
  hubLift: number
} | null {
  if (!ferrisProto) return null
  const scale = targetR / FERRIS.rimR
  const spin = ferrisProto.spin.clone(true)
  const support = ferrisProto.support.clone(true)
  for (const grp of [spin, support]) {
    grp.scale.setScalar(scale)
    grp.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true }
    })
  }
  // кабинки: ищем рекурсивно узлы-корпуса /^cab/ (cab_13,
  // cab.001_18, …). repivot-обёртка перенесла прототип на
  // (0, −0.14, 0) — центры кабинок в системе спина ≈ их
  // модельные координаты минус ступица
  const gondolas: THREE.Group[] = []
  const cabList: THREE.Object3D[] = []
  spin.traverse(o => { if (/^cab/.test(o.name)) cabList.push(o) })
  for (const cab of cabList) {
    const b = new THREE.Box3().setFromObject(cab)
    if (b.isEmpty()) continue
    const c = b.getCenter(new THREE.Vector3())
    const r = Math.hypot(c.x, c.y)
    if (r < 0.8 || r > 2.2) continue
    const wrapper = new THREE.Group()
    wrapper.position.copy(c)
    // отцепить корпус от родителя и перенести в обёртку,
    // сохраняя мировую позицию локальным сдвигом
    cab.parent?.remove(cab)
    cab.position.sub(c)
    wrapper.add(cab)
    spin.add(wrapper)
    gondolas.push(wrapper)
  }
  gondolas.sort((a, b) => Math.atan2(a.position.x, a.position.y) - Math.atan2(b.position.x, b.position.y))
  // высота ступицы над землёй: (hubY − groundY) модельных → мир
  const hubLift = (FERRIS.hubY - FERRIS.groundY) * scale
  return { spin, support, gondolas, cabinWorldR: FERRIS.cabR * scale, hubLift }
}
