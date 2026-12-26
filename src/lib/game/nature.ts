// ============================================================
// v179 «ПОЛНАЯ ИНТЕГРАЦИЯ ПРИРОДЫ + ОПТИМИЗАЦИЯ»:
//  • ВСЕ деревья/кусты/трава острова — Sketchfab-модели
//    (процедурные ёлки/берёзы v10 УБРАНЫ);
//  • СТАТИКА (сканы) → УПАКОВКА: все меши модели склеиваются в
//    ОДНУ геометрию, текстуры — в ОДИН canvas-атлас → один
//    материал → InstancedMesh = 1 draw call на вид (v178 было
//    4105 мешей-клонов, 5156 calls — рендер падал до 55%);
//  • АНИМАЦИЯ (ветер) — клонами с микшерами, как раньше;
//  • v179 ФИКС «ПРОВАЛИВАНИЕ»: рассадка идёт по сэмплеру
//    ВИДИМОГО рельефа meshHeight() (билиней по сетке меша),
//    а не по аналитической terrainHeight(): сетка ~9 м на
//    склонах выше функции до 2 м — объекты «утопали» в земле.
// grass_scan УДАЛЁН по репорту юзера (30 МБ, 265К трис).
// ============================================================
import * as THREE from 'three'
import { NATURE_SPOTS } from './world'
import { getGLTFLoader } from './gltfLoaders'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** v179: кит моделей. СТАТИЧЕСКИЕ (без анимации) упаковываются в
 *  атлас + InstancedMesh. АНИМИРОВАННЫЕ (oak_wind/blossom_wind/
 *  grass_anim/grass_yard/node_*) остаются клонами. */
// v190 «ПРИОРИТЕТ КИТА»: порядок = порядок батчей загрузки. Раньше
// первыми грузились герои-сканы (oak/pine 5-8МБ) — массовый лес
// (лёгкие LOD) ждал в хвосте, и на слабом железе кит не доезжал
// до него (деревья «не росли»). Теперь: МАССОВЫЙ ЛЕС первым
// (лес виден через первые же батчи), герои и анимации — потом.
// Волны помечены приоритетом P0/P1/P2.
const NATURE_FILES: { key: string; file: string; scene?: number; winter?: boolean }[] = [
  // ---- P0: МАССОВЫЙ ЛЕС (критично: без них «деревьев нет») ----
  { key: 'bush_lod3', file: 'bush_lod3.glb' },           // 2.3К (массовые заросли)
  { key: 'grass_lod', file: 'grass_lod.glb' },           // 775 (трава)
  // v283 «ЖИВАЯ КАРТА»: 2 новых вида от юзера — разнообразие
  // подлеска: пышные дёрн-кочки (simple grass chunks, 8 мешей) и
  // сухая трава LOD (жёлтая степная — юг/поляны)
  { key: 'grass_chunks', file: 'grass_chunks.glb' },     // v283 дёрн
  { key: 'grass_dry', file: 'grass_dry_lod.glb' },       // v283 сухая
  // ---- P1: детализация ближней зоны + кусты ----
  { key: 'bush_lod2', file: 'bush_lod2.glb' },           // 17.6К
  // ---- v210 «ВЫСОКОКАЧЕСТВЕННЫЕ КАК НАШИ» (репорт: «скачай всё
  // что нужно для нашего проекта»): хвойные PolyHaven CC0
  // (collection pine_forest), 2K PBR, Draco+WebP — тот же
  // пайплайн, что у всего кита. fir_tree 20.9М вершин →
  // simplify 3% → 7.9МБ. pine_ph (959М raw) не упростился в 4ГБ
  // песочнице (OOM на weld) — задел в public/assets/v210/;
  // хвойный герой теперь fir_tree (наш pine_scan остаётся).
  // v217: pine_roots СНЯТ — валежник-корни читались как «остатки деревьев»
  { key: 'fern_ph', file: 'fern_ph.glb' },               // v210 папоротник PH (подлесок)
  { key: 'moss_ph', file: 'moss_ph.glb' },               // v210 мох (наземка)
  // v217: dead_trunk_ph СНЯТ — бревно = ствол дерева без кроны
  // v251: dry_branch_ph СНЯТ — сухие ветки = «мёртвые деревья» (скрин 1)
  { key: 'dry_branch_ph', file: 'dry_branch_ph.glb' },   // v254: ВОЗВРАЩЕНА (репорт: «верни сухие ветки-герои»)   // v210 сухие ветки
  { key: 'grass_ph', file: 'grass_ph.glb' },             // v210 трава PH
  // ---- v207: v205-полные сканы СНЯТЫ из кита по репорту юзера
  // («не помогло... удали эти деревья буквально»): в массе они
  // давали «стеклянное нагромождение» (декимация рвёт листовые
  // плоскости) и 290→218 Вт на 1080 Ti. Герои (oak 792К / pine)
  // остаются; полный Savernake-LOD/twist/tree-scan/берёза-полная
  // больше нигде не используются — не грузим вовсе (−2.5 МБ,
  // −4 атласа 2048 в VRAM).
  // ---- P2: ГЕРОИ (сканы) — одиночные экземпляры ----
  { key: 'bush', file: 'bush_scan.glb' },        // куст-скан (герой зарослей)
  // ---- P2: АНИМИРОВАННЫЕ (клоны, не инстансы) ----
  { key: 'grass_anim', file: 'grass_anim.glb' },  // АНИМ трава
  { key: 'grass_yard', file: 'grass_yard.glb' },  // АНИМ дворовая
  // v212 «УДАЛИ БУМАЖНЫЕ»: аним-деревья (oak_wind/blossom_wind/
  // node_*) УДАЛЕНЫ из кита — их «белёсая изнанка» = «бумажные»
  // кроны на 25 репортов юзера. Рассадка также убрана (game.ts,
  // блоки 4/4b/2-Node_Art). Трава-аним остаётся (у земли, читается
  // отлично и не «бумажит»).
  // ---- P2: ДЕКОР (камни/пни/ветки) ----
  { key: 'rock_moss_lod', file: 'rock_moss_lod.glb' },   // 23К
  { key: 'rock_moss2_lod', file: 'rock_moss2_lod.glb' }, // 15К
  { key: 'stones_lod', file: 'stones_lod.glb' },         // 16К
  // v217: пни (stump_lod/stump2_lod) СНЯТЫ — остатки деревьев
  // ---- v198: СВЕЖИЕ 4K-СКАНЫ Sketchfab (базовые CC-BY) ----
  // v248: папоротники fern_beech/fern_polypody/fern_grass СНЯТЫ —
  // юзер их ни разу не видел в игре (репорт), подлесок снова кусты
  // грибы 2K PBR — лесной декор (672 трис, группами у деревьев)
  { key: 'mushroom', file: 'mushroom.glb' },
  // камни-сканы 4K PBR — «герои» (1-3 на локацию, 55-67К трис)
  { key: 'rock_sf_mossy', file: 'rock_mossy.glb' },      // 56К, 4K PBR
  { key: 'rock_sf_park', file: 'rock_park.glb' },        // 67К, 4K PBR
  // v217: rock_sf_forest СНЯТ — «лесных» камней без леса не нужно
  { key: 'rock_moss', file: 'rock_moss_set.glb' },       // герой
  { key: 'rock_moss2', file: 'rock_moss_set2.glb' },     // герой
  { key: 'stones', file: 'stones_set.glb' },             // герой
  // v217: пни-герои (stump/stump2) СНЯТЫ — «дерево без кроны,
  // срубленное дерево»: без леса не имеет смысла (репорт v217)
  // v251: dead_branch СНЯТ — на скрине юзера 1 гора усыпана
  // «мёртвыми деревьями» (это и были сухие ветки-герои 2.4 м)
  { key: 'dead_branch', file: 'dead_branch.glb' },           // v254: ВОЗВРАЩЕНА (герой)       // герой
  // ---- v249 «ПРИРОДА ПОЛЬЗОВАТЕЛЯ» (Sketchfab CC-BY, выбор из
  // каталога: 7.1 пень / 8.1 валежник / 9.1 мох-камень) ----
  // зимний пень-скан (Stump in winter 01, 57К трис): «вернуть пень
  // в лес» — герой-экземпляры у опушек, не для массы
  { key: 'stump_sf', file: 'stump_winter.glb', winter: true },
  // валежник (Pine Fallen Trunk Scan 02, 49К трис): лежащие стволы
  // в чаще — вариация к v210 dry_branch_ph
  { key: 'fallen_sf', file: 'fallen_trunk.glb' },
  // v282: сосёнка-сеянец (pine_sapling_small, PolyHaven CC0 — репорт
  // «эти я не видел»): подлесок хвойных — редкие герои у опушек.
  // v289: winter=true — летом деревьев на острове нет (v217), сосёнки
  // вместе с ёлками только в зимнем режиме (репорт юзера)
  { key: 'sapling_sf', file: 'pine_sapling_s.glb', winter: true },
  // мшистый камень у воды (Stone Oxy Moss Water, 239К→simplify 20%):
  // герой-валун у ручьёв/берегов
  { key: 'mossrock_sf', file: 'moss_stone.glb' },
  // ---- v244 «НОВОГОДНИЕ ЁЛКИ» (только зимний режим: winter=true) ----
  // №7 «Realistic fir trees pack» (LOLIPOP, CC-BY-4.0): ОДИН файл =
  // 4 сцены (по объёмной ёлке LOD0); плоские LOD3-билборды пака
  // (30 вершин — «плоские елки» с репорта) в сборку не входят.
  // Одна копия текстур хвои/коры → packModel строит под четыре
  // сцены ОДИН атлас (см. atlasCache)
  { key: 'fir_large', file: 'fir_pack.glb', scene: 0, winter: true },   // 9.3 м
  { key: 'fir_large2', file: 'fir_pack.glb', scene: 1, winter: true },  // 9.2 м
  { key: 'fir_mid', file: 'fir_pack.glb', scene: 2, winter: true },     // 6.6 м
  { key: 'fir_small', file: 'fir_pack.glb', scene: 3, winter: true },   // 1.5 м
  // №1 «XMas Tree» (anybody, CC-BY-4.0): нарядная ёлка-герой — гирлянда
  // (emissive → «огоньки»), шары, звезда, подарки; 477К трис → только
  // одиночные экземпляры на площадях
  { key: 'xmas_tree', file: 'xmas_tree.glb', winter: true },
  // v248 «ЁЛКА ПОЛЬЗОВАТЕЛЯ» (выбор 1.4): PolyHaven fir_tree_01, CC0,
  // фотореалистичный скан 7,8М трис → simplify 4% = 226К трис, 8.7 МБ.
  // ГЕРОЙ зимнего леса (рощицы у достопримечательностей): не для массы
  // — 226К трис на экземпляр; клонится как xmas_tree (авторские
  // материалы, без атласа — хвоя PH несёт нормали+AO в текстурах)
  { key: 'fir_ph', file: 'fir_ph.glb', winter: true },
]

