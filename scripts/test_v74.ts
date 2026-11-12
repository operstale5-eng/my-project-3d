// test_v74.ts — юнит-тесты v74 «КЕРАМИКА» (запрос «понравились кирпичи
// и черепица — добавь ещё»): лёгкий проход — запечённый рельеф в
// canvas-текстурах на ЛАМБЕРТЕ (никакого PBR после отката v72):
//  A. ТЕКСТУРЫ: кирпич — выпуклый (градиент/фаски/сколы/тень ряда),
//     черепица — керамическая (терракотовый подтон/желобки/мох)
//  B. БАГФИКС v60-наследия: VC-запечка больше НЕ убивает трипланарную
//     деталь (__detail исключён из canVertexColor; сигнатура材料
//     различает программы) — кирпич на стенах городов виден снова
//  C. ГЕОМЕТРИЯ: конёк-черепица (полуцилиндр на гребне) на всех
//     двускатных крышах; кирпичный цоколь twostory/townhouse;
//     печная труба — кирпичная (была из ДОСОК — v71-странность)
//  D. БАШНИ: КОЛОС — настоящая кладка (плоский lam уходит);
//     водокачка — клёпаный стальной бак
//  E. ПРОИЗВОД.: в мире НЕ добавлено ни одного MeshStandardMaterial
//     (урок v72: PBR просаживал FPS → движок резал разрешение)
import * as fs from 'fs'
import { TOWNS_LAYOUT } from '../src/lib/game/world'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('OK ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('FAIL ' + n + (e ? ' — ' + e : '')))
}
const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const tex = fs.readFileSync('src/lib/game/textures.ts', 'utf8')

// ============================================================
// A. ТЕКСТУРЫ (запечённый рельеф)
// ============================================================
{
  const brick = tex.slice(tex.indexOf('makeBrickTexture'), tex.indexOf('Доски (горизонтальные)'))
  check('A1 кирпич: выпуклость — градиент сверху-свет/снизу-тень',
    brick.includes('createLinearGradient') && brick.includes('addColorStop(0') && brick.includes('addColorStop(1'),
    'grad в makeBrickTexture')
  check('A2 кирпич: верхняя фаска-блик + скосы швов + тень ряда',
    /rgba\(255,255,255,0\.14\)/.test(brick) && /rgba\(0,0,0,0\.20\)/.test(brick)
      && brick.includes('тень ряда') && /rgba\(0,0,0,0\.16\)/.test(brick),
    'фаска/скосы/тень ряда')
  check('A3 кирпич: сколы углов (28% кирпичей)',
    brick.includes('скол угла') && /Math\.random\(\) < 0\.28/.test(brick), 'chips')
  const shin = tex.slice(tex.indexOf('КЕРАМИЧЕСКАЯ ЧЕРЕПИЦА'), tex.indexOf('Бетон: панели'))
  check('A4 черепица: керамический градиент лепестка (гребень-свет/низ-тень)',
    shin.includes('createLinearGradient') && shin.includes('addColorStop(0.55,') && shin.includes('нахлёста'),
    'grad в makeShingleTexture')
  check('A5 черепица: тёплый терракотовый подтон (синий канал ×0.82-0.90)',
    /v \* 0\.9[05]/.test(shin) && /v - 62\) \* 0\.82/.test(shin), 'тёплые коэффициенты')
  check('A6 черепица: ЖИРНЫЕ детали (шов 3px, жёлоба lw4, блик 0.12, мох)',
    shin.includes('желобки') && /rgba\(255,255,255,0\.12\)/.test(shin) && shin.includes('мох')
      && /fillRect\(px, py \+ 2, 3, rh - 12\)/.test(shin) && /lineWidth = 5/.test(shin),
    'волна lw5/блик/мох/шов 3px')
  check('A7 черепица: ЖИРНЫЙ полумесяц нахлёста (lw15, alpha 0.48 — виден с 8 м)',
    /lineWidth = 15/.test(shin) && /rgba\(0,0,0,0\.48\)/.test(shin) && shin.includes('ПОЛУМЕСЯЦЫ') && /rnd\(140, 250\)/.test(shin),
    'crescent lw15, v 140-250')
}

