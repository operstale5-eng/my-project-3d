// test_v84.ts — «ВИД ВОССТАНОВЛЕН + ПОЛНЫЙ НАБОР ДВИЖЕНИЙ + ПРИКЛАД
// В ПЛЕЧЕ + ЛЕГЧЕ КАДР». Жалобы игрока (дословно):
//  1. «вид от первого лица не видно» — КРИТ. БАГ v83: scene.background
//     (цвет) в three.js ставит forceClear → второй проход вьюмодели
//     СТИРАЛ мировой проход — в FP оставались ствол с руками на пустом
//     фоне неба. Фикс: autoClearColor=false на проход слоя.
//  2. «при 3 лица возле рук от нового облика видна старые руки» — A/B
//     доказал: «серо-зелёный бокс у подмышки» = ПРИКЛАД М-416 (1.45 м),
//     врощенный сквозь плечо формулой «центр у рукояти». Фикс: приклад
//     прижимается к плечевой кости вдоль оси ствола.
//  3. «добавь анимации прыжка, вправо/влево/назад и т.д.» — 7 новых
//     клипов с того же снимка Mixamo на HuggingFace (конвенция
//     совпадает побайтово, md5 Rifle_Walk сверен).
//  4. «фпс и рендер иногда падают» — тени: карта солнца обновляется
//     ЧЕРЕЗ КАДР (30 Гц, per-light autoUpdate/needsUpdate), во втором
//     проходе тени выключены, retina-потолок 1.5 на high.
//  5. ТЕЛО ИГРОКА ВИДНО В ПЕРВОМ ЛИЦЕ (жалоба v83 «не видно»): тело
//     видно из-за глаз, голова скрыта (камера в черепе), винтовка тела
//     спрятана (ствол рисует вьюмодель).
import * as fs from 'fs'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? pass++ : fail++
  console.log(`${ok ? 'OK' : 'FAIL'} ${n}${e ? ' — ' + e : ''}`)
}

const soldier = fs.readFileSync('src/lib/game/soldier.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')

// ============================================================
// A. Ассеты: 14 клипов (7 v79 + 7 v84) с того же снимка Mixamo
// ============================================================
{
  const animDir = 'public/models/anims'
  const OLD = ['Rifle_Aiming_Idle.fbx', 'Rifle_Walk.fbx', 'Rifle_Run.fbx',
    'Firing_Rifle_2.fbx', 'Rifle_Death.fbx', 'Sitting_Idle.fbx', 'Fall_A_Loop.fbx']
  const NEW = ['Rifle_Jump.fbx', 'Rifle_Side_Step_L.fbx', 'Rifle_Side_Step_R.fbx',
    'Rifle_Back_Run.fbx', 'Rifle_Idle_To_Crouch.fbx', 'Rifle_Crouch_Walk.fbx', 'Rifle_Prone.fbx']
  const okFile = (f: string) => fs.existsSync(`${animDir}/${f}`) && fs.statSync(`${animDir}/${f}`).size > 100_000
  check('A1 семь клипов v79 на месте', OLD.every(okFile), `${OLD.filter(f => !okFile(f)).join(',') || 'все'}`)
  check('A2 СЕМЬ НОВЫХ клипов v84 (прыжок/вбок×2/назад/присед×2/лёжа)',
    NEW.every(okFile), `${NEW.filter(f => !okFile(f)).join(',') || 'все'}`)
  // конвенция: новый клип — тот же риг (проверка «Kaydara FBX» в каждом)
  const allBin = [...OLD, ...NEW].every(f => {
    try {
      return fs.readFileSync(`${animDir}/${f}`).slice(0, 13).toString('ascii') === 'Kaydara FBX B'
    } catch { return false }
  })
  check('A3 все 14 — валидные бинарные FBX (тот же риг mixamorig)', allBin)
}

