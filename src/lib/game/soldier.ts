// ============================================================
// v79 «КАК В РЕАЛЕ» + v84 «ПОЛНЫЙ НАБОР ДВИЖЕНИЙ»: SWAT и вся
// палитра поз Mixamo. Персонаж и клипы — снимок библиотеки
// Mixamo на HuggingFace (Linzhan/Mixamo-Animations-Characters,
// единый риг mixamorig — любой клип гоняет любого персонажа;
// лицензия Adobe Mixamo Terms — использование в играх разрешено).
//
// ПОЗЫ (v84 — жалоба «добавь анимации прыжка, вправо/влево,
// назад и т.д.» — доскачаны клипы с того же снимка Mixamo):
//  • стоя       → Rifle_Aiming_Idle: боевая стойка, винтовка у плеча
//  • ходьба/бег → Rifle_Walk / Rifle_Run: винтовка В ДВУХ РУКАХ
//  • ВЛЕВО/ВПРАВО → Rifle_Side_Step_L/R: приставной шаг вбок
//  • НАЗАД     → Rifle_Back_Run: спина вперёд, темп = скорости
//  • ПРЫЖОК    → Rifle_Jump: толчок, винтовка в руках, посадка
//  • присед    → хвост Rifle_Idle_To_Crouch (дыхание) + Crouch_Walk
//  • лёжа      → Rifle_Prone: стрельба лёжа
//  • стрельба  → Firing_Rifle_2: отдача, оружие в руках дёргается
//  • смерть    → Rifle_Death: падает с винтовкой
//  • салон     → Sitting_Idle; высота/парашют → Fall_A_Loop
//
// v84 «ПРИКЛАД В ПЛЕЧЕ» (жалоба «при 3-м лице возле рук нового
// облика видна старые руки»): A/B-тест (скрыть винтовку — бокс
// у плеча исчез) доказал: «серо-зелёный бокс у подмышки» был
// ПРИКЛАД длинного ствола (М-416 — 1.45 м), врощенный формулой
// «центр у рукояти» на полдлины СКВОЗЬ плечо и спину. Теперь
// приклад прижимается к плечевой кости: внедрение за неё вдоль
// оси ствола вычисляется — ствол сдвигается вперёд ровно
// настолько, чтобы приклад ЛЁГ на плечо. Кисти остаются на
// рукояти/цевье, дуло — вперёд.
//
// v84 «ТЕЛО В ПЕРВОМ ЛИЦЕ» (жалоба «вид от первого лица не
// видно»): SoldierAnim.fpBody — тело видно и из-за глаз (голова
// и винтовка тела скрыты снаружи: ствол показывает вьюмодель
// камеры на слое 1, она рисуется поверх мира вторым проходом —
// тело рендерится в мировом проходе и НЕ конфликтует с вьюмоделью).
//
// ХВАТ «КАК В РЕАЛЕ» (жалоба «оружие странно лежит в руке»):
// винтовка больше НЕ приклеена к кисти с принудительной наводкой
// (v78: рука машет — оружие болтается). Теперь винтовка строится
// ПО ЛИНИИ КИСТЕЙ: правая кисть на рукояти, левая — на цевье,
// дуло вдоль линии кистей. Клипы Rifle держат руки именно так —
// руки и винтовка совпадают в любом кадре: стойка, шаг, бег,
// отдача, смерть. span кистей < 22 см (поза без оружия) —
// винтовка убирается (прыжок/полёт).
//
// ЖЕЛЕЗНЫЙ ЗАКОН ЛЁГКОСТИ (уроки v72/v73/v78):
//  • Standard → Lambert ДО клонирования, карты нормалей не
//    читаются (Lambert) — текстуры только diffuse;
//  • 29 клонов делят геометрию (~19.4k трис) и 3 материала
//    по ссылке (SkeletonUtils.clone) — цензус Standard не растёт;
//  • mixer.update только у видимых ботов; винтовка — 2 вектора
//    на кадр, без иерархических хаков (×100-якорь v78 не нужен);
//  • клипы in-place (XZ бёдер фиксированы) — бота ведёт игровая
//    ИИ, лунной походки нет (timeScale = скорость/замер клипа).
//
// Автокалибровка при загрузке китa: стопы в бинде меряются миром
// (модель ставится стопами на y=0 обёртки), затем первый кадр
// стойки меряет расхождение конвенций GLB/FBX — бёдра клипов
// сдвигаются на найденную дельту. Никаких ручных констант.
//
// Пайплайн: loadSoldierKit() один раз → createSoldierVisual() на
// бота → updateSoldierAnim() каждый кадр (syncMesh живым,
// updateDead мёртвым). Фолбэк: GLB/клипы не взялись — бот
// остаётся ящик-солдатом v74.
// ============================================================

import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { buildShooterGun, weaponLength, animGunActions } from './weapons3d'
import { WEAPONS } from './constants'

/** кроссфейд между позами (сек) */
const CROSSFADE = 0.22
/** ниже 0.55 м/с — стоит; выше 3.35 — бег */
const STAND_V = 0.55
const RUN_V = 3.35
/** окно «стреляет» (сек): клип Firing держится дольше вспышки */
const FIRE_T = 0.6
/** фолбэки естественной скорости клипа, если шаг не измерился */
const WALK_REF_DEFAULT = 1.7
const RUN_REF_DEFAULT = 4.3
/** минимальный разнос кистей, ниже которого винтовка не «в руках» */
const HAND_SPAN_MIN = 0.22
/** v84: порог доминирования боковой/продольной скорости (м/с) */
const DIR_V = 0.9

export type SoldierClipName =
  | 'aim' | 'walk' | 'run' | 'fire' | 'death' | 'sit' | 'fall'
  | 'jump' | 'strafeL' | 'strafeR' | 'back' | 'crouchIdle' | 'crouchWalk' | 'prone'
  // v275: клипы со Sketchfab (mixamorig-совместимые GLB, CC-BY):
  // SCUBA — плавание, Bearded man — open_door/picking_up/push_button
  | 'swim' | 'openDoor' | 'pickUp' | 'pushButton'
  // v284 «НОВЫЕ АНИМАЦИИ ИГРОКА» (загруженные юзером FBX, тот же риг):
  // плавание, серия лёжа (огонь/ползание/перезарядка), колено,
  // переходы стойки, idle с пистолетом, реакция на попадание
  | 'proneFire' | 'proneMove' | 'proneReload'
  | 'kneelIn' | 'kneelOut' | 'crouchToStand' | 'crouchStop'
  | 'pistolIdle' | 'hitReact' | 'swimIdle'
  // v284-2 «ВТОРАЯ ПАРТИЯ FBX» (тот же риг mixamorig, стеки «mixamo.com»):
  // прицеливание в приседе, бег/стрейф в приседе, ползание назад,
  // поворот лёжа, бег с пистолетом, прыжок назад, осмотр оружия,
  // заложник/душение — ситуативные клипы для кат-сцен и ботов
  | 'pistolCrouchAim' | 'crouchStrafeRun' | 'proneBackward' | 'proneTurn'
  | 'pistolRun' | 'backJump' | 'inspect' | 'hostage' | 'strangle'
  // v285 «ТРЕТЬЯ ПАРТИЯ FBX + Pro Rifle Pack»: переходы колено↔лёжа,
  // кувырок лёжа, выход из воды, граната, задний ход с пистолетом,
  // idle-вариации; из PRP — диагонали бега, спринт, направленные
  // смерти, прыжки up/loop/down, idle прицеливания
  | 'kneelToProne' | 'proneToKneel' | 'proneRoll'
  | 'swimToEdge' | 'grenadeThrow' | 'pistolBack' | 'rifleIdle'
  | 'pistolIdle2' | 'fireAlt'
  | 'runFL' | 'runFR' | 'runBL' | 'runBR'
  | 'sprintF' | 'sprintFL' | 'sprintFR'
  | 'deathFront' | 'deathBack' | 'deathRight'
  // v286 «ПИСТОЛЕТНАЯ ЛОКОМОЦИЯ + КОЛЕНО»: ходьба/стрейфы/дуги/прыжки
  // с пистолетом (Handgun Locomotion Pack), стойка КОЛЕНО (стоя→колено
  // с винтовкой и пистолетом, idle на колене, выход в стойку),
  // лёжа→присед, поворот лёжа ВПРАВО (влево уже был), длинный прыжок
  // с разбега, ползание по-пластунски Crawl Forward, граната НА БЕГУ
  | 'pistolWalk' | 'pistolStrafeL' | 'pistolStrafeR'
  | 'pistolRunFR' | 'pistolRunFL'
  | 'pistolJump' | 'pistolJumpRun'
  | 'pistolKneelIn' | 'pistolKneelIdle' | 'pistolKneelOut'
  | 'kneelIdle'
  | 'proneToCrouch' | 'proneTurnR' | 'proneRollL'
  | 'jumpLong' | 'crawlFaster' | 'runGrenade'
  | 'jumpUp' | 'jumpLoop' | 'jumpDown'
  | 'aimIdle' | 'crouchAimIdle'
  // v287 «ПОЛЗОК НАЗАД + УСТАЛОСТЬ»: отползание назад НА ЛОКТЯХ с
  // винтовкой (шире, чем proneBackward — 0.48 м/такт), усталость —
  // трёт глаза (долгий idle с винтовкой в опущенной руке)
  | 'crawlBack' | 'tiredIdle'
  // v288 «ПАКЕТ PRP/BSP»: присед-ходьба по направлениям (раньше
  // один crouchWalk на всё), повороты на 90° стоя/в приседе,
  // спринт назад и его диагонали, ходьба-диагонали, смерть в
  // голову сзади, вход в отползание (старт-поза)
  | 'crouchF' | 'crouchB' | 'crouchL' | 'crouchR'
  | 'crouchFL' | 'crouchBL'
  | 'turnL90' | 'turnR90'
  | 'walkFL' | 'walkFR'
  | 'sprintB' | 'sprintBL' | 'sprintBR'
  | 'deathHeadshot' | 'proneBackStart'

