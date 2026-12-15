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

export interface SoldierKit {
  template: THREE.Object3D
  clips: Record<SoldierClipName, THREE.AnimationClip>
  /** естественная скорость клипа (м/с, из замера корневого шага) */
  refs: { walk: number; run: number; back: number; crouchWalk: number; strafeL: number; strafeR: number }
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
  refs: { walk: number; run: number; back: number; crouchWalk: number; strafeL: number; strafeR: number }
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
}

// ------------------------------------------------------------
// singleton-загрузчик: Swat.fbx + 14 клипов FBX (все локально)
// ------------------------------------------------------------
let kitPromise: Promise<SoldierKit | null> | null = null

/** файлы клипов; файл обязателен, если не помечен «?» */
const CLIP_FILES: Record<SoldierClipName, string> = {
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
        .then(([charRoot, fbxs]) => {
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
          const names = Object.keys(CLIP_FILES) as SoldierClipName[]
          fbxs.forEach((f, i) => raw.set(names[i], f.animations[0]))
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
          }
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
    'jump', 'strafeL', 'strafeR', 'back', 'crouchIdle', 'crouchWalk', 'prone']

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
  if (span < HAND_SPAN_MIN) {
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
    // не зацикливается в воздухе (замирание на посадке до земли)
    const once = nm === 'death' || nm === 'jump'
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
  },
  anim: SoldierAnim,
  dt: number,
): void {
  if (!bot.alive) {
    // смерть: клип Rifle_Death один раз, падает с винтовкой,
    // замирает в конце (clampWhenFinished). Дешёвый наклон
    // mesh.rotation.x (v74) для солдат отключён в bots.ts
    if (!anim.deathPlayed) {
      anim.deathPlayed = true
      anim.playing = true
      const d = anim.actions.death
      d.reset()
      d.fadeIn(0.14)
      d.play()
      const prev = anim.current
      if (prev && prev !== 'death') anim.actions[prev]?.fadeOut(0.14)
      anim.current = 'death'
    }
    if (anim.playing) {
      anim.mixer.update(dt)
      if (!anim.actions.death.isRunning()) anim.playing = false
    }
    // винтовка следует за кистями и в смерти (боец падает с оружием)
    updateGunInHands(anim, 'death')
    return
  }
  anim.playing = true

  if (bot.fireT > 0) bot.fireT = Math.max(0, bot.fireT - dt)

  let target: SoldierClipName
  if (bot.state === 'freefall' || bot.state === 'parachute') {
    // прыжок с высоты: поза падения — руки вверх-в стороны, ноги
    // согнуты; под куполом она же = висит на стропах (руки подняты)
    target = 'fall'
  } else if (bot.state === 'inplane') {
    // салон: на лавке — сидит; в проходе — СТОИТ с винтовкой (aim),
    // лицом к рампе — как десант перед выходом
    target = bot.id < 14 ? 'sit' : 'aim'
  } else if (bot.airborne) {
    // v84: обычный ПРЫЖОК (Space) — клип Rifle_Jump: присед-толчок,
    // винтовка в руках, посадка; LoopOnce — не крутится в воздухе
    target = 'jump'
  } else if (bot.prone) {
    // v84: лёжа (Z) — стрельба лёжа, опора на локтях
    target = 'prone'
  } else if (bot.fireT > 0) {
    // стреляет: отдача в руках (винтовка дёргается — линия кистей)
    target = 'fire'
  } else if (bot.crouched) {
    // v84: присед (C) — шаг в приседе / дыхание на месте
    target = bot.speedNow > 0.6 ? 'crouchWalk' : 'crouchIdle'
  } else {
    // v84 «ВПРАВО/ВЛЕВО/НАЗАД»: доминирующая компонента локальной
    // скорости выбирает позу — вбок приставной шаг, назад спина
    // вперёд, вперёд — как было. Боты (fwd/side не заданы) —
    // прежняя логика по одной скорости
    const fwd = bot.fwd
    const side = bot.side
    const v = bot.speedNow
    if (fwd !== undefined && side !== undefined) {
      const ax = Math.abs(side)
      const az = Math.abs(fwd)
      if (ax > DIR_V && ax >= az) {
        target = side > 0 ? 'strafeR' : 'strafeL'
      } else if (fwd < -DIR_V && az > ax) {
        target = 'back'
      } else {
        target = v < STAND_V ? 'aim' : v < RUN_V ? 'walk' : 'run'
      }
    } else {
      target = v < STAND_V ? 'aim' : v < RUN_V ? 'walk' : 'run'
    }
  }

  if (target !== anim.current) {
    const next = anim.actions[target]
    next.reset()
    next.fadeIn(CROSSFADE)
    next.play()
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