interface NatureProto {
  group: THREE.Group
  /** высота исходника (м) — нормируем к целевому размеру */
  h: number
  r: number
  /** анимационный клип (ветра) — если есть */
  clip: THREE.AnimationClip | null
  /** v179: упакованная статика (одна геометрия + атлас-материал) */
  packedGeo?: THREE.BufferGeometry
  packedMat?: THREE.MeshStandardMaterial
  /** v247: нижняя точка исходника (м) — для установки «клона» на землю */
  y0?: number
}

/** v247 «ГЕРОИ-КЛОНЫ»: эти ключи ставятся ОРИГИНАЛЬНОЙ сценой GLB со всеми
 *  материалами автора, а не упаковкой. Нарядная ёлка несёт 8 материалов
 *  (стальная мишура metalness 0.92, золотые шары 0.9, самосветящиеся
 *  огоньки и звезда, подарки двух цветов), а упаковка сливает их в один
 *  матовый MeshStandard (metalness 0, roughness 0.9, цвет вершинами) —
 *  «не в исходном качестве». Геометрия та же (477К трис), рисуется
 *  13-ю мешами вместо одного; экземпляров в мире два — площадям можно */
const HERO_CLONE = new Set(['xmas_tree', 'fir_ph'])

const protos = new Map<string, NatureProto>()
let natPromise: Promise<boolean> | null = null
/** v245: в каком режиме кит уже загружен (null — ещё не грузился).
 *  Летний кит + зимний матч → loadWinterExtra() догружает ёлки. */
let natWinter: boolean | null = null
const natCbs: (() => void)[] = []
// v193 «БЫСТРЫЙ СВАП»: кит — очередь, а рассадке масс-леса нужны
// ПЕРВЫЕ 10 моделей (P0-масс + P1-детализация). Раньше она ждала
// ВЕСЬ кит (37 моделей, герои 792К трис парсятся минутами) — юзер
// не дожидался свапа и видел «старые» примитивы. Теперь после
// первых 10 загруженных срабатывает p0-коллбек: свап происходит
// за секунды с начала матча, герои продолжают грузиться в фоне.
// v205: +4 ПОЛНЫХ скана из ссылок v178 — они нужны САМОЙ рассадке
// леса, значит должны быть в P0 (рассадка ждёт готовности P0).
// Упавшие (60с таймаут) вычёркиваются — свап не блокируется.
// v215: масса лиственных — birch_scan (v178-файл юзера, возврат по
// его просьбе «все кроме этих»): v214-фикс атласа квантует её BLEND-альфу
// — она больше не «бумажит» в атласе (пруф: v215_ab, контроль vs фикс).
// Аним-деревья в P0 НЕ нужны: они ставятся клонами после всего кита
// (buildNatureInstance), свап масс-леса их не ждёт.
const P0_KEYS = new Set(['bush_lod3', 'grass_lod', 'bush_lod2'])
/** результат разбора GLB (GLTFLoader.parse): сцены + клипы */
type GLTFParsed = { scene: THREE.Group; scenes?: THREE.Group[]; animations: THREE.AnimationClip[] }
/** v205: эти ключи — ПОЛНЫЕ сканы из v178-ссылок: атлас 2048 им
 *  положен обязательно (их ставим «как в исходнике»); и при
 *  упаковке им нужны нормали (полные сканы несут normalMap).
 *  v214: birch3_sf — та же лига (4 текстуры 4K + BLEND-листва:
 *  атлас 2048 обязателен, иначе мип-квантование съест листву).
 *  v215: birch3_sf снят («эти»); новая лига v178-сканов: birch_scan
 *  (BLEND, атлас 2048 обязателен), oak_group, tree_scan, birch_twist;
 *  аним-деревья НЕ пакуются в атлас (клон-путь) — HD им не нужен. */
// v217: stump/stump2/rock_sf_forest сняты из HD (деревьев/леса нет)
// v246 «ЁЛКИ ПИКСЕЛЬНЫЕ»: пихты пакают в атлас 4096 — хвоя 2048²
// (пересборка из 4K-исходника) + кора 1024² + нормали: полки атласа
// 2048 больше не делит четыре сцены пака
// v248 «ПОЛЬЗОВАТЕЛЬ НЕ ВИДЕЛ» (репорт: «Папоротник я никогда не
// видел в этой игре»): fern_beech/fern_polypody/fern_grass СНЯТЫ из
// кита вместе с рассадкой (каждый 3-й куст в подлеске был ими);
// файлы остаются на диске на случай возврата. v207: полные сканы
// birch_twist/tree_scan и oak_sf СНЯТЫ из кита по репорту юзера.
const HD_KEYS = new Set(['bush_lod2', 'bush',
  'rock_moss', 'rock_moss2', 'stones',
  'rock_sf_mossy', 'rock_sf_park', 'mushroom',
  'fir_large', 'fir_large2', 'fir_mid', 'fir_small',
  // v289: grass_ph — 3 текстуры 2048² (diffuse/normal/ORM): в
  // атласе 2048 каждая съедала целую полку, 2-я и 3-я ужимались в
  // огрызки → трава без нормалей «бумажная». В HD-лиге 4096 все
  // три помещаются целиком
  'grass_ph'])
const p0Cbs: (() => void)[] = []
let p0Fired = false
export function onNatureP0(cb: () => void): void {
  if (p0Fired) { cb(); return }
  p0Cbs.push(cb)
}
/** v193: проверка P0-готовности. Вызывается после каждой загрузки/
 *  падения P0-модели; если все уехали (готовы или упали) — свап
 *  разрешён. Отдельный тикер не нужен: проверка событийная. */
function p0Check(): void {
  if (p0Fired || P0_KEYS.size > 0) return
  p0Fired = true
  console.log('[nature] v193 P0-ГОТОВНОСТЬ: свап масс-леса можно')
  for (const cb of p0Cbs) { try { cb() } catch (e) { console.warn(e) } }
  p0Cbs.length = 0
}
/** v196 «ЭКРАН ЗАГРУЗКИ»: прогресс P0-набора масс-леса (0..1) для
 *  индикатора загрузки. 9 моделей: сосна/дуб/берёза (детальная+
 *  масс), кусты, трава. */
export function natureP0Progress(): number {
  const TOTAL = 13
  return Math.min(1, (TOTAL - P0_KEYS.size) / TOTAL)
}
/** живые микшеры анимированной растительности */
const mixers: THREE.AnimationMixer[] = []

// ------------------------------------------------------------
// v186 «ПЛОТНЫЙ ЛЕС»: ячейки 200×200 м (карта 1600×1600 = 8×8 = 64
// ячейки). v185 было 400 м/16 ячеек при ~1700 деревьев; теперь
// деревьев ~40-55К и мелкая ячейка критична: фрустум камеры (fov 75°,
// дальность 620 м) видит максимум 8-12 ячеек из 64 — г пу статика
// за спиной не шейпится вовсе. По Don McCurdy (three.js forum) клетки
// — канонический паттерн: per-instance каллинг внутри InstancedMesh
// невозможен, а крупный батч с общим boundingSphere не каллится
// никогда. Тени: только ячейки в ~260 м от игрока — теневой фрустум
// 300×300 м и так не видит дальше, а обрабатывать 40К деревьев в
// теневом проходе дважды в кадр нельзя.
// v209 «ФПС-ПЛАН v208.1 ШАГ 1»: возврат к 400 м (4×4 = 16 ячеек).
// Замеры v208 (зонд __perf, SwiftShader): CPU-конвейер 11-13 мс/кадр
// при 929-1125 draw calls — узкое место ЧИСЛО МЕШЕЙ, а не их размер:
// 64 ячейки × ~7 видов = сотни мешей в прогоне матриц; при 16 ячейках
// мешей вдвое меньше при ТОМ ЖЕ фрустуме (крупная клетка куллится
// целиком, но их просто меньше). Пулы: старт 512 (было 256) —
// меньше реаллокаций роста ×2 с копированием матриц.
// ------------------------------------------------------------
const CELL = 200
const CELL_R = 170          // полудиагональ 141 + высоты кустов/травы
// v268 ОПТИМИЗАЦИЯ GPU-BOUND (репорт: «оптимизируй»; юзер-кадр
// ультра: 3809 draw calls / 136.2М трис / 18 мс GPU против 3 мс
// CPU — рендер ограничен ВИДЕОКАРТОЙ; лайт-замер без природы:
// 754 calls, т.е. ~80% нагрузки делают инстансы природы). Ячейка
// 400 м была ГРУБЕЕ лимита видимости (кусты/трава 170 м): пул
// ячейки тянул в кадр кусты на 200+ м позади игрока — на этих
// дистанциях куст 2.3К трис = 4 пикселя. Теперь: ячейки 200 м
// (8×8=64 — как до v209, фрустум куллит точнее), лимиты видимости
// срезаны (170→140 кусты/трава, 250→200 декор/деревья), CELL_R
// 320→170 и тени ячеек 260→200.
/** радиус от ИГРОКА, ближе которого ячейка кастует тень */
export let SHADOW_CELL_DIST = 200
export function setShadowCellDist(d: number): void { SHADOW_CELL_DIST = d }
const instPools = new Map<string, Map<number, { im: THREE.InstancedMesh; n: number; wasShadow?: boolean }>>()

function cellIndex(x: number, z: number): number {
  // v268: карта 1600×1600 при CELL=200 → 8×8 = 64 ячейки (v209 было
  // 400/16 — грубее лимита видимости, см. коммент выше у CELL)
  const cx = Math.min(7, Math.max(0, Math.floor((x + 800) / CELL)))
  const cz = Math.min(7, Math.max(0, Math.floor((z + 800) / CELL)))
  return cz * 8 + cx
}
function cellCenter(cell: number): THREE.Vector3 {
  const cx = cell % 8, cz = Math.floor(cell / 8)
  // v268: центры по формуле карты: -800..800 → 8 ячеек по 200
  return new THREE.Vector3(cx * CELL - 700, 12, cz * CELL - 700)
}
// v272 ПЕРФ (аудит «ПРОКАЧАЙ ИГРУ»): cellCenter аллоцировал Vector3
// на КАЖДУЮ ячейку в updateNatureShadowCulling/CellVisibility — до
// ~1150 аллокаций/кадр (≈9 видов × 64 ячейки × 2 прохода) чисто на
// GC, хотя в hot-loop нужны только X/Z. Скалярные хелперы — ноль
// аллокаций; Vector3-версия осталась для редких мест (boundingSphere
// при создании ячейки/росте пула — раз за матч).
function cellCX(cell: number): number { return (cell % 8) * CELL - 700 }
function cellCZ(cell: number): number { return Math.floor(cell / 8) * CELL - 700 }

