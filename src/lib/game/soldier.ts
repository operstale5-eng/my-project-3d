// ============================================================
// v78 «ШТУРМОВИК»: анимированный Mixamo-солдат (SWAT) для ботов.
// Источник: Soldier.glb из репозитория three.js (examples/models/
// gltf/Soldier.glb) — тот же Mixamo-риг, что на mixamo.com; прямое
// скачивание с Mixamo требует интерактивного логина Adobe, поэтому
// взят официальный файл из GitHub three.js (лицензия MIT у примеров
// распространяется на ассеты примеров). Клипы: Idle/Walk/Run/TPose.
//
// ЖЕЛЕЗНЫЙ ЗАКОН ЛЁГКОСТИ (уроки v72/v73):
//  • материалы Standard конвертируются в Lambert ДО клонирования —
//    все 29 кланов делят ОДНИ И ТЕ ЖЕ 2 материала (тело + визор),
//    цензус MeshStandardMaterial не растёт;
//  • геометрия (~11.4k трис на солдата) общая для всех клонов;
//  • SkeletonUtils.clone делит материалы и геометрию по ссылке,
//    клонирует только скелет (костей ~57 на бота — дёшево);
//  • анимации Mixamo — in-place (без root motion): бег/шаг
//    подгоняются timeScale под ФАКТИЧЕСКУЮ скорость бота —
//    ноги не «лунная походка».
//
// Пайплайн: loadSoldierKit() один раз → createSoldierVisual() на
// каждого бота → updateSoldierAnim() каждый кадр из syncMesh.
// Если GLB не загрузился — бот остаётся ящик-солдатом v74 (фолбэк).
// ============================================================

import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { buildWeaponModel } from './weapons3d'

/** естественная скорость клипа Mixamo (м/с при timeScale=1) */
const WALK_REF = 1.9
const RUN_REF = 4.75
/** кроссфейд Idle↔Walk↔Run (сек) */
const CROSSFADE = 0.22
/** ниже этой скорости стоит (Idle), выше 3.35 — бег */
const STAND_V = 0.55
const RUN_V = 3.35

export type SoldierClipName = 'idle' | 'walk' | 'run' | 'tpose'

export interface SoldierKit {
  template: THREE.Object3D
  clips: Record<SoldierClipName, THREE.AnimationClip>
}

export interface SoldierAnim {
  mixer: THREE.AnimationMixer
  actions: Record<SoldierClipName, THREE.AnimationAction>
  current: SoldierClipName | null
  playing: boolean
  /** обёртка (для наводки дула по курсу) */
  root: THREE.Group
  bones: {
    rArm: THREE.Object3D | null
    rFore: THREE.Object3D | null
    lArm: THREE.Object3D | null
    lFore: THREE.Object3D | null
  }
  gun: THREE.Object3D | null
}

// ------------------------------------------------------------
// singleton-загрузчик (один GLB на страницу; клоны — SkeletonUtils)
// ------------------------------------------------------------
let kitPromise: Promise<SoldierKit | null> | null = null

export function loadSoldierKit(): Promise<SoldierKit | null> {
  if (kitPromise) return kitPromise
  kitPromise = new Promise(resolve => {
    const done = (kit: SoldierKit | null) => resolve(kit)
    try {
      new GLTFLoader().load(
        '/models/Soldier.glb',
        gltf => {
          // конвертация Standard → Lambert (закон лёгкости): текстура
          // запечённая, PBR тут ничего не давал (metallic=0/rough=1)
          gltf.scene.traverse(o => {
            const m = o as THREE.Mesh
            if (!m.isMesh) return
            const src = m.material as THREE.MeshStandardMaterial
            const lam = new THREE.MeshLambertMaterial({
              map: src?.map ?? null,
              color: src?.color ? src.color.clone() : new THREE.Color(1, 1, 1),
              side: THREE.FrontSide,
            })
            m.material = lam
            m.castShadow = true
            // фрустум-каллинг: сфера bind-позы (Т-поза шире боевых
            // in-place клипов — анимации остаются внутри неё)
            const geo = m.geometry as THREE.BufferGeometry
            if (geo && !geo.boundingSphere) geo.computeBoundingSphere()
            if (geo?.boundingSphere) geo.boundingSphere.radius += 0.5
          })
          const byName = new Map(gltf.animations.map(a => [a.name, a]))
          const idle = byName.get('Idle')
          const walk = byName.get('Walk')
          const run = byName.get('Run')
          const tpose = byName.get('TPose')
          if (idle && walk && run && tpose) {
            done({ template: gltf.scene, clips: { idle, walk, run, tpose } })
          } else {
            done(null)
          }
        },
        undefined,
        () => done(null), // сеть/файл недоступны — фолбэк на ящик-ботов
      )
    } catch {
      done(null)
    }
  })
  return kitPromise
}

