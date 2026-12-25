// ============================================================
// v51 «ИКАР»: МОТОДЕЛЬТАПЛАН — первый ЛЕТАЮЩИЙ транспорт острова.
//
// Базируется на ВПП военного аэродрома «БЕРЁЗА» (северо-восток,
// построен v17: полоса 170×26, ангары, вышка, ветровой конус —
// локация ждала авиацию 34 версии). Разбег по полосе на север
// (167 м до торца «36»), отрыв на 17 м/с с тангажом [S].
//
// УПРАВЛЕНИЕ (руки заняты — driving=true, без стрельбы):
//   [SHIFT]/[CTRL] — газ 0..100 % · [S]/[W] — тангаж (нос вверх/вниз)
//   [A]/[D] — крен и разворот · [SPACE] — тормоз (на земле)
//   [F] на земле — высадка · [F] в полёте — ПРЫЖОК С ПАРАШЮТОМ
//     (freefall < 85 м — купол сам, как с колеса обозрения v45)
//
// Физика аркадная, но честная по энергии: тяга/лоб/склонение
// по тангажу; лифт появляется выше скорости сваливания (13 м/с),
// ниже — просадка и опускание носа. Разворот — банком (модель
// кренится). Потолок 260 м. Посадка: |vy| < 7 м/с и без крена —
// пробежка на колёсах; жёстче/боком/в воду — КАТАСТРОФА: взрыв,
// остов обгорает, пилот выброшен с уроном. Без пилота машина
// планирует и разбивается.
// ============================================================

import * as THREE from 'three'
import { terrainHeight, floorHeight, waterSurfaceAt } from './world'
import { dynamicColliders, resolveCollisions, type Collider } from './physics'
import type { PlayerController } from './player'
import { GameAudio } from './audio'

// v252: переиспользуемые объекты для вращения модельного винта
const _qSpin = new THREE.Quaternion()
const _axisY = new THREE.Vector3(0, 1, 0)

export const TRIKE = {
  /** стоянка: юг ВПП «БЕРЁЗА», СЕВЕРНЕЕ разбитого Ан-2 (тот — на
   * оси полосы в z −40..−4): разбег на север к торцу «36», 117 м
   * чистого полотна — отрыв на 17 м/с успевает за ~65 м */
  spawnX: 655, spawnZ: -48, spawnYaw: Math.PI,
  boardR: 3.0,          // радиус посадки
  accel: 4.6,           // тяга на разбеге, м/с² (отрыв за ~60 м)
  thrustAir: 3.2,       // тяга в полёте, м/с²
  maxSpeed: 42,         // ~150 км/ч
  drag: 0.0017,         // v²-лобовое
  rollFric: 0.8,        // сопротивление качению (пробежка гасится)
  brake: 8.0,           // [SPACE] на земле
  vRotate: 18,          // отрыв: скорость + тангаж [S]
  vStall: 13,           // ниже — просадка
  pitchMax: 0.42,       // рад (~24°)
  pitchRate: 1.15,      // рад/с отклик тангажа
  bankMax: 0.62,        // рад (~35°)
  bankRate: 1.5,
  yawPerBank: 0.85,     // рад/с при полном крене
  steerGround: 1.05,    // рад/с руления на земле (нужна скорость)
  ceil: 260,            // м над уровнем моря
  landVy: 7,            // мягкая посадка: вертикальная до 7 м/с
  landBank: 0.45,       // ...и крен до ~26°
  landSpeed: 30,        // ...и поступательная до 30 м/с
  crashDmg: 85,         // пилоту при катастрофе (плюс взрыв вокруг)
  hardDmgK: 4.5,        // жёсткая посадка: |vy|·K (без взрыва)
  exitSide: 2.0,        // шаг вбок при высадке
  seatZ: 1.085,         // v267: ЦЕНТР сиденья HM Airplane (пруф
                        // v267_ikar_seat.js: SidSpine_Seat_0 центр
                        // z=1.085 м) — раньше 0.55: пилот висел на
                        // 0.5 м ПОЗАДИ сиденья за спинкой (репорт
                        // «меня чуть вперёд, а то я всё ещё за
                        // сиденьем»); 0.55 было от СТАРОЙ тележки
  seatH: 0.78,          // v268 УТОЧНЕНИЕ по дампу GLB: SidSpine
                        // bbox y=[0.31..1.49] — сидушку несёт нижняя
                        // половина меша, таз пилота на ~0.78; при 0.9
                        // (v267) пилот нависал над сиденьем на 15 см
  eyeH: 1.75,           // v267: глаз над декой (сиденье ~0.8 + торс)
}

export interface TrikeHooks {
  /** взрыв при катастрофе (game.explosion) */
  onCrash: (pos: THREE.Vector3, hadPilot: boolean) => void
  /** урон пилоту (жёсткая посадка/катастрофа) */
  onPilotHurt: (dmg: number, reason: string) => void
  /** всплеск при приводнении */
  onSplash: (pos: THREE.Vector3) => void
}