/** v186: создать меш-ячейку вида с фиксированной сферой каллинга */
function mkCellMesh(scene: THREE.Scene, p: NatureProto, cell: number, castShadow: boolean): THREE.InstancedMesh {
  // v209: старт пула 512 (было 256) — ячейка 400 м вмещает ~4× больше
  // инстансов, реаллокаций роста ×2 с копированием матриц меньше
  const im = new THREE.InstancedMesh(p.packedGeo!, p.packedMat!, 512)
  im.count = 0
  im.castShadow = castShadow
  im.receiveShadow = false
  im.frustumCulled = true
  // v195 ОПТИМИЗАЦИЯ: ячейка стоит на месте — матрица узла не
  // пересчитывается каждый кадр (сотни ячеек × 60 fps = лишняя
  // работа CPU в updateMatrixWorld всего дерева сцены)
  im.matrixAutoUpdate = false
  im.updateMatrix()
  im.boundingSphere = new THREE.Sphere(cellCenter(cell), CELL_R)
  scene.add(im)
  return im
}

// ------------------------------------------------------------
// v179 УПАКОВКА: меши модели → одна геометрия, текстуры → атлас
// ------------------------------------------------------------
// v189-ПАМЯТЬ: атлас 1024 вместо 2048 (35 канвасов × 4МБ → ×1МБ;
// на деревьях в клетке 128-512px хватает, мипы сглаживают вдали)
// v196 «ПИКСЕЛЬНЫЕ ДЕРЕВЬЯ» (репорт: «почти все не в исходном
// качестве, пиксельные»): МАССОВЫЙ лес остаётся на 1024 (его в
// кадре сотни, память/ширина GPU-памяти критична), а БЛИЖНИЕ
// детальные (pine_lod/oak_group_lod/birch_lod/bush_lod2 — ставятся
// на каждый спот при hi2) и ГЕРОИ (сканы 792К трис) пакуются в
// 2048: клетка атласа получает до 1024px исходной текстуры вместо
// 341-512 — качество как в исходнике модели.
// v200: масс-лес — тоже 2048 (репорт: «всё ещё не исходное качество»
// — 1024-атлас резал исходные текстуры массовых деревьев вдвое)
const ATLAS = 2048
// v246: HD-лига 4096 — новогодние пихты (хвоя 2048² + кора 1024²
// + нормали) не делят полки атласа, иголки не мылят вблизи
const ATLAS_HD = 4096
/** v193 ДИАГНОСТИКА: причина последнего pack-фейла (для report) */
let pkNullReason = ''
/**
 * v197 «ИСХОДНОЕ КАЧЕСТВО ЛЕСА»: shelf-упаковка атласа — каждая
 * текстура занимает прямоугольник СВОЕГО исходного размера (1024×1024
 * так и остаётся 1024×1024), никакого деления на клетки-«мыло».
 * Старый грид (341-512px на текстуру при 6 текстурах) резал исходник
 * в 2-3 раза — юзер видел «пиксельные деревья». Алгоритм: полки
 * сверху вниз (классический shelf next-fit, как в бинарных пacker-ах);
 * текстуры шире атласа ужимаются с сохранением пропорций.
 * Возвращает и UV-трансформ для ремапа.
 */
function packShelf(
  texList: THREE.Texture[],
  atlasSize: number,
  bgHost: boolean,
  blendSet?: Set<THREE.Texture>,
): { canvas: HTMLCanvasElement; rect: { x: number; y: number; w: number; h: number }[] } {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = atlasSize
  const ctx = canvas.getContext('2d', { willReadFrequently: bgHost })!
  ctx.clearRect(0, 0, atlasSize, atlasSize)
  // подготовка: реальные размеры + сортировка по высоте (полки ровнее)
  const items = texList.map((tex, i) => {
    const im = tex.image as { width?: number; height?: number } | undefined
    let w = im?.width ?? 256, h = im?.height ?? 256
    // v197: квадратные рабочие размеры (1024×6991 — это обёртка
    // webp-спрайта; PIL-проверка показала реальные 256×1024/1024×1024)
    w = Math.min(w, atlasSize); h = Math.min(h, atlasSize)
    return { tex, i, w, h }
  }).sort((a, b) => b.h - a.h)
  const rect: { x: number; y: number; w: number; h: number }[] = []
  let x = 0, y = 0, shelfH = 0, mx = 0
  for (const it of items) {
    // не влезает в строку → новая полка
    if (x + it.w > atlasSize) { x = 0; y += shelfH; shelfH = 0 }
    // не влезает по высоте → даунскейл с сохранением пропорций
    let w = it.w, h = it.h
    if (y + h > atlasSize) {
      const k = (atlasSize - y) / h
      h = atlasSize - y; w = Math.max(8, Math.round(w * k))
      if (x + w > atlasSize) { w = atlasSize - x; h = Math.max(8, Math.round(h * (atlasSize - x) / w)) }
    }
    if (w < 8 || h < 8) { w = 8; h = 8 } // последний угол — хоть что-то
    rect[it.i] = { x, y, w, h }
    if (bgHost) {
      // v195 «хост-цвет» под cutout-текстурами (мип-коллапс альфы):
      // средний цвет непрозрачных пикселей — мипы размывают хвою
      // в её же тёмно-зелёный, а не в пустоту
      try {
        const im = it.tex.image as { width?: number } | undefined
        if (im && im.width) {
          const mc = document.createElement('canvas')
          mc.width = mc.height = 8
          const mg = mc.getContext('2d', { willReadFrequently: true })!
          mg.drawImage(it.tex.image as CanvasImageSource, 0, 0, 8, 8)
          const d = mg.getImageData(0, 0, 8, 8).data
          let r = 0, g = 0, b = 0, w2 = 0
          for (let k = 0; k < d.length; k += 4) {
            const a = d[k + 3] / 255
            r += d[k] * a; g += d[k + 1] * a; b += d[k + 2] * a; w2 += a
          }
          if (w2 > 0.5) {
            ctx.fillStyle = `rgb(${Math.round(r / w2)},${Math.round(g / w2)},${Math.round(b / w2)})`
            ctx.fillRect(x, y, w, h)
          }
        }
      } catch { /* хост не достался — прямоугольник прозрачный */ }
    }
    try { ctx.drawImage(it.tex.image as CanvasImageSource, x, y, w, h) } catch { /* битая картинка */ }
    // v247 ФИКС «ПЛОТНЫЕ КАРТОЧКИ» (корень «сильно отличается от
    // Sketchfab», «плоские/бумажные» кроны с v195): «хост-цвет» (заливка
    // выше) делал весь прямоугольник НЕПРОЗРАЧНЫМ — source-over не
    // трогает альфу фона под прозрачными иголками. Зонд: в атласе пака
    // ёлок непрозрачны 31,3 % пикселей (= ровно площадь двух
    // прямоугольников, промежуточной альфы 0) → alphaTest 0.4 не вырезал
    // ничего: ветки-карточки рендерились плотными пластинами (зелёными,
    // со снегом — белыми), а не хвоей. Третий проход destination-in
    // возвращает альфу исходной текстуры, оставляя RGB пустот
    // залитыми хост-цветом (мипы по-прежнему не темнеют кромкой).
    // clip обязателен: destination-in «вне нарисованного» очищает ВЕСЬ
    // канвас — без него затирались ранее уложенные текстуры (ёлки
    // исчезали, оставались стволы — проверено зондом)
    ctx.save()
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
    ctx.globalCompositeOperation = 'destination-in'
    try { ctx.drawImage(it.tex.image as CanvasImageSource, x, y, w, h) } catch { /* битая картинка */ }
    ctx.restore()
    // v214 «НЕ БУМАГА В АТЛАСЕ»: квантование альфы полупрозрачных
    // (BLEND) лиственных текстур при упаковке в атлас. Корень «бумаги»
    // всех сессий: у BLEND-листвы альфа ~0.3-0.7 — мипы атласа
    // усредняют её с фоном → на mipmap-уровнях альфа падает ниже
    // alphaTest 0.4 ВЕЗДЕ → крона исчезает, остаются белёсые плоскости
    // («лопухи»). Квантование (α<0.5→0, α≥0.5→255) делает кромку
    // листа резкой на всех мипах: alphaTest честно пропускает лист
    // и режет пустоту. Прозрачные (0.3) текстуры больше не рвутся.
    if (blendSet?.has(it.tex)) {
      try {
        const d = ctx.getImageData(x, y, w, h)
        const a = d.data
        let hits = 0
        for (let k = 3; k < a.length; k += 4) {
          if (a[k] < 128) { if (a[k] !== 0) { a[k] = 0; hits++ } }
          else if (a[k] !== 255) { a[k] = 255; hits++ }
        }
        if (hits > 0) { d.data.set(a); ctx.putImageData(d, x, y) }
      } catch { /* прямоугольник не прочитался — оставляем как есть */ }
    }
    x += w; mx = Math.max(mx, x); if (h > shelfH) shelfH = h
  }
  return { canvas, rect }
}

/** v197: пара normalMap→baseColor из тех же материалов (GLTF-сканы
 *  несут их парами в одном материале) — чтобы рисовать нормали в
 *  прямоугольники их baseColor-текстур */