// ------------------------------------------------------------
// поза «у оружия»: клипы Mixamo машут руками от бедра — когда бот
// стоит (Idle), руки доворачиваем к винтовке. Применяется ПОСЛЕ
// mixer.update — перекрывает анимацию только у этих 4 костей.
// k — скорость доворота (0..1, lerp за кадр).
// ------------------------------------------------------------
const HOLD_TARGETS = {
  rArm: { x: -1.35, y: -0.3, z: -0.35 },
  rFore: { x: -0.75, y: 0, z: 0 },
  lArm: { x: -1.15, y: 0, z: 0.55 },
  lFore: { x: -1.05, y: 0, z: -0.65 },
}

function applyHoldPose(anim: SoldierAnim, k: number) {
  const lerp = (o: THREE.Object3D | null, t: { x: number; y: number; z: number }) => {
    if (!o) return
    o.rotation.x += (t.x - o.rotation.x) * k
    o.rotation.y += (t.y - o.rotation.y) * k
    o.rotation.z += (t.z - o.rotation.z) * k
  }
  lerp(anim.bones.rArm, HOLD_TARGETS.rArm)
  lerp(anim.bones.rFore, HOLD_TARGETS.rFore)
  lerp(anim.bones.lArm, HOLD_TARGETS.lArm)
  lerp(anim.bones.lFore, HOLD_TARGETS.lFore)
}

/** навести дуло винтовки вперёд по курсу бота (один раз при сборке,
 *  в локальных осях якоря кисти — при HOLD-позе рук) */
function aimGunForward(root: THREE.Group, gun: THREE.Object3D) {
  const gp = new THREE.Vector3()
  gun.getWorldPosition(gp)
  // точка «впереди груди на 10 м» в мировых координатах обёртки
  const ahead = root.localToWorld(new THREE.Vector3(0, 1.35, 10))
  // Object3D.lookAt наводит +Z; дуло оружия смотрит в -Z →
  // наводим на ЗЕРКАЛЬНУЮ точку (2·ствол − цель), тогда -Z вперёд
  const mirrored = ahead.clone().sub(gp).multiplyScalar(-1).add(gp)
  gun.lookAt(mirrored)
}

