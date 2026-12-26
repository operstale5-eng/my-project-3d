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
import { probeLite } from './probe247'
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
// v282: windowProto удалён вместе с моделью окна (репорт юзера)
let propsPromise: Promise<boolean> | null = null
const propsCbs: (() => void)[] = []

export function propsReady(): boolean {
  return ferrisProto !== null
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
    // v282: окно window_wood.glb УДАЛЕНО по репорту юзера (addWindows не вызывался с v218 — мёртвый код, окна рисует процедурное стекло winMat)
    for (const cb of propsCbs) { try { cb() } catch (e) { console.warn(e) } }
    propsCbs.length = 0
    return propsReady()
  })()
  return propsPromise
}

// v282: getWoodWindowProto удалён вместе с моделью окна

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
    // v253: мелким городским пропам (гидрант 0,7 м / камера / барьер)
    // тени ОТКЛЮЧЕНЫ: на земле их тень почти не видна, а каждый
    // castShadow добавляет вызов в ТЕНЕВОМ проходе (удвоение).
    m.castShadow = false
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
  // v252 «ТУАС» (выбор юзера, Brout CC-BY): маяк 16.8 м на мысу
  // «РУМБ» — замена процедурной башни (снята: world.ts LH_PROC=false)
  // и детального скана lighthouse.glb v249 (ниже в списке — на карте
  // больше НЕ ставится, из загрузки убран)
  ['tuas_lighthouse_sf', 'tuas_lighthouse.glb', 'buildings', 1],
  // v252 «ДОМИК НА ФЕРМУ» (Vitalii.Sandula CC-BY): кирпичный дом
  // с сараем и курятником — ФЕРМА «ЗАРЕЧЬЕ» (НЕ замена, новый объект)
  ['rural_house_sf', 'rural_house.glb', 'buildings', 1],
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
  // ---- v258 «10 МОДЕЛЕЙ ПО ВЫБОРУ ИГРОКА» (Sketchfab, CC Attribution) ----
  // качели — двор школы ЦЕНТРАЛЬНОГО и площадка ЛУГОВОЕ
  ['swing_sf', 'swing_set.glb', 'props', 1],
  // почтовый ящик Почты России — у дороги в КАМЕНКЕ
  ['mailbox_sf', 'mailbox_ru.glb', 'props', 1],
  // башенный кран — стройплощадка ПОРТА «ЗАТОН»
  ['towercrane_sf', 'tower_crane.glb', 'buildings', 1],
  // рогоз (cattail) — берега: у фермы и порта
  ['cattail_sf', 'cattail.glb', 'props', 1],
  // буй — вода у порта и пирса КАМЕНКИ
  ['buoy_sf', 'buoy.glb', 'props', 1],
  // v282: военная палатка — мировой декор у «ВЁСНА»/«ЩИТ» (репорт)
  ['tent_military_sf', 'tent_military.glb', 'items', 1],   // v283: файл живёт в items/
  // v283 «КОЛОДЕЦ + МЕБЕЛЬ»: новые GLB (репорт: «интегрируй новый
  // колодец вместо старого и новые мебели — на улице»)
  ['well_wood_sf', 'well_wood.glb', 'props', 1],      // деревенский деревянный
  ['well_stone_sf', 'well_village.glb', 'props', 1],  // каменный с воротом
  ['bench_old_sf2', 'bench_old_sf.glb', 'props', 1],  // старая лавка (скан)
  ['bench6_sf', 'bench6_ussr.glb', 'props', 1],       // 6-местная СССР
  // v287 «ВЫБОР ЮЗЕРА v284-КАТАЛОГА» (8 моделей, CC-BY; сжаты
  // Draco+WebP: 305М → 27М, scripts/v287_fetch_models.py):
  ['niva_sf', 'niva_combine.glb', 'props', 1],        // 1.1 СК-5 «НИВА» комбайн (14.6К)
  ['laz695_sf', 'laz695.glb', 'props', 1],            // 1.3 ЛАЗ-695 «ЛЬВОВ» автобус (116К)
  ['freightcar_sf', 'freight_car.glb', 'props', 1],   // 1.4 товарный вагон (26К)
  ['wallunit_sf', 'wall_unit.glb', 'props', 1],       // 1.5 советская стенка «горка» (30К)
  ['sovtv_sf', 'soviet_tv.glb', 'props', 1],          // 1.6 ламповый телевизор (11К)
  ['fridgezil_sf', 'fridge_zil.glb', 'props', 1],     // 1.7 холодильник «ЗИЛ Москва» (32К)
  ['mi8_sf', 'mi8_amtsh.glb', 'props', 1],            // 1.11 Ми-8АМТШ на площадке (610К)
  ['waterpump_sf', 'water_pump.glb', 'props', 1],     // 1.14 водоколонка (фотограмметрия)
  ['chair_sf', 'chair_soviet.glb', 'props', 1],       // стул советский
  ['sofa_sf', 'sofa_soviet.glb', 'props', 1],         // диван советский
  // спасательный круг — пирс КАМЕНКИ + причал порта
  ['lifering_sf', 'life_preserver.glb', 'props', 1],
  // ежи (противотанковые) — въезды базы «ЩИТ»
  ['tanktrap_sf', 'tank_trap.glb', 'props', 1],
  // катушка колючей проволоки — база «ЩИТ» и руины
  ['barbed_sf', 'barbed_spool.glb', 'props', 1],
  // радиостанция РБМ — РАДИОСТАНЦИЯ «ГОРИЗОНТ»
  ['rbmstation_sf', 'rbm_radio.glb', 'buildings', 1],
  // отбойник с торцевой секцией — трасса к ПОРТУ
  ['guardrail_sf', 'guardrail.glb', 'props', 1],
  // v250: snowmobile_sf УДАЛЁН — вместо декорации настоящий транспорт
  // Polaris 850 (kind 'snowmobile', vehicles3d VEH_FILES polaris_850.glb)
  // ['snowmobile_sf', 'snowmobile.glb', 'vehicles', 1],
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
  ['residential_sf', 'residential_old.glb', 'buildings', 1],
  ['shop_sf', 'shop_soviet.glb', 'buildings', 1],
  ['old_pier_sf', 'old_pier.glb', 'buildings', 1],
  ['meteo_sf', 'meteo_station.glb', 'buildings', 1, 0xb9c2c6],   // без текстур — «крашеный металл»
  ['radiotelescope_sf', 'radio_telescope.glb', 'buildings', 1],  // v249.4: 32.2 «MM wave Solar» — 0.8 МБ, 126К трис
  ['fire_lookout_sf', 'fire_lookout.glb', 'buildings', 1],
  // v250/v251 СНЯТЫ со карты (репорты юзера) — из очереди загрузки
  // убраны тоже, чтобы не тянуть мегабайты без пользы:
  // ski_gondola_sf (станция канатки — теперь процедурная v250),
  // industrial_sf (скрин 3), farm_set_sf (скрины 5-6)
  // v253: observatory.glb НЕ ставится на карту (обсерватория «ЗЕНИТ»
  // процедурная v25) — из загрузки убран: убирает 404 при старте
  ['carousel_sf', 'carousel_xmas.glb', 'buildings', 1],        // АНИМ (1 клип)
  ['gondola_station_sf', 'ski_gondola_station.glb', 'buildings', 1],   // v254: станция канатки (Wilin_Amaurea CC-BY)
  // v255 «ЗАМЕНЫ ПО ВЫБОРУ ИГРОКА» (6 моделей, все CC-BY, выбор юзера:
  // «скачай и интегрируй вот эти»):
  ['street_lamp_sf', 'street_lamp_sf.glb', 'props', 1],        // фонарь (Yni Viar CC-BY)
  ['hay_bale_a_sf', 'hay_bale_a_sf.glb', 'props', 1],          // рулон сена (FrodoUndead CC-BY)
  ['hay_bale_b_sf', 'hay_bale_b_sf.glb', 'props', 1],          // рулон сена (Zbrojmistrz CC-BY)
  ['pylon_sf', 'pylon_sf.glb', 'props', 1],                // опора ЛЭП (rhcreations CC-BY)
  ['storage_tanks_sf', 'storage_tanks_sf.glb', 'props', 1],// парк резервуаров (Duane's Mind CC-BY)
  ['lighthouse_kit_sf', 'lighthouse_kit_sf.glb', 'props', 1], // маяк-кит (aresdavide94 CC-BY)
  ['furniture_sf', 'furniture_soviet.glb', 'props', 1],
  ['snowman_sf', 'snowman.glb', 'props', 1],
  ['cones_sf', 'traffic_cones.glb', 'props', 1],
  ['xmas_decorated_sf', 'xmas_tree_decorated.glb', 'nature', 1],
  ['icicles_sf', 'icicles.glb', 'nature', 1],
  ['amanita_sf', 'amanita.glb', 'nature', 1],
  // транспорт (декор): мотоцикл с коляской, лодка, Ан-2, мотодельтаплан
  ['dnepr_sf', 'dnepr_sidecar.glb', 'vehicles', 1],
  ['fisher_boat_sf', 'fisher_boat.glb', 'vehicles', 1],
  ['an2_sf', 'an2.glb', 'vehicles', 1],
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
    // v258-тест: lite=6 — грузить ТОЛЬКО 10 новых моделей (headless-проба
    // рассадки без 70-модельного кита — иначе OOM в песочнице)
    // v261: + bus_stop_sf / garages_sf — замены старых остановок/ракушек
    // (проба рассадки должна видеть их при lite=6)
    // v271 «ВЕРНИ ДОМ»: + rural_house_sf — дом на ферме «ЗАРЕЧЬЕ»
    // возвращён по репорту юзера; headless-пруф посадки (подошва по
    // max-рельефа + цоколь) должен видеть его при lite=6, иначе пруф
    // грузит все 70 моделей и падает по OOM в песочнице
    const ONLY_V258 = ['swing_sf', 'mailbox_sf', 'towercrane_sf', 'cattail_sf', 'buoy_sf', 'lifering_sf', 'tanktrap_sf', 'barbed_sf', 'rbmstation_sf', 'guardrail_sf', 'fence_sf', 'bus_stop_sf', 'garages_sf', 'rural_house_sf']
    const loadOne = async ([key, file, dir, scale, tint]: WorldPropDef) => {
      if (worldProps.has(key)) return
      if (probeLite(6) && !ONLY_V258.includes(key)) return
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
        // v273: диорама мебели готова — распаковать на предметы
        if (key === 'furniture_sf') { try { unpackFurniture() } catch (e) { console.warn('[props] v273 мебель unpack fail:', e) } }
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
  const _v3 = new THREE.Vector3()
  g.name = 'worldprop:' + key
  const size = p.size.clone()
  if (height > 0) size.multiplyScalar(height / p.size.y)
  g.traverse(o => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    // v259 ОПТИМИЗАЦИЯ ТЕНЕЙ: у SF-моделей ДЕСЯТКИ мелких мешей
    // (болты/прутья/ручки) — каждый castShadow = +1 draw call в
    // теневом проходе (4410 кастеров всего мира!), а тень детали
    // меньше ~35 см на глаз неотличима от тени её хозяина.
    // Кастуем только заметные меши (bbox-диагональ ≥ 0.8 м)
    if (m.geometry) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      const bb = m.geometry.boundingBox!
      const d = bb.getSize(_v3).length()
      m.castShadow = d >= 0.8
    } else m.castShadow = true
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

// ============================================================
// v273 «МЕБЕЛЬ ПО ЗДАНИЯМ» (репорт юзера: «расставь во всех зданиях
// мебель: кресло, столы и стулья, шкафы и т.д., которые ты скачал»):
// furniture_soviet.glb — ДИОРАМА (плита-подставка + 13 узлов-предметов
// в исходных попугаях Blender: шкаф/кровать в метрах, ручки в мм).
// Старая рассадка putW('furniture_sf', ...) таскала ВЕСЬ набор как
// один предмет. Теперь: при загрузке прототипа распаковываем ДЕТИ
// СЦЕНЫ (Object_4..22) в отдельные предметы, нормируем КАЖДЫЙ по
// высоте к реальным размерам (шкаф 2.1 / кровать 0.55 / стол 0.78 /
// стул 0.46 / кресло 0.85 / тумба 0.6 / полка 0.3) — и игра получает
// отдельные предметы для рассадки внутрь зданий.
// ============================================================
export interface FurnitureItem {
  key: string            // 'wardrobe' | 'bed' | 'table' | ...
  obj: THREE.Group       // нормированный предмет (низ на 0, центр XZ в 0)
  size: THREE.Vector3    // размеры в метрах
}
const furnitureItems = new Map<string, FurnitureItem>()
const FURN_READY: (() => void)[] = []

/** подписка «мебель распакована» (ставит рассадку game.ts);
 *  возвращает отписку */
export function onFurnitureLoaded(fn: () => void): () => void {
  FURN_READY.push(fn)
  if (furnitureItems.size) { try { fn() } catch { /* soft */ } }
  return () => {
    const i = FURN_READY.indexOf(fn)
    if (i >= 0) FURN_READY.splice(i, 1)
  }
}

/** v287 «ВЫБОР ЮЗЕРА»: отдельные GLB-модели (стенка/ТВ/ЗИЛ) как
 *  furniture-предметы — нормировка по высоте (стенка 2.05, ТВ 0.62
 *  с ножками, холодильник 1.57), репивот низ-в-0/центр-XZ, тот же
 *  контракт, что у диорамы furniture_soviet (putFurn в game.ts) */
const EXTRA_FURN: [string, string, number][] = [
  ['wallunit', 'wallunit_sf', 2.05],   // стенка «горка» с посудой
  ['sovtv', 'sovtv_sf', 0.62],         // ламповый телевизор
  ['fridgezil', 'fridgezil_sf', 1.57], // холодильник «ЗИЛ Москва»
]
export function registerExtraFurniture(): void {
  for (const [fkey, pkey, hM] of EXTRA_FURN) {
    if (furnitureItems.has(fkey)) continue
    const proto = worldProps.get(pkey)
    if (!proto) continue
    const g = new THREE.Group()
    g.add(proto.group.clone(true))
    g.updateMatrixWorld(true)
    let bb = new THREE.Box3().setFromObject(g)
    const k = hM / Math.max(0.01, bb.max.y - bb.min.y)
    g.scale.multiplyScalar(k)
    g.updateMatrixWorld(true)
    bb = new THREE.Box3().setFromObject(g)
    // репивот: низ на 0, центр XZ в 0 (как unpackFurniture)
    g.children[0].position.set(0, 0, 0)
    g.children[0].position.y -= bb.min.y / g.scale.y
    g.children[0].position.x -= (bb.min.x + bb.max.x) / 2 / g.scale.x
    g.children[0].position.z -= (bb.min.z + bb.max.z) / 2 / g.scale.z
    g.updateMatrixWorld(true)
    const bb2 = new THREE.Box3().setFromObject(g)
    const sz = new THREE.Vector3(
      (bb2.max.x - bb2.min.x), (bb2.max.y - bb2.min.y), (bb2.max.z - bb2.min.z))
    furnitureItems.set(fkey, { key: fkey, obj: g, size: sz })
  }
}

/** есть ли предмет мебели */
export function getFurniture(key: string): FurnitureItem | null {
  return furnitureItems.get(key) ?? null
}

/** все распакованные предметы (для рассадки/пасспортов) */
export function furnitureKeys(): string[] {
  return [...furnitureItems.keys()]
}

/** v273: распаковать диораму furniture_sf на предметы.
 *  Словарь — по МАССИВАМ bbox-соотношений узлов (см. пруф
 *  scripts/v273_furniture_audit.py): самые высокие Object_4/5 —
 *  шкаф+дверцы (38×46×68 попугаев, скейл 0.867 → пара ШКАФОВ),
 *  Object_17 — ТУМБА-комод узкая, Object_11 — КРОВАТЬ высокая,
 *  Object_5/19 — вазы/лампы? НЕТ: 19 — КРЕСЛО (37×37×34 со скейлом
 *  0.021 = игрушечное, в диораме стоит на тумбе), Object_7/8 —
 *  пара СТУЛЬЕВ (0.43×0.68×0.79), Object_15 — СТОЛ-тумба,
 *  Object_9 — ПОЛКА/багет, Object_12 — плинтус (1.53×0.12×3.15),
 *  Object_22 — плита-подставка диорамы (пропускаем), Object_14 —
 *  мелочь (0.33×0.23×0) — ручка/крючок (пропускаем).
 *  Классификация — по высоте в ПОПУГАЯХ с учётом scale узла
 *  (как в пруфе): нормировка к метрам задана словарём ниже. */
const FURN_DEFS: Record<string, { nodeIdx: number[]; hM?: number; zM?: number; label: string }> = {
  // шкалы узлов из GLB: Object_4/5 scale 0.867 (пара больших), Object_19
  // scale 0.021 (маленькая фигурка на тумбе — не предмет мебели),
  // Object_17 scale ~0.5 по Y — ТУМБА
  wardrobe: { nodeIdx: [0], hM: 2.1, label: 'шкаф' },
  wardrobe2: { nodeIdx: [1], hM: 2.1, label: 'шкаф (второй)' },
  // v278 БАГФИКС «КРОВАТЬ-ПЛИТА 6.8×14 м»: пара [5,6] означала
  // «каркас + матрас», но цикл распаковки оставлял ПОСЛЕДНИЙ узел —
  // тонкую плоскость-матрас (3 см), которую нормировка к hM 0.55
  // растягивала в слэб 6.8×14 м (в 7 зданиях с v273!). Теперь берём
  // КАРКАС с изголовьем (узел 5) и нормируем по ДЛИНЕ (zM 1.75 м):
  // получается кровать 0.82×1.29×1.75 (замер габаритов узла —
  // scripts/v278_furn_sizes.py, пропорции картка 0.37:0.80 = 1:2.2,
  // как у настоящей кровати 0.9:2.0)
  bed: { nodeIdx: [5], zM: 1.75, label: 'кровать с изголовьем' },
  chair: { nodeIdx: [2, 3], hM: 0.46, label: 'стулья (пара)' },
  table: { nodeIdx: [7, 8], hM: 0.78, label: 'стол' },
  dresser: { nodeIdx: [9], hM: 0.85, label: 'кресло/комод' },
  shelf: { nodeIdx: [10, 11], hM: 1.2, label: 'стеллаж/полка' },
}

function unpackFurniture() {
  const proto = worldProps.get('furniture_sf')
  if (!proto) return
  // дети сцены прототипа = объекты в локальных осях: их мы и берём
  const sceneRoot = proto.group.getObjectByName('GLTF_SceneRootNode') ?? proto.group.children[0]
  const kids = sceneRoot ? sceneRoot.children : []
  for (const [key, def] of Object.entries(FURN_DEFS)) {
    const objs: THREE.Object3D[] = []
    for (const di of def.nodeIdx) {
      const o = kids[di]
      if (!o) continue
      const g = new THREE.Group()
      g.add(o.clone(true))
      // нормировка: к hM (высота) ИЛИ zM (длина, v278 кровать —
      // нормировка по высоте 0.55 м растягивала тонкий матрас
      // в плиту 6.8×14 м; по длине 1.75 м — правильная кровать)
      g.updateMatrixWorld(true)
      let bb = new THREE.Box3().setFromObject(g)
      const k = def.hM !== undefined
        ? def.hM / Math.max(0.01, bb.max.y - bb.min.y)
        : (def.zM ?? 1) / Math.max(0.01, bb.max.z - bb.min.z)
      g.scale.multiplyScalar(k)
      g.updateMatrixWorld(true)
      bb = new THREE.Box3().setFromObject(g)
      // репивот: низ на 0, центр XZ в 0
      g.children[0].position.set(0, 0, 0)
      g.children[0].position.y -= bb.min.y / g.scale.y
      g.children[0].position.x -= (bb.min.x + bb.max.x) / 2 / g.scale.x
      g.children[0].position.z -= (bb.min.z + bb.max.z) / 2 / g.scale.z
      g.updateMatrixWorld(true)
      const bb2 = new THREE.Box3().setFromObject(g)
      g.children[0].position.y -= bb2.min.y
      g.updateMatrixWorld(true)
      const size = bb2.getSize(new THREE.Vector3())
      // тени: только заметные
      g.traverse(m => {
        const mm = m as THREE.Mesh
        if (mm.isMesh) { mm.castShadow = true; mm.receiveShadow = true }
      })
      if (objs.length === 0) objs.push(g)
      else objs[0] = g   // nodeIdx-пары — один предмет на ключ
    }
    const first = objs[0]
    if (first) {
      const g0 = first as unknown as THREE.Group
      const sz = new THREE.Box3().setFromObject(g0).getSize(new THREE.Vector3())
      furnitureItems.set(key, { key, obj: g0, size: sz })
    }
  }
  console.log('[props] v273 мебель распакована:', [...furnitureItems.keys()].join(', '))
  for (const fn of FURN_READY) { try { fn() } catch { /* soft */ } }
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