export interface SoldierKit {
  template: THREE.Object3D
  clips: Record<SoldierClipName, THREE.AnimationClip>
  /** естественная скорость клипа (м/с, из замера корневого шага) */
  refs: { walk: number; run: number; back: number; crouchWalk: number; strafeL: number; strafeR: number; proneMove: number }
  /** вертикальная посадка модели в обёртке (стопы на y=0) */
  modelY: number
}

export interface SoldierAnim {
  mixer: THREE.AnimationMixer
  actions: Record<SoldierClipName, THREE.AnimationAction>
  current: SoldierClipName | null
  playing: boolean
  /** смерть проиграна (клип once, замораживается в конце) */
  deathPlayed: boolean
  root: THREE.Group
  hands: { rHand: THREE.Object3D | null; lHand: THREE.Object3D | null }
  gun: THREE.Object3D | null
  refs: { walk: number; run: number; back: number; crouchWalk: number; strafeL: number; strafeR: number; proneMove: number }
  /** v82: длина ствола и класс — центр модели ставится по классу
   *  (винтовка — приклад в плечо, пистолет — ствол вперёд от кулака) */
  gunLen: number
  gunPistol: boolean
  /** v84: правая плечевая кость — приклад винтовки прижимается к ней */
  shoulder: THREE.Object3D | null
  /** v84: тело в первом лице — винтовку в руках прячет (ствол
   *  показывает вьюмодель камеры на слое 1); голова скрывается снаружи */
  fpBody: boolean
  /** v85 «АНИМИРОВАННЫЕ СТВОЛЫ»: микшер ствола в руках — клип Fire
   *  при выстреле бота (затвор/курок дёргаются); null — ствол статический */
  gunMixer: THREE.AnimationMixer | null
  gunFireAction: THREE.AnimationAction | null
  /** прошлое fireT бота — фронт нового выстрела */
  gunLastFireT: number
  /** v86 «МЕРЦАЮТ»: время последнего пересчёта цели хвата (статичные
   *  позы пересчитываются ~3 Гц — дыхание кистей не дёргает ствол) */
  gunRetargetT?: number
  /** v86: признак «первый расчёт хвата» (без сглаживания — сразу на место) */
  gunPos0?: boolean
  /** v284: таймер переходного клипа вставания (crouchToStand/kneelOut
   *  доигрывается целиком, потом обычная поз-машина) */
  standUpT?: number
  /** v284: какой переход вставания играет сейчас */
  standUpClip?: SoldierClipName | null
  /** v284: последняя поза покоя в приседе (с колена / обычный присед) —
   *  выбирает клип вставания (kneelOut vs crouchToStand) */
  crouchPose?: 'kneel' | 'crouch'
  /** v284: окно «реакция на попадание» (hitReact, сек) */
  hitT?: number
  /** v284: прошлое hitT бота — фронт нового попадания */
  prevHitT?: number
  /** v284: был ли в приседе в прошлом кадре (фронт входа/выхода) */
  prevCrouched?: boolean
  /** v284: двигался ли в приседе (фронт остановки → crouchStop) */
  crouchMoving?: boolean
  /** v285: какой из клипов смерти реально играет (направленный) */
  deathClipUsed?: THREE.AnimationAction
}

// ------------------------------------------------------------
// singleton-загрузчик: Swat.fbx + 14 клипов FBX (все локально)
// ------------------------------------------------------------
let kitPromise: Promise<SoldierKit | null> | null = null

/**
 * v278: SF-клипы v275 СНЯТЫ по репорту юзера («удали эти анимации
 * которые ты сделал это никуда не годится»). Словарь оставлен пустым —
 * загрузки .anim.json больше нет (см. блок v278 в loadKit).
 */
const SF_CLIP_FILES: Partial<Record<SoldierClipName, string>> = {}

/** v275: .anim.json → THREE.AnimationClip (ключ-кадры как у FBX) */
function parseAnimJson(o: {
  name: string; duration: number
  tracks: { type: string; name: string; times: number[]; values: number[] }[]
}): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = []
  for (const t of o.tracks) {
    if (t.type === 'position')
      tracks.push(new THREE.VectorKeyframeTrack(t.name, t.times, t.values))
    else if (t.type === 'quaternion')
      tracks.push(new THREE.QuaternionKeyframeTrack(t.name, t.times, t.values))
  }
  return new THREE.AnimationClip(o.name, o.duration, tracks)
}

/** файлы клипов; файл обязателен, если не помечен «?» */
export const CLIP_FILES: Partial<Record<SoldierClipName, string>> = {   // v275: Partial — базовый набор; SF-клипы факультативно
  aim: 'Rifle_Aiming_Idle.fbx',
  walk: 'Rifle_Walk.fbx',
  run: 'Rifle_Run.fbx',
  fire: 'Firing_Rifle_2.fbx',
  death: 'Rifle_Death.fbx',
  sit: 'Sitting_Idle.fbx', // содержимое = Sitting_Idle_3 (сид «на стуле»:
  // колени вниз, стопы под сиденьем — на лавке салона)
  fall: 'Fall_A_Loop.fbx',
  // v84 «ПОЛНЫЙ НАБОР ДВИЖЕНИЙ» — тот же снимок Mixamo на HuggingFace
  // (конвенция/риг совпадают побайтово — md5 Rifle_Walk совпал),
  // все клипы — с винтовкой в руках. СТОРОНЫ выверены геометрией:
  // персонаж смотрит в +Z локали, его ПРАВАЯ рука = −X локали
  // (right = forward×up), значит корень −X = шаг ВПРАВО
  jump: 'Rifle_Jump.fbx',           // прыжок с места: толчок→полёт→посадка
  strafeL: 'Rifle_Side_Step_L.fbx', // шаг ВЛЕВО (корень +37 см = +X = лево)
  strafeR: 'Rifle_Side_Step_R.fbx', // шаг ВПРАВО (корень −48 см = −X = право)
  back: 'Rifle_Back_Run.fbx',       // спина вперёд (143 см/0.6 с ≈ 2.4 м/с)
  crouchIdle: 'Rifle_Idle_To_Crouch.fbx', // хвост перехода = присед (обрезается)
  crouchWalk: 'Rifle_Crouch_Walk.fbx',   // шаг в приседе вперёд (115 см/такт)
  prone: 'Rifle_Prone.fbx',         // стрельба лёжа
  // v284 «НОВЫЕ АНИМАЦИИ ИГРОКА»: FBX от игрока (пакет Basic Shooter
  // Pack + серия для Swat, единый риг mixamorig — проверено скриптом
  // scripts/v284_soldier_anim_check.mjs, совпадение костей 100%).
  // ВАЖНО: в этих файлах ДВА стека — пустой «Take 001» и реальный
  // «mixamo.com»; loadKit берёт стек с максимумом треков (см. ниже)
  proneFire: 'Rifle_Prone_Firing.fbx',   // стрельба лёжа (0.83 c)
  proneMove: 'Rifle_Prone_Forward.fbx',  // ползание вперёд (2.33 c)
  proneReload: 'Rifle_Prone_Reloading.fbx', // перезарядка лёжа
  kneelIn: 'Rifle_Crouch_Walk_To_Kneel.fbx', // присед-ходьба → колено
  kneelOut: 'Rifle_Kneel_To_Stand.fbx',      // колено → стоя (1.23 c)
  crouchToStand: 'Rifle_Crouch_To_Stand.fbx', // присед → стоя (1.1 c)
  crouchStop: 'Rifle_Crouch_Stop.fbx',        // остановка в приседе (2.1 c)
  pistolIdle: 'Pistol_Idle.fbx',              // idle с пистолетом (4 c)
  hitReact: 'Hit_Reaction.fbx',               // реакция на попадание (0.43 c)
  swimIdle: 'Treading_Water.fbx',             // держаться на воде (3 c)
  // v284-2: вторая партия FBX игрока (9 файлов; Pistol Run (1).fbx —
  // дубль Pistol Run по контенту, не копировали)
  pistolCrouchAim: 'Pistol_Crouch_Aim.fbx',   // прицеливание в приседе с пистолетом
  crouchStrafeRun: 'Rifle_Crouch_Strafe_Run.fbx', // стрейф-бег в приседе (винтовка)
  proneBackward: 'Rifle_Prone_Backward.fbx',  // ползание назад лёжа
  proneTurn: 'Rifle_Prone_Turn.fbx',          // поворот лёжа (влево)
  pistolRun: 'Pistol_Run.fbx',                // бег с пистолетом
  backJump: 'Rifle_Backward_Jump.fbx',        // прыжок назад
  inspect: 'Inspecting.fbx',                  // осмотр оружия
  hostage: 'Taken_Hostage.fbx',               // заложник (руки за головой)
  strangle: 'Strangling.fbx',                 // удушение (парный клип)
  // v285: третья партия (9 одиночных FBX; Pistol Idle (1) — ВТОРАЯ
  // поза idle, не дубль: файл другой, берём как вариацию)
  kneelToProne: 'Rifle_Kneel_To_Prone.fbx',   // колено → лёжа
  proneToKneel: 'Rifle_Prone_To_Kneel.fbx',   // лёжа → колено
  proneRoll: 'Rifle_Prone_Roll.fbx',          // кувырок/перекат лёжа
  swimToEdge: 'Swim_To_Edge.fbx',             // подплыть и ухватиться за край
  grenadeThrow: 'Rifle_Throw_Grenade.fbx',    // бросок гранаты
  pistolBack: 'Pistol_Back_Walk.fbx',         // задний ход с пистолетом
  rifleIdle: 'Rifle_Idle.fbx',                // расслабленный idle с винтовкой
  pistolIdle2: 'Pistol_Idle_2.fbx',           // вторая поза idle с пистолетом
  fireAlt: 'Firing_Rifle_Alt.fbx',            // стрельба стоя (вариант №2)
  // v285 Pro Rifle Pack (49 клипов, риг Swat, путь prp/): взяли 15
  // значимых — диагонали бега, спринт, смерти по направлению,
  // прыжки в 3 фазах, idle прицеливания; остальные (walk-серия,
  // повороты, кроуч-диагонали) дублируют уже имеющиеся позы
  runFL: 'prp/run_forward_left.fbx',          // бег вперёд-влево
  runFR: 'prp/run_forward_right.fbx',         // бег вперёд-вправо
  runBL: 'prp/run_backward_left.fbx',         // бег назад-влево
  runBR: 'prp/run_backward_right.fbx',        // бег назад-вправо
  sprintF: 'prp/sprint_forward.fbx',          // спринт прямо
    // v288 «ПАКЕТ PRP»: присед-ходьба по 6 направлениям (был один
    // клип на все — скользил вбок), повороты 90° стоя, диагонали
    // ходьбы, спринт назад+диагонали, headshot-смерть, старт
    // отползания (все — семантически уникальны, зипы юзера v287/288)
  crouchF: 'prp/walk_crouching_forward.fbx',
  crouchB: 'prp/walk_crouching_backward.fbx',
  crouchL: 'prp/walk_crouching_left.fbx',
  crouchR: 'prp/walk_crouching_right.fbx',
  crouchFL: 'prp/walk_crouching_forward_right.fbx',   // зеркалится в FL
  crouchBL: 'prp/walk_crouching_backward_left.fbx',   // BR зеркалится
  turnL90: 'prp/turn_90_left.fbx',
  turnR90: 'prp/turn_90_right.fbx',
  walkFL: 'prp/walk_forward_left.fbx',
  walkFR: 'prp/walk_forward_right.fbx',
  sprintB: 'prp/sprint_backward.fbx',
  sprintBL: 'prp/sprint_backward_left.fbx',
  sprintBR: 'prp/sprint_backward_right.fbx',
  deathHeadshot: 'prp/death_back_headshot.fbx',
  proneBackStart: 'prp/prone_backward_start.fbx',  sprintFL: 'prp/sprint_forward_left.fbx',    // спринт вперёд-влево
  sprintFR: 'prp/sprint_forward_right.fbx',   // спринт вперёд-вправо
  deathFront: 'prp/death_from_the_front.fbx', // смерть от выстрела спереди
  deathBack: 'prp/death_from_the_back.fbx',   // смерть от выстрела в спину
  deathRight: 'prp/death_from_right.fbx',     // смерть от выстрела справа
  jumpUp: 'prp/jump_up.fbx',                  // прыжок: толчок
  jumpLoop: 'prp/jump_loop.fbx',              // прыжок: полёт (цикл)
  jumpDown: 'prp/jump_down.fbx',              // прыжок: приземление
  aimIdle: 'prp/idle_aiming.fbx',             // idle в прицеливании (PRP)
  crouchAimIdle: 'prp/idle_crouching_aiming.fbx', // прицеливание в приседе (PRP)
  // v286 «ПИСТОЛЕТНАЯ ЛОКОМОЦИЯ» (Handgun Locomotion Pack юзера,
  // риг 100%, проверено scripts/v286_inventory.mjs): ходьба, стрейфы
  // в обе стороны, дуги бега (корпус развёрнут по диагонали —
  // обычный бег скользил боком), прыжки с места и с разбега
  pistolWalk: 'Pistol_Walk.fbx',              // ходьба с пистолетом (2.04 м/0.8 с)
  pistolStrafeL: 'Pistol_Strafe_Left.fbx',    // шаг ВЛЕВО с пистолетом (netX +1.22)
  pistolStrafeR: 'Pistol_Strafe_Right.fbx',   // шаг ВПРАВО с пистолетом (netX −1.45)
  pistolRunFR: 'Pistol_Run_Arc_FR.fbx',       // бег вперёд-ВПРАВО (netX −0.55, доворот −45°)
  pistolRunFL: 'Pistol_Run_Arc_FL.fbx',       // бег вперёд-ВЛЕВО (netX +0.68, доворот +29°)
  pistolJump: 'Pistol_Jump.fbx',              // прыжок с места с пистолетом (in-place)
  pistolJumpRun: 'Pistol_Jump_Run.fbx',       // прыжок с разбега (netZ +2.75 — корень ведёт игра)
  // v286 «СТОЙКА КОЛЕНО»: стоя → колено (винтовка и пистолет),
  // idle на колене, вставание; лёжа → присед; поворот лёжа вправо
  // (влево был v284); длинный прыжок с разбега (Jumping, 2.3 с);
  // ползание по-пластунски (Crawl Forward, шире шаг 0.76 м);
  // граната НА БЕГУ (Run And Throw, 9 м разбег — корень заморожен)
  pistolKneelIn: 'Pistol_Stand_To_Kneel.fbx', // стоя → колено с пистолетом
  pistolKneelIdle: 'Pistol_Kneel_Idle.fbx',   // колено с пистолетом (3.7 с дыхание)
  pistolKneelOut: 'Pistol_Kneel_To_Stand.fbx',// колено → стоя с пистолетом
  // винтовка на колене: вход/выход уже были (kneelIn/kneelOut),
  // статика — ХВОСТ перехода kneelIn (готовая поза + микродыхание,
  // тот же приём, что у crouchIdle; loadKit обрезает)
  kneelIdle: 'Rifle_Crouch_Walk_To_Kneel.fbx',// колено с винтовкой (хвост)
  proneToCrouch: 'Rifle_Prone_To_Crouch.fbx', // лёжа → присед (1.8 с)
  proneTurnR: 'Rifle_Prone_Turn_Right.fbx',   // поворот лёжа ВПРАВО (yaw −52°)
  proneRollL: 'Rifle_Prone_Roll_Left.fbx',    // перекат лёжа ВЛЕВО (netX +1.13)
  jumpLong: 'Rifle_Jump_Long.fbx',            // длинный прыжок (netZ +1.48, −44° доворот)
  crawlFaster: 'Rifle_Crawl_Forward.fbx',     // ползание шире (0.76 м/2.6 с)
  runGrenade: 'Rifle_Run_Grenade.fbx',        // бросок гранаты на бегу
  // v287: отползание назад на локтях с винтовкой (0.48 м/такт —
  // активнее proneBackward 0.40) и усталость (трёт глаза, idle)
  crawlBack: 'Rifle_Crawl_Backward.fbx',      // ползок назад на локтях
  tiredIdle: 'Rifle_Rubbing_Eyes.fbx',        // усталость: трёт глаза (1.83 с)
}