const nrmPairs = new Map<THREE.Texture, THREE.Texture>()
function packModel(root: THREE.Object3D, fade = false, atlasSize = ATLAS, modelKey = ''): { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } | null {
  const meshes: THREE.Mesh[] = []
  root.updateMatrixWorld(true)
  root.traverse(o => {
    const m = o as THREE.Mesh
    if ((m as unknown as { isMesh?: boolean }).isMesh && m.geometry?.attributes?.position) meshes.push(m)
  })
  if (!meshes.length) { pkNullReason = 'нет мешей'; return null }
  // v197: собираем и baseColor, и NORMAL-карты (раньше выбрасывали —
  // «плоские мыльные» деревья без рельефа коры/листвы)
  const texList: THREE.Texture[] = []
  let cellFor = new Map<THREE.Texture, number>()
  const normalList: THREE.Texture[] = []
  let normalFor = new Map<THREE.Texture, number>()
  // v214: текстуры ПОЛУПРОЗРАЧНЫХ материалов (BLEND-листва) — их
  // альфа квантуется при упаковке (фикс «бумаги», см. packShelf)
  const blendSet = new Set<THREE.Texture>()
  // v244 «ОГОНЬКИ»: есть ли в модели самосветящийся материал (гирлянда
  // ёлки-героя) → вершинный атрибут glow + свечение в шейдере
  let glowAny = false
  for (const m of meshes) {
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial
      if (std.map && !cellFor.has(std.map)) {
        cellFor.set(std.map, texList.length)
        texList.push(std.map)
        // v288 «ТРАВА НЕ БУМАГА»: v214-квантование альфы (полезно
        // для ЛИСТВЫ деревьев — резкая кромка листа на мипах)
        // УБИВАЕТ полупрозрачную ТРАВУ (grass_ph BLEND: мягкая
        // альфа по всей травинке → квантование оставляет толстые
        // резкие стебли-«бумагу», репорт юзера «белая и бумажная»).
        // Травы в квантование НЕ входят — им нужна мягкая альфа
        if (std.transparent && !modelKey.startsWith('grass')) blendSet.add(std.map)
      }
      if (std.normalMap && !normalFor.has(std.normalMap)) {
        normalFor.set(std.normalMap, normalList.length)
        normalList.push(std.normalMap)
        // v197: запомнить пару normal↔base (для прямоугольника)
        if (std.map) nrmPairs.set(std.normalMap, std.map)
      }
      if (matGlow(std) > 0) glowAny = true
    }
  }
  // v197: атлас 2048 по умолчанию — исходники 1024×1024 уезжают
  // целиком (раньше 6 текстур делили 1024-грид на клетки 341px)
  // v200 «АДАПТИВНЫЙ АТЛАС»: размер канваса = фактическая площадь
  // текстур модели (+15% на полки), а не всем по 2048 — массовое
  // дерево с 2-3 текстурами 1024² получает 2048 без даунскейла,
  // мелочь (папоротник 1×512) — свои 1024. Память GPU без пустоты.
  // v246 «ЁЛКИ ПИКСЕЛЬНЫЕ»: потолок 4096 для HD-моделей (пихты 2048²
  // хвоя + 1024² кора + нормали не лезут в 2048 без дележа полок);
  // прочие модели остаются в лиге 2048 — VRAM не растёт зря
  const maxAtlas = atlasSize >= 4096 ? 4096 : 2048
  let useSize = Math.max(atlasSize, texList.length > 2 ? 2048 : atlasSize)
  {
    let area = 0, maxW = 0, maxH = 0
    for (const t of texList) {
      const im = t.image as { width?: number; height?: number } | undefined
      const w = Math.min(im?.width ?? 256, maxAtlas), h = Math.min(im?.height ?? 256, maxAtlas)
      area += w * h; maxW = Math.max(maxW, w); maxH = Math.max(maxH, h)
    }
    let want = 1024
    while (want < 8192 && want * want < area * 1.15) want *= 2
    if (maxW <= 1024 && maxH <= 1024 && area * 1.15 <= 1024 * 1024) want = 1024
    useSize = Math.min(maxAtlas, Math.max(useSize, want))
  }
  // v244 «ОДИН АТЛАС НА ПАК»: четыре сцены fir_pack.glb несут ОДНИ И ТЕ
  // ЖЕ объекты текстур → атлас baseColor и нормалей строится один раз
  // и переиспользуется (−3 атласа 2048² ≈ 100 МБ VRAM на четыре ёлки)
  let shared = atlasCache.find(e => e.useSize === useSize && sameTex(e.tex, texList) && sameTex(e.nrm, normalList))
  let atlasTex: THREE.CanvasTexture
  let rect: { x: number; y: number; w: number; h: number }[]
  if (shared) {
    atlasTex = shared.atlas
    rect = shared.rect
    cellFor = shared.cellFor
    normalFor = shared.normalFor
    atlasShared++
  } else {
    const base = packShelf(texList, useSize, true, blendSet)
    rect = base.rect
    // v179: качество атласа — мипмапы обязательны (вдали не рябит)
    // NOTE: anisotropy выставит рендерер при первом рендере
    atlasTex = new THREE.CanvasTexture(base.canvas)
    atlasTex.colorSpace = THREE.SRGBColorSpace
    // v196 «ПИКСЕЛЬНЫЕ ДЕРЕВЬЯ»: анизотропная фильтрация — кора/листва
    // под острым углом (взгляд вдоль ствола) больше не мылится в кашу;
    // 8× — безопасный уровень для любых GPU (16× бывает с артефактами)
    atlasTex.anisotropy = 8
    shared = { tex: [...texList], nrm: [...normalList], useSize, atlas: atlasTex, rect, cellFor, normalFor, nrmTex: null }
    atlasCache.push(shared)
  }

  // геометрии: bake матрицы + ремап UV в клетку + цвет материала
  const geos: THREE.BufferGeometry[] = []
  // v194 ДЕБАГ: UV-границы всех мешей (репорт после цикла)
  const uvMin = [Infinity, Infinity], uvMax = [-Infinity, -Infinity]
  for (const m of meshes) {
    const std = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial
    const geo = m.geometry.clone()
    // v190-ФИКС «ДЕРЕВЬЯ УШЛИ ВНИЗ/РАЗМЕРЫ»: у meshopt-GLB
    // (KHR_mesh_quantization, gltfpack) POSITION — Int16 БЕЗ
    // normalized (масштаб зашит в node.matrix), а NORMAL (SNORM8)
    // и TEXCOORD (UNORM16) — С normalized=true. Ошибка v189:
    //  1) applyMatrix4 шёл ДО конвертации: запись дробных значений
    //     в Int16Array обрезала координаты (геометрия ломалась);
    //  2) позиция умножалась на 1/32767 как нормализованная →
    //     дерево сжималось в ~точку (низ у земли = «невидимо»).
    // Теперь: СНАЧАЛА Float32 (с реальным флагом normalized из
    // glTF-аксессора), ПОТОМ applyMatrix4 с матрицей узла
    for (const an of ['position', 'normal', 'uv'] as const) {
      const at = geo.attributes[an] as THREE.BufferAttribute | undefined
      if (at && !(at.array instanceof Float32Array)) {
        const src = at.array as Int16Array | Uint16Array | Int8Array | Uint8Array
        const scale = (src instanceof Int8Array) ? 1 / 127
          : (src instanceof Uint8Array) ? 1 / 255
            : (src instanceof Uint16Array) ? 1 / 65535 : 1 / 32767
        // v190: множитель только если аксессор normalized
        // (glTF flag); POSITION у gltfpack — НЕ normalized,
        // его масштаб живёт в node.matrix (applyMatrix4 ниже)
        const k = at.normalized ? scale : 1
        const f32 = new Float32Array(at.count * at.itemSize)
        for (let i = 0; i < f32.length; i++) f32[i] = (src as unknown as number[])[i] * k
        const re = new THREE.BufferAttribute(f32, at.itemSize)
        re.needsUpdate = true
        geo.setAttribute(an, re)
      }
    }
    geo.applyMatrix4(m.matrixWorld)
    const n = geo.attributes.position.count
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i))
    if (!geo.attributes.normal) geo.computeVertexNormals()
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
    const hasMap = !!std.map && texList.length > 0
    if (hasMap) {
      const k = cellFor.get(std.map!)!
      const rc = rect[k]
      const u = geo.attributes.uv.array as Float32Array
      // v209 ФИКС ЛОЖНОГО ДЕТЕКТОРА: uvMin/uvMax раньше мерились на
      // СЫРЫХ UV (до modulo-ремапа ниже) — честный tiling (u=[-1,58]
      // у кустов-сканов) давал варнинг «УХОДИТ В БЕЛЫЕ КЛЕТКИ» хотя
      // ремап строками ниже ЗАВОРАЧИВАЕТ его в клетку атласа. Теперь
      // границы меряются ПОСЛЕ ремапа (общий цикл у needsUpdate):
      // варнинг срабатывает только на РЕАЛЬНО ушедшие UV.
      // v206 ФИКС «ВЗОРВАННЫЙ ЛЕС» (репорт юзера: «остальные 80% не
      // выглядят как деревья» + скрин: рваные серо-белые осколки,
      // зелёные кисти в воздухе). ЖИВОЙ UV-инспектор (proof-uv)
      // нашёл корень: у части Sketchfab-сканов UV хранятся в
      // 16-битной шкале 0..65535 (баг авторского экспорта из
      // 3ds Max: FLOAT-аксессор, значения до 65535 — листья
      // берёз-сканов, oak_savlod Object_2..12, twist_lod).
      // Раньше модуль %-1 давал по ТАКИМ значениям псевдослучайный
      // шум → листва рвалась в белые осколки, кроны «взрывались».
      // ГИСТОГРАММА (proof-ab) УТОЧНИЛА: у этих мешей UV — ЦЕЛЫЕ
      // ЧИСЛА (15784/15784 целых у twist, 1365/1365 у oak_savlod,
      // 2600/2600 у листьев берёз): дробная часть утеряна при
      // экспорте — развёртка НЕВОССТАНОВИМА (u%1≡0 → вся листва
      // сэмплится в ОДНУ точку текстуры). Лечение: таким мешам UV
      // ГЕНЕРИРУЕТСЯ по мировой позиции вершины (планарная XZ+Y
      // раскладка с шумом) — листва/кора получают равномерное
      // покрытие текстурой вместо точечного сэмпла.
      let lMaxU = -Infinity, lMaxV = -Infinity, lMinU = Infinity, lMinV = Infinity
      let intU = 0, intV = 0
      for (let i = 0; i < n; i++) {
        if (u[i * 2] > lMaxU) lMaxU = u[i * 2]
        if (u[i * 2] < lMinU) lMinU = u[i * 2]
        if (u[i * 2 + 1] > lMaxV) lMaxV = u[i * 2 + 1]
        if (u[i * 2 + 1] < lMinV) lMinV = u[i * 2 + 1]
      }
      for (let i = 0; i < n; i++) {
        if (Math.abs(u[i * 2] - Math.round(u[i * 2])) < 0.005) intU++
        if (Math.abs(u[i * 2 + 1] - Math.round(u[i * 2 + 1])) < 0.005) intV++
      }
      // «битая развёртка»: ≥90% целых И диапазон широкий (>50) —
      // это утерянная дробная часть, а не честный тайлинг [0,1]
      const brokenUV = n > 20 && intU >= n * 0.9 && intV >= n * 0.9
        && (lMaxU - lMinU > 50 || lMaxV - lMinV > 50)
      if (brokenUV) {
        // процедурная UV: планарная раскладка по миру (XZ для
        // «лежащих» поверхностей + Y в микс) с крупным шумом —
        // каждый лист/кусок коры берёт СВОЙ участок текстуры.
        // Позиции ещё ЛОКАЛЬНЫЕ (applyMatrix4 ниже) — берём их.
        const p = geo.attributes.position.array as Float32Array
        for (let i = 0; i < n; i++) {
          const px = p[i * 3], py = p[i * 3 + 1], pz = p[i * 3 + 2]
          // два «проецирования» в миксе: сверху (XZ) и сбоку (YZ) —
          // крона объёмная, чистая планарность дала бы полосы
          const uu = (px * 0.73 + pz * 0.31 + py * 0.11) % 1
          const vv = (pz * 0.57 + py * 0.43 + px * 0.07) % 1
          u[i * 2] = (rc.x + 0.5 + (((uu % 1) + 1) % 1) * (rc.w - 1)) / useSize
          u[i * 2 + 1] = 1 - (rc.y + 0.5 + (1 - (((vv % 1) + 1) % 1)) * (rc.h - 1)) / useSize
          if (u[i * 2] < uvMin[0]) uvMin[0] = u[i * 2]
          if (u[i * 2] > uvMax[0]) uvMax[0] = u[i * 2]
          if (u[i * 2 + 1] < uvMin[1]) uvMin[1] = u[i * 2 + 1]
          if (u[i * 2 + 1] > uvMax[1]) uvMax[1] = u[i * 2 + 1]
        }
      } else {
        // v206-ПРОМЕЖУТОЧНЫЙ случай: широкие UV (шкала 65535), но
        // дробные (развёртка жива) — нормировка шкалы к [0,1]
        const uScale = (lMaxU > 1000 || lMaxV > 1000 || lMinU < -1000 || lMinV < -1000) ? 1 / 65535 : 1
        for (let i = 0; i < n; i++) {
          // v194 ФИКС «БЕЛЫЕ ДЕРЕВЬЯ» (причина 1): UV сканов ТАЙЛЯТСЯ
          // (v=[0,10.09], u=[-0.96,2.91] — кора/листва повторяются по
          // высоте). Modulo заворачивает tiling внутрь прямоугольника;
          // полпикселя inset держит мипы от bleeding в соседа.
          const uu = (((u[i * 2] * uScale) % 1) + 1) % 1
          const vv = (((u[i * 2 + 1] * uScale) % 1) + 1) % 1
          u[i * 2] = (rc.x + 0.5 + uu * (rc.w - 1)) / useSize
          u[i * 2 + 1] = 1 - (rc.y + 0.5 + (1 - vv) * (rc.h - 1)) / useSize
          // v209: границы ПОСЛЕ ремапа — детектор белых клеток честный
          if (u[i * 2] < uvMin[0]) uvMin[0] = u[i * 2]
          if (u[i * 2] > uvMax[0]) uvMax[0] = u[i * 2]
          if (u[i * 2 + 1] < uvMin[1]) uvMin[1] = u[i * 2 + 1]
          if (u[i * 2 + 1] > uvMax[1]) uvMax[1] = u[i * 2 + 1]
        }
      }
      geo.attributes.uv.needsUpdate = true
    }
    const c = std.color ?? new THREE.Color(1, 1, 1)
    // v244: у самосветящегося материала цвет вершин = цвет свечения
    // (сила — в атрибуте glow, шейдер добавляет её к эмиссии)
    const g = matGlow(std)
    const tint = g > 0 ? (std.emissive as THREE.Color).clone() : hasMap ? new THREE.Color(1, 1, 1) : c
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { arr[i * 3] = tint.r; arr[i * 3 + 1] = tint.g; arr[i * 3 + 2] = tint.b }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    if (glowAny) geo.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(g), 1))
    // v179-ФИКС merge: у части GLB-мешей есть tangent/skin-атрибуты,
    // у части нет — mergeGeometries требует ОДИНАКОВЫЙ набор.
    // Статике tangent не нужен (нет normal-map), skin-атрибуты —
    // тем более: удаляем ВСЁ кроме position/normal/uv/color/glow
    for (const key of Object.keys(geo.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color' && key !== 'glow') geo.deleteAttribute(key)
    }
    // groups (мульти-материал) не нужны — один материал на всё
    geo.clearGroups()
    geos.push(geo)
  }
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
  // v194 ДЕБАГ → v209 ЧЕСТНЫЙ ДЕТЕКТОР: границы меряются ПОСЛЕ
  // modulo-ремапа (в циклах выше) — срабатывание = РЕАЛЬНО ушедшие
  // в белые клетки атласа UV, а не честный tiling сырой модели
  if (isFinite(uvMin[0]) && (uvMin[0] < -0.001 || uvMax[0] > 1.001 || uvMin[1] < -0.001 || uvMax[1] > 1.001)) {
    // v211: имя модели в варнинге (охота на «бумажные» деревья —
    // какой именно прототип уходит в белые клетки атласа)
    let nm = ''
    root.traverse(o => { if (!nm && (o as THREE.Mesh).isMesh) nm = o.name || (root.name || '') })
    console.warn('[atlas-dbg] UV ЗА ПРЕДЕЛАМИ [0,1] ПОСЛЕ РЕМАПА (реальные белые клетки): u=[' + uvMin[0].toFixed(2) + ',' + uvMax[0].toFixed(2) + '] v=[' + uvMin[1].toFixed(2) + ',' + uvMax[1].toFixed(2) + '] — модель уходит в чужие/пустые клетки атласа! [' + (root.name || nm) + ']')
  }
  if (!merged) {
    // v193 ДИАГНОСТИКА: собрать подписи атрибутов — mergeGeometries
    // возвращает null при НЕСОВПАДЕНИИ наборов; видно какой меш
    pkNullReason = 'merge null: ' + geos.map(g2 => Object.keys(g2.attributes).sort().join('+')).slice(0, 200)
    return null
  }
  // v194 ФИКС «БЕЛЫЕ ДЕРЕВЬЯ» (причина 2): листва сканов несёт
  // альфу (alphaMode BLEND/MASK в GLB — GLTFLoader ставит
  // transparent/alphaTest) — атлас теперь хранит её (прозрачный
  // фон). Cutout вместо blend: 11К инстансов без сортировки
  // прозрачности, дырки листвы честные. DoubleSide — ТОЛЬКО
  // моделям с листвой (у стволов OPAQUE — лишний ×2 фрагментов)
  let needsCutout = false
  // v287 «ПОЛОСЫ НА ТРАВЕ»: grass_lod в GLB несёт alphaCutoff 0.05
  // (травинки полупрозрачные — тонкие, автор задал мягкий порог),
  // а атласный материал всем cutout ставил жёсткие 0.4: тонкие
  // травинки (альфа 5-40%) ВЫРЕЗАЛИСЬ — оставались толстые
  // стебли-«полосы» (репорт юзера «текстура травы полосы»).
  // Фикс: порог = МИНИМУМ исходных alphaTest модели (MASK в GLB →
  // GLTFLoader кладёт cutoff сюда), но не выше 0.4 (хвоя/листва
  // со своим 0.4-0.5 не меняются), не ниже 0.05 (полностью
  // прозрачных не бывает)
  let srcCut = 0.4
  for (const m of meshes) {
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mt of mats) {
      const st = mt as THREE.MeshStandardMaterial
      if (st.transparent || st.alphaTest > 0) needsCutout = true
      if (st.alphaTest > 0 && st.alphaTest < srcCut) srcCut = st.alphaTest
    }
  }
  // v288: BLEND-трава (grass_ph: transparent без alphaTest) — мягкий
  // порог 0.1 (полупрозрачные травинки не режутся в «бумагу»);
  // наследование v287 (MASK-трава 0.05) остаётся первым делом
  if (srcCut === 0.4 && needsCutout && modelKey.startsWith('grass')) srcCut = 0.1
  const useCut = Math.max(0.05, Math.min(0.4, srcCut))
  const mat = new THREE.MeshStandardMaterial({
    map: texList.length ? atlasTex : null,
    vertexColors: true,
    roughness: 0.9, metalness: 0,
    alphaTest: needsCutout ? useCut : 0,
    side: needsCutout ? THREE.DoubleSide : THREE.FrontSide,
  })
  // v197 «ИСХОДНОЕ КАЧЕСТВО»: нормал-атлас. Каждая normal-карта
  // рисуется в ПРЯМОУГОЛЬНИК СВОЕЙ baseColor-текстуры (соответствие
  // material.map ↔ material.normalMap 1:1 у всех сканов — GLTF
  // материалы несут пару). UV один на обе карты — шейдер three.js
  // семплит normalMap той же uv1, ничего пересобирать не надо.
  if (normalList.length) {
    if (shared.nrmTex) {
      mat.normalMap = shared.nrmTex
      mat.normalScale = new THREE.Vector2(1, 1)
    } else {
      const nCanvas = document.createElement('canvas')
      nCanvas.width = nCanvas.height = useSize
      const nctx = nCanvas.getContext('2d')!
      nctx.fillStyle = 'rgb(128,128,255)' // нейтральная нормаль
      nctx.fillRect(0, 0, useSize, useSize)
      let drawn = 0
      for (const nrmTex of normalList) {
        const pairBase = nrmPairs.get(nrmTex)
        if (!pairBase) continue
        const k = cellFor.get(pairBase)
        if (k === undefined) continue
        const rc = rect[k] // прямоугольник ПАРНОЙ baseColor
        try { nctx.drawImage(nrmTex.image as CanvasImageSource, rc.x, rc.y, rc.w, rc.h); drawn++ } catch { /* битая — нейтральная */ }
      }
      if (drawn > 0) {
        const nrmTex2 = new THREE.CanvasTexture(nCanvas)
        nrmTex2.colorSpace = THREE.NoColorSpace
        nrmTex2.anisotropy = 8
        mat.normalMap = nrmTex2
        mat.normalScale = new THREE.Vector2(1, 1)
        shared.nrmTex = nrmTex2
      }
    }
  }
  // v186 «ГРАСС-ФЕЙД»: дистанционное растворение мелкой растительности
  // (трава/кусты/мелкие камни) — как в AAA: геометрия остаётся в
  // ячейках (фрустум каллит), но на 120-150 м от камеры фрагменты
  // плавно исчезают, и на границе видимости нет «прыгающих точек».
  // alphaTest-стиль (discard), не blend: сортировка не нужна
  if (fade) {
    mat.transparent = true
    mat.onBeforeCompile = shader => {
      shader.uniforms.uFadeNear = { value: 120 }
      shader.uniforms.uFadeFar = { value: 150 }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vFadeD;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vFadeD = distance(modelViewMatrix * instanceMatrix * vec4(0.0,0.0,0.0,1.0), vec4(0.0));`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFadeD;\nuniform float uFadeNear;\nuniform float uFadeFar;')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float fadeA = 1.0 - smoothstep(uFadeNear, uFadeFar, vFadeD);
          if (fadeA < 0.01) discard;
          gl_FragColor.a *= fadeA;`)
    }
  }
  // v244 «ОГОНЬКИ»: гирлянда ёлки-героя светится (после fade-цепочки,
  // чтобы не затереть её onBeforeCompile)
  if (glowAny) applyGlow(mat, 2.4)
  if (needsCutout) applyCutoutLod(mat, useSize)
  return { geo: merged, mat }
}

