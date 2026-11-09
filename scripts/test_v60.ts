// test_v60.ts — юнит-тесты v60 «ПЛАВНОСТЬ» (оптимизация ФПС 100→40-70):
//  1. СКЛЕЙКА: сигнатурная дедупликация материалов + ВЕРТЕКС-ЦВЕТНАЯ
//     склейка (1300 материалов/1831 чанк → ~250 чанков)
//  2. ДИСТАНЦИОННОЕ ОТСЕЧЕНИЕ: bake-чанки и стационарные группы за туманом
//  3. ТЕХНИКА: отсечение по дистанции + пыль/дым только видимой
//  4. ПАРАШЮТНЫЕ СТРОПЫ: LineSegments вместо N отдельных Line
//  5. БЕЗОПАСНОСТЬ: мутабельные материалы (фонари/маяки) не склеены,
//     mergeGeometries-отказ не теряет геометрию
import * as fs from 'fs'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}
const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const veh = fs.readFileSync('src/lib/game/vehicles.ts', 'utf8')
const bots = fs.readFileSync('src/lib/game/bots.ts', 'utf8')
const player = fs.readFileSync('src/lib/game/player.ts', 'utf8')

// ============================================================
// 1. ВЕРТЕКС-ЦВЕТНАЯ СКЛЕЙКА (bakeStaticRoot)
// ============================================================
{
  check('VC-склейка: общие материалы vertexColors', /const vcLambert = new THREE\.MeshLambertMaterial\(\{ vertexColors: true \}\)/.test(world) && /const vcBasic = new THREE\.MeshBasicMaterial\(\{ vertexColors: true \}\)/.test(world))
  check('VC-склейка: цвет запекается в атрибут вершин', /geo\.setAttribute\('color', new THREE\.BufferAttribute\(arr, 3\)\)/.test(world) && /arr\[i \* 3\] = c\.r/.test(world))
  check('VC-кандидат: только Lambert/Basic без текстур', /mat\.type !== 'MeshLambertMaterial' && mat\.type !== 'MeshBasicMaterial'/.test(world) && /if \(any\.map \|\| any\.alphaMap\) return false/.test(world))
  check('VC-страховка: нормали доводятся (merge не упадёт)', /if \(!geo\.attributes\.normal\) geo\.computeVertexNormals\(\)/.test(world))
  check('merge-отказ НЕ теряет геометрию (фолбэк по-отдельности)', /if \(!merged\) \{/.test(world) && /v60-страховка: несовместимые атрибуты — НИЧЕГО не теряем/.test(world))
  check('сигнатура материалов вместо uuid', /function materialSignature\(m: THREE\.Material\)/.test(world) && world.includes("noMerge.has(mat) ? 'x' + mat.uuid : materialSignature(mat)"))
  check('мутабельные материалы исключены из склейки', /const noMergeMats = new Set<THREE\.Material>\(lampGlowMats as THREE\.Material\[\]\)/.test(world) && /noMergeMats\.add\(lampPoolMat\)/.test(world))
  check('VC-исключения: эмиссив/прозрачность/DoubleSide/polygonOffset', /any\.emissive && \(any\.emissive as THREE\.Color\)\.getHex\(\) !== 0\) return false/.test(world) && /if \(any\.polygonOffset\) return false/.test(world) && /if \(mat\.side !== THREE\.FrontSide\) return false/.test(world))
}