// ------------------------------------------------------------
// модель: тележка (рама/три колеса/сиденье/мотор с толкающим
// винтом) + мачта и дельта-крыло со стреловидностью
// ------------------------------------------------------------
function buildTrike(hi: boolean): { group: THREE.Group; prop: THREE.Group; wing: THREE.Group } {
  const g = new THREE.Group()
  const tube = new THREE.MeshLambertMaterial({ color: 0x9aa2a8 })
  const dark = new THREE.MeshLambertMaterial({ color: 0x2c3136 })
  const seatM = new THREE.MeshLambertMaterial({ color: 0x35404a })
  const rubber = new THREE.MeshLambertMaterial({ color: 0x1d1f22 })
  const cloth = new THREE.MeshLambertMaterial({ color: 0xd8641e, side: THREE.DoubleSide })  // оранжевое полотно
  const cloth2 = new THREE.MeshLambertMaterial({ color: 0xe8e2d4, side: THREE.DoubleSide }) // светлые вставки
  // v195 «HQ ИКАР»: фото-текстура паруса — как у парашютного купола
  // v58: ткань в ячейках, швы-полосы, лого «ИКАР» у носа. Дешёвая
  // (один canvas 512), но читается вблизи как настоящая дакроновая
  // ткань, а не однотонный пластик.
  const sailCanvas = document.createElement('canvas')
  sailCanvas.width = sailCanvas.height = 512
  {
    const sc = sailCanvas.getContext('2d')!
    // база: оранжевый дакрон с лёгкой зернистостью ткани
    const grad = sc.createLinearGradient(0, 0, 512, 512)
    grad.addColorStop(0, '#e06a1e'); grad.addColorStop(0.5, '#d8641e'); grad.addColorStop(1, '#c95a17')
    sc.fillStyle = grad; sc.fillRect(0, 0, 512, 512)
    // зерно ткани (диагональный плетёный паттерн)
    sc.globalAlpha = 0.07
    for (let i = -512; i < 512; i += 3) {
      sc.strokeStyle = i % 6 === 0 ? '#ffffff' : '#000000'
      sc.beginPath(); sc.moveTo(i, 0); sc.lineTo(i + 512, 512); sc.stroke()
    }
    sc.globalAlpha = 1
    // швы-полосы (панели сшитого паруса) поперёк потока
    for (let y = 42; y < 512; y += 84) {
      sc.fillStyle = 'rgba(120,50,10,0.45)'; sc.fillRect(0, y - 2, 512, 4)
      sc.fillStyle = 'rgba(255,220,180,0.25)'; sc.fillRect(0, y + 2, 512, 2)
    }
    // светлые вставки-полосы вдоль размаха (стиль спорт-дельт)
    sc.fillStyle = 'rgba(238,232,216,0.85)'
    sc.fillRect(0, 0, 512, 26)
    sc.fillRect(0, 252, 512, 20)
    // лого «ИКАР» у носа (читается с земли)
    sc.save()
    sc.translate(256, 140); sc.rotate(-0.04)
    sc.font = '900 54px system-ui, sans-serif'
    sc.textAlign = 'center'
    sc.fillStyle = 'rgba(255,255,255,0.92)'
    sc.fillText('ИКАР', 0, 0)
    sc.fillStyle = 'rgba(60,20,0,0.35)'
    sc.fillText('ИКАР', 2, 2)
    sc.restore()
    // потёртости по кромке
    sc.globalAlpha = 0.12
    for (let i = 0; i < 40; i++) {
      sc.fillStyle = '#803c0c'
      sc.beginPath()
      sc.arc(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 6, 0, Math.PI * 2)
      sc.fill()
    }
    sc.globalAlpha = 1
  }
  const sailTex = new THREE.CanvasTexture(sailCanvas)
  sailTex.colorSpace = THREE.SRGBColorSpace
  sailTex.anisotropy = 4
  const clothHQ = new THREE.MeshLambertMaterial({ map: sailTex, side: THREE.DoubleSide })
  const box = new THREE.BoxGeometry(1, 1, 1)

  // ---- киль-рама: центральная балка тележки (нос +Z) ----
  const keel = new THREE.Mesh(box, tube)
  keel.scale.set(0.09, 0.09, 2.5)
  keel.position.set(0, 0.52, 0.1)
  g.add(keel)
  // nose strut (передняя стойка к рулевой вилке)
  const nose = new THREE.Mesh(box, tube)
  nose.scale.set(0.07, 0.07, 0.7)
  nose.rotation.x = 0.5
  nose.position.set(0, 0.36, 1.25)
  g.add(nose)
  // рулевая вилка + переднее колесо
  const fork = new THREE.Mesh(box, dark)
  fork.scale.set(0.06, 0.34, 0.06)
  fork.position.set(0, 0.3, 1.5)
  g.add(fork)
  const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10), rubber)
  fw.rotation.z = Math.PI / 2
  fw.position.set(0, 0.22, 1.5)
  fw.castShadow = hi
  g.add(fw)
  // задняя телега: ось + два колеса
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.9, 6), tube)
  axle.rotation.z = Math.PI / 2
  axle.position.set(0, 0.3, -0.75)
  g.add(axle)
  for (const x of [-0.95, 0.95]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.14, 10), rubber)
    w.rotation.z = Math.PI / 2
    w.position.set(x, 0.3, -0.75)
    w.castShadow = hi
    g.add(w)
  }
  // посадочная дуга-склиз
  const skid = new THREE.Mesh(box, tube)
  skid.scale.set(1.5, 0.05, 0.1)
  skid.position.set(0, 0.14, -0.75)
  g.add(skid)

  // ---- сиденье пилота (подвесное, низкое) ----
  const seat = new THREE.Mesh(box, seatM)
  seat.scale.set(0.5, 0.1, 0.55)
  seat.position.set(0, 0.62, 0.55)
  seat.castShadow = hi
  g.add(seat)
  const back = new THREE.Mesh(box, seatM)
  back.scale.set(0.5, 0.42, 0.08)
  back.rotation.x = -0.25
  back.position.set(0, 0.82, 0.3)
  g.add(back)

  // ---- силовая установка: мотор за спиной + ТОЛКАЮЩИЙ винт ----
  const engine = new THREE.Mesh(box, dark)
  engine.scale.set(0.34, 0.34, 0.4)
  engine.position.set(0, 0.66, -0.35)
  engine.castShadow = hi
  g.add(engine)
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8), tube)
  muffler.rotation.x = Math.PI / 2
  muffler.position.set(0.24, 0.5, -0.35)
  g.add(muffler)
  // топливный бак под балкой
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 10), seatM)
  tank.rotation.x = Math.PI / 2
  tank.position.set(0, 0.5, 0.05)
  g.add(tank)
  // винт: две лопасти + диск-«ореол» на больших оборотах
  const prop = new THREE.Group()
  prop.position.set(0, 0.66, -0.72)
  for (const a of [0, Math.PI]) {
    const blade = new THREE.Mesh(box, dark)
    blade.scale.set(0.09, 0.78, 0.03)
    blade.rotation.z = a
    blade.position.set(Math.sin(a) * 0.39, Math.cos(a) * 0.39, 0)
    prop.add(blade)
  }
  const halo = new THREE.Mesh(new THREE.CircleGeometry(0.8, 20),
    new THREE.MeshBasicMaterial({ color: 0xd8d4c8, transparent: true, opacity: 0, side: THREE.DoubleSide }))
  halo.position.z = 0.01
  prop.add(halo)
  g.add(prop)

  // ---- мачта + дельта-крыло ----
  // VLM-уроки v51 (2 волны): (1) мачта ПЕРЕД сиденьем перекрывала
  // обзор пилота «белым столбом» — теперь крепление крыла ЗА спиной,
  // как у настоящей мотодельты; (2) два плоских прямоугольника
  // читались «палками» — крыло теперь ЦЕЛЬНЫЙ экструдированный
  // дельта-парус (нос → законцовки → килевой хвост), силуэт
  // треугольника читается с любого ракурса
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.5, 8), tube)
  mast.position.set(0, 1.5, -0.42)
  mast.rotation.x = -0.3
  mast.castShadow = hi
  g.add(mast)
  // подкос-распорка от рамы к верху мачты (треугольник жёсткости)
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.55, 6), tube)
  strut.position.set(0.55, 0.95, -0.55)
  strut.rotation.z = -0.5
  g.add(strut)
  const strut2 = strut.clone()
  strut2.position.x = -0.55
  strut2.rotation.z = 0.5
  g.add(strut2)

  const wing = new THREE.Group()
  wing.position.set(0, 2.78, -0.55)
  {
    // VLM-волна 3: плоский парус с земли ВСЁ РАВНО читался полосой
    // (град- grazing-угол 10°) — делим на два полупаруса с ПОПЕРЕЧНЫМ
    // V (законцовки выше на ~0.75 м): снизу видна нижняя поверхность
    // + боковые тросы от топа мачты к законцовкам (силуэт дельты)
    for (const s of [-1, 1]) {
      const halfSail = new THREE.Shape()
      halfSail.moveTo(0, 1.25)            // нос (общий с килем)
      halfSail.lineTo(s * 4.75, -1.5)     // законцовка (стреловидность)
      halfSail.lineTo(0, -2.35)           // килевой хвост
      halfSail.closePath()
      const hg = new THREE.ExtrudeGeometry(halfSail, { depth: 0.13, bevelEnabled: false })
      // v195 HQ: UV по плану XY (0..1) — текстура ткани ляжет вдоль
      // размаха, швы поперёк потока (ExtrudeGeometry даёт UV в
      // координатах шейпа — нормируем в 0..1 по bbox)
      const pos = hg.getAttribute('position')
      const huv = hg.getAttribute('uv')
      let mnx = 9, mxx = -9, mny = 9, mxy = -9
      for (let i = 0; i < pos.count; i++) {
        mnx = Math.min(mnx, pos.getX(i)); mxx = Math.max(mxx, pos.getX(i))
        mny = Math.min(mny, pos.getY(i)); mxy = Math.max(mxy, pos.getY(i))
      }
      for (let i = 0; i < huv.count; i++) {
        huv.setXY(i, (pos.getX(i) - mnx) / (mxx - mnx), (pos.getY(i) - mny) / (mxy - mny))
      }
      const hm = new THREE.Mesh(hg, clothHQ)
      hm.rotation.x = Math.PI / 2         // план XY → горизонт (нос +Z)
      hm.position.set(s * 0.06, 0.07, 0)
      hm.castShadow = hi
      // поперечное V на ГРУППЕ (не смешиваем эйлеры на меше):
      // законцовка поднимается на ~0.78 м — снизу видна «нижняя
      // поверхность» паруса, силуэт читается с малых ракурсов
      const halfG = new THREE.Group()
      halfG.rotation.z = s * 0.165
      halfG.add(hm)
      wing.add(halfG)
      // светлый «флаг» законцовки сверху (читаемость с земли)
      const tip = new THREE.Mesh(box, cloth2)
      tip.scale.set(1.35, 0.16, 0.85)
      tip.position.set(s * 3.95, 0.62, -0.72)
      wing.add(tip)
      // передняя кромка-лонжерон вдоль стреловидной грани
      const LE = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 5.55, 6), tube)
      LE.rotation.z = Math.PI / 2
      LE.rotation.y = s * -0.42
      LE.position.set(s * 2.46, 0.18, -0.18)
      wing.add(LE)
      // боковой трос: топ мачты → законцовка (силуэт «дельты»)
      const wireLen = Math.hypot(4.6, 0.75, 0.9)
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, wireLen, 5), dark)
      wire.position.set(s * 2.3, 0.42, -0.68)
      wire.rotation.z = s * (Math.PI / 2 - 0.16)
      wire.rotation.y = s * -0.085
      wing.add(wire)
    }
    // поперечина-батан под парусом
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 9.6, 6), tube)
    cross.rotation.z = Math.PI / 2
    cross.position.set(0, -0.1, -1.15)
    wing.add(cross)
    // центральный «клюв»-киль к мачте
    const king = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6), tube)
    king.position.set(0, 0.3, -0.35)
    wing.add(king)
  }
  g.add(wing)

  return { group: g, prop, wing }
}