// ------------------------------------------------------------
// визуал: обёртка «лицом в +Z» (как у ящик-бота — весь код yaw/бега
// v74 не менялся), внутри — скелетный клон; винтовка — в правой кисти
// ------------------------------------------------------------
export function createSoldierVisual(
  kit: SoldierKit,
  weaponId: string,
  rand: () => number = Math.random,
): THREE.Group {
  const root = new THREE.Group()
  root.name = 'soldierVisual'

  const model = cloneSkinned(kit.template)
  // нативно модель смотрит в -Z → разворот на 180°, вперёд = +Z
  model.rotation.y = Math.PI
  root.add(model)

  const mixer = new THREE.AnimationMixer(model)
  const actions = {
    idle: mixer.clipAction(kit.clips.idle),
    walk: mixer.clipAction(kit.clips.walk),
    run: mixer.clipAction(kit.clips.run),
    tpose: mixer.clipAction(kit.clips.tpose),
  } as Record<SoldierClipName, THREE.AnimationAction>
  for (const a of Object.values(actions)) a.loop = THREE.LoopRepeat

  const anim: SoldierAnim = {
    mixer,
    actions,
    current: null,
    playing: true,
    root,
    bones: {
      // имена в three.js БЕЗ двоеточия (GLTFLoader чистит namespace)
      rArm: model.getObjectByName('mixamorigRightArm') ?? null,
      rFore: model.getObjectByName('mixamorigRightForeArm') ?? null,
      lArm: model.getObjectByName('mixamorigLeftArm') ?? null,
      lFore: model.getObjectByName('mixamorigLeftForeArm') ?? null,
    },
    gun: null,
  }
  root.userData.soldier = anim

  // старт: Idle с разбросом фазы — отряд не марширует синхронно
  const idle = actions.idle
  idle.play()
  idle.time = rand() * (idle.getClip().duration || 1)
  anim.current = 'idle'

  // ---- винтовка в правую кисть ----
  // (GLTFLoader чистит имена узлов: двоеточия «mixamorig:» нет)
  const hand = model.getObjectByName('mixamorigRightHand')
  if (hand) {
    const anchor = new THREE.Group()
    anchor.name = 'handAnchor'
    // риг в сантиметрах (root scale 0.01): якорь ×100 = метры
    anchor.scale.setScalar(100)
    hand.add(anchor)
    const gun = buildWeaponModel(weaponId)
    gun.name = 'gun'
    gun.position.set(0, 0.03, 0.02)
    anchor.add(gun)
    anim.gun = gun
    // стартовая наводка (дальше — каждый кадр в HOLD): поставить
    // клип Idle, прокрутить mixer — поза станет настоящей, не Т-позой
    mixer.update(0)
    applyHoldPose(anim, 1)
    root.updateMatrixWorld(true)
    aimGunForward(root, gun)
  }

  return root
}

// ------------------------------------------------------------
// синхронизация анимации с состоянием/скоростью бота (каждый кадр
// из syncMesh; скрытые боты сюда не доходят — mixer стоит, CPU цел)
// ------------------------------------------------------------
export function updateSoldierAnim(
  bot: { state: string; speedNow: number; alive: boolean },
  anim: SoldierAnim,
  dt: number,
) {
  if (!bot.alive) {
    // труп: замереть в текущей позе (наклон задаёт mesh.rotation.x)
    if (anim.playing) {
      anim.mixer.stopAllAction()
      anim.playing = false
    }
    return
  }
  anim.playing = true

  let target: SoldierClipName
  if (bot.state === 'freefall') {
    // «звёздочка» небесного прыгука — Т-поза (руки в стороны)
    target = 'tpose'
  } else if (bot.state === 'inplane' || bot.state === 'parachute') {
    // в самолёте стоят по-строевому; на стропах — висят (Idle)
    target = 'idle'
  } else {
    const v = bot.speedNow
    target = v < STAND_V ? 'idle' : v < RUN_V ? 'walk' : 'run'
  }

  if (target !== anim.current) {
    const next = anim.actions[target]
    next.reset()
    next.fadeIn(CROSSFADE)
    next.play()
    if (anim.current) anim.actions[anim.current].fadeOut(CROSSFADE)
    anim.current = target
  }

  // ноги без «лунной походки»: темп клипа = фактическая скорость
  if (target === 'walk' || target === 'run') {
    const ref = target === 'walk' ? WALK_REF : RUN_REF
    anim.actions[target].timeScale = THREE.MathUtils.clamp(
      Math.max(bot.speedNow, 0.8) / ref, 0.55, 2.3,
    )
  }

  anim.mixer.update(dt)

  // стоит — руки к винтовке (после mixer.update — перекрывает клип);
  // дуло наводится по курсу КАЖДЫЙ кадр (поза кисти живая — Idle-дыхание
  // и кроссфейды меняют её мировую ориентацию, статика уводила ствол вбок)
  const hold = target === 'idle'
    && bot.state !== 'parachute'
    && bot.state !== 'freefall'
  if (hold) {
    applyHoldPose(anim, Math.min(1, dt * 8))
    if (anim.gun) {
      anim.root.updateMatrixWorld(true)
      aimGunForward(anim.root, anim.gun)
    }
  }
}