/** in-place-подготовка клипа: только кости, чистые имена,
 *  XZ бёдер фиксированы (бота ведёт ИИ); flatY — заморозить и Y
 *  (падение под куполом — вертикаль ведёт физика игры);
 *  trimDeath — обрезать «хвост возврата в Т-позу» (экспорт Mixamo FBX
 *  дописывает бинд в конец once-клипов: труп не должен вставать).
 *  Возвращает шаг корня за цикл (до обнуления) — естественный темп */
function preprocessClip(
  clip: THREE.AnimationClip,
  flatY: boolean,
  trimDeath = false,
): { stride: number } {
  let hips: THREE.VectorKeyframeTrack | null = null
  const tracks: THREE.KeyframeTrack[] = []
  for (const t of clip.tracks) {
    // только кости рига (треки корня/арматуры не трогаем)
    if (!t.name.startsWith('mixamorig')) continue
    // FBX хранит namespace «mixamorig:Hips», GLTFLoader у Swat
    // двоеточия вычищает — приводим трек к очищенной форме
    t.name = t.name.replace(/:/g, '')
    if (t.name === 'mixamorigHips.position') {
      hips = t as THREE.VectorKeyframeTrack
    }
    tracks.push(t)
  }
  clip.tracks = tracks
  let stride = 0
  if (hips) {
    const v = hips.values
    const n = hips.times.length
    if (n >= 2) {
      const dx = v[(n - 1) * 3] - v[0]
      const dz = v[(n - 1) * 3 + 2] - v[2]
      stride = Math.hypot(dx, dz)
    }
    // in-place: XZ на первом ключе, Y оставляем (посадка/присед —
    // часть позы); для падения Y тоже фиксируем
    const x0 = v[0], z0 = v[2]
    for (let i = 0; i < n; i++) {
      v[i * 3] = x0
      v[i * 3 + 2] = z0
      if (flatY) v[i * 3 + 1] = v[1]
    }
    // хвост смерти: последний кадр, где бёдра ещё «лежат» (низко),
    // — дальше экспорт встаёт в Т-позу; длительность режем туда
    if (trimDeath && hips) {
      const y0 = v[1]
      let cut = 0
      for (let i = 0; i < hips.times.length; i++) {
        if (v[i * 3 + 1] < y0 - 20) cut = hips.times[i]
      }
      if (cut > 0.1 && cut < clip.duration - 0.05) {
        clip.duration = cut + 0.05
      }
    }
  }
  return { stride }
}

/** v84: обрезать клип по времени (оставить [from..duration]) —
 *  для crouchIdle: у перехода Rifle_Idle_To_Crouch хвост — уже
 *  готовая поза приседа с микродыханием, зацикливаем только её */
function trimClipFrom(clip: THREE.AnimationClip, from: number) {
  if (from <= 0 || from >= clip.duration - 0.1) return
  for (const t of clip.tracks) {
    const times = t.times as unknown as number[]
    let first = times.length
    for (let i = 0; i < times.length; i++) {
      if (times[i] >= from) { first = i; break }
    }
    if (first >= times.length) continue
    const nKeep = times.length - first
    const stride = t.values.length / times.length
    const keepTimes = new Float32Array(nKeep)
    const keepValues = new (t.values.constructor as new (n: number) => typeof t.values)(nKeep * stride)
    for (let i = 0; i < nKeep; i++) {
      keepTimes[i] = times[first + i] - from
      for (let j = 0; j < stride; j++) keepValues[i * stride + j] = t.values[(first + i) * stride + j]
    }
    t.times = keepTimes as unknown as typeof t.times
    t.values = keepValues
  }
  clip.duration -= from
}

/** сдвиг Y трека бёдер (см в локальном пространстве арматуры) */
function shiftHipsY(clip: THREE.AnimationClip, dCm: number) {
  if (Math.abs(dCm) < 0.5) return
  const t = clip.tracks.find(
    k => k.name === 'mixamorigHips.position',
  ) as THREE.VectorKeyframeTrack | undefined
  if (!t) return
  const v = t.values
  for (let i = 1; i < v.length; i += 3) v[i] += dCm
}