export class TrikeSystem {
  private group: THREE.Group
  private prop: THREE.Group
  /** v252: модельный винт HM (нода внутри иерархии GLB) + её базовый кватернион */
  private modelProp: THREE.Object3D | null = null
  private modelPropBaseQ: THREE.Quaternion | null = null
  private wing: THREE.Group
  private halo: THREE.Mesh
  private collider: Collider
  private audio: GameAudio
  private hooks: TrikeHooks

  private yaw = TRIKE.spawnYaw
  private speed = 0            // поступательная, м/с (вдоль курса)
  private vy = 0               // вертикальная, м/с
  private throttle = 0         // 0..1
  private pitch = 0            // тангаж (рад, + нос вверх)
  private bank = 0             // крен (рад, + вправо)
  private airborne = false
  private propT = 0
  private engineOn = false
  riding = false
  destroyed = false

  constructor(scene: THREE.Scene, hi: boolean, audio: GameAudio, hooks: TrikeHooks) {
    const b = buildTrike(hi)
    this.group = b.group
    this.prop = b.prop
    this.wing = b.wing
    const haloMesh = this.prop.children.find(c => (c as THREE.Mesh).geometry?.type === 'CircleGeometry') as THREE.Mesh
    this.halo = haloMesh
    // старт: на полотне ВПП (прithель +0.14 — толщина плиты)
    this.group.position.set(TRIKE.spawnX, terrainHeight(TRIKE.spawnX, TRIKE.spawnZ) + 0.14, TRIKE.spawnZ)
    scene.add(this.group)
    this.audio = audio
    this.hooks = hooks
    this.collider = { kind: 'box', cx: 0, cz: 0, y0: 0, y1: 0, hx: 1.0, hz: 1.6 }
    dynamicColliders.push(this.collider)
    this.place()
    // v250 «HM AIRPLANE» (выбор юзера, Gajk.Mv CC-BY): модель
    // ЗАМЕНЯЕТ процедурную тележку+крыло «ИКАРА».
    // v252 ФИКС «ЛЕТИТ/ЕДЕТ БОКОМ» (репорт юзера): контакт-лист
    // показал — модель носом В +Z (кабина и переднее колесо у
    // стрелки +Z, пропеллер сзади). v250 крутила holder на −90° по
    // «нос −X» из старого пруфа — нос уходил в −Z, аппарат летел
    // боком. Поворот снят. Модельным винтом (нода Vertuj) крутим
    // вместо процедурного: он снят вместе с тележкой.
    // Крен крыла: wing.rotation.z применяется к обёртке модели.
    void (async () => {
      try {
        const { getGLTFLoader } = await import('./gltfLoaders')
        // v253: до подмены СТАРАЯ тележка скрыта (ни кадра процедурного
        // дельталёта); в колбэке — модель уже загружена, конструктор
        // гарантированно отработал.
        getGLTFLoader().load('/models/vehicles/hm_airplane.glb', g => {
          if (this.destroyed) return
          this.group.visible = false
          const bb = new THREE.Box3().setFromObject(g.scene)
          const sz = bb.getSize(new THREE.Vector3())
          const s = 8 / sz.x   // длина 8 м (дельталёт с размахом)
          const root = new THREE.Group()
          root.add(g.scene)
          root.scale.setScalar(s)
          const bb2 = new THREE.Box3().setFromObject(root)
          const c = bb2.getCenter(new THREE.Vector3())
          root.position.set(-c.x, -bb2.min.y, -c.z)
          const holder = new THREE.Group()
          holder.add(root)   // v252: без поворота — нос модели уже +Z
          holder.traverse(o => {
            const m = o as THREE.Mesh
            if (!m.isMesh) return
            m.castShadow = hi
            // v253 ФИКС «ТУСКЛО-СЕРЫЙ МЕТАЛЛ»: у труб/каркаса в GLB
            // metallicFactor=1 БЕЗ roughness — при зимнем свете они
            // выглядят грязно-серыми. Штатная сталь: чуть меньше
            // металла, заметная шероховатость.
            const mat = m.material as THREE.MeshStandardMaterial
            if (mat && mat.isMeshStandardMaterial && mat.metalness >= 0.85 && (mat.roughness ?? 1) < 0.35) {
              mat.metalness = 0.55
              mat.roughness = 0.45
            }
          })
          // v252: модельный винт (нода Vertuj*) — нода живёт ВНУТРИ
          // иерархии модели (её трансформ −90°X от конвертации Z-up);
          // вынимать нельзя (сломает масштаб/позицию). Крутим ПРАВЫМ
          // домножением кватерниона вокруг ЛОКАЛЬНОЙ Y (в исходной
          // системе автора это ось вала винта): q = base · rotY(spin)
          const propNodes: THREE.Object3D[] = []
          holder.traverse(o => { if (/vertuj|prop/i.test(o.name)) propNodes.push(o) })
          const mp = propNodes[0] ?? null
          this.modelProp = mp
          this.modelPropBaseQ = mp ? (mp.quaternion.clone()) : null
          // снять ВСЮ процедурную тележку ВМЕСТЕ со старым винтом:
          // лопасти тележки торчали сквозь модель HM
          for (const ch of [...this.group.children]) this.group.remove(ch)
          const wingWrap = new THREE.Group()
          wingWrap.add(holder)
          this.group.add(wingWrap)
          this.wing = wingWrap
          this.group.visible = true   // v253: HM-модель на месте — показываем
          console.log('[ikar] v252 HM Airplane: 8 м, нос +Z (боковой полёт исправлен), винт модели =', mp?.name ?? 'не найден (пруф по нодам)')
        }, undefined, e => {
          this.group.visible = true   // v253: фолбэк — процедурная тележка
          console.warn('[ikar] HM GLB не встал (остался процедурный):', (e as Error).message?.slice(0, 80))
        })
      } catch (e) {
        console.warn('[ikar] HM import fail:', (e as Error).message?.slice(0, 80))
      }
    })()
  }