// ============================================================
// B. БАГФИКС VC-ЗАПЕЧКИ (v60-наследие: деталь гибла в бакетах)
// ============================================================
{
  check('B1 applyWorldTexture ставит маркер __detail',
    tex.includes('__detail = true'), 'маркер в текстурах')
  check('B2 canVertexColor исключает __detail (деталь не запекается в VC)',
    world.includes("if (any.__detail) return false"), 'исключение в world.ts')
  check('B3 materialSignature различает детальные программы (customProgramCacheKey)',
    world.includes('m.customProgramCacheKey()'), 'сигнатура дополнена')
}

// ============================================================
// C. ГЕОМЕТРИЯ
// ============================================================
{
  const gable = world.slice(world.indexOf('function addGableRoof'), world.indexOf('function addFlatRoof'))
  check('C1 КОНЁК-ЧЕРЕПИЦА: полуцилиндр r0.3 + отдельный светлый материал',
    gable.includes('ridgeCap') && gable.includes('CylinderGeometry(0.3, 0.3, w + 0.9, 12)') && gable.includes('ridgeTileMat'),
    'ridgeCap ridgeTileMat в addGableRoof')
  check('C2 цоколь: кирпичный у twostory/townhouse (foundationBrickMat)',
    world.includes('foundationBrickMat') && /type === 'twostory' \|\| type === 'townhouse' \? foundationBrickMat/.test(world),
    'foundationBrickMat')
  check('C3 печная труба — КИРПИЧ мелкой кладки (scale 0.18)',
    world.includes('chimneyBrickMat') && world.includes('new THREE.Mesh(boxGeo, chimneyBrickMat)')
      && /applyWorldTexture\(chimneyBrickMat, makeBrickTexture\(\), 0\.18, 0\.65\)/.test(world),
    'chimneyBrickMat 0.18')
}

// ============================================================
// D. БАШНИ: КОЛОС + водокачка
// ============================================================
{
  check('D1 КОЛОС: кладка на кирпичной башне элеватора (было плоское lam)',
    /applyWorldTexture\(brickM, makeBrickTexture\(\), 0\.42, 0\.62\)/.test(world)
      && /applyWorldTexture\(brickM2, makeBrickTexture\(\), 0\.4, 0\.6\)/.test(world),
    'brickM/brickM2')
  check('D2 водокачка: клёпаный стальной бак (профлист+заклёпки, 0.62)',
    /applyWorldTexture\(tankMat, makeMetalTexture\(\), 0\.3, 0\.62\)/.test(world), 'tankMat')
}

// ============================================================
// E. ПРОИЗВОДИТЕЛЬНОСТЬ: никаких Standard (урок v72)
// ============================================================
{
  check('E1 TOWNS_LAYOUT не тронут: 32 локации',
    TOWNS_LAYOUT.length === 32, `${TOWNS_LAYOUT.length}`)
  const stdW = (world.match(/MeshStandardMaterial/g) || []).length
  const stdT = (tex.match(/MeshStandardMaterial/g) || []).length
  check('E2 в world.ts/textures.ts НЕ добавлено MeshStandardMaterial',
    stdW === 0 && stdT === 0, `world ${stdW} / tex ${stdT}`)
  check('E3 никакого bumpMap/envMap как СВОЙСТВ материалов (PBR-механики нет)',
    !/\.bumpMap|bumpMap:|envMapIntensity|\.envMap /.test(world) && !/\.bumpMap|bumpMap:|envMapIntensity/.test(tex.replace(/^\/\/.*$/gm, '')),
    'чисто (комментарии не в счёт)')
}

// ============================================================
console.log(`\n=== ИТОГ: ${pass} OK / ${fail} FAIL ===`)
process.exit(fail ? 1 : 0)
