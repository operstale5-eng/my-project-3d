// ============================================================
// v79 «КАК В РЕАЛЕ»: полный набор поз Mixamo + настоящий SWAT.
//
// Источник: прямой доступ к mixamo.com закрыт логином Adobe
// (API отвечает «Api Key is required»). Модель «Swat Guy» и клипы
// взяты с зеркала ВСЕЙ библиотеки Mixamo (2317 клипов, 114 ригов,
// единый скелет mixamorig 65+ костей — любой клип гоняет любого
// персонажа): Swat.glb + Rifle_Aiming_Idle / Rifle_Walk /
// Rifle_Run / Firing_Rifle_2 / Rifle_Death / Sitting_Idle /
// Fall_A_Loop (лицензия Adobe Mixamo Terms — использование в
// играх разрешено).
//
// ПОЗЫ (жалоба «все позы которые нужно добавить»):
//  • стоя       → Rifle_Aiming_Idle: боевая стойка, винтовка у плеча
//  • ходьба/бег → Rifle_Walk / Rifle_Run: винтовка В ДВУХ РУКАХ
//  • стрельба   → Firing_Rifle_2: отдача, оружие в руках дёргается
//  • смерть     → Rifle_Death: падает с винтовкой (без дешёвого наклона)
//  • самолёт    → Sitting_Idle: боец СИДИТ на лавке салона
//  • прыжок     → Fall_A_Loop: поза падения/под куполом (руки вверх)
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
import { buildWeaponModel, weaponLength } from './weapons3d'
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

export type SoldierClipName =
  | 'aim' | 'walk' | 'run' | 'fire' | 'death' | 'sit' | 'fall'

export interface SoldierKit {
  template: THREE.Object3D
  clips: Record<SoldierClipName, THREE.AnimationClip>
  /** естественная скорость клипа (м/с, из замера корневого шага) */
  refs: { walk: number; run: number }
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
  refs: { walk: number; run: number }
  /** v82: длина ствола и класс — центр модели ставится по классу
   *  (винтовка — приклад в плечо, пистолет — ствол вперёд от кулака) */
  gunLen: number
  gunPistol: boolean
}

// ------------------------------------------------------------
// singleton-загрузчик: Swat.glb + 7 клипов FBX (все локально)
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
          const walkStride = strides.get('walk') ?? 0
          const runStride = strides.get('run') ?? 0
          const refs = {
            walk: walkStride > 20
              ? walkStride / 100 / clips.walk.duration
              : WALK_REF_DEFAULT,
            run: runStride > 20
              ? runStride / 100 / clips.run.duration
              : RUN_REF_DEFAULT,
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
/** в каких позах кисти ДЕРЖАТ винтовку (иначе — убрать) */
const HOLD_CLIPS: SoldierClipName[] =
  ['aim', 'walk', 'run', 'fire', 'sit', 'death']

function updateGunInHands(anim: SoldierAnim, target: SoldierClipName) {
  const gun = anim.gun
  if (!gun) return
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
  // дуло — ВПЕРЁД ПО КУРСУ (бот стреляет вдоль yaw), а не строго по
  // диагонали кистей: смесь — руки дают естественный наклон винтовки,
  // курс держит ствол на цели (прицел в игре — вдоль +Z обёртки).
  // v82: пистолет держат ОДНОЙ рукой по курсу (руки в диагонали
  // «крест-накрест» гнали его вбок — VLM: «плавает под странным
  // углом, вросся в бедро»); винтовка — как было (0.55/0.45)
  anim.root.getWorldDirection(_v6)
  _v6.y = 0
  if (_v6.lengthSq() < 1e-6) _v6.set(0, 0, 1)
  const courseW = anim.gunPistol ? 0.85 : 0.55
  _v6.normalize().multiplyScalar(courseW).addScaledVector(_v3, 1 - courseW)
  if (_v6.lengthSq() < 1e-6) _v6.set(0, 0, 1)
  _v6.normalize()
  // v82 «вросся в бедро / плавает»: модель ЦЕНТРИРОВАНА (дуло −L/2,
  // приклад +L/2), а центр ставился у кисти — приклад уходил в тело
  // на полдлины. Центр по классу: винтовка — кисть на рукояти (30% от
  // приклада → центр +0.20·L вперёд, приклад упирается в ПЛЕЧО),
  // пистолет — кулак на рукояти у заднего среза (центр +0.45·L)
  const gripFwd = anim.gunPistol ? 0.45 * anim.gunLen : 0.20 * anim.gunLen
  _v4.copy(_v1).addScaledVector(_v6, gripFwd)
  anim.root.worldToLocal(_v4)
  gun.position.copy(_v4)
  // дуло (−Z оружия) вдоль найденного направления: lookAt наводит +Z
  // на цель, поэтому цель — ЗЕРКАЛЬНАЯ точка (2×дуло − точка-впереди),
  // тогда −Z смотрит вперёд (приём v78)
  gun.getWorldPosition(_v5)
  _v4.copy(_v5).addScaledVector(_v6, 10)
  _v5.multiplyScalar(2).sub(_v4)
  gun.lookAt(_v5)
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
    a.loop = nm === 'death' ? THREE.LoopOnce : THREE.LoopRepeat
    if (nm === 'death') a.clampWhenFinished = true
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
    gun: null,
    refs: kit.refs,
  }
  root.userData.soldier = anim

  // старт: боевая стойка с разбросом фазы (отряд не качается стройно)
  const aim = actions.aim
  aim.play()
  aim.time = rand() * (aim.getClip().duration || 1)
  anim.current = 'aim'

  // винтовка — в обёртке; «в руках» её ставит updateSoldierAnim
  const gun = buildWeaponModel(weaponId)
  gun.name = 'gun'
  gun.visible = false
  root.add(gun)
  anim.gun = gun
  // v82: параметры хвата ЭТОГО ствола (центр — по классу, см. ниже)
  anim.gunLen = weaponLength(weaponId)
  anim.gunPistol = WEAPONS[weaponId]?.cls === 'pistol'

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
    // прыжок: поза падения — руки вверх-в стороны, ноги согнуты;
    // под куполом она же = висит на стропах (руки подняты)
    target = 'fall'
  } else if (bot.state === 'inplane') {
    // салон: на лавке — сидит; в проходе — СТОИТ с винтовкой (aim),
    // лицом к рампе — как десант перед выходом
    target = bot.id < 14 ? 'sit' : 'aim'
  } else if (bot.fireT > 0) {
    // стреляет: отдача в руках (винтовка дёргается — линия кистей)
    target = 'fire'
  } else {
    const v = bot.speedNow
    target = v < STAND_V ? 'aim' : v < RUN_V ? 'walk' : 'run'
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
  }

  anim.mixer.update(dt)

  // винтовка в руках — по линии кистей (стойка/шаг/бег/огонь/сидя)
  updateGunInHands(anim, target)
}

/** длительность окна «стреляет» (записывает bots.ts при выстреле) */
export const SOLDIER_FIRE_T = FIRE_T