  get pos(): THREE.Vector3 { return this.group.position }
  get vSpeed(): number { return this.speed }
  get alt(): number { return this.group.position.y }
  get isAirborne(): boolean { return this.airborne }
  get gasPct(): number { return Math.round(this.throttle * 100) }

  /** позиция сиденья (посадка/синхронизация игрока) */
  seatPos(out: THREE.Vector3): THREE.Vector3 {
    // v261: сиденье — не над центром, а СПЕРЕДИ тележки (TRIKE.seatZ),
    // повёрнуто на курс: пилот сидит НА сидушке, а не в воздухе за ней
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    return out.set(
      this.group.position.x + s * TRIKE.seatZ,
      this.group.position.y + TRIKE.seatH,
      this.group.position.z + c * TRIKE.seatZ,
    )
  }

  private place() {
    this.group.rotation.set(0, this.yaw, 0, 'YXZ')
    this.group.rotation.x = this.airborne ? -this.pitch : 0
    this.group.rotation.z = this.bank
    this.wing.rotation.z = -this.bank * 0.55 // крыло кренится чуть меньше тележки
    // коллайдер следует за машиной
    this.collider.cx = this.group.position.x
    this.collider.cz = this.group.position.z
    this.collider.y0 = this.group.position.y + 0.1
    this.collider.y1 = this.group.position.y + 1.15
  }