export function loadSoldierKit(): Promise<SoldierKit | null> {
  if (kitPromise) return kitPromise
  kitPromise = new Promise(resolve => {
    const done = (kit: SoldierKit | null) => resolve(kit)
    const fail = () => done(null)
    try {
      // персонаж и клипы — ОДНА конвенция (Mixamo FBX, сантиметры,
      // единый скелет mixamorig): клипы сразу гоняют риг без пересчёта
      const charP = new FBXLoader().loadAsync('/models/Swat.fbx')
      const fbxP = Promise.all(
        Object.values(CLIP_FILES).map(f =>
          new FBXLoader().loadAsync(`/models/anims/${f}`),
        ),
      )
      Promise.all([charP, fbxP])
        .then(async ([charRoot, fbxs]) => {
          if (!charRoot || fbxs.some(f => !f.animations?.length)) {
            fail()
            return
          }
          // ---------- модель: FBX Phong → Lambert ----------
          const template = charRoot
          // риг в сантиметрах → метры обёртки
          template.scale.multiplyScalar(0.01)
          // имена узлов FBX могут нести namespace «mixamorig:» —
          // чистим до трековой формы (у треков тоже почищено)
          template.traverse(o => {
            if (o.name && o.name.includes(':')) {
              o.name = o.name.replace(/:/g, '')
            }
          })
          // у меша может быть МАССИВ материалов (группы геометрии):
          // каждый → свой Lambert (PBR/Phong в запечённой сцене ничего
          // не давал — v72/v78; карты нормалей Lambert не читает)
          const toLambert = (src: THREE.Material): THREE.MeshLambertMaterial => {
            const s = src as THREE.MeshPhongMaterial
            return new THREE.MeshLambertMaterial({
              map: s?.map ?? null,
              color: s?.color ? s.color.clone() : new THREE.Color(1, 1, 1),
              side: THREE.FrontSide,
            })
          }
          template.traverse(o => {
            const m = o as THREE.Mesh
            if (!m.isMesh) return
            m.material = Array.isArray(m.material)
              ? (m.material as THREE.Material[]).map(x => toLambert(x))
              : toLambert(m.material as THREE.Material)
            m.castShadow = true
            const geo = m.geometry as THREE.BufferGeometry
            if (geo && !geo.boundingSphere) geo.computeBoundingSphere()
            if (geo?.boundingSphere) geo.boundingSphere.radius += 2
          })

          // ---------- клипы ----------
          const raw = new Map<SoldierClipName, THREE.AnimationClip>()
          const names = Object.keys(CLIP_FILES) as SoldierClipName[]   // v275: только реально объявленные
          // v284: в FBX игрока ДВА стека — пустой «Take 001» и реальный
          // «mixamo.com» (у animations[0] бывает 0 треков); берём стек
          // с максимумом треков
          fbxs.forEach((f, i) => {
            const best = f.animations.reduce(
              (b, c) => (c.tracks.length > b.tracks.length ? c : b),
              f.animations[0],
            )
            raw.set(names[i], best)
          })
          const strides = new Map<SoldierClipName, number>()
          for (const nm of names) {
            const { stride } = preprocessClip(
              raw.get(nm)!, nm === 'fall', nm === 'death',
            )
            strides.set(nm, stride)
          }
          // v84: присед-стойка — только хвост перехода (готовая поза
          // с дыханием ~4 см); замер шага у обрезанного = 0 — ок
          trimClipFrom(raw.get('crouchIdle')!, raw.get('crouchIdle')!.duration * 0.6)
          // v286: колено с винтовкой — тот же приём: хвост перехода
          // kneelIn (поза на колене + микродыхание) зацикливаем
          trimClipFrom(raw.get('kneelIdle')!, raw.get('kneelIdle')!.duration * 0.7)

          // ---------- автокалибровка ----------
          // 1) стопы бинда на y=0 обёртки; 2) первый кадр стойки
          // меряет расхождение конвенций GLB↔FBX — бёдра клипов
          // сдвигаются на дельту (см) один раз, на все клипы
          const probe = cloneSkinned(template)
          const probeRoot = new THREE.Group()
          probeRoot.add(probe)
          probeRoot.updateMatrixWorld(true)
          const foot =
            probe.getObjectByName('mixamorigLeftFoot') ??
            probe.getObjectByName('mixamorigRightFoot')
          const fp = new THREE.Vector3()
          const bindY = foot ? foot.getWorldPosition(fp).y : 0
          probe.position.y -= bindY
          const pm = new THREE.AnimationMixer(probe)
          const pa = pm.clipAction(raw.get('aim')!)
          pa.play()
          pm.update(0)
          probeRoot.updateMatrixWorld(true)
          const animY = foot ? foot.getWorldPosition(fp).y : 0
          if (Math.abs(animY) > 0.05) {
            for (const nm of names) shiftHipsY(raw.get(nm)!, -animY * 100)
          }
          pm.stopAllAction()
          pm.uncacheRoot(probe as unknown as THREE.Object3D)

          const clips = {} as Record<SoldierClipName, THREE.AnimationClip>
          for (const nm of names) clips[nm] = raw.get(nm)!
          // шаг замерен в СМ (локальное пространство арматуры рига)
          const refOf = (nm: SoldierClipName, dflt: number) => {
            const s = strides.get(nm) ?? 0
            return s > 20 ? s / 100 / clips[nm].duration : dflt
          }
          const refs = {
            walk: refOf('walk', WALK_REF_DEFAULT),
            run: refOf('run', RUN_REF_DEFAULT),
            back: refOf('back', 2.4),
            crouchWalk: refOf('crouchWalk', 0.6),
            strafeL: refOf('strafeL', 0.41),
            strafeR: refOf('strafeR', 0.25),
            // v284: ползание — корень идёт ~0.56 м за цикл 2.33 с
            proneMove: refOf('proneMove', 0.3),
          }
          // v278 «УДАЛИ АНИМАЦИИ» (репорт: «удали эти анимации которые ты
          // сделал это никуда не годится»): SF-клипы v275 (swim/openDoor/
          // pickUp/pushButton из Sketchfab) СНЯТЫ — персонаж снова на
          // базовом наборе Mixamo-клипов (как было до v275). Загрузка
          // .anim.json полностью убрана, файлы в /models/soldier/anims_sf/
          // больше не запрашиваются.
          done({ template, clips, refs, modelY: -bindY })
        })
        .catch(fail)
    } catch {
      fail()
    }
  })
  return kitPromise
}

// ------------------------------------------------------------
// винтовка «в руках»: линия кистей = ось винтовки (правая кисть
// на рукояти, левая на цевье — как в клипах Rifle)
// ------------------------------------------------------------
const _v1 = new THREE.Vector3()
const _v2 = new THREE.Vector3()
const _v3 = new THREE.Vector3()
const _v4 = new THREE.Vector3()
const _v5 = new THREE.Vector3()
const _v6 = new THREE.Vector3()
// v86: scratch для сглаженного хвата ствола
const _v7 = new THREE.Vector3()
const _m1 = new THREE.Matrix4()
const _q1 = new THREE.Quaternion()
const _q2 = new THREE.Quaternion() // v160: world→local для оружия в руках
const _upWorld = new THREE.Vector3(0, 1, 0)
/** v86: коэффициент сглаживания хвата (в кадре 60 fps: ~63% за 0.1 c) */
const GUN_DAMP = 0.18
/** в каких позах кисти ДЕРЖАТ винтовку (иначе — убрать) */
const HOLD_CLIPS: SoldierClipName[] =
  ['aim', 'walk', 'run', 'fire', 'sit', 'death',
    'jump', 'strafeL', 'strafeR', 'back', 'crouchIdle', 'crouchWalk', 'prone',
    // v284: новые клипы с винтовкой в руках (серия лёжа, колено,
    // переходы, реакция на попадание); pistolIdle — пистолетный хват
    'proneFire', 'proneMove', 'proneReload',
    'kneelIn', 'kneelOut', 'crouchToStand', 'crouchStop',
    'pistolIdle', 'hitReact',
    // v284-2: вторая партия — винтовка в руках у rifle-поз, пистолетный
    // хват у пистолетных; hostage/strangle — руки заняты (без оружия)
    'crouchStrafeRun', 'proneBackward', 'proneTurn', 'backJump', 'inspect',
    // v285: третья партия + PRP — винтовка в руках (граната — бросок
    // одной рукой, но винтовка в этот момент на ремне у груди → нет)
    'kneelToProne', 'proneToKneel', 'proneRoll',
    'pistolBack', 'rifleIdle', 'pistolIdle2', 'fireAlt',
    'runFL', 'runFR', 'runBL', 'runBR',
    'sprintF', 'sprintFL', 'sprintFR',
    'deathFront', 'deathBack', 'deathRight',
    'jumpUp', 'jumpLoop', 'jumpDown', 'aimIdle', 'crouchAimIdle',
    // v286: пистолетная локомоция (пистолетный хват), колено с
    // пистолетом, лёжа-серия (винтовка в руках), длинный прыжок.
    // runGrenade — винтовка на ремне (бросок на бегу одной рукой)
    'pistolWalk', 'pistolStrafeL', 'pistolStrafeR',
    'pistolRunFR', 'pistolRunFL',
    'pistolJump', 'pistolJumpRun',
    'pistolKneelIn', 'pistolKneelIdle', 'pistolKneelOut',
    'kneelIdle',
    'proneToCrouch', 'proneTurnR', 'proneRollL',
    'jumpLong', 'crawlFaster',
    // v287: отползание с винтовкой; tiredIdle — винтовка в опущенной
    // руке (клип так и держит: ствол смотрит вниз)
    'crawlBack', 'tiredIdle',
    // v288: PRP-пакет — вся локомоция с винтовкой в руках
    'crouchF', 'crouchB', 'crouchL', 'crouchR', 'crouchFL', 'crouchBL',
    'turnL90', 'turnR90', 'walkFL', 'walkFR',
    'sprintB', 'sprintBL', 'sprintBR', 'proneBackStart']

