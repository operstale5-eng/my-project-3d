// test_v79.ts — «КАК В РЕАЛЕ»: полный набор поз Mixamo (Rifle) +
// SWAT-персонаж + хват винтовки по линии кистей.
// A. ассеты: Swat.fbx (персонаж) + 7 клипов FBX (снимок библиотеки
//    Mixamo: прямое скачивание с mixamo.com требует логина Adobe)
// B. soldier.ts: одна конвенция риг↔клипы (FBX), Lambert, см→м,
//    in-place, хвост смерти, машина состояний, винтовка по кистям
// C. bots.ts: fireT при выстреле, смерть клипом, наклон только
//    ящик-ботам, свап-контракт v78 жив
// D. game.ts: боты СИДЯТ на лавках салона
import * as fs from 'fs'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? pass++ : fail++
  console.log(`${ok ? 'OK' : 'FAIL'} ${n}${e ? ' — ' + e : ''}`)
}

const soldier = fs.readFileSync('src/lib/game/soldier.ts', 'utf8')
const bots = fs.readFileSync('src/lib/game/bots.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')

// ============================================================
// A. Ассеты: персонаж + клипы
// ============================================================
{
  const P = 'public/models/Swat.fbx'
  const exists = fs.existsSync(P)
  check('A1 Swat.fbx лежит в public/models (тот самый «Swat Guy»)', exists)
  if (exists) {
    const buf = fs.readFileSync(P)
    check('A2 валидный бинарный FBX (Kaydara)',
      buf.slice(0, 13).toString('ascii') === 'Kaydara FBX B')
    check('A3 размер разумный (~5.7 МБ, локальная отдача)',
      buf.length > 4_000_000 && buf.length < 8_000_000,
      `${(buf.length / 1e6).toFixed(2)} МБ`)
  }
  const CLIPS = [
    'Rifle_Aiming_Idle.fbx', 'Rifle_Walk.fbx', 'Rifle_Run.fbx',
    'Firing_Rifle_2.fbx', 'Rifle_Death.fbx', 'Sitting_Idle.fbx',
    'Fall_A_Loop.fbx',
  ]
  const animDir = 'public/models/anims'
  const have = CLIPS.filter(c => {
    const p = `${animDir}/${c}`
    return fs.existsSync(p) && fs.statSync(p).size > 100_000
  })
  check('A4 семь клипов поз на месте (>100 КБ каждый)',
    have.length === CLIPS.length, `${have.length}/${CLIPS.length}`)
  check('A5 набор закрывает все состояния: стойка/ходьба/бег/огонь/'
    + 'смерть/сидя/падение',
    CLIPS.every(c => have.includes(c)))
}