  /** можно ли сесть: близко, цел, на земле, стоит */
  boardable(pos: THREE.Vector3): boolean {
    if (this.riding || this.destroyed || this.airborne) return false
    const d2 = (this.group.position.x - pos.x) ** 2 + (this.group.position.z - pos.z) ** 2
    if (d2 > TRIKE.boardR * TRIKE.boardR) return false
    if (Math.abs(this.group.position.y - pos.y) > 2.4) return false
    return Math.abs(this.speed) < 0.6
  }

  board(player: PlayerController): string {
    this.riding = true
    player.driving = true
    player.cancelActions()
    this.syncPlayer(player)
    return 'МОТОДЕЛЬТАПЛАН «ИКАР»: [SHIFT]/[CTRL] — ГАЗ · [S] — ОТРЫВ · [F] — ВЫХОД/ПРЫЖОК'
  }

  /** F: высадка на земле / прыжок с парашютом в полёте */
  exit(player: PlayerController): string {
    if (!this.riding) return ''
    if (this.airborne) {
      // v45-паттерн: купол сам на < 85 м (player.update/freefall)
      this.riding = false
      player.driving = false
      player.pos.set(this.group.position.x, this.group.position.y + 1.4, this.group.position.z)
      player.setState('freefall')
      // v59 БАГФИКС «мёртвая инерция»: прыжок обнулял vel, но физика
      // падения читает ffVel — покинувший «ИКАР» на 25 м/с падал
      // СТОЛБОМ (дельтаплан улетал вперёд, пилот — отвесно вниз).
      // Наследуем скорость борта (курс — как у step())
      const jf = Math.min(this.speed, 30)
      player.ffVel.set(Math.sin(this.yaw) * jf, 0, Math.cos(this.yaw) * jf)
      player.vel.set(0, 0, 0)
      this.stopEngine()
      return 'ПРЫЖОК С «ИКАРА» — ПАРАШЮТ!'
    }
    if (Math.abs(this.speed) > 1.2) return '«ИКАР»: СНАЧАЛА ОСТАНОВИСЬ ([SPACE])'
    this.riding = false
    player.driving = false
    const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
    const ex = this.group.position.x + side.x * TRIKE.exitSide
    const ez = this.group.position.z + side.z * TRIKE.exitSide
    // v52 БАГФИКС «ВЫСАДКА СКВОЗЬ ПАЛУБУ»: terrainHeight игнорировал
    // плиту ВПП (−0.14 в асфальт) и крыши/мосты (стоя на палубе —
    // игрок выпадал ПОД неё); опора — как у посадки (groundYAt)
    player.pos.set(ex, this.groundYAt(ex, ez, this.group.position.y) + 0.02, ez)
    player.setState('ground')
    player.grounded = true
    player.vel.set(0, 0, 0)
    this.throttle = 0
    this.stopEngine()
    return 'СЛЕЗЛИ С «ИКАРА»'
  }