function updateGunInHands(anim: SoldierAnim, target: SoldierClipName) {
  const gun = anim.gun
  if (!gun) return
  // v84: тело игрока в ПЕРВОМ лице — винтовку в руках не показываем:
  // ствол уже рисует вьюмодель камеры (слой 1, поверх мира), дубль
  // в руках тела смотрелся бы двойным стволом
  if (anim.fpBody) {
    gun.visible = false
    return
  }
  const rh = anim.hands.rHand
  const lh = anim.hands.lHand
  if (!rh || !lh || !HOLD_CLIPS.includes(target)) {
    gun.visible = false
    return
  }
  anim.root.updateMatrixWorld(true)
  rh.getWorldPosition(_v1)
  lh.getWorldPosition(_v2)
  _v3.subVectors(_v2, _v1)
  const span = _v3.length()
  // v284: у пистолетного хвата кисти РЯДОМ (кулак поддерживает рукоять) —
  // порог «кисти на оружии» для пистолета ниже
  if (span < (anim.gunPistol ? HAND_SPAN_MIN * 0.25 : HAND_SPAN_MIN)) {
    // кисти не «на оружии» (поза сломалась) — не показывать
    gun.visible = false
    return
  }
  _v3.divideScalar(span)
  // v92 «СТВОЛ ТРЕТЬЕГО ЛИЦА» (видео игрока: оружие торчит вверх
  // над головой под 45-60°, «уложено на спину/затылок», крутится):
  // смесь КУРС/диагональ-кистей 55/45 при боковой диагонали aim-позы
  // уводила ось ствола под 45-60° вбок-вверх. Как в настоящих
  // шутерах: ОСЬ ствола = КУРС (вперёд, чуть по вертикали кистей),
  // кисти задают только ЦЕНТР позиции. Вертикаль от диагонали
  // (лёгкий наклон вниз/вверх — живой хват), горизонт — ТОЛЬКО курс:
  // вбок диагональ НЕ тянет (это и был «поворот вверх-вбок»)
  anim.root.getWorldDirection(_v6)
  _v6.y = 0
  if (_v6.lengthSq() < 1e-6) _v6.set(0, 0, 1)
  _v6.normalize()
  const gripPitch = THREE.MathUtils.clamp(_v3.y * 0.5, -0.35, 0.35)
  _v6.y = gripPitch
  _v6.normalize()
  // v82 «вросся в бедро / плавает»: модель ЦЕНТРИРОВАНА (дуло −L/2,
  // приклад +L/2), а центр ставился у кисти — приклад уходил в тело
  // на полдлины. Центр по классу: винтовка — кисть на рукояти (30% от
  // приклада → центр +0.20·L вперёд, приклад упирается в ПЛЕЧО),
  // пистолет — кулак на рукояти у заднего среза (центр +0.45·L)
  const gripFwd = anim.gunPistol ? 0.45 * anim.gunLen : 0.20 * anim.gunLen
  _v4.copy(_v1).addScaledVector(_v6, gripFwd)
  // v84 «ПРИКЛАД В ПЛЕЧЕ»: у длинных стволов приклад при «центре у
  // рукояти» уходил за спину СКВОЗЬ плечо (М-416 1.45 м: внедрение
  // 0.34 м — A/B-тест: серо-зелёный бокс у подмышки = приклад).
  // Сдвигаем ствол вперёд по оси ровно на внедрение за плечевую
  // кость − 2 см контакта: приклад ЛОЖИТСЯ на плечо, кисти
  // остаются на рукояти/цевье. Пистолеты и «короткие» — как было
  if (!anim.gunPistol && anim.shoulder) {
    anim.shoulder.getWorldPosition(_v5)
    // приклад = центр − L/2·ос (ос = дуло): плечо дальше приклада
    // вдоль оси на pen → сдвигаем на pen − 0.02 (касание)
    const pen = (_v5.x - _v4.x) * _v6.x
      + (_v5.y - _v4.y) * _v6.y
      + (_v5.z - _v4.z) * _v6.z
      + 0.5 * anim.gunLen
    const shift = THREE.MathUtils.clamp(pen - 0.02, 0, 0.3 * anim.gunLen)
    if (shift > 0) _v4.addScaledVector(_v6, shift)
  }
  anim.root.worldToLocal(_v4)
  // v86 БАГФИКС «МЕРЦАЮТ/ГЛЮЧАТ» (репорт игрока: в самолёте и вне его):
  // хват пересчитывался КАЖДЫЙ кадр по МИРОВЫМ позициям кистей, а sit/
  // aim-клипы «дышат» (микро-движение костей) + сам мир движется (салон
  // самолёта едет) → ствол у сидящих бойцов мелко дёргался каждый кадр,
  // а его МИРОВОЙ AABB при этом менялся по осям (длинный объект при
  // микро-повороте сильно меняет проекцию на ось) — читалось как
  // «мерцание» оружия/персонажей. Фикс: экспоненциальное сглаживание
  // позиции и КВАТЕРНИОНА поворота к цели (те же цели, что раньше —
  // ствол остаётся «в кистях», но без дрожи), а в статичных позах
  // (sit/aim-stand/crouchIdle) пересчёт целей — не чаще ~3 Гц:
  // дыхание кистей медленное, глазу скачок незаметен, дрожь уходит
  const staticPose = target === 'sit' || target === 'aim'
    || target === 'crouchIdle' || target === 'death'
  const now = performance.now()
  if (!staticPose || now - (anim.gunRetargetT ?? 0) > 350) {
    anim.gunRetargetT = now
    // v86-2: у СИДЯЩИХ (салон) диагональ кистей скачет по кадрам
    // (руки «на коленях», span гуляет) — маятниковое качание ствола.
    // Поза ставится ЖЁСТКО (без lerp: сглаживание при скачущей цели
    // само становилось колебанием), и, главное, ЦЕЛЬ для сидящего —
    // КУРС бота (ствол «на коленях» смотрит по оси сидящего — как у
    // десанта на лавке), без доли диагонали кистей вообще.
    if (target === 'sit') {
      // ствол на коленях — ПОПЕРЁК курса (как у десанта на лавке):
      // курс × up — горизонталь поперёк сидящего
      anim.root.getWorldDirection(_v6)
      _v6.y = 0
      if (_v6.lengthSq() < 1e-6) _v6.set(0, 0, 1)
      _v6.normalize().cross(_upWorld).normalize()
      if (_v6.lengthSq() < 1e-6) _v6.set(1, 0, 0)
    }
    if (target === 'sit' || !anim.gunPos0) {
      gun.position.copy(_v4)
      anim.gunPos0 = true
      // поворот — сразу в цель (сглаживание не нужно: поза фиксируется).
      // v237 БАГФИКС «ДУЛО НАЗАД»: у Matrix4.lookAt ось Z строится как
      // «глаз − цель», а у прежнего Object3D.lookAt (v79) +Z наводился
      // НА цель — поэтому зеркальная точка «2×дуло − точка-вперёд»
      // (приём v79) при замене на Matrix4 (v160, фикс встречного
      // вращения) РАЗВЕРНУЛА ствол на 180°: с v160 боты держали
      // оружие ПРИКЛАДОМ вперёд. Матрице нужна ПРЯМАЯ точка-вперёд:
      // тогда её +Z = «от цели к глазу» = −Z модели смотрит вперёд
      gun.getWorldPosition(_v5)
      _v4.copy(_v5).addScaledVector(_v6, 10)
      const m = _m1.lookAt(_v7.copy(gun.getWorldPosition(new THREE.Vector3())), _v4, _upWorld)
      _q1.setFromRotationMatrix(m)
      // v160 «ВСТРЕЧНОЕ ВРАЩЕНИЕ» (репорт: «поворачиваю — ствол крутится
      // в другую сторону синхронно»): lookAt даёт МИРОВОЙ кватернион, а
      // gun.quaternion — ЛОКАЛЬНЫЙ. Тело игрока/бота повёрнуто на yaw →
      // локальные оси ≠ мировые → при повороте тела ствол компенсировал
      // в обратную сторону. ФИКС: мировой → локальный через обратный
      // мировой кватернион родителя
      if (gun.parent) {
        gun.parent.getWorldQuaternion(_q2).invert()
        _q1.premultiply(_q2)
      }
      gun.quaternion.copy(_q1)
    } else {
      gun.position.lerp(_v4, GUN_DAMP)
      gun.getWorldPosition(_v5)
      _v4.copy(_v5).addScaledVector(_v6, 10)
      const m = _m1.lookAt(_v7.copy(gun.getWorldPosition(new THREE.Vector3())), _v4, _upWorld)
      _q1.setFromRotationMatrix(m)
      if (gun.parent) {
        gun.parent.getWorldQuaternion(_q2).invert()
        _q1.premultiply(_q2)
      }
      gun.quaternion.slerp(_q1, GUN_DAMP)
    }
  }
  gun.visible = true
}