// ============================================================
// 2. ДИСТАНЦИОННОЕ ОТСЕЧЕНИЕ (чанки + группы)
// ============================================================
{
  check('чанки: цикл видимости по расстоянию до камеры', /for \(const ch of this\.world\.staticMeshes\) \{/.test(game) && /ch\.visible = dx \* dx \* 0 \+ dx \* dx \+ dz \* dz < u\.cr2!|ch\.visible = dx \* dx \+ dz \* dz < u\.cr2!/.test(game))
  check('чанки: порог = туман + радиус + запас', /const fogFar = this\.scene\.fog instanceof THREE\.Fog \? this\.scene\.fog\.far : 950/.test(game) && /const reach = bs\.radius \+ 40/.test(game))
  check('чанки: центр/радиус кэшируется один раз', /if \(u\.cx === undefined\) \{/.test(game))
  check('группы: staticGroupCull в WorldData', /staticGroupCull: \{ obj: THREE\.Object3D; cx: number; cz: number; rr: number \}\[\]/.test(world))
  check('группы: список строится в buildWorld', /const staticGroupCull: \{ obj: THREE\.Object3D; cx: number; cz: number; rr: number \}\[\] = \[\]/.test(world))
  check('группы: камера-следящие исключены', /keep\(skyMesh\); keep\(sunGroup\); keep\(moonGroup\); keep\(stars\); keep\(milky\); keep\(clouds\)/.test(world) && /keep\(terrainMesh\); keep\(waterMesh\)/.test(world))
  check('группы: анимированные корни исключены', /keep\(parkAnim\.wheel\); keep\(parkAnim\.carousel\)/.test(world) && /keep\(meteoAnim\.anemometer\)/.test(world) && /for \(const j of oilAnim\.jacks\) \{ keep\(j\.beam\); keep\(j\.crank\) \}/.test(world))
  check('группы: прожекторы исключены (visible дергает game.ts)', /for \(const s of searchlights\) keep\(s\.group\)/.test(world))
  check('группы: цикл отсечения в update', /for \(const gc of this\.world\.staticGroupCull\) \{/.test(game) && /gc\.obj\.visible = dx \* dx \+ dz \* dz < rr \* rr/.test(game))
}

// ============================================================
// 3. ТЕХНИКА: дистанционное отсечение
// ============================================================
{
  check('техника: cullDistSq на менеджере', /cullDistSq = 700 \* 700/.test(veh))
  check('техника: привязка к туману из game.ts', /const vd = Math\.max\(300, this\.scene\.fog\.far \* 0\.95\)/.test(game) && /this\.vehicles\.cullDistSq = vd \* vd/.test(game))
  check('техника: своя машина всегда видна', /const vehVis = v\.occupied \|\| pvx \* pvx \+ pvz \* pvz < this\.cullDistSq/.test(veh))
  check('техника: пыль/дым дальней не спавнятся', /if \(vehVis && !isWatercraft\(v\.kind\) && Math\.abs\(v\.speed\) > 7\) \{/.test(veh) && /if \(vehVis && v\.smokeT <= 0\) \{/.test(veh))
  // порядок: cullDistSq ставится ПОСЛЕ конструктора менеджера
  const ci = game.indexOf('this.vehicles = new VehicleManager(')
  const cdi = game.indexOf('this.vehicles.cullDistSq = vd * vd')
  check('техника: cullDistSq ПОСЛЕ создания менеджера', ci >= 0 && cdi > ci)
}

// ============================================================
// 4. ПАРАШЮТНЫЕ СТРОПЫ — одним LineSegments
// ============================================================
{
  check('боты: стропы одним LineSegments', /const linePts: number\[\] = \[\]/.test(bots) && /chute\.add\(new THREE\.LineSegments\(lg, lineMat\)\)/.test(bots))
  check('боты: нет отдельных THREE.Line в цикле строп', !/for \(const \[lx, lz\].*\{\s*\n\s*const pts = \[new THREE\.Vector3/.test(bots))
  check('игрок: стропы одним LineSegments', /this\.playerChute\.add\(new THREE\.LineSegments\(lg, lineMat\)\)/.test(game))
  check('Float32BufferAttribute для строп', /new THREE\.Float32BufferAttribute\(linePts, 3\)/.test(bots) && /new THREE\.Float32BufferAttribute\(linePts, 3\)/.test(game))
  void player
}

// ============================================================
// 5. ИНВАРИАНТЫ РЕНДЕРА НЕ ТРОНУТЫ
// ============================================================
{
  check('композер по-прежнему только ultra', /if \(ultra\) \{\s*\n\s*this\.composer = new EffectComposer/.test(game))
  check('адаптивное разрешение на месте', /this\.fpsAvg < 47 && this\.renderScale > 0\.55/.test(game))
  check('debugSkipRender как был', /debugSkipRender = false \/\/ для тестов/.test(game))
  check('updateMatrixWorld(false) у чанков (матрицы не пересчитываются)', /mesh\.matrixAutoUpdate = false \/\/ статика — матрицу не пересчитываем/.test(world))
}

console.log(`\n=== test_v60: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