/** v247 «НЕ ТАЯТЬ ВДАЛИ» (следствие фикса альфы атласа): вырезанная
 *  хвоя/листва на грубых мипах усредняет альфу — ветка с покрытием 30 %
 *  на мип-уровне 6 даёт α≈0.3 < alphaTest 0.4 и ВЕСЬ карточный фрагмент
 *  отбрасывается: зонд — ёлка 7 м держит силуэт до 120 м и исчезает
 *  к 240 м (tree·d²: 3040 → 460 → 0). Решение стандартное для
 *  alpha-tested листвы — порог мягче на грубых мипах: альфа
 *  умножается на 1 + 0.35·(уровень мипа − 3). Уровень считается по
 *  производным UV атласа (без textureQueryLod — его нет в GLSL ES 3.0) */
function applyCutoutLod(mat: THREE.Material, atlasTexels: number): void {
  const prevCompile = mat.onBeforeCompile
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile?.call(mat, shader, renderer)
    shader.uniforms.uAtlasTexels = { value: atlasTexels }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uAtlasTexels;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        #if defined( USE_ALPHATEST ) && defined( USE_MAP )
          float natLod = log2(max(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * uAtlasTexels, 1e-6));
          diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + 0.35 * max(0.0, natLod - 3.0)));
        #endif`)
  }
  const prevKey = mat.customProgramCacheKey
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ''}|natcut`
  mat.needsUpdate = true
}

// ------------------------------------------------------------
// v244 «ОГОНЬКИ» и «ОДИН АТЛАС НА ПАК»
// ------------------------------------------------------------
/** общее время «мигания» гирлянд (тикает в tickNature) */
export const GLOW_TIME = { value: 0 }
/** сколько упаковок переиспользовали чужой атлас (диагностика) */
export let atlasShared = 0
interface AtlasEntry {
  tex: THREE.Texture[]
  nrm: THREE.Texture[]
  useSize: number
  atlas: THREE.CanvasTexture
  rect: { x: number; y: number; w: number; h: number }[]
  cellFor: Map<THREE.Texture, number>
  normalFor: Map<THREE.Texture, number>
  nrmTex: THREE.CanvasTexture | null
}
const atlasCache: AtlasEntry[] = []
const sameTex = (a: THREE.Texture[], b: THREE.Texture[]) => a.length === b.length && a.every((t, i) => t === b[i])

/** сила самосвечения материала 0..1 (emissive × интенсивность KHR_materials_emissive_strength, ограничена) */
function matGlow(std: THREE.MeshStandardMaterial): number {
  const em = std.emissive
  if (!em || em.getHex() === 0) return 0
  return Math.min(1, (std.emissiveIntensity ?? 1) * Math.max(em.r, em.g, em.b))
}

/** свечение вершин с атрибутом glow>0: цвет берётся из вершинного цвета,
 *  сила — glow × k, мягкое «мигание» по мировой позиции (гирлянда
 *  переливается, а не горит ровной заливкой). Материал остаётся
 *  «безэмиссионным» (mat.emissive чёрный) — зимний снежный патч
 *  (patchSnowMaterial) по-прежнему пропитывает его снегом */
function applyGlow(mat: THREE.Material, k: number): void {
  const prevCompile = mat.onBeforeCompile
  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile?.call(mat, shader, renderer)
    shader.uniforms.uGlowTime = GLOW_TIME
    shader.uniforms.uGlowK = { value: k }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;\nvarying vec3 vGlowP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGlow = glow;
        vec4 glowP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          glowP = instanceMatrix * glowP;
        #endif
        vGlowP = (modelMatrix * glowP).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlowTime;\nuniform float uGlowK;\nvarying float vGlow;\nvarying vec3 vGlowP;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vGlow > 0.001) {
          float glowTw = 0.78 + 0.22 * sin(uGlowTime * 2.4 + vGlowP.x * 2.3 + vGlowP.y * 3.9 + vGlowP.z * 1.7);
          // v247 ФИКС «ЁЛКА-ГЕРОЙ ИСЧЕЗЛА»: в three r186 vColor — vec4
          // (color_pars_fragment), а totalEmissiveRadiance — vec3:
          // «+= vColor * …» не компилировалось (Shader Error 0,
          // cannot convert vec4 → vec3) → материал нарядной ёлки
          // падал целиком. Берём .rgb
          totalEmissiveRadiance += vColor.rgb * (vGlow * uGlowK * glowTw);
        }`)
  }
  const prevKey = mat.customProgramCacheKey
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : ''}|glow`
  mat.needsUpdate = true
}

/** v195 ДИАГНОСТИКА БЕЛЫХ МОДЕЛЕЙ: внешний доступ к packModel
 *  (debug-страница /debug-atlas рендерит оригинал vs упаковку) */
export const _debugPack = (o: THREE.Object3D) => { try { return packModel(o, false) } catch { return null } }

/** грузить набор (однократно); false — вне браузера или все загрузились.
 *  winter — режим «ЗИМА» (в кит входят новогодние ёлки).
 *  only — фильтр ключей (только для зонда v247: полный кит в 4-ГБ
 *  песочнице не выживает; игра фильтр не передаёт) */
export function loadNatureKit(winter = false, only?: (key: string) => boolean): Promise<boolean> {
  // v245 ФИКС «ЁЛКИ НЕ ПОЯВИЛИСЬ» (репорт юзера): кит — СИНГЛТОН,
  // но экран загрузки вызывает loadNatureKit() БЕЗ аргумента ещё в
  // меню — кит навсегда стартовал «летним» (34 модели), и winter-
  // вызов из конструктора Game возвращал ТОТ ЖЕ промис: fir_pack/
  // xmas_tree не загружались никогда, placeXmasTrees молча сажал
  // 0 ёлок (placeNatureInstanced → falseNoProto). Теперь кит помнит,
  // в каком режиме уже загружен: зимний вызов к летнему киту
  // ДОГРУЖАЕТ 5 зимних файлов отдельным прогоном (летние прототипы
  // не трогаем). Первая загрузка сразу в зиме идёт полным зимним
  // набором — догрузка не нужна.
  if (typeof window === 'undefined') {
    if (!natPromise) { natWinter = winter; natPromise = Promise.resolve(false) }
    return natPromise
  }
  if (!natPromise) {
    // первая загрузка — сразу полным набором нужного режима
    natWinter = winter
    natPromise = (async () => {
    const loader = getGLTFLoader()
    let ok = 0, packed = 0
    const report = (m: string) => {
      try { fetch('/api/diag', { method: 'POST', body: m }).catch(() => { }) } catch { }
    }
    // v189-ФИКС «ДЕРЕВЬЯ НЕ ГРУЗИЛИСЬ» (двухступенчатый):
    // 1) GLTFLoader.loadAsync (FileLoader) в контексте приложения
    //    зависал навсегда — ни onLoad, ни onError (сеть качала файлы
    //    до конца; в изолированной странице тот же loadAsync работал).
    //    Оружие грузится паттерном fetch()+parse() — природа теперь
    //    тем же паттерном.
    // 2) 37 одновременных parse() + упаковка атласов роняли вкладку
    //    (headless OOM) и замораживали главный поток — теперь БАТЧАМИ
    //    по 4 модели с таймаутом 30с на модель (герои-гиганты не
    //    блокируют кит) и общим дедлайном 120с на весь кит.
    const _t0 = performance.now()
    const MODEL_TIMEOUT = 60_000
    // v189: дедлайн 15 мин — на реальном браузере (GPU) кит занимает
    // ~40-60с и дедлайн не срабатывает; на слабом CPU/headless софт-
    // рендере парсинг 37 моделей тянется дольше — пусть дольше, но
    // доедет (деревья появляются на ходу, матч уже идёт)
    const KIT_DEADLINE = 900_000
    const BATCH = 3
    // v244: зимние модели (ёлки) грузятся только в зимнем режиме
    const files = NATURE_FILES.filter(f => (!f.winter || winter) && (!only || only(f.key)))
    // v244: один файл — несколько сцен (fir_pack.glb) → байты качаем один раз
    const bufCache = new Map<string, ArrayBuffer>()
    // v247 ФИКС «ОДИН АТЛАС НА ПАК» (v244 не срабатывал): каждая сцена
    // пака парсилась ЗАНОВО из тех же байтов → свой комплект объектов
    // текстур → атлас-кэш (sameTex) их не узнавал и строил четыре
    // атласа 4096² + четыре атласа нормалей (≈0,7 ГБ VRAM на 4 ёлки;
    // в 4-ГБ песочнице — падение вкладки). Теперь байты разбираются
    // ОДИН раз на файл: все сцены делят объекты текстур, атлас один.
    // Кэш локальный (живёт пока грузится кит) — разобранные сцены
    // не удерживаются в памяти после упаковки
    const parseCache = new Map<string, Promise<GLTFParsed>>()
    const parseOnce = (file: string, buf: ArrayBuffer): Promise<GLTFParsed> => {
      let p = parseCache.get(file)
      if (!p) {
        p = new Promise<GLTFParsed>((resolve, reject) => {
          const fail = (e: unknown) => { parseCache.delete(file); reject(e) }
          const tm = setTimeout(() => fail(new Error('parse timeout ' + (MODEL_TIMEOUT / 1000) + 's')), MODEL_TIMEOUT)
          loader.parse(buf, '', gg => { clearTimeout(tm); resolve(gg as unknown as GLTFParsed) }, e => { clearTimeout(tm); fail(e) })
        })
        parseCache.set(file, p)
      }
      return p
    }
    const loadOne = async ({ key, file, scene }: { key: string; file: string; scene?: number }): Promise<void> => {
      const _s = performance.now()
      try {
        let buf = bufCache.get(file)
        if (!buf) {
          const res = await fetch('/models/nature/' + file)
          if (!res.ok) throw new Error('HTTP ' + res.status + ' для ' + file)
          buf = await res.arrayBuffer()
          bufCache.set(file, buf)
        }
        const g = await parseOnce(file, buf)
        report('load ok: ' + key)
        console.log('[nature-dbg] load ok', key, ((performance.now() - _s) / 1000).toFixed(1) + 's')
        // v244: сцена файла по номеру (пак ёлок: 4 сцены в одном GLB)
        const root: THREE.Group = scene !== undefined ? (g.scenes?.[scene] ?? g.scene) : g.scene
        const bb = new THREE.Box3().setFromObject(root)
        const size = bb.getSize(new THREE.Vector3())
        const p: NatureProto = {
          group: root,
          h: Math.max(0.01, size.y),
          r: Math.max(0.2, Math.max(size.x, size.z) * 0.5),
          y0: bb.min.y,
          clip: g.animations[0] ?? null,
        }
        if (!p.clip && !HERO_CLONE.has(key)) {
          try {
            // v186: трава/кусты — с дистанционным фейдом (120-150 м)
            const fade = key.startsWith('grass') || key.startsWith('bush')
            const pk = packModel(root, fade, HD_KEYS.has(key) ? ATLAS_HD : ATLAS, key)
            if (pk) {
              p.packedGeo = pk.geo; p.packedMat = pk.mat; packed++
              // v189-ПАМЯТЬ: исходник больше не нужен — инстансится
              // только упаковка. Диспозим геометрию/текстуры исходника
              // (иначе 35 моделей держали ~1.5ГБ и вкладка умирала)
              root.traverse(o => {
                const m = o as THREE.Mesh
                if ((m as unknown as { isMesh?: boolean }).isMesh) {
                  m.geometry?.dispose()
                  const mats = Array.isArray(m.material) ? m.material : [m.material]
                  for (const mat of mats) {
                    const std = mat as THREE.MeshStandardMaterial
                    std.map?.dispose()
                    std.normalMap?.dispose()
                    std.dispose()
                  }
                }
              })
            } else {
              // v193 ДИАГНОСТИКА: «pack done» писалcя безусловно —
              // pack-фейл был НЕВИДИМ (масс-инстансинг молча не
              // работал, видны были только аним-клоны у Лугового =
              // «в центре новые, вокруг старые»). Теперь честно.
              report('pack NULL: ' + key + ' :: meshes=' + pkNullReason)
              console.warn('[nature-dbg] pack NULL', key, pkNullReason)
            }
          } catch (pe) {
            report('pack THROW: ' + key + ' :: ' + (pe as Error).message?.slice(0, 120))
            console.warn('[nature-dbg] pack THROW', key, pe)
          }
        }
        protos.set(key, p)
        ok++
        console.log('[nature-dbg] pack done', key, ((performance.now() - _s) / 1000).toFixed(1) + 's')
        // v193: P0-набор готов (первые 9 моделей кита) → можно
        // свапать масс-лес, не дожидаясь героев и декора.
        // Упавшая P0-модель вычёркивается из ожидания (свап не
        // блокируется навсегда — рассадка возьмёт fallback из
        // цепочки ключей): если упали ВСЕ, свап отменится сам
        // (0 деревьев < порога 50% — страховка остаётся)
        if (P0_KEYS.has(key)) { P0_KEYS.delete(key); p0Check() }
      } catch (e) {
        report('load FAIL: ' + key + ' :: ' + (e as Error).message?.slice(0, 100))
        console.warn('[nature] load fail', key, (e as Error).message?.slice(0, 80))
        // v193: упавшая P0-модель не блокирует свап
        if (P0_KEYS.has(key)) { P0_KEYS.delete(key); p0Check() }
      }
    }
    for (let i = 0; i < files.length; i += BATCH) {
      if (performance.now() - _t0 > KIT_DEADLINE) { report('kit deadline hit at batch ' + i); break }
      await Promise.all(files.slice(i, i + BATCH).map(loadOne))
      // v189: отдаём главный поток между батчами (рендер/сеть дышат)
      await new Promise(r => setTimeout(r, 30))
    }
    report('kit done: ok=' + ok + ' packed=' + packed + ' за ' + ((performance.now() - _t0) / 1000).toFixed(1) + 's')
    console.log('[nature] v189 кит (батчами по ' + BATCH + '):', ok, 'моделей,', packed, 'упаковано (атлас+merge), всего', ((performance.now() - _t0) / 1000).toFixed(1) + 's',
      winter ? '| ЗИМА: ёлки в ките, общих атласов: ' + atlasShared : '')
    for (const cb of natCbs) { try { cb() } catch (e) { console.warn(e) } }
    natCbs.length = 0
    return ok > 0
  })()
    return natPromise
  }
  // v245: кит УЖЕ загружен летом, а сейчас зимний матч — догрузить ёлки
  if (winter && natWinter === false) return natPromise.then(ok => loadWinterExtra(ok))
  return natPromise
}

/** v245 «ЁЛКИ НЕ ПОЯВИЛИСЬ» — зимняя ДОГРУЗКА в готовый летний кит.
 *  Экран загрузки стартует кит без аргумента (лето), а зимний матч
 *  получает те же прототипы + 5 зимних файлов (fir_pack/xmas_tree).
 *  Грузим тем же паттерном: fetch → parse → pack → protos.set. */
function loadWinterExtra(baseOk: boolean): Promise<boolean> {
  natWinter = true
  const promise = (async () => {
    const loader = getGLTFLoader()
    const files = NATURE_FILES.filter(f => f.winter)
    const bufCache = new Map<string, ArrayBuffer>()
    // v247: разбор один раз на файл (см. loadNatureKit)
    const parseCache = new Map<string, Promise<GLTFParsed>>()
    let ok = 0
    for (let i = 0; i < files.length; i++) {
      const { key, file, scene } = files[i]
      if (protos.has(key)) { ok++; continue }
      try {
        let buf = bufCache.get(file)
        if (!buf) {
          const res = await fetch('/models/nature/' + file)
          if (!res.ok) throw new Error('HTTP ' + res.status + ' для ' + file)
          buf = await res.arrayBuffer()
          bufCache.set(file, buf)
        }
        const g = await new Promise<GLTFParsed>((resolve, reject) => {
          const cached = parseCache.get(file)
          if (cached) { cached.then(resolve, reject); return }
          const fail = (e: unknown) => { parseCache.delete(file); reject(e) }
          const tm = setTimeout(() => fail(new Error('parse timeout')), 60_000)
          loader.parse(buf, '', gg => { clearTimeout(tm); const r = gg as unknown as GLTFParsed; parseCache.set(file, Promise.resolve(r)); resolve(r) }, e => { clearTimeout(tm); fail(e) })
        })
        const root: THREE.Group = scene !== undefined ? (g.scenes?.[scene] ?? g.scene) : g.scene
        const bb = new THREE.Box3().setFromObject(root)
        const size = bb.getSize(new THREE.Vector3())
        const p: NatureProto = { group: root, h: Math.max(0.01, size.y), r: Math.max(0.2, Math.max(size.x, size.z) * 0.5), y0: bb.min.y, clip: g.animations[0] ?? null }
        const pk = HERO_CLONE.has(key) ? null : packModel(root, false, HD_KEYS.has(key) ? ATLAS_HD : ATLAS, key)
        if (pk) { p.packedGeo = pk.geo; p.packedMat = pk.mat }
        protos.set(key, p)
        ok++
        console.log('[nature] v245 зимняя догрузка:', key, ((pk) ? 'ок' : 'БЕЗ атласа'))
      } catch (e) {
        console.warn('[nature] v245 зимняя догрузка FAIL', key, (e as Error).message?.slice(0, 80))
      }
    }
    console.log('[nature] v245 зимняя догрузка: +', ok, 'из', files.length, 'моделей (fir_pack/xmas_tree)')
    return baseOk || ok > 0
  })()
  return promise
}

/** тик анимаций растительности (вызывается из game-loop) */
export function tickNature(dt: number): void {
  for (let i = 0; i < mixers.length; i++) mixers[i].update(dt)
  GLOW_TIME.value += dt
}

/** v272 БАГФИКС УТЕЧКИ (аудит «ПРОКАЧАЙ ИГРУ»): анимационные
 *  микшеры ветра/травы (buildNatureInstance → mixers.push) не
 *  имели очистки — переживали матч, продолжая обновляться по
 *  снятым со сцены клонам (утечка памяти + лишняя работа каждый
 *  кадр). Вызывается из game.dispose() между матчами. */
export function disposeNatureMixers(): void {
  for (const m of mixers) { try { m.stopAllAction() } catch { /* мягко */ } }
  mixers.length = 0
}

export function natureReady(): boolean {
  return protos.size > 0
}

export function onNatureLoaded(cb: () => void): void {
  if (natureReady()) { cb(); return }
  natCbs.push(cb)
}

/** клон-инстанц (анимированные модели): норм-высота, случайный yaw;
 *  у скинов — SkeletonUtils (клоны не делят кости) */
export function buildNatureInstance(key: string, heightM: number): THREE.Group | null {
  const p = protos.get(key)
  if (!p) return null
  const g = new THREE.Group()
  g.add(p.clip ? skeletonClone(p.group) : p.group.clone(true))
  if (p.clip) {
    const mixer = new THREE.AnimationMixer(g)
    mixer.clipAction(p.clip).play()
    // рассинхрон фаз, чтобы роща не махала единообразно
    mixer.update(Math.random() * 3)
    mixers.push(mixer)
  }
  const s = heightM / p.h
  g.scale.setScalar(s)
  g.rotation.y = Math.random() * Math.PI * 2
  g.traverse(o => {
    const m = o as THREE.Mesh
    if (m.isMesh) {
      // v179: тени — только деревьям (кусты/трава без: каждый
      // castShadow ×2 draw calls при 60 fps — дорого)
      m.castShadow = heightM > 2.5
      m.receiveShadow = false
    }
  })
  return g
}

const _m4 = new THREE.Matrix4()
const _v3 = new THREE.Vector3()

/** v179→v185: статичный инстанс через ячеистый пул InstancedMesh.
 * МЕШИ деревьев (высота >2.5 м) КАСТУЮТ ТЕНЬ, мелочь (трава/кусты/
 * камни/пни) — нет: раньше каждый пул с castShadow=true отправлял в
 * теневой проход и 12М трис травы, и 27М кустов — половина цены
 * рендера уходила в тень от травинок. Возвращает true если поставлено. */
/** v193 ДЕБАГ: почему placeNatureInstanced возвращает false */
export const placeStats = { calls: 0, falseNoProto: 0, falsePoolFull: 0, ok: 0 }
/** v193 ДЕБАГ: статус прототипов (packed?) для живой консоли */
export function natureProtoStatus(): Record<string, { packed: boolean; h: number }> {
  const out: Record<string, { packed: boolean; h: number }> = {}
  for (const [k, p] of protos) out[k] = { packed: !!p.packedGeo || (HERO_CLONE.has(k) && !!p.group), h: Math.round(p.h) }
  return out
}

export function placeNatureInstanced(
  scene: THREE.Scene, key: string,
  x: number, z: number, groundY: number, heightM: number, sink = 0.15,
  yaw?: number,
): boolean {
  const p = protos.get(key)
  placeStats.calls++
  // v247: герой-клон — оригинальная сцена (материалы автора), см. HERO_CLONE
  if (p?.group && HERO_CLONE.has(key)) {
    const s = heightM / p.h
    const c = p.group.clone(true)
    c.name = 'hero:' + key
    c.position.set(x, groundY - sink - (p.y0 ?? 0) * s, z)
    c.scale.setScalar(s)
    c.rotation.y = yaw ?? Math.random() * Math.PI * 2
    c.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = heightM > 2.5
      m.receiveShadow = false
      m.frustumCulled = true
    })
    scene.add(c)
    placeStats.ok++
    return true
  }
  if (!p?.packedGeo || !p?.packedMat) { placeStats.falseNoProto++; return false }
  const cell = cellIndex(x, z)
  let cells = instPools.get(key)
  if (!cells) { cells = new Map(); instPools.set(key, cells) }
  let pool = cells.get(cell)
  const castShadow = heightM > 2.5
  if (!pool) {
    pool = { im: mkCellMesh(scene, p, cell, castShadow), n: 0 }
    cells.set(cell, pool)
  }
  // v193 КОРНЕВОЙ ФИКС «В ЧЁМ ДЕЛО»: пул сравнивал занятость (n) с
  // im.count — НАРИСОВАННЫМ количеством. Новый пул создаётся с
  // count=0 (рисовать 0) при ёмкости 256 → первый же place ловил
  // 0>=0 и блокировался: falsePoolFull=22270, ok=0 — масс-рассадка
  // сканов ЧЕРЕЗ ИНСТАНСЫ НЕ РАБОТАЛА ВООБЩЕ (герои/лес/кусты
  // ставились примитивами, а «новые в центре» = аним-клоны у
  // спавна, им пулы не нужны). Сравнивать надо с ЁМКОСТЬЮ буфера:
  // instanceMatrix.count — 256 у нового, 512 после роста.
  const cap = pool.im.instanceMatrix.count
  // v186: рост пула ×2 в пределах ячейки (копируем матрицы).
  // Статическая растительность — БЕЗ DynamicDrawUsage: буферы
  // не меняются после рассадки, GPU держит их в быстрой памяти
  // (best practice: dynamic только для ежекадровых обновлений)
  if (pool.n >= cap) {
    const bigger = new THREE.InstancedMesh(p.packedGeo, p.packedMat, cap * 2)
    bigger.instanceMatrix.array.set(pool.im.instanceMatrix.array)
    bigger.count = pool.n
    bigger.castShadow = pool.im.castShadow
    bigger.receiveShadow = false
    bigger.frustumCulled = true
    // v195 ОПТИМИЗАЦИЯ: как и у новой ячейки — статичная матрица
    bigger.matrixAutoUpdate = false
    bigger.updateMatrix()
    bigger.boundingSphere = new THREE.Sphere(cellCenter(cell), CELL_R)
    scene.remove(pool.im)
    pool.im.dispose()
    scene.add(bigger)
    pool.im = bigger
  }
  if (pool.n >= pool.im.instanceMatrix.count) { placeStats.falsePoolFull++; return false }
  const s = heightM / p.h
  // v244: yaw можно задать (украшения ёлки должны знать поворот ствола)
  _m4.makeRotationY(yaw ?? Math.random() * Math.PI * 2)
  _m4.scale(_v3.set(s, s, s))
  _m4.setPosition(x, groundY - sink, z)
  pool.im.setMatrixAt(pool.n, _m4)
  pool.n++
  pool.im.count = pool.n
  pool.im.instanceMatrix.needsUpdate = true
  placeStats.ok++
  return true
}

/** есть ли упакованная статика у ключа (выбор стратегии рассадки) */
export function naturePacked(key: string): boolean {
  const p = protos.get(key)
  return !!(p?.packedGeo && p?.packedMat)
}

// v245: тест-хуки для headless-зонда (полный матч на SwiftShader не
// выживает в 4ГБ песочнице — кит проверяют отдельно от матча)
if (typeof window !== 'undefined') {
  const w = window as unknown as Record<string, unknown>
  w.__natureDebug = {
    get protos() { return [...protos.keys()] },
  }
  w.__loadNatureKitWinter = () => loadNatureKit(true)
  w.__loadNatureKitSummer = () => loadNatureKit()
}

/** радиус кроны нормированного инстанса (для коллайдеров) */
export function natureRadius(key: string, heightM: number): number {
  const p = protos.get(key)
  if (!p) return 0.5
  return p.r * (heightM / p.h)
}

/** v244: профиль кроны — радиус «оболочки» по слоям высоты (доли
 *  высоты 0..1), в метрах исходника. Берётся 92-й процентиль радиусов
 *  вершин слоя (не максимум: одна длинная ветка не должна выталкивать
 *  гирлянду в воздух). Нужно украшениям ёлок (xmas.ts) */
export function natureProfile(key: string, slices = 12): number[] | null {
  const p = protos.get(key)
  if (!p?.packedGeo) return null
  const pos = p.packedGeo.attributes.position.array as Float32Array
  const h = p.h
  const buckets: number[][] = Array.from({ length: slices }, () => [])
  for (let i = 0; i < pos.length; i += 3) {
    const t = Math.floor(pos[i + 1] / h * slices)
    if (t < 0 || t >= slices) continue
    buckets[t].push(Math.hypot(pos[i], pos[i + 2]))
  }
  const out: number[] = []
  for (const b of buckets) {
    if (!b.length) { out.push(0); continue }
    b.sort((a, c) => a - c)
    out.push(b[Math.min(b.length - 1, Math.floor(b.length * 0.92))])
  }
  return out
}

/** список ключей */
export function natureKeys(): string[] {
  return [...protos.keys()]
}

/** v185: итоговое число инстансов по видам (пруфы, сумма ячеек) */
export function natureInstCounts(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, cells] of instPools) {
    let n = 0
    for (const c of cells.values()) n += c.n
    out[k] = n
  }
  return out
}

/** v185: число ячеек-мешей (draw calls растительности) */
export function natureCellMeshes(): number {
  let n = 0
  for (const cells of instPools.values()) n += cells.size
  return n
}

/** v186 «ТЕНИ ПО ДИСТАНЦИИ»: раз в кадр (дёшево — ~64×9 итераций
 *  по Map) включаем castShadow только у ячеек-мешей деревьев в
 *  SHADOW_CELL_DIST от игрока. Теневая камера 300×300 м всё равно
 *  не видит дальше — а вершинный теневой проход по 40К деревьев
 *  ×2 рендера в кадр был бы главной причиной просадки. */
export function updateNatureShadowCulling(playerX: number, playerZ: number): void {
  const d2 = SHADOW_CELL_DIST * SHADOW_CELL_DIST
  for (const cells of instPools.values()) {
    for (const [cell, pool] of cells) {
      if (!pool.im.castShadow && !pool.wasShadow) continue
      // v272: скалярный расчёт — без Vector3-аллокации (см. cellCX)
      const dx = cellCX(cell) - playerX
      const dz = cellCZ(cell) - playerZ
      const want = dx * dx + dz * dz < d2
      if (want !== pool.im.castShadow) {
        pool.im.castShadow = want
        pool.wasShadow = true
      }
    }
  }
}

// ------------------------------------------------------------
// v188 «ЯЧЕИСТАЯ ВИДИМОСТЬ»: дистанционное скрытие ячеек-мешей
// ЦЕЛИКОМ (im.visible=false) — главный фикс просадки при взгляде
// ВНИЗ: фрустум при наклонённой камере видит ячейки на весь остров
// (до 64 на вид), фрагментный фейд травы режет только пиксели,
// а ВЕРШИННАЯ обработка всех инстансов шла по-полной. Теперь:
//  • трава/кусты — видны только в 170 м (фейд 120-150 + запас);
//  • пни/камни/ветки — 300 м (мелкий декор дальше не читается);
//  • деревья — 700 м (дальше их прячет туман 950-1150 м).
// Итерации: ~9 видов × ≤64 ячейки — копейки на фоне кадра.
// ------------------------------------------------------------
// v213 «FPS»: деревья — 500 м вместо 700 (дальше туман high 950
// всё равно съедает детали, а вершинная нагрузка инстансов —
// главная статья кадра: 58М трис при взгляде с высоты). −30%
// дистанции ≈ −51% площади ≈ вдвое меньше деревьев в кадре.
// v214 «ВЕРНУТЬ ДЕРЕВЬЯ БЕЗ ПОТЕРИ FPS»: возврат массы лиственных
// (+3948 спотов × 13.4К трис) поднял кадр до 44.6М трис (пруф-зонд
// v214_proof2). Бюджет — уровень v213-пруфа (15-23М): дальняя зона
// в тумане 950 м не читается → 500 → 250 м (−75% видимой площади от v213).
// Спавн-зона 250 м выглядит полной чащей, горизонт закрывает туман (low 620).
const CELL_VIS_TREES = 200
const CELL_VIS_SMALL = 140
const CELL_VIS_DECOR = 240
// ------------------------------------------------------------
// v219 «АРЕНА» ИМПОСТОРЫ: заглушки-«картинки» деревьев вдали.
// Как в больших онлайн-шутерах (Escape from Tarkov/Arena Breakout):
// дальше ~250 м настоящие 3D-деревья скрыты (CELL_VIS_TREES), но
// горизонт НЕ пустеет — на дальнем кольце стоят БИЛБОРДЫ-спрайты
// (один InstancedMesh плоскостей, 1 draw call на вид). Крутя-
// тся к камере (billboard), туман их растворяет к 1200 м.
// Каждая заглушка — по силуэту прототипа: цвет кроны вида.
// ------------------------------------------------------------
// v220: ИМПОСТОРЫ ВЫРЕЗАНЫ. Репорт: «в фоне зелёные текстуры», FPS не
// вырос. Причина: MeshBasicMaterial-плоскость БЕЗ текстуры силуэта —
// это сплошной зелёный прямоугольник (не «картинка дерева»), а клетка
// 250 м и так прячет деревья вместе с туманом. Возвращаем как было
// в v218: скрытие клеток + туман, никаких заглушек.
export function updateNatureImpostors(_dt: number, _scene: THREE.Scene | null, _px: number, _pz: number, _cx: number, _cz: number): void { /* v220: no-op — вырезано */ }
export function disposeNatureImpostors(): void { /* v220: no-op */ }

export function updateNatureCellVisibility(playerX: number, playerZ: number): void {
  for (const [key, cells] of instPools) {
    const isSmall = key.startsWith('grass') || key.startsWith('bush')
    const isDecor = key.startsWith('stump') || key.startsWith('stones')
      || key.startsWith('rock') || key.startsWith('dead')
    const lim = isSmall ? CELL_VIS_SMALL : isDecor ? CELL_VIS_DECOR : CELL_VIS_TREES
    const lim2 = lim * lim
    for (const [cell, pool] of cells) {
      // v272: скалярный расчёт — без Vector3-аллокации (см. cellCX)
      const dx = cellCX(cell) - playerX
      const dz = cellCZ(cell) - playerZ
      const want = dx * dx + dz * dz < lim2
      if (want !== pool.im.visible) pool.im.visible = want
    }
  }
}