// ------------------------------------------------------------
// визуал: обёртка «лицом в +Z» (контракт ящик-бота v74), внутри —
// скелетный Swat; винтовка — в обёртке (метры), позиция каждый
// кадр по кистям
// ------------------------------------------------------------
export function createSoldierVisual(
  kit: SoldierKit,
  weaponId: string,
  rand: () => number = Math.random,
): THREE.Group {
  const root = new THREE.Group()
  root.name = 'soldierVisual'

  const model = cloneSkinned(kit.template)
  // Mixamo FBX нативно смотрит в +Z (в отличие от GLB-конверсии в
  // three.js) — обёртка v74 тоже «лицом в +Z», разворот НЕ нужен
  model.position.y = kit.modelY
  root.add(model)

  const mixer = new THREE.AnimationMixer(model)
  const actions = {} as Record<SoldierClipName, THREE.AnimationAction>
  for (const nm of Object.keys(kit.clips) as SoldierClipName[]) {
    const a = mixer.clipAction(kit.clips[nm])
    // v84: и смерть, и прыжок — once: труп не встаёт, прыжок
    // не зацикливается в воздухе (замирание на посадке до земли);
    // v275: SF-действия (дверь/подбор/кнопка) — тоже once: играем
    // цикл до конца и замираем (game.ts вернёт обычную позу по таймеру)
    // v284 «НОВЫЕ АНИМАЦИИ»: переходные и разовые клипы — LoopOnce,
    // замирание в конце (клип crouchIdle оставлен циклом как раньше)
    const once = nm === 'death' || nm === 'jump'
      || nm === 'openDoor' || nm === 'pickUp' || nm === 'pushButton'
      || nm === 'kneelIn' || nm === 'kneelOut'
      || nm === 'crouchToStand' || nm === 'crouchStop' || nm === 'hitReact'
      // v284-2: разовые — прыжок назад и осмотр (once + замирание);
      // hostage/strangle — циклы (кат-сцена длится сколько нужно)
      || nm === 'backJump' || nm === 'inspect'
      // v285: разовые — переходы колено↔лёжа, кувырок лёжа, бросок
      // гранаты, толчок/посадка прыжка, направленные смерти.
      // jumpLoop — цикл (полёт); смерти — once с замиранием (труп)
      || nm === 'kneelToProne' || nm === 'proneToKneel' || nm === 'proneRoll'
      || nm === 'grenadeThrow' || nm === 'swimToEdge'
      || nm === 'deathFront' || nm === 'deathBack' || nm === 'deathRight'
      || nm === 'jumpUp' || nm === 'jumpDown'
      // v286: разовые — вход/выход колена (пистолет), лёжа→присед,
      // перекат лёжа влево, длинный прыжок, граната на бегу;
      // прыжки с пистолетом — once (толчок+посадка в одном клипе)
      || nm === 'pistolKneelIn' || nm === 'pistolKneelOut'
      || nm === 'proneToCrouch' || nm === 'proneRollL'
      || nm === 'jumpLong' || nm === 'runGrenade'
      || nm === 'pistolJump' || nm === 'pistolJumpRun'
    a.loop = once ? THREE.LoopOnce : THREE.LoopRepeat
    if (once) a.clampWhenFinished = true
    actions[nm] = a
  }

  const anim: SoldierAnim = {
    mixer,
    actions,
    current: null,
    playing: true,
    deathPlayed: false,
    root,
    gunLen: 0,
    gunPistol: false,
    hands: {
      rHand: model.getObjectByName('mixamorigRightHand') ?? null,
      lHand: model.getObjectByName('mixamorigLeftHand') ?? null,
    },
    // v84: плечевая кость — точка упора приклада (хват «приклад
    // в плече», см. updateGunInHands)
    shoulder: model.getObjectByName('mixamorigRightShoulder') ?? null,
    fpBody: false,
    gun: null,
    gunMixer: null,
    gunFireAction: null,
    gunLastFireT: 0,
    refs: kit.refs,
  }
  root.userData.soldier = anim

  // старт: боевая стойка с разбросом фазы (отряд не качается стройно)
  const aim = actions.aim
  aim.play()
  aim.time = rand() * (aim.getClip().duration || 1)
  anim.current = 'aim'

  // винтовка — в обёртке; «в руках» её ставит updateSoldierAnim.
  // v237 «ИСХОДНОЕ КАЧЕСТВО»: если у ствола есть FPS-комплект —
  // текстурные меши (те же карты, что в руках игрока и на земле),
  // иначе прежний слитый меш (арсенал грузится / id без кита)
  const gun = buildShooterGun(weaponId)
  gun.name = 'gun'
  gun.visible = false
  root.add(gun)
  anim.gun = gun
  // v82: параметры хвата ЭТОГО ствола (центр — по классу, см. ниже)
  anim.gunLen = weaponLength(weaponId)
  anim.gunPistol = WEAPONS[weaponId]?.cls === 'pistol'
  // v85 «АНИМИРОВАННЫЕ СТВОЛЫ»: микшер ствола — при выстреле бота
  // рывок затвора (клип Fire). Клоны костей у ствола индивидуальны
  const gActs = animGunActions(weaponId)
  if (gActs?.fire) {
    anim.gunMixer = new THREE.AnimationMixer(gun)
    anim.gunFireAction = anim.gunMixer.clipAction(gActs.fire)
    anim.gunFireAction.loop = THREE.LoopOnce
    anim.gunFireAction.clampWhenFinished = false
  }

  return root
}

// ------------------------------------------------------------
// синхронизация анимации с состоянием бота (живой — syncMesh,
// мёртвый — updateDead; скрытые боты не доходят — CPU цел)
// ------------------------------------------------------------

/** v284: реакция на попадание — hitReact (0.43 с, once+clamp).
 *  Вызывается по фронту bot.hitT (окно задаёт game.ts при уроне)
 *  или напрямую из кат-сцен. Текущая поза гасится кроссфейдом,
 *  после окна поз-машина вернёт обычную позу (hitT в anim тикает) */
export function playHitReaction(anim: SoldierAnim, t = 0.43): void {
  const a = anim.actions.hitReact
  if (!a) return
  anim.hitT = t
  a.reset()
  a.fadeIn(0.08)
  a.play()
  const prev = anim.current
  if (prev && prev !== 'hitReact') anim.actions[prev]?.fadeOut(0.08)
  anim.current = 'hitReact'
}