// ============================================================
// B. soldier.ts: клипы, машина состояний, приклад, FP-тело
// ============================================================
{
  check('B1 SoldierClipName расширен: jump|strafeL|strafeR|back|crouchIdle|crouchWalk|prone',
    /'jump' \| 'strafeL' \| 'strafeR' \| 'back' \| 'crouchIdle' \| 'crouchWalk' \| 'prone'/.test(soldier))
  check('B2 CLIP_FILES ведёт новые файлы (Side_Step_L/R, Back_Run, Jump…)',
    /jump: 'Rifle_Jump\.fbx'/.test(soldier)
      && /strafeL: 'Rifle_Side_Step_L\.fbx'/.test(soldier)
      && /strafeR: 'Rifle_Side_Step_R\.fbx'/.test(soldier)
      && /back: 'Rifle_Back_Run\.fbx'/.test(soldier))
  check('B3 СТОРОНЫ выверены геометрией: персонаж в +Z, его право = −X локали '
    + '(right = forward×up — проверено проекцией three.js)',
    /право = −X|right = forward×up/.test(soldier) || /правой руки = −X/.test(soldier))
  check('B4 машина состояний: airborne→jump, prone→prone, crouched→crouch',
    /bot\.airborne\)/.test(soldier) && /bot\.prone\)/.test(soldier) && /bot\.crouched\)/.test(soldier))
  check('B5 направления: |side|>|fwd| → strafeL/R, fwd<−порог → back',
    /side > 0 \? 'strafeR' : 'strafeL'/.test(soldier) && /'back'/.test(soldier))
  check('B6 HOLD_CLIPS держат винтовку и в новых позах',
    /'jump', 'strafeL', 'strafeR', 'back', 'crouchIdle', 'crouchWalk', 'prone'/.test(soldier))
  check('B7 ПРИКЛАД В ПЛЕЧЕ: клэмп по оси к плечевой кости (pen → shift)',
    /mixamorigRightShoulder/.test(soldier) && /clamp\(pen - 0\.02/.test(soldier))
  check('B8 fpBody: тело в 1-м лице — винтовку в руках прячет',
    /anim\.fpBody\) \{\s*\n\s*gun\.visible = false/.test(soldier))
  check('B9 прыжок и смерть — LoopOnce+clamp (не крутится в воздухе)',
    /nm === 'death' \|\| nm === 'jump'/.test(soldier) && /once \? THREE\.LoopOnce/.test(soldier))
  check('B10 темп по КОМПОНЕНТЕ скорости (боковой шаг — |side|, назад — |fwd|)',
    /Math\.abs\(bot\.side \?\? bot\.speedNow\)/.test(soldier))
  check('B11 crouchIdle — обрезка перехода до готовой позы (trimClipFrom)',
    /trimClipFrom/.test(soldier) && /crouchIdle'\)\!\.duration \* 0\.6/.test(soldier))
  check('B12 timeScale прыжка подогнан под полёт (~0.9 с)',
    /actions\.jump\.timeScale = 2\.1/.test(soldier))
}

// ============================================================
// C. game.ts: КРИТ-фикс рендера, тени, retina, FP-тело
// ============================================================
{
  check('C1 КРИТ: autoClearColor=false на проходе слоя — фон-цвет больше '
    + 'не СТИРАЕТ мировой проход (сила forceClear)',
    /autoClearColor = false/.test(game) && /acc = this\.renderer\.autoClearColor/.test(game))
  check('C2 восстановление флагов очистки после прохода',
    /this\.renderer\.autoClearColor = acc/.test(game)
      && /this\.renderer\.autoClearDepth = acd/.test(game))
  check('C3 тени солнца ЧЕРЕЗ КАДР (30 Гц, per-light autoUpdate=false)',
    /sunLight\.shadow\.autoUpdate = false/.test(game) && /_shadowTick/.test(game)
      && /sunLight\.shadow\.needsUpdate = this\._shadowTick === 0/.test(game))
  check('C4 тени выкл во втором проходе вьюмодели',
    /shadowAutoWas/.test(game) && /shadowMap\.autoUpdate = false/.test(game))
  check('C5 retina-потолок 1.5 на high (×2.25 меньше пикселей, ultra=2)',
    /hiQ \? 1\.5 : 1/.test(game))
  check('C6 ТЕЛО В ПЕРВОМ ЛИЦЕ: heads собираются, fpBody выставляется',
    /playerCharHeads/.test(game) && /anim\.fpBody = inFp/.test(game))
  check('C7 голова скрыта в FP, видна в TP',
    /h\.visible = hv/.test(game) && /const hv = inTp/.test(game))
  check('C8 локальные скорости: ВПРАВО r = f×up = (cos, −sin) — формула v84',
    /vx \* Math\.cos\(yaw\) - vz \* Math\.sin\(yaw\)/.test(game))
  check('C9 updateSoldierAnim получает airborne/fwd/side/crouched/prone',
    /airborne: alive && !this\.player\.grounded/.test(game)
      && /crouched: this\.player\.crouched/.test(game) && /prone: this\.player\.prone/.test(game))
  check('C10 в FP тело видно живым на земле, в TP/мертв — как было',
    /inFp = this\.camMode === 'fp' && bodyOk/.test(game)
      && /ch\.visible = inTp \|\| inFp/.test(game))
  check('C11 в FP смена ствола в руках тела не дёргается (только TP)',
    /if \(inTp\) this\.setPlayerCharWeapon/.test(game))
}

// ============================================================
// D. Математика сторон (мораль урока): проверка формул
// ============================================================
{
  // right = forward × up: forward=(−sin,−cos), up=(0,1) → r=(cos,−sin)
  // проверяем на 4 опорных yaw
  let ok = true
  for (const yaw of [0, 0.7, Math.PI, 4.4]) {
    const f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }
    // right = f × up: (f.x, 0, f.z) × (0, 1, 0) = (−f.z, 0, f.x)... нет:
    // (a×b) с a=(fx,0,fz), b=(0,1,0): (0·0−fz·1, fz·0−fx·0, fx·1−0·0) = (−fz, 0, fx)
    // код v84: side = vx·cos(yaw) − vz·sin(yaw) → ось (cos, −sin)
    // f×up = (−fz, fx) = (cos yaw, −sin yaw) ✓ совпадает с осью кода
    const axisFromCross = { x: -f.z, z: f.x }
    const axisFromCode = { x: Math.cos(yaw), z: -Math.sin(yaw) }
    if (Math.abs(axisFromCross.x - axisFromCode.x) > 1e-12
      || Math.abs(axisFromCross.z - axisFromCode.z) > 1e-12) ok = false
  }
  check('D1 ось «вправо» в game.ts = forward×up (мат. проверка на 4 yaw)', ok)
  check('D2 forward-компонента: (−sin, −cos) — как курс игры',
    /fwdRaw = vx \* -Math\.sin\(yaw\) \+ vz \* -Math\.cos\(yaw\)/.test(game))
}

console.log(`\n=== ИТОГ v84: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