  /** смерть/конец матча: освободить (машина продолжает планировать) */
  detachPlayer(player: PlayerController) {
    if (!this.riding) return
    this.riding = false
    player.driving = false
    this.stopEngine()
  }

  private startEngine() {
    if (this.engineOn) return
    this.engineOn = true
    this.audio.engineStart()
  }
  private stopEngine() {
    if (!this.engineOn) return
    this.engineOn = false
    this.audio.engineStop()
  }

  /** катастрофа: взрыв, обгоревший остов, пилот выброшен */
  private crash(hadPilot: boolean, player: PlayerController | null, water: boolean) {
    if (this.destroyed) return
    this.destroyed = true
    this.airborne = false
    this.speed = 0
    this.vy = 0
    this.throttle = 0
    this.bank = 0
    this.pitch = 0
    this.stopEngine()
    // v52 БАГФИКС «БЕЗОБИДНАЯ КАТАСТРОФА»: TRIKE.crashDmg (85) был
    // мёртвой константой — урон пилоту шёл ТОЛЬКО от взрыва (и тот
    // резал свой же коллайдер ×0.25 ≈ 18), а приводнение в воду
    // не било ВООБЩЕ (только всплеск). Теперь катастрофа честно
    // выбрасывает пилота с уроном 85 в ОБЕИХ ветках (вода/земля),
    // взрыв на земле — сверху («плюс взрыв вокруг»)
    if (this.riding && player) {
      this.hooks.onPilotHurt(TRIKE.crashDmg, 'КАТАСТРОФА «ИКАРА»')
    }
    // на воду не рвём — всплеск; на землю — полноценный взрыв
    if (water) {
      this.hooks.onSplash(this.group.position.clone())
      // v59 БАГФИКС «остов под ложем «ТИХОГО»»: жёстко 0.25 — уровень
      // МОРЯ: над водохранилищем (зеркало 6.5, ложе 2.5) обгоревший
      // остов телепортировался НА 2.25 м ПОД дно — невидим и
      // недосягаем весь матч, а выброс пилота шёл по ложу — кадр
      // «ныряния» камерой. Теперь — МЕСТНОЕ зеркало (+0.25)
      const wsW = waterSurfaceAt(this.group.position.x, this.group.position.z)
      this.group.position.y = (wsW ?? 0) + 0.25
    } else {
      this.hooks.onCrash(this.group.position.clone(), hadPilot)
    }
    this.group.traverse(o => {
      const m = o as THREE.Mesh
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        for (const mm of mats) {
          if (mm instanceof THREE.MeshLambertMaterial) mm.color.multiplyScalar(0.28)
        }
      }
    })
    if (this.riding && player) {
      this.riding = false
      player.driving = false
      // выброс: рядом с остовом (или над водой — плыть)
      const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
      const ex = this.group.position.x + side.x * 2.6
      const ez = this.group.position.z + side.z * 2.6
      // v52: высота выброса — по опоре (плита ВПП/крыша/палуба),
      // не по «голому» рельефу; на воде — Math.max(·,0) → плавание
      // v59: МЕСТНОЕ зеркало вместо 0 (класс фикса выше: на «ТИХОМ»
      // пилота выбрасывало на ложе 2.5 в 4 м под водой)
      const wsE = waterSurfaceAt(ex, ez)
      player.pos.set(ex, Math.max(this.groundYAt(ex, ez, this.group.position.y), wsE ?? 0) + 0.02, ez)
      player.setState('ground')
      player.grounded = true
      player.vel.set(0, 0, 0)
    }
  }

  /** каждый кадр: физика разбега/полёта + синхронизация пилота */
  update(dt: number, player: PlayerController) {
    if (this.destroyed) return

    // ---- без пилота в воздухе: планер медленно снижается ----
    if (!this.riding && this.airborne) {
      this.throttle = 0
      this.pitch += (-0.14 - this.pitch) * Math.min(1, dt * 0.8)
      this.bank += (0 - this.bank) * Math.min(1, dt * 0.6)
      this.speed += (-TRIKE.drag * this.speed * this.speed - 9.8 * Math.sin(this.pitch) * 0.55) * dt
      this.speed = Math.max(7, this.speed)
      // командная вертикаль глайдера (без мотора): пологий синус
      this.vy = Math.sin(this.pitch) * (5.5 + this.speed * 0.1)
        - (this.speed < TRIKE.vStall ? (TRIKE.vStall - this.speed) * 0.85 : 0)
      this.step(dt)
      this.checkGround(null)
      this.place()
      return
    }
    // v52 БАГФИКС «ВЕЧНЫЙ КАТОК»: слезли на малом ходу (exit
    // допускает |v|≤1.2) — машина катилась по инерции ВЕЧНО
    // (boardable требует <0.6 — F перестал работать до конца
    // матча). Гасим скорость качением и держим колёса на опоре
    // v59 БАГФИКС «призрак-ИКАР»: брошенная на ходу машина не
    // проверяла ни воду, ни стены — молча тонула без всплеска
    // (крэш-логика живёт в checkGround, а эта ветка её пропускала) и
    // ехала сквозь ангары. Вода — катастрофа со всплеском
    if (!this.riding) {
      if (this.speed > 0) {
        this.speed = Math.max(0, this.speed - 3.5 * dt)
        this.step(dt)
        const p = this.group.position
        const wsC = waterSurfaceAt(p.x, p.z)
        if (wsC !== null && p.y < wsC + 0.3) {
          this.crash(false, null, true)
          return
        }
        p.y = this.groundYAt(p.x, p.z, p.y + 0.15)
        this.place()
      }
      return
    }

    const k = player.keys
    // газ
    if (k['ShiftLeft'] || k['ShiftRight']) this.throttle = Math.min(1, this.throttle + dt * 0.55)
    if (k['ControlLeft'] || k['ControlRight']) this.throttle = Math.max(0, this.throttle - dt * 0.75)
    if (this.throttle > 0.02) this.startEngine(); else this.stopEngine()
    if (this.engineOn) this.audio.engineUpdate(this.speed, this.throttle)

    // тангаж: S — нос вверх, W — нос вниз
    const pIn = (k['KeyS'] === true ? 1 : 0) + (k['KeyW'] === true ? -1 : 0)
    // крен: A — влево, D — вправо
    const bIn = (k['KeyD'] === true ? 1 : 0) + (k['KeyA'] === true ? -1 : 0)

    if (!this.airborne) {
      // ================= РАЗБЕГ / ПРОБЕЖКА =================
      const thrust = this.throttle * TRIKE.accel * Math.max(0.2, 1 - this.speed / TRIKE.maxSpeed)
      this.speed += (thrust - TRIKE.rollFric - TRIKE.drag * this.speed * this.speed) * dt
      if (k['Space'] === true) this.speed = Math.max(0, this.speed - TRIKE.brake * dt)
      this.speed = Math.max(0, Math.min(TRIKE.maxSpeed, this.speed))
      // руление носовым колесом (нужна хоть какая-то скорость)
      const steerA = bIn * TRIKE.steerGround * Math.min(1, this.speed / 5)
      this.yaw -= steerA * dt
      this.bank += (bIn * 0.08 - this.bank) * Math.min(1, dt * 3)
      // отрыв: скорость отрыва + нос вверх
      if (this.speed > TRIKE.vRotate && pIn > 0) {
        this.airborne = true
        this.vy = 1.8
      }
      this.step(dt)
      this.checkGround(player)
      this.place()
      this.syncPlayer(player)
      return
    }

    // ================= ПОЛЁТ =================
    this.pitch += (pIn * TRIKE.pitchMax - this.pitch) * Math.min(1, dt * TRIKE.pitchRate * 1.6)
    this.bank += (bIn * TRIKE.bankMax - this.bank) * Math.min(1, dt * TRIKE.bankRate)
    // сваливание: нос сам опускается
    if (this.speed < TRIKE.vStall) this.pitch += (-0.2 - this.pitch) * Math.min(1, dt * 0.9)

    // энергия: тяга − лоб − проекция гравитации на курс (смягчена —
    // аркадная управляемость, но пик вниз честно разгоняет машину)
    const thrust = this.throttle * TRIKE.thrustAir
    this.speed += (thrust - TRIKE.drag * this.speed * this.speed - 9.8 * Math.sin(this.pitch) * 0.55) * dt
    this.speed = Math.max(0, Math.min(TRIKE.maxSpeed, this.speed))
    // вертикаль: КОМАНДНАЯ от тангажа (нос задаёт траекторию, как
    // на лёгком самолёте); ниже скорости сваливания — просадка,
    // которую лечит только разгон с опущенным носом [W]
    let vyT: number
    if (this.speed < TRIKE.vStall) {
      vyT = -(TRIKE.vStall - this.speed) * 0.85 + this.speed * Math.sin(this.pitch) * 0.3
    } else {
      vyT = Math.sin(this.pitch) * (6.5 + this.speed * 0.12)
    }
    // мягкий потолок: выше 260 м машина «выдыхается» и оседает вниз
    // (v52 БАГФИКС «ПОТОЛОК НЕ ПРЕДЕЛ»: кламп до +0.2 м/с позволял
    // ползти вверх бесконечно — за 10 минут крейсера +120 м)
    if (this.group.position.y > TRIKE.ceil) {
      vyT = Math.min(vyT, -(this.group.position.y - TRIKE.ceil) * 0.06)
    }
    this.vy += (vyT - this.vy) * Math.min(1, dt * 3)
    // разворот банком
    this.yaw -= Math.sin(this.bank) * TRIKE.yawPerBank * Math.min(1, 0.25 + this.speed / 30) * dt

    this.step(dt)
    this.checkGround(player)
    this.place()
    this.syncPlayer(player)
  }

  /** продвинуть машину по курсу */
  private step(dt: number) {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw)
    this.group.position.x += fx * this.speed * dt
    this.group.position.z += fz * this.speed * dt
    if (this.airborne) this.group.position.y += this.vy * dt
    // винт: обороты по газу (+ ореол-диск на полных)
    this.propT += dt * (8 + this.throttle * 65)
    if (this.modelProp && this.modelPropBaseQ) {
      // v252: винт модели — вращение вокруг ЛОКАЛЬНОЙ Y ноды (ось
      // вала автора модели); кватернион = база · rotY(угол)
      this.modelProp.quaternion.copy(this.modelPropBaseQ)
        .multiply(_qSpin.setFromAxisAngle(_axisY, this.propT))
    } else {
      this.prop.rotation.z = this.propT
    }
    if (this.halo) {
      const hm = this.halo.material as THREE.MeshBasicMaterial
      hm.opacity = this.throttle > 0.55 ? (this.throttle - 0.55) * 0.55 : 0
    }
  }

  /** опора под колёсами: рельеф/мосты/крыши; на полотне ВПП и
   * рулёжке — толщина асфальтовой плиты (+0.14) */
  private groundYAt(x: number, z: number, feetY: number): number {
    let fy = floorHeight(x, z, feetY)
    if (Math.abs(x - 655) < 24 && Math.abs(z + 80) < 98) fy += 0.14       // ВПП
    else if (Math.abs(x - 612) < 12 && Math.abs(z + 32) < 15) fy += 0.12  // рулёжная площадка
    else if (Math.abs(x - 628) < 12 && Math.abs(z + 32) < 4) fy += 0.12    // соединение
    return fy
  }

  /** контакт с землёй/водой/препятствием: посадка или катастрофа */
  private checkGround(player: PlayerController | null) {
    const p = this.group.position
    // вода: приводнение = катастрофа (всплеск, без взрыва).
    // v56: зеркало — МЕСТНОЕ: раньше морской порог (y<1 + дно<0.2)
    // не видел «ТИХОЕ» — «ИКАР» ЗАЛЕТАЛ ПОД зеркало 6.5 и падал
    // на ложе «наземным» крашем со взрывом на дне
    const wsU = waterSurfaceAt(p.x, p.z)
    if (wsU !== null && p.y < wsU + 1.0) {
      this.crash(this.riding, player, true)
      return
    }
    if (!this.airborne) {
      // на земле: держим колёса на опоре (узкий порог — под мостом
      // палуба сверху НЕ «подсасывает»); крыша/палуба — считаются
      const fy = this.groundYAt(p.x, p.z, p.y + 0.15)
      if (Math.abs(fy - p.y) > 1.2) {
        // сорвались с обрыва: в полёт
        this.airborne = true
        this.vy = Math.min(0, this.vy)
        return
      }
      p.y = fy
      // столкновение со стеной/домом на разбеге (свой бокс — искл.)
      const r = resolveCollisions(p, 1.0, 1.1, p.y, this.collider)
      if (r.hit && this.speed > 14) { this.crash(this.riding, player, false); return }
      if (r.hit) this.speed *= 0.5
      return
    }
    // ---- в воздухе: рельеф сбоку (врезался в склон/холм) ----
    if (terrainHeight(p.x, p.z) > p.y + 0.65) {
      this.crash(this.riding, player, false)
      return
    }
    // стены/вышки на курсе: выталкивание + жёсткий контакт = краш
    {
      const r = resolveCollisions(p, 1.1, 2.4, p.y, this.collider)
      if (r.hit) {
        if (this.speed > 12) { this.crash(this.riding, player, false); return }
        this.speed *= 0.3
      }
    }
    // касание опоры СНИЗУ ВВЕРХ (fy выше ног ≤ 0.65 — под мостом
    // палуба сверху игнорируется, летим дальше под ней)
    // v52 БАГФИКС «ОТРЫВ УБИВАЛСЯ В ТОН ЖЕ КАДР» (критично для
    // 90+ Гц): на кадре отрыва vy=+1.8, подъём за кадр 1.8·dt;
    // при dt≤11 мс (fps≥90) он МЕНЬШЕ порога 0.02 — «посадка» тут
    // же гасила vy и airborne: дельтаплан прилипал к полосе до
    // конца разбега. Гейт «только при снижении» (vy≤0.01)
    const fy = this.groundYAt(p.x, p.z, p.y)
    if (fy <= p.y + 0.65 && p.y <= fy + 0.02 && this.vy <= 0.01) {
      // v52 БАГФИКС «БЕЗПИЛОТНЫЙ НЕ РАЗБИВАЕТСЯ»: по спеке «без
      // пилота машина планирует и разбивается» — а касание шло по
      // «мягкой посадке» (|vy|<7, без крена, ~21<30 м/с) и оставляло
      // СКОРОСТЬ навсегда → F больше не работает до конца матча
      if (player === null) { this.crash(false, null, false); return }
      const hardVy = this.vy < -TRIKE.landVy
      const badBank = Math.abs(this.bank) > TRIKE.landBank
      const badSpeed = this.speed > TRIKE.landSpeed
      if (hardVy || badBank || badSpeed) {
        this.crash(this.riding, player, false)
        return
      }
      // мягкая посадка: пробежка; жёсткая (но терпимая) — урон пилоту
      if (this.vy < -3.5 && this.riding) {
        this.hooks.onPilotHurt(Math.round(-this.vy * TRIKE.hardDmgK), 'ЖЁСТКАЯ ПОСАДКА')
      }
      this.airborne = false
      this.vy = 0
      this.pitch = 0
      p.y = fy
    }
  }

  private syncPlayer(player: PlayerController) {
    // v261: игрок — НА СИДЕНЬЕ (seatPos со смещением вперёд по курсу),
    // не в центре тележки позади спинки
    this.seatPos(player.pos)
  }

  dispose() {
    this.stopEngine()
    const i = dynamicColliders.indexOf(this.collider)
    if (i >= 0) dynamicColliders.splice(i, 1)
    this.group.parent?.remove(this.group)
    this.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose?.() })
  }
}