// ============================================================
// B. soldier.ts — конвенция, лёгкость, машина состояний, хват
// ============================================================
{
  check('B1 FBXLoader + SkeletonUtils импортированы (одна конвенция риг↔клипы)',
    /FBXLoader/.test(soldier) && /utils\/SkeletonUtils\.js/.test(soldier))
  check('B2 персонаж и клипы из ОДНОЙ конвенции Mixamo (FBX сантиметры)',
    /loadAsync\('\/models\/Swat\.fbx'\)/.test(soldier)
      && /loadAsync\(`\/models\/anims\/\$\{f\}`\)/.test(soldier))
  check('B3 материалы конвертируются в LAMBERT (массив-безопасно)',
    /new THREE\.MeshLambertMaterial\(\{/.test(soldier)
      && /Array\.isArray\(m\.material\)/.test(soldier))
  check('B4 риг в сантиметрах → метры (scale 0.01)',
    /template\.scale\.multiplyScalar\(0\.01\)/.test(soldier))
  check('B5 имена узлов чистятся от namespace «mixamorig:»',
    /o\.name\.replace\(\/:\/g, ''\)/.test(soldier))
  check('B6 треки: только кости, имена без двоеточий',
    /t\.name\.startsWith\('mixamorig'\)/.test(soldier)
      && /t\.name\.replace\(\/:\/g, ''\)/.test(soldier))
  check('B7 in-place: XZ бёдер фиксированы (бота ведёт ИИ)',
    /v\[i \* 3\] = x0/.test(soldier) && /v\[i \* 3 \+ 2\] = z0/.test(soldier))
  check('B8 естественный темп из замера шага, СМ→М (урок v79-α: лунная '
    + 'походка от неучтённого масштаба)',
    /walkStride \/ 100 \/ clips\.walk\.duration/.test(soldier)
      && /runStride \/ 100 \/ clips\.run\.duration/.test(soldier))
  check('B9 хвост смерти режется (экспорт Mixamo встаёт в Т-позу — труп '
    + 'не должен подниматься)',
    /trimDeath/.test(soldier) && /clip\.duration = cut \+ 0\.05/.test(soldier))
  check('B10 машина состояний: freefall|parachute→fall, inplane→sit/aim, '
    + 'fireT→fire, земля по скорости',
    /bot\.state === 'freefall' \|\| bot\.state === 'parachute'/.test(soldier)
      && /bot\.id < 14 \? 'sit' : 'aim'/.test(soldier)
      && /bot\.fireT > 0/.test(soldier))
  check('B11 пороги: <0.55 aim, <3.35 walk, выше run',
    /STAND_V = 0\.55/.test(soldier) && /RUN_V = 3\.35/.test(soldier))
  check('B12 timeScale = скорость/референс (без лунной походки)',
    /Math\.max\(bot\.speedNow, 0\.8\) \/ ref/.test(soldier))
  check('B13 кроссфейд 0.22 с',
    /CROSSFADE = 0\.22/.test(soldier) && /\.fadeIn\(CROSSFADE\)/.test(soldier))
  check('B14 смерть: LoopOnce + clampWhenFinished (клип Rifle_Death)',
    /LoopOnce/.test(soldier) && /clampWhenFinished = true/.test(soldier))
  check('B15 старт: боевая стойка с разбросом фазы (строй не качается '
    + 'синхронно)',
    /actions\.aim/.test(soldier)
      && /rand\(\) \* \(aim\.getClip\(\)\.duration \|\| 1\)/.test(soldier))
  // хват «как в реале»
  check('B16 винтовка строится ПО ЛИНИИ КИСТЕЙ (правая на рукояти, '
    + 'левая на цевье)',
    /rHand/.test(soldier) && /lHand/.test(soldier)
      && /subVectors\(_v2, _v1\)/.test(soldier))
  check('B17 разнос кистей < 22 см — винтовка убирается (поза без оружия)',
    /HAND_SPAN_MIN = 0\.22/.test(soldier))
  check('B18 дуло = смесь курса бота и линии кистей (ствол на цели, '
    + 'руки дают наклон; v82: пистолет 0.85/0.15 — одной рукой по курсу)',
    /getWorldDirection\(_v6\)/.test(soldier)
      && /const courseW = anim\.gunPistol \? 0\.85 : 0\.55/.test(soldier)
      && /multiplyScalar\(courseW\)\.addScaledVector\(_v3, 1 - courseW\)/.test(soldier))
  check('B19 винтовка — ребёнок ОБЁРТКИ в метрах (якорь ×100 из v78 '
    + 'не нужен), дуло зеркальной точкой lookAt',
    /anim\.root\.worldToLocal\(_v4\)/.test(soldier)
      && /gun\.lookAt\(_v5\)/.test(soldier))
  check('B20 фолбэк: промах загрузки резолвит null (ящик-боты v74)',
    /done\(null\)/.test(soldier))
  check('B21 окно огня экспортировано (SOLDIER_FIRE_T)',
    /SOLDIER_FIRE_T/.test(soldier))
}

// ============================================================
// C. bots.ts — интеграция поз
// ============================================================
{
  check('C1 fireT в интерфейсе бота',
    /fireT: number\s+\/\/ v79: окно «стреляет»/.test(bots))
  check('C2 fireT инициализируется нулём при спавне',
    /flashT: 0,\s*\n\s*fireT: 0,/.test(bots))
  check('C3 при выстреле бота открывается окно клипа Firing',
    /bot\.flashT = 0\.07\s*\n\s*bot\.fireT = SOLDIER_FIRE_T/.test(bots))
  check('C4 смерть: updateDeathAnim гонит клип солдата (труп падает '
    + 'позой Rifle_Death)',
    /const soldierAnim = bot\.mesh\.userData\.soldier as SoldierAnim \| undefined/.test(bots)
      && /if \(soldierAnim\) updateSoldierAnim\(bot, soldierAnim, dt\)/.test(bots))
  check('C5 дешёвый наклон mesh.rotation.x — ТОЛЬКО ящик-ботам (у солдат '
    + 'клип)',
    (bots.match(/!soldierAnim/g) || []).length === 2)
  check('C6 свап всех ботов после загрузки кита (v80: вместе со стволами)',
    /Promise\.all\(\[loadSoldierKit\(\), loadRealGuns\(\)\]\)/.test(bots)
      && /swapAllToSoldiers\(\)/.test(bots))
  check('C7 syncMesh: mixer только у видимых (ранний выход сохранён)',
    bots.indexOf('if (!bot.mesh.visible) return')
      < bots.indexOf('updateSoldierAnim(bot, soldier, dt)'))
  check('C8 винтовка ищется по имени «gun» в обёртке (контракт вспышки)',
    /next\.getObjectByName\('gun'\)/.test(bots))
}

// ============================================================
// D. game.ts — салон
// ============================================================
{
  check('D1 сидящие боты снова НА ЛАВКАХ (клип Sitting_Idle), не на полу',
    /localToWorld\(x, -1\.67, side\)/.test(game))
  check('D2 wrapper ниже сиденья на высоту сидячих бёдер клипа',
    /-1\.67/.test(game) && !/localToWorld\(x, -1\.83, side \* 0\.72\)/.test(game))
}

console.log(`\n=== ИТОГ v79: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