export function updateSoldierAnim(
  bot: {
    state: string
    speedNow: number
    alive: boolean
    fireT: number
    /** первые 14 — лавки салона (сидят), остальные стоят в проходе */
    id: number
    /** v84 (игрок): в воздухе обычным прыжком (Space) */
    airborne?: boolean
    /** v84 (игрок): локальная ПРОДОЛЬНАЯ скорость (вперёд+, назад−) */
    fwd?: number
    /** v84 (игрок): локальная БОКОВАЯ скорость (вправо+) */
    side?: number
    /** v84 (игрок): присел (C) */
    crouched?: boolean
    /** v84 (игрок): лёжа (Z) */
    prone?: boolean
    /** v275: плывёт (вода глубже пояса) — клип SCUBA */
    swim?: boolean
    /** v275: разовое действие (openDoor/pickUp/pushButton) —
     *  играется один раз, пока game.ts не обнулит (по таймеру) */
    oneShot?: SoldierClipName
    /** v284: перезарядка (лёжа → proneReload; игроку передаёт
     *  game.ts из player.reloadTimer — см. патч в репорте v284) */
    reloading?: boolean
    /** v284: окно «попадание» (сек) — фронт значения запускает hitReact */
    hitT?: number
    /** v285: yaw стрелявшего в момент смертельного попадания —
     *  выбирает направленный клип смерти (deathFront/Back/Right) */
    deathFromYaw?: number
    /** v285: у кромки воды без движения — клип Swimming To Edge */
    swimEdge?: boolean
    /** v286: стойка КОЛЕНО (X) — статика Rifle_KneelIdle/пистолетный
     *  pistolKneelIdle, вход/выход — oneShot kneelIn/pistolKneelIn */
    kneel?: boolean
    /** v286: скорость рысканья (рад/с, +влево) — на лёже без
     *  движения играет proneTurn (влево) / proneTurnR (вправо) */
    turnRate?: number
    /** v287: выдохся (стамина < 30%) и стоит — клип «трёт глаза» */
    tired?: boolean
    /** v288: убит хедшотом — при выстреле в спину своя смерть */
    deathHeadshot?: boolean
    /** v288: секунд с момента «лёжа» (переход proneBackStart) */
    proneT?: number
  },
  anim: SoldierAnim,
  dt: number,
): void {
  if (!bot.alive) {
    // смерть: клип Rifle_Death один раз, падает с винтовкой,
    // замирает в конце (clampWhenFinished). Дешёвый наклон
    // mesh.rotation.x (v74) для солдат отключён в bots.ts.
    // v285 «СМЕРТИ ПО НАПРАВЛЕНИЮ» (PRP): если боту сообщили yaw
    // стрелявшего (deathFromYaw) и есть направленные клипы —
    // падает В СТОРОНУ попадания (спереди — на спину, сзади —
    // лицом вниз, справа — вбок), иначе прежний Rifle_Death
    if (!anim.deathPlayed) {
      anim.deathPlayed = true
      anim.playing = true
      let d = anim.actions.death
      if (bot.deathFromYaw !== undefined) {
        // относительный угол: 0 = стрелявший ПЕРЕД ботом
        let rel = bot.deathFromYaw - anim.root.rotation.y
        while (rel > Math.PI) rel -= 2 * Math.PI
        while (rel < -Math.PI) rel += 2 * Math.PI
        const ar = Math.abs(rel)
        // v288: хедшот СЗАДИ — отдельный клип (резкое падение лицом,
        // ноги подкашиваются; клип из зипа юзера death_back_headshot)
        if (bot.deathHeadshot && ar > Math.PI * 0.625 && anim.actions.deathHeadshot) {
          d = anim.actions.deathHeadshot
        } else if (ar < Math.PI * 0.375 && anim.actions.deathFront) d = anim.actions.deathFront
        else if (ar > Math.PI * 0.625 && anim.actions.deathBack) d = anim.actions.deathBack
        else if (anim.actions.deathRight) d = anim.actions.deathRight
        anim.deathClipUsed = d
      }
      d.reset()
      d.fadeIn(0.14)
      d.play()
      const prev = anim.current
      if (prev && prev !== anim.current) anim.actions[prev]?.fadeOut(0.14)
      anim.current = 'death'
    }
    if (anim.playing) {
      anim.mixer.update(dt)
      const d = anim.deathClipUsed ?? anim.actions.death
      if (!d.isRunning()) anim.playing = false
    }
    // винтовка следует за кистями и в смерти (боец падает с оружием)
    updateGunInHands(anim, 'death')
    return
  }
  anim.playing = true

  if (bot.fireT > 0) bot.fireT = Math.max(0, bot.fireT - dt)
  // v284: реакция на попадание — фронт bot.hitT (0 → >0) запускает
  // клип; окно тикает в anim.hitT, прямой вызов — playHitReaction()
  if ((bot.hitT ?? 0) > (anim.prevHitT ?? 0) + 1e-6) {
    playHitReaction(anim, bot.hitT)
  }
  anim.prevHitT = bot.hitT ?? 0
  if ((anim.hitT ?? 0) > 0) anim.hitT = Math.max(0, (anim.hitT ?? 0) - dt)

  let target: SoldierClipName
  // v275: разовое действие — верхний приоритет (дверь/подбор);
  // game.ts держит таймер и сбрасывает oneShot по его концу
  if (bot.oneShot) {
    target = bot.oneShot
  } else if (bot.swim) {
    // v284: плавание — Treading Water игрока (держаться на воде,
    // цикл, корень in-place — пловца ведёт управление). Фолбэк при
    // отсутствующем клипе — прежний 'swim' (→ walk).
    // v285: у кромки без движения — Swimming To Edge (руки на краю)
    if (bot.swimEdge && anim.actions.swimToEdge) {
      target = 'swimToEdge'
    } else {
      target = anim.actions.swimIdle ? 'swimIdle' : 'swim'
    }
  } else if (bot.state === 'freefall' || bot.state === 'parachute') {
    // прыжок с высоты: поза падения — руки вверх-в стороны, ноги
    // согнуты; под куполом она же = висит на стропах (руки подняты)
    target = 'fall'
  } else if (bot.state === 'inplane') {
    // салон: на лавке — сидит; в проходе — СТОИТ с винтовкой (aim),
    // лицом к рампе — как десант перед выходом
    target = bot.id < 14 ? 'sit' : 'aim'
  } else if (bot.airborne) {
    // v84: обычный ПРЫЖОК (Space) — клип Rifle_Jump: присед-толчок,
    // винтовка в руках, посадка; LoopOnce — не крутится в воздухе.
    // v285 «ТРИ ФАЗЫ ПРЫЖКА» (PRP): jumpUp (толчок) → jumpLoop
    // (полёт, цикл) → jumpDown (приземление). Фазы переключает
    // game.ts через oneShot + airborne; нет клипов PRP — Rifle_Jump
    if (anim.actions.jumpUp && anim.actions.jumpLoop && anim.actions.jumpDown) {
      // game.ts: oneShot='jumpUp' на отрыве, airborne=true в полёте,
      // onLand → oneShot='jumpDown'; здесь только полёт:
      target = 'jumpLoop'
    } else {
      target = 'jump'
    }
  } else if (bot.prone) {
    // v84: лёжа (Z) — стрельба лёжа, опора на локтях.
    // v284 «СЕРИЯ ЛЁЖА» (клипы игрока): ползание вперёд/назад,
    // перезарядка лёжа, поворот; приоритет: перезарядка > выстрел >
    // движение > поворот (по рысканью) > статика Rifle_Prone.
    // v285: oneShot='proneRoll' — перекат (Space лёжа), играется
    // целиком, корень ведёт игра (XZ бёдер заморожены preprocess)
    // v286: ролл вЛЕВО (Q/Shift+Space в prone — выбирает game.ts),
    // переход лёжа→присед (C из prone) — oneShot, встаёт в crouch;
    // поворот лёжа теперь В ОБЕ СТОРОНЫ по знаку рысканья (раньше
    // был только влево и не подключался вовсе)
    if (bot.oneShot === 'proneRoll' || bot.oneShot === 'proneRollL'
      || bot.oneShot === 'proneToCrouch' || bot.oneShot === 'proneToKneel') {
      target = bot.oneShot
    } else if (bot.reloading && anim.actions.proneReload) {
      target = 'proneReload'
    } else if (bot.fireT > 0 && anim.actions.proneFire) {
      target = 'proneFire'
    } else if (bot.speedNow > 0.3) {
      // ползание: назад (fwd < −0.2) — отдельный клип Crawl Backwards;
      // v286: быстрое ползание (спринт лёжа) — Crawl Forward (0.76 м
      // за такт против 0.55 у Rifle_Prone_Forward);
      // v287: отползание НАЗАД на локтях С ВИНТОВКОЙ (crawlBack,
      // 0.48 м/такт) — у proneBackward руки без оружия
      const fwdV = bot.fwd ?? bot.speedNow
      const fast = bot.speedNow > 1.1 && fwdV > 0.2 && anim.actions.crawlFaster
      // v288: СТАРТ отползания — переходный клип (корпус поднимается
      // на локти) первые ~1.2 с лёжа или при малой скорости назад
      const justProne = (bot.proneT ?? 0) > 0 && (bot.proneT ?? 0) < 1.2
      target = fwdV < -0.2
        ? (justProne && anim.actions.proneBackStart ? 'proneBackStart'
          : anim.actions.crawlBack ? 'crawlBack' : 'proneBackward')
        : fast ? 'crawlFaster' : 'proneMove'
    } else if ((bot.turnRate ?? 0) < -0.25 && anim.actions.proneTurnR) {
      // v286: рысканье вправо — поворот лёжа вправо
      target = 'proneTurnR'
    } else if ((bot.turnRate ?? 0) > 0.25 && anim.actions.proneTurn) {
      // v286: рысканье влево — поворот лёжа влево (подключён впервые)
      target = 'proneTurn'
    } else {
      target = 'prone'
    }
  } else if (bot.kneel) {
    // v286 «СТОЙКА КОЛЕНО» (X): статика на колене — винтовка или
    // пистолет; вход/выход — oneShot kneelIn/kneelOut (винтовка)
    // и pistolKneelIn/pistolKneelOut (пистолет), их держит game.ts
    if (anim.gunPistol && anim.actions.pistolKneelIdle) {
      target = 'pistolKneelIdle'
    } else if (anim.actions.kneelIdle) {
      target = 'kneelIdle'
    } else {
      target = 'crouchIdle'
    }
  } else if (bot.fireT > 0) {
    // стреляет: отдача в руках (винтовка дёргается — линия кистей)
    target = 'fire'
  } else if (bot.crouched) {
    // v84: присед (C) — шаг в приседе / дыхание на месте.
    // v284-2: пистолет — своя поза прицеливания в приседе; боковой
    // стрейф-бег в приседе — отдельный клип (перемещения боком в
    // приседе у Mixamo идут с наклоном корпуса, «шаг» выглядел
    // скользящимся); назад — обычный crouchWalk задом
    if (anim.gunPistol && anim.actions.pistolCrouchAim && bot.speedNow <= 0.6) {
      target = 'pistolCrouchAim'
    } else {
      const sideV = bot.side ?? 0
      const fwdV = bot.fwd ?? bot.speedNow
      if (Math.abs(sideV) > 1.2 && anim.actions.crouchStrafeRun) {
        target = 'crouchStrafeRun'
      } else if (bot.speedNow > 0.6 && anim.actions.crouchF) {
        // v288 «ПАКЕТ PRP»: присед-ходьба по НАПРАВЛЕНИЯМ — вперёд/
        // назад/вбок свои клипы (раньше один crouchWalk скользил
        // вбок/задом); диагонали — ближайший боковой клип
        const diag = Math.abs(sideV) > Math.abs(fwdV) * 0.45
        if (diag) {
          target = sideV > 0 ? 'crouchR' : 'crouchL'
        } else if (fwdV < -0.15) {
          target = 'crouchB'
        } else {
          target = 'crouchF'
        }
      } else {
        target = bot.speedNow > 0.6 ? 'crouchWalk' : 'crouchIdle'
      }
    }
  } else {
    // v84 «ВПРАВО/ВЛЕВО/НАЗАД»: доминирующая компонента локальной
    // скорости выбирает позу — вбок приставной шаг, назад спина
    // вперёд, вперёд — как было. Боты (fwd/side не заданы) —
    // прежняя логика по одной скорости
    const fwd = bot.fwd
    const side = bot.side
    const v = bot.speedNow
    // v284-2 «ПИСТОЛЕТНЫЕ ПОЗЫ»: пистолетный класс — бег/idle с
    // пистолетом (руки ближе к корпусу, другой баланс корпуса);
    // нет клипа (файл не пришёл) — прежние rifle-позы.
    // v285: задний ход с пистолетом — свой клип Pistol_Back_Walk
    // v286 «ПИСТОЛЕТНАЯ ЛОКОМОЦИЯ» (Handgun Locomotion Pack): свои
    // клипы для ходьбы, стрейфов и дуг бега — корпус с пистолетом
    // держится иначе (руки ближе, другой баланс), rifle-позы с
    // пистолетом выглядели чужими; дуги бега — корпус развёрнут
    // по диагонали (обычный run скользил боком)
    if (anim.gunPistol && anim.actions.pistolRun && v >= RUN_V
      && fwd !== undefined && side !== undefined
      && Math.abs(fwd) > DIR_V && Math.abs(side) > DIR_V
      && anim.actions.pistolRunFR) {
      // дуги бега с пистолетом: вперёд-вправо / вперёд-влево
      target = side > 0 ? 'pistolRunFR' : 'pistolRunFL'
    } else if (anim.gunPistol && anim.actions.pistolRun && v >= RUN_V) {
      target = 'pistolRun'
    } else if (anim.gunPistol && anim.actions.pistolIdle && v < STAND_V) {
      target = 'pistolIdle'
    } else if (anim.gunPistol && anim.actions.pistolBack
      && fwd !== undefined && fwd < -DIR_V && v < RUN_V) {
      target = 'pistolBack'
    } else if (anim.gunPistol && anim.actions.pistolWalk
      && fwd !== undefined && fwd > DIR_V && v < RUN_V) {
      // ходьба ВПЕРЁД с пистолетом (раньше — rifle walk)
      target = 'pistolWalk'
    } else if (anim.gunPistol && anim.actions.pistolStrafeL
      && side !== undefined && fwd !== undefined
      && Math.abs(side) > DIR_V && Math.abs(side) >= Math.abs(fwd)) {
      // стрейф с пистолетом: вправо/влево
      target = side > 0 ? 'pistolStrafeR' : 'pistolStrafeL'
    } else if (bot.tired && anim.actions.tiredIdle && !anim.gunPistol
      && v < STAND_V) {
      // v287 «УСТАЛОСТЬ»: стоит без движения и выдохся (флаг от
      // game.ts) — Rifle_Rubbing_Eyes: винтовка вниз, трёт глаза
      target = 'tiredIdle'
    } else if (v < STAND_V && (bot.turnRate ?? 0) < -0.6 && anim.actions.turnR90) {
      // v288: резкий поворот ВПРАВО на месте (стоя, без движения) —
      // клип PRP turn_90_right (шаг корпусом, не скольжение)
      target = 'turnR90'
    } else if (v < STAND_V && (bot.turnRate ?? 0) > 0.6 && anim.actions.turnL90) {
      // v288: резкий поворот ВЛЕВО на месте
      target = 'turnL90'
    } else if (fwd !== undefined && side !== undefined) {
      const ax = Math.abs(side)
      const az = Math.abs(fwd)
      // v285 «ДИАГОНАЛИ» (PRP): движение вперёд-вбок/назад-вбок —
      // свои клипы (корпус развёрнут по диагонали, обычный run
      // скользил боком). Только для винтовки и v ≥ RUN_V (бег);
      // шаг — как раньше (диагонали шага не критичны)
      const diag = az > DIR_V && ax > DIR_V && v >= RUN_V
      if (diag && !anim.gunPistol && anim.actions.runFL) {
        target = fwd > 0
          ? (side > 0 ? 'runFR' : 'runFL')
          : (side > 0 ? 'runBR' : 'runBL')
      } else if (ax > DIR_V && ax >= az) {
        target = side > 0 ? 'strafeR' : 'strafeL'
      } else if (fwd < -DIR_V && az > ax) {
        // v288: спринт НАЗАД — отдельный клип (корпус развёрнут,
        // широкий шаг спиной; раньше back на любой скорости);
        // диагонали назад-вбок при |side| > 30%
        if (!anim.gunPistol && anim.actions.sprintB && v > RUN_V * 1.3) {
          const sShare = ax / Math.max(az, 0.01)
          target = sShare > 0.3
            ? (side > 0 ? 'sprintBR' : 'sprintBL')
            : 'sprintB'
        } else {
          target = 'back'
        }
      } else {
        // v285 «СПРИНТ» (PRP): очень быстрая беговая скорость —
        // отдельный клип (широкий шаг, сильный наклон корпуса);
        // спринт-диагонали — при |side| > 30% продольной
        if (!anim.gunPistol && anim.actions.sprintF && v > RUN_V * 1.35) {
          const sShare = ax / Math.max(az, 0.01)
          target = sShare > 0.3
            ? (side > 0 ? 'sprintFR' : 'sprintFL')
            : 'sprintF'
        } else {
          // v288: ходьба-диагонали вперёд-вбок (шаг) — свои клипы,
          // корпус развёрнут по ходу; только винтовка и есть клип
          if (v >= STAND_V && v < RUN_V && fwd > 0 && ax > az * 0.45
            && !anim.gunPistol && anim.actions.walkFL) {
            target = side > 0 ? 'walkFR' : 'walkFL'
          } else {
            target = v < STAND_V ? 'aim' : v < RUN_V ? 'walk' : 'run'
          }
        }
      }
    } else {
      target = v < STAND_V ? 'aim' : v < RUN_V ? 'walk' : 'run'
    }
  }

  if (target !== anim.current) {
    // v276 БАГФИКС «тело пропадает»: SF-клипы факультативны — если
    // файл не пришёл (офлайн/обрыв), actions[target] может быть
    // undefined → reset() падал и ТЕЛО ИСЧЕЗАЛО до конца матча.
    // Фолбэк: нет клипа — играем прежнюю позу (aim/walk)
    if (!anim.actions[target]) {
      target = target === 'swim' ? 'walk'
        : target === 'openDoor' || target === 'pickUp' || target === 'pushButton' ? 'aim'
        : target
    }
    const next = anim.actions[target]
    if (next) {
      next.reset()
      next.fadeIn(CROSSFADE)
      next.play()
    }
    const prev = anim.current
    if (prev && prev !== target) anim.actions[prev]?.fadeOut(CROSSFADE)
    anim.current = target
  }

  // темп клипа = фактическая скорость (без лунной походки)
  if (target === 'walk' || target === 'run') {
    const ref = target === 'walk' ? anim.refs.walk : anim.refs.run
    anim.actions[target].timeScale = THREE.MathUtils.clamp(
      Math.max(bot.speedNow, 0.8) / ref, 0.55, 2.3,
    )
  } else if (target === 'back' || target === 'crouchWalk'
    || target === 'strafeL' || target === 'strafeR') {
    // v84: темп по той же формуле, но меряем по СООТВЕТСТВУЮЩЕЙ
    // компоненте (боковой шаг — по |side|, назад — по |fwd|)
    const v = target === 'back'
      ? Math.abs(bot.fwd ?? bot.speedNow)
      : target === 'strafeL' || target === 'strafeR'
        ? Math.abs(bot.side ?? bot.speedNow)
        : bot.speedNow
    const ref = target === 'back' ? anim.refs.back
      : target === 'crouchWalk' ? anim.refs.crouchWalk
        : target === 'strafeL' ? anim.refs.strafeL : anim.refs.strafeR
    anim.actions[target].timeScale = THREE.MathUtils.clamp(
      Math.max(v, 0.8) / ref, 0.55, 2.3,
    )
  } else if (target === 'jump') {
    // v84: прыжок — клип 1.93 с подогнан под ~0.9 с полёта (vy 5.8,
    // g 16): толчок в момент отрыва, посадка к касанию земли
    anim.actions.jump.timeScale = 2.1
  } else if (target === 'pistolRun') {
    // v284-2: бег с пистолетом — темп по скорости бега (замер шага
    // клипа ≈ темп Rifle_Run, берём тот же референс)
    anim.actions.pistolRun.timeScale = THREE.MathUtils.clamp(
      Math.max(bot.speedNow, 0.8) / anim.refs.run, 0.55, 2.3,
    )
  } else if (target === 'runFL' || target === 'runFR'
    || target === 'runBL' || target === 'runBR'
    || target === 'sprintF' || target === 'sprintFL' || target === 'sprintFR') {
    // v285: диагонали/спринт (PRP) — темп по полной скорости
    // (диагональные клипы идут чуть медленнее прямо — референс run)
    anim.actions[target].timeScale = THREE.MathUtils.clamp(
      Math.max(bot.speedNow, 0.8) / (anim.refs.run * 0.92), 0.55, 2.3,
    )
  } else if (target === 'pistolBack') {
    // v285: задний ход с пистолетом — темп по |продольной|
    const bv = Math.abs(bot.fwd ?? bot.speedNow)
    anim.actions.pistolBack.timeScale = THREE.MathUtils.clamp(
      Math.max(bv, 0.8) / anim.refs.back, 0.55, 2.3,
    )
  } else if (target === 'jumpUp' || target === 'jumpDown') {
    // v285: фазы прыжка — реальное время клипа (толчок ~0.3 с,
    // посадка ~0.4 с), подгонка не нужна
    anim.actions[target].timeScale = 1
  } else if (target === 'crouchStrafeRun') {
    // v284-2: стрейф-бег в приседе — темп по боковой компоненте
    const sv = Math.abs(bot.side ?? bot.speedNow)
    anim.actions.crouchStrafeRun.timeScale = THREE.MathUtils.clamp(
      Math.max(sv, 0.8) / anim.refs.crouchWalk, 0.55, 2.3,
    )
  } else if (target === 'proneMove' || target === 'proneBackward') {
    // v284: ползание — темп по скорости (референс — замер шага
    // Rifle_Prone_Forward); поворот лёжа — реальное время
    const ref = anim.refs.proneMove || 1
    anim.actions[target].timeScale = THREE.MathUtils.clamp(
      Math.max(bot.speedNow, 0.25) / ref, 0.4, 2.0,
    )
  } else if (target === 'pistolWalk' || target === 'pistolStrafeL'
    || target === 'pistolStrafeR' || target === 'pistolRunFR'
    || target === 'pistolRunFL') {
    // v286: пистолетная локомоция — темп по соответствующей
    // компоненте скорости (ходьба/дуги — по |fwd|, стрейф — по |side|)
    const vv = target === 'pistolStrafeL' || target === 'pistolStrafeR'
      ? Math.abs(bot.side ?? bot.speedNow)
      : Math.hypot(bot.fwd ?? bot.speedNow, bot.side ?? 0)
    const ref = target === 'pistolRunFR' || target === 'pistolRunFL'
      ? anim.refs.run * 0.92        // дуги бега — как PRP-диагонали
      : anim.refs.walk
    anim.actions[target].timeScale = THREE.MathUtils.clamp(
      Math.max(vv, 0.8) / ref, 0.55, 2.3,
    )
  } else if (target === 'crouchF' || target === 'crouchB'
    || target === 'crouchL' || target === 'crouchR'
    || target === 'crouchFL' || target === 'crouchBL') {
    // v288: присед-ходьба по направлениям — PRP клипы шага (~1.1 м
    // за такт); синхронизируем по фактической скорости
    const a = anim.actions[target]
    if (a) a.timeScale = THREE.MathUtils.clamp(bot.speedNow / 1.1, 0.5, 1.6)
  } else if (target === 'sprintB' || target === 'sprintBL' || target === 'sprintBR') {
    // v288: спринт назад — широкий шаг, ~5.5 м/с
    const a = anim.actions[target]
    if (a) a.timeScale = THREE.MathUtils.clamp(bot.speedNow / 5.5, 0.6, 1.4)
  } else if (target === 'crawlBack') {
    // v287: отползание назад на локтях — 0.48 м за 1.7 с ≈ 0.28 м/с
    anim.actions.crawlBack.timeScale = THREE.MathUtils.clamp(
      Math.abs(bot.fwd ?? bot.speedNow) / 0.28, 0.5, 1.8,
    )
  } else if (target === 'crawlFaster') {
    // v286: быстрое ползание — референс по ширине шага клипа
    // (0.76 м / 2.6 с ≈ 0.29 м/с; препроцессор заморозил XZ,
    // но замер шага сохранён в strides → пересчёт от proneMove)
    anim.actions.crawlFaster.timeScale = THREE.MathUtils.clamp(
      Math.max(bot.speedNow, 0.4) / 0.29, 0.5, 1.8,
    )
  }

  anim.mixer.update(dt)

  // v85 «АНИМИРОВАННЫЕ СТВОЛЫ»: выстрел бота — клип Fire ствола
  // (затвор дёргается); тик — только пока ствол виден (экономия:
  // скрытых ботов пропускает вызывающий код)
  if (anim.gunMixer && anim.gun) {
    if (bot.fireT > anim.gunLastFireT + 1e-6 && anim.gunFireAction) {
      const a = anim.gunFireAction
      a.reset()
      const d = a.getClip().duration
      a.timeScale = d > 0.55 ? d / 0.4 : 1
      a.play()
    }
    if (anim.gun.visible) anim.gunMixer.update(dt)
    anim.gunLastFireT = bot.fireT
  }

  // винтовка в руках — по линии кистей (стойка/шаг/бег/огонь/сидя)
  updateGunInHands(anim, target)
}

/** длительность окна «стреляет» (записывает bots.ts при выстреле) */
export const SOLDIER_FIRE_T = FIRE_T
