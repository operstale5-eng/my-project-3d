// ============================================================
// v43 «ПОСТУПЬ»: фауна с РЕАЛИСТИЧНОЙ АНИМАЦИЕЙ + ЗАЙЦЫ.
// v47 «СТАЯ»: КОРПУС ПЕРЕСТРОЕН ВПЕРЁД ПО +Z — морда на +Z,
//  хвост на −Z, ноги попарно по Z (±0.38), уши по X. Раньше
//  модель лежала вдоль X, а код движения — по конвенции +Z:
//  зверь ехал БОКОМ (как машина боком), ноги раскрывались
//  вбок относительно корпуса, пастьба задирала голову вверх.
//  Теперь: group.rotation.y = yaw разворачивает морду точно
//  по вектору скорости (sin yaw, cos yaw); наклон шеи/головы —
//  rotation.x (поперечная ось, ПОЛОЖИТЕЛЬНЫЙ = вниз к траве);
//  уши качаются вокруг продольной оси (rotation.z); падение
//  тушей — rotation.z = −π/2 (на бок, а не на нос).
//  ОЛЕНИ: 3 стада (самец с рогами + самки + детёныш);
//    аллюры: ШАГ (4 такта) → РЫСЬ (диагональ) → ГАЛОП (передняя/
//    задняя пара + качание корпуса и подпрыгивание); пастьба с
//    поклёвыванием и «тревожным вскидыванием» головы, хвост-
//    «флаг» при бегстве, подёргивание ушей; детёныш ходит за
//    матерью; плавный разгон/торможение, повороты зависят от
//    скорости, уклон замедляет.
//  КАБАНЫ: 5 одиночек; рысь/бег с «броском» корпуса; пастьба —
//    «рыхление» носом (голова вниз с покачиванием); ТАРАН 22
//    урона (голова низко) с отходом; отход и повтор.
//  ЗАЯЦЫ (v43): 7 особей на лугах; СИДЕТ (уши сканируют),
//    кормление прыжками, бегство ЗИГЗАГОМ прыжками до 9.4 м/с
//    (уши прижаты, корпус в arcs); 30 HP, «Дичь жареная» ×1,
//    килл-фид «ЗАЯЦ».
// Животные не ходят по асфальту (образец цели — вне коридоров
// ROAD_AXES) и не заходят в воду; танцуют по рельефу terrainHeight.
// В_kill-фид попадают как «ОЛЕНЬ»/«КАБАН»/«ЗАЯЦ» — фраг не считается.
// ============================================================
import * as THREE from 'three'
// v239 «ЗИМА»: водоём остаётся препятствием и под льдом (звери ходят
// по terrainHeight — на лёд не выходят), поэтому — летнее зеркало
import { terrainHeight, ROAD_AXES, TOWNS_LAYOUT, resolveCollisions, openWaterSurfaceAt as waterSurfaceAt } from './world'
import { isWinter } from './winter'
import { getGLTFLoader } from './gltfLoaders'
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js'

// v281: кабан УДАЛЁН по репорту юзера (модель boar_anim с Sketchfab снята)
export type AnimalKind = 'deer' | 'elk' | 'fox' | 'hare'   // v249.5 лось — отдельный вид
/** v201: лиса-одиночка: подкрадывается, отрывается зигзагом */
const isFoxLike = (k: AnimalKind): boolean => k === 'fox'
export type AnimalState = 'graze' | 'wander' | 'flee' | 'stalk' | 'retreat' | 'dead'

export interface Animal {
  kind: AnimalKind
  pos: THREE.Vector3
  yaw: number
  hp: number
  maxHp: number
  alive: boolean
  state: AnimalState
  stateT: number
  deadT: number
  target: THREE.Vector3
  home: { x: number; z: number }
  group: THREE.Group
  /** v43: торс — отдельная группа (подпрыгивание/крен не отрывают ноги от земли) */
  torso: THREE.Group
  legs: THREE.Object3D[]
  neck: THREE.Object3D | null
  /** v43: голова кабана (рыхление носом) */
  headPivot: THREE.Object3D | null
  /** v43: хвост-«флаг» оленя */
  tail: THREE.Object3D | null
  ears: THREE.Mesh[]
  /** v43: текущая фаза шага (рад, 1 цикл = 2π) */
  stride: number
  legPhase: number
  /** v43: фактическая скорость (плавный разгон/торможение) */
  speed: number
  scale: number
  chargeCd: number
  /** v51: кулдаун тарана машиной (мс «мясорубки» для фауны — как runHitCd
   * у ботов, v49): без него медленная машина долбила выжившего кабана
   * каждый кадр, а толчок без резолвера заносил тушу в стену */
  hitCd: number
  /** v43: таймер смены состояния (детерминизм — rand только при смене) */
  nextT: number
  /** v43: фаза «голова поднята, осматривается» внутри пастьбы */
  alertT: number
  /** v43: таймер подёргивания ушей + амплитуда */
  earT: number
  earAmp: number
  /** v251 TIME SLICING: до следующего «дальнего» тика (300-800 м от
   *  игрока зверь обновляется раз в 1.5 с; дальше 800 м — заморожен) */
  __sleep?: number
  /** v43: детёныш следует за матерью */
  mother: Animal | null
  /** v43: заячий зигзаг */
  zigT: number
  zigDir: number
  legPhase0: number
  /** v200: HQ-модель (GLB) — микшер с анимациями Walk/Trot/… */
  mixer: THREE.AnimationMixer | null
  /** v297: микшер застыл (клип Death доигрался — обновления больше не нужны) */
  mixerDead: boolean
  /** v200: клипы по состоянию (idle/walk/trot/gallop/eat/death) */
  clips: Record<string, THREE.AnimationAction>
  /** v200: текущее проигрываемое имя клипа (для смены crossfade) */
  curClip: string
  /** v239 «ЗИМА»: путь с последнего следа и чередование ног (лево/право) */
  trackAcc?: number
  trackSide?: number
}

/** точки стада (сеточный отбор v42: h≥4, вне городов/дорог).
 *  v49 «ВЕЕР»: ОХОТНИЧИЙ ТЕАТР — стада привязаны к лугам ПОД
 *  вышками v11: с настила видно пасущееся стадо в 65–120 м,
 *  выстрел с высоты 5 м не распугивает округу. Точки проверены
 *  скриптом v49_probe5 (сухо ±12 м, вне radius+25 городов) */
const DEER_HERDS: { x: number; z: number }[] = [
  { x: -600, z: -80 },  // лес северо-западного полуострова (за Маяком)
  { x: -90, z: -300 },  // v49: луг под вышкой (-150,-325) — 65 м
  { x: 190, z: -45 },   // v49: восточный луг под вышкой (200,75) — 120 м (запас 16 м от r+25 Щита при життере ±9)
  { x: 60, z: 560 },   // v54: южный луг над Тюрьмой (было (40,400) —
                        // западное стадо накрыл НЕФТЕПРОМЫСЕЛ «ВЫМПЕЛ»
                        // r+25; вышка (0,500) — 85 м, театр охоты сохранён)
]
/** v249.5 (51.1): лосиное стадо — ОТДЕЛЬНЫЙ вид (не замена оленям):
 *  северо-западный лес у Маяка (геройское стадо, 6 особей) и южный
 *  луг над Тюрьмой (4 особи). Точки — те же луга, что у оленей,
 *  сдвинуты на 80-100 м, чтобы стада не смешивались. */
const ELK_HERDS: { x: number; z: number; n: number }[] = [
  { x: -520, z: -140, n: 6 },  // лес за Маяком (оленьи точки -600,-80 — сдвиг 100 м)
  { x: 140, z: 480, n: 4 },    // южный луг (оленье стадо 60,560 — сдвиг 90 м)
]
/** кабаны-одиночки */
const FOX_SPOTS: { x: number; z: number }[] = [
  // v59: точка (-580,120) накрыта СВАЛКОЙ «ОТВАЛ» (r+25=55,
  // было 39 м) — кабан «в городе» (test_v49 красный). Сдвиг на
  // (+22,+18): 62 м от свалки, сухой лес 5.6 — зонд v59_probe_boar
  { x: -558, z: 138 },  // юго-западный прибрежный лес
  // v56 БАГФИКС «кабан на дне «ТИХОГО»»: точка (-120,160) — d≈0.47
  // эллипса чаши, ГЛУБОКАЯ вода: кабан спавнился на ложе 2.5 и
  // БЕСКОНЕЧНО КРУТИЛСЯ на месте (каждый микрошаг — вода, поворот;
  // хит-сферы на 4 м под водой, добыть нельзя). Сдвиг на сухую
  // рощу к северо-западному берегу (+ 67 м от центра ГЭС — вне
  // r+25 навигационного круга локации, test_v49) + фильтр воды
  { x: -160, z: 155 },  // роща над северо-западным берегом «ТИХОГО»
  { x: 140, z: 80 },    // высокий восточный склон (29 м)
  { x: 100, z: -300 },  // северо-восточный берег пролива
  { x: 20, z: -420 },   // северные леса под Ветропарком
  { x: -200, z: -330 }, // v49: кабанья тропа у вышки (-150,-325) — 60 м
]
// v281: BOAR_SPOTS удалён вместе с кабаном (репорт юзера)
/** v43: зайцы — луга/опушки (ближе к людям, чем олени); точки
 *  отобраны сеткой: h≥2.5, вне городов (r+25), вне полотна (≥7 м),
 *  окно ±10 м сухое (заяц прыгает вокруг дома) */
const HARE_SPOTS: { x: number; z: number }[] = [
  { x: -135, z: -60 },   // луг у Лугового
  { x: -45, z: 135 },    // поля к Ферме Заречье
  { x: 120, z: 245 },    // парк санатория «СОСНОВЫЙ»
  { x: -15, z: 355 },    // луговина у разъезда «ПОЛДЕНЬ»
  { x: -640, z: -60 },   // западный луг перед Маяком «РУМБ»
  { x: 235, z: 130 },    // восточное нагорье к Железногорску
  { x: -310, z: -40 },   // гребень меж Луговым и карьером «ГЛУБИНЫЙ»
]

const DEER_COLORS = { body: 0x8a6a44, belly: 0xa89070, head: 0x7a5a38, antler: 0x6a5232 }
const FOX_COLORS = { body: 0x9a5a2c, head: 0x8a4a24, tusk: 0xd8d0c0 }
const HARE_COLORS = { body: 0x9a8a72, belly: 0xc8beb0, ear: 0x8a7a64, tail: 0xe8e4dc }

// ---------- v43: аллюры ----------
// фазы ног (FL, FR, HL, HR) — доля цикла; амплитуда; частота (цикл/с)
interface GaitSpec { phases: [number, number, number, number]; amp: number; freq: number }
function gaitFor(kind: AnimalKind, speed: number): GaitSpec {
  if (kind === 'deer' || kind === 'elk') {
    if (speed < 2.4) return { phases: [0, 0.5, 0.25, 0.75], amp: 0.45, freq: 1.35 }   // шаг: 4 такта
    if (speed < 5.4) return { phases: [0, 0.5, 0.5, 0], amp: 0.62, freq: 2.1 }        // рысь: диагональ
    return { phases: [0.12, 0, 0.5, 0.62], amp: 0.78, freq: 2.8 }                     // галоп: пары (v47: 0.95→0.78 — «шпагат» VLM)
  }
  if (isFoxLike(kind)) {
    if (speed < 2.0) return { phases: [0, 0.5, 0.5, 0], amp: 0.5, freq: 1.5 }          // рысца
    if (speed < 5.6) return { phases: [0, 0.5, 0.5, 0], amp: 0.66, freq: 2.3 }         // рысь
    return { phases: [0.1, 0, 0.5, 0.6], amp: 0.74, freq: 2.9 }                        // «бросок» (v47: 0.9→0.74)
  }
  // заяц: прыжки — задние вместе, передние вместе (полупериод)
  return { phases: [0.5, 0.5, 0, 0], amp: speed > 3 ? 1.1 : 0.7, freq: speed > 3 ? 3.1 : 1.6 }
}

export class FaunaSystem {
  animals: Animal[] = []
  private scene: THREE.Scene
  private rand: () => number
  /** урон игроку от тарана кабана (пробрасывается в game.ts) */
  onPlayerDamaged: ((dmg: number, dirX: number, dirZ: number, attacker: string) => void) | null = null
  /** v239 «ЗИМА»: след зверя на снегу — side ±1 (чередование ног) */
  onTrack: ((a: Animal, side: number) => void) | null = null

  private mats: Record<string, THREE.MeshLambertMaterial> = {}
  private legGeo: THREE.BufferGeometry
  private deerLegGeo: THREE.BufferGeometry
  private hareLegGeo: THREE.BufferGeometry
  private hareArmGeo: THREE.BufferGeometry

  // ---------- v200: HQ-ПРОТОТИПЫ (Sketchfab CC-BY) ----------
  // elk_hq: Realistic Animated Elk (7.9К трис, 53 АНИМАЦИИ — Walk/
  // Trot/Gallop/Eating/Death…); boar_hq: Low Poly Wild Boar (2.3К);
  // hare_hq: Animated Holland Lop (5 анимаций). Прототип грузится
  // один раз, животные — клоны через SkeletonUtils (кожа/кости не
  // делятся). До загрузки/при ошибке — прежние процедурные боксы.
  private hqProto: Partial<Record<AnimalKind, { root: THREE.Group; clips: THREE.AnimationClip[] }>> = {}
  private hqRequested = false
  requestHQ() {
    if (this.hqRequested) return
    this.hqRequested = true
    const FILES: [AnimalKind, string][] = [
      // v263 (репорт: «почему у оленей нет нашей высококачественной
      // модели»): вид 'deer' получает HQ-модель — elk_hq.glb (рогатый
      // олень; масштаб ниже, чем у лося — deer меньше). Процедурное
      // тело v43 остаётся фоллбэком до загрузки
      ['deer', '/models/fauna/elk_hq.glb'],
      // v249.5 (51.1): elk — отдельный вид, тот же GLB крупнее
      ['elk', '/models/fauna/elk_hq.glb'],
      ['fox', '/models/fauna/fox_hq.glb'],
      ['hare', '/models/fauna/hare_hq.glb'],
    ]
    for (const [kind, file] of FILES) {
      getGLTFLoader().load(file, g => {
        try {
          const root = g.scene
          // нормализация: репивот (низ в 0, центр в 0), вперёд +Z
          const box = new THREE.Box3().setFromObject(root)
          const size = box.getSize(new THREE.Vector3())
          const c = box.getCenter(new THREE.Vector3())
          root.position.set(-c.x, -box.min.y, -c.z)
          const wrap = new THREE.Group()
          wrap.add(root)
          // масштаб к игровой высоте вида: олень ~1.9 м в холке,
          // кабан ~0.9, заяц ~0.4 (по box.size.y прототипа)
          const targetH = kind === 'elk' ? 2.35 : kind === 'deer' ? 1.9 : kind === 'fox' ? 0.55 : 0.42
          wrap.scale.setScalar(targetH / Math.max(0.01, size.y))
          wrap.updateMatrixWorld(true)
          this.hqProto[kind] = { root: wrap, clips: g.animations }
          // v249 «ЗАЯЦ БЕЖИТ» (выбор 53.1): hare_hq не имеет RUN-клипа
          // (idle/walk/lookaround/eat/death). Hare (animated) SF несёт
          // run/walk — вливаем недостающие слоты в прототип hare
          if (kind === 'hare') {
            getGLTFLoader().load('/models/fauna/hare_anim.glb', g2 => {
              try {
                const p2 = this.hqProto['hare']
                if (!p2) return
                for (const c of g2.animations || []) {
                  const nm = (c.name || '').toLowerCase()
                  const slot = nm.includes('run') ? 'run' : nm.includes('walk') ? 'walk2' : null
                  if (slot === 'run' && !p2.clips.some(x => (x.name || '').toLowerCase().includes('run'))) {
                    p2.clips.push(c)
                    console.log('[fauna] v249 заяц: RUN-клип добавлен из hare_anim')
                  }
                }
              } catch { /* необязательно */ }
            }, undefined, () => { /* файл необязателен */ })
          }
          console.log('[fauna] v200 HQ-прототип готов:', kind, '| анимаций:', g.animations.length)
          // заменить уже заспавненных процедурных на HQ
          this.retrofitHQ(kind)
        } catch (e) {
          console.warn('[fauna] v200 HQ-прототип сломан:', kind, e)
        }
      }, undefined, () => { /* сеть/файл — живём с процедурными */ })
    }
  }
  /** пересадить HQ-модель уже существующим процедурным животным */
  private retrofitHQ(kind: AnimalKind) {
    let n = 0
    for (const a of this.animals) {
      if (a.kind !== kind || !a.alive) continue
      if (this.attachHQ(a)) n++
    }
    if (n) console.log('[fauna] v200 retrofit HQ:', kind, n, 'особей')
  }
  /** пересобрать модель животного на HQ-прототип (клоны костей) */
  private attachHQ(a: Animal): boolean {
    const proto = this.hqProto[a.kind]
    if (!proto) return false
    // выкинуть старую процедурную модель (torso с детьми)
    for (const child of [...a.group.children]) a.group.remove(child)
    const inst = skeletonClone(proto.root)
    inst.traverse(o => {
      const m = o as THREE.Mesh
      if ((m as unknown as { isMesh?: boolean }).isMesh) {
        m.castShadow = true
        // v296 «КУЛЛИНГ ЗВЕРЯ»: раньше frustumCulled=false (у скелетных
        // мешей сфера bind-позы врёт — зверь «пропадал» при повороте).
        // Но из-за этого 7-10 мешей каждого HQ-зверя рисовались в КАЖДОМ
        // кадре, каким бы боком он ни стоял (замер: ~160К трис фауны
        // в каждом повороте камеры). Лазейка: сфера bind-позы ЧЕСТНАЯ,
        // просто анимация выходит за её пределы — раздуваем с запасом
        // ×3.5 (бег/прыжок не растягивают модель втрое), кулл включаем:
        // зверь за спиной больше не рисуется, «пропаданий» не будет —
        // запас перекрывает любую позу клипов, включая прыжок зайца
        // и «смерть» (зверь ложится, а не растягивается).
        m.frustumCulled = true
        if (m.geometry && m.geometry.boundingSphere === null) m.geometry.computeBoundingSphere()
        if (m.geometry && m.geometry.boundingSphere) {
          const bs = m.geometry.boundingSphere
          // меш — SkinnedMesh: сфера живёт на нём (three учитывает
          // object.boundingSphere у скелетных, иначе bind-поза врёт)
          const sm = m as unknown as { boundingSphere?: THREE.Sphere }
          sm.boundingSphere = bs.clone()
          sm.boundingSphere.radius = Math.max(bs.radius * 3.5, 2)
        }
      }
    })
    a.group.add(inst)
    // ноги процедурной анимации больше не трогаем (клипы внутри)
    a.legs.length = 0
    a.neck = null
    a.headPivot = null
    a.tail = null
    a.ears.length = 0
    // микшер + клипы по именам (частичные совпадения)
    a.mixer = new THREE.AnimationMixer(inst)
    a.mixerDead = false   // v297: новый микшер — живой (застыть может только после Death)
    a.clips = {}
    const find = (...needles: string[]) => proto.clips.find(c =>
      needles.some(nd => (c.name || '').toLowerCase().includes(nd)))
    const clipMap: [string, string[]][] = [
      ['eat',   ['eating', 'eat', 'graze', 'grazing']],
      ['idle',  ['idle', 'standing', 'stand', 'default']],
      ['walk',  ['walk', 'walking', 'foxx', 'default']],
      ['trot',  ['trot', 'run', 'running', 'gallop', 'jump', 'hop', 'foxx']],
      ['death', ['death', 'dead', 'die', 'lying']],
    ]
    for (const [slot, needles] of clipMap) {
      const c = find(...needles)
      if (c) {
        const act = a.mixer.clipAction(c)
        act.enabled = true
        a.clips[slot] = act
      }
    }
    a.curClip = ''
    // начальная поза
    this.playClip(a, 'eat')
    return true
  }
  /** переключить клип с кроссфейдом 0.25с (одна и та же — ничего) */
  private playClip(a: Animal, slot: string) {
    const act = a.clips[slot]
    if (!act || a.curClip === slot) return
    const prev = a.clips[a.curClip]
    act.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(0.25).play()
    if (prev) prev.fadeOut(0.25)
    a.curClip = slot
  }

  constructor(scene: THREE.Scene, rand: () => number) {
    this.scene = scene
    this.rand = rand
    for (const [k, c] of Object.entries({ ...DEER_COLORS, ...FOX_COLORS, ...HARE_COLORS })) {
      this.mats[k] = new THREE.MeshLambertMaterial({ color: c })
    }
    // ноги: тонкий бокс с пивотом ВВЕРХУ (анатомичная точка качания)
    const mkLeg = (len: number, w: number) => {
      const g = new THREE.BoxGeometry(w, len, w)
      g.translate(0, -len / 2, 0)
      return g
    }
    this.deerLegGeo = mkLeg(0.95, 0.09)
    this.legGeo = mkLeg(0.55, 0.11)
    this.hareLegGeo = mkLeg(0.34, 0.07)   // задние лапы
    this.hareArmGeo = mkLeg(0.18, 0.045)  // передние лапки

    for (const h of DEER_HERDS) {
      const n = 4
      const herd: Animal[] = []
      for (let i = 0; i < n; i++) {
        const isBuck = i === 0
        const isFawn = i === n - 1
        herd.push(this.spawn('deer', h.x + (rand() - 0.5) * 18, h.z + (rand() - 0.5) * 18, isBuck, isFawn))
      }
      // v43: детёнык ходит за «матерью» — первая самка стада
      const fawn = herd[3]
      const mother = herd[1]
      if (fawn && mother) fawn.mother = mother
    }
    // v249.5: лоси — отдельным видом, стадами у Маяка и на южном лугу
    for (const h of ELK_HERDS) {
      const herd: Animal[] = []
      for (let i = 0; i < h.n; i++) {
        const isBuck = i === 0
        const isFawn = false            // лосята не спавним: вид редкий, Hero-стадо
        herd.push(this.spawn('elk', h.x + (rand() - 0.5) * 22, h.z + (rand() - 0.5) * 22, isBuck, isFawn))
      }
      const fawn = herd[herd.length - 1]
      const mother = herd[1]
      if (fawn && mother) fawn.mother = mother
    }
    for (const b of FOX_SPOTS) {
      // v56: ретраи от воды (как у зайцев — джиттер ±5 может
      // закинуть в чашу у берега)
      // v59 БАГФИКС «кабан-нимф»: после 6 неудачных ретраев спавн
      // шёл ВСЁ РАВНО (джиттер мог снова попасть в воду) — теперь
      // фолбэк на центр спота (он сухой по построению), а если мокр
      // и он — спот пропускается (один кабан реже — лучше, чем
      // «кабан на дне «ТИХОГО»»)
      let x = b.x + (rand() - 0.5) * 10, z = b.z + (rand() - 0.5) * 10
      for (let tries = 0; tries < 6 && waterSurfaceAt(x, z) !== null; tries++) {
        x = b.x + (rand() - 0.5) * 10
        z = b.z + (rand() - 0.5) * 10
      }
      if (waterSurfaceAt(x, z) !== null) {
        if (waterSurfaceAt(b.x, b.z) === null) { x = b.x; z = b.z }
        else continue
      }
      // v201: ЛИСА вместо кабана (репорт: «кабан не нужен, скачай
      // вместо него кого-то другого»). Поведение: одиночная,
      // крадётся (stalk), от игрока убегает зигзагом.
      // v203 «добавь лису снова»: по 2 особи на точку (была 1) —
      // в паре видно их чаще, охота живее
      this.spawn('fox', x, z, false, false)
      this.spawn('fox', x + 6 + rand() * 8, z + (rand() - 0.5) * 10, false, false)
    }
    for (const h of HARE_SPOTS) {
      // джиттер ±14 может закинуть на полотно/в воду — до 6 ретраев
      let x = h.x + (rand() - 0.5) * 14, z = h.z + (rand() - 0.5) * 14
      for (let tries = 0; tries < 6 && !this.spawnOk(x, z); tries++) {
        x = h.x + (rand() - 0.5) * 14
        z = h.z + (rand() - 0.5) * 14
      }
      this.spawn('hare', x, z, false, false)
    }
  }

  /** v43: точка спавна зайца — суша (h≥2), вне городов (r+25), вне полотна (≥7)
   *  v55 «ПРИЛИВ»: + вне воды — дно «ТИХОГО» 2.5 м проходит старый
   *  порог, звери спавнились бы ПОД зеркалом озера */
  private spawnOk(x: number, z: number): boolean {
    if (terrainHeight(x, z) < 2) return false
    if (waterSurfaceAt(x, z) !== null) return false
    for (const t of TOWNS_LAYOUT) {
      if (Math.hypot(x - t.x, z - t.z) < t.radius + 25) return false
    }
    for (const rd of ROAD_AXES) {
      if (distToAxis(x, z, rd) < 7) return false
    }
    return true
  }

  // ---------- порождение ----------
  private spawn(kind: AnimalKind, x: number, z: number, buck: boolean, fawn: boolean) {
    const g = new THREE.Group()
    const torso = new THREE.Group()
    g.add(torso)
    const legs: THREE.Object3D[] = []
    const ears: THREE.Mesh[] = []
    let neck: THREE.Object3D | null = null
    let headPivot: THREE.Object3D | null = null
    let tail: THREE.Object3D | null = null
    const s = kind === 'elk' ? (buck ? 1.44 : 1.22)
      : kind === 'deer' ? (fawn ? 0.55 : buck ? 1.12 : 0.95)
      : kind === 'fox' ? 0.9 : (fawn ? 0.75 : 0.95)

    if (kind === 'deer' || kind === 'elk') {
      // v47: геометрия ВПЕРЁД ПО +Z (длина по Z, ширина по X)
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 1.05), this.mats.body)
      body.position.y = 0.92
      body.castShadow = true
      torso.add(body)
      const belly = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.7), this.mats.belly)
      belly.position.y = 0.66
      torso.add(belly)
      // v43: хвост-«флаг» на пивоте (при бегстве поднимается)
      tail = new THREE.Group()
      tail.position.set(0, 1.06, -0.56)
      const tailM = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.14), this.mats.belly)
      tailM.position.set(0, -0.08, -0.03)
      tail.add(tailM)
      torso.add(tail)
      // шея+голова: пивот у плеч — при пастьбе голова вниз
      // (v47: шея удлинена 0.5→0.58 — морда достаёт до травы)
      neck = new THREE.Group()
      neck.position.set(0, 1.16, 0.52)
      const neckM = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.58), this.mats.body)
      neckM.position.set(0, 0.1, 0.25)
      neck.add(neckM)
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.2, 0.3), this.mats.head)
      head.position.set(0, 0.18, 0.58)
      neck.add(head)
      for (const sgn of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.05), this.mats.head)
        ear.position.set(sgn * 0.09, 0.3, 0.5)
        ear.rotation.z = -sgn * 0.5
        neck.add(ear)
        ears.push(ear)
      }
      if (buck) {
        // рога: две «короны» по 3 отростка
        const antMat = this.mats.antler
        for (const sgn of [-1, 1]) {
          const main = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), antMat)
          main.position.set(sgn * 0.08, 0.52, 0.48)
          main.rotation.x = 0.25
          neck.add(main)
          for (let k = 0; k < 3; k++) {
            const tine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.04), antMat)
            tine.position.set(sgn * (0.08 + 0.02), 0.52 + 0.06 + k * 0.06, 0.48 - 0.08 - k * 0.06)
            tine.rotation.x = 0.9 - k * 0.35
            neck.add(tine)
          }
        }
      }
      torso.add(neck)
      for (const [dx, dz] of [[0.16, 0.38], [-0.16, 0.38], [0.16, -0.38], [-0.16, -0.38]]) {
        const leg = new THREE.Mesh(this.deerLegGeo, this.mats.head)
        leg.position.set(dx, 0.95, dz)
        g.add(leg)
        legs.push(leg)
      }
    } else if (isFoxLike(kind)) {
      // v201: ЛИСА (fallback-геометрия до загрузки fox_hq.glb) —
      // стройная, рыжая, пышный хвост-метёлка, острые уши
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.85), this.mats.body)
      body.position.y = 0.42
      body.castShadow = true
      torso.add(body)
      const belly = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.6), this.mats.belly)
      belly.position.y = 0.28
      torso.add(belly)
      headPivot = new THREE.Group()
      headPivot.position.set(0, 0.5, 0.38)
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.3), this.mats.head)
      head.position.set(0, 0.02, 0.1)
      headPivot.add(head)
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.18), this.mats.head)
      snout.position.set(0, -0.04, 0.3)
      headPivot.add(snout)
      for (const sgn of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.03), this.mats.head)
        ear.position.set(sgn * 0.08, 0.18, 0.06)
        ear.rotation.z = -sgn * 0.25
        headPivot.add(ear)
        ears.push(ear)
      }
      torso.add(headPivot)
      // хвост-метёлка (пышный, с белым кончиком) — во внешний
      // tail (Animal.tail): машет при бегстве, как флаг оленя
      const foxT = new THREE.Group()
      foxT.position.set(0, 0.5, -0.42)
      const tailM = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.55), this.mats.body)
      tailM.position.set(0, 0.04, -0.24)
      tailM.rotation.x = 0.35
      foxT.add(tailM)
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.14), this.mats.tail)
      tip.position.set(0, 0.1, -0.48)
      foxT.add(tip)
      torso.add(foxT)
      tail = foxT
      for (const [dx, dz] of [[0.12, 0.3], [-0.12, 0.3], [0.12, -0.3], [-0.12, -0.3]]) {
        const leg = new THREE.Mesh(this.hareLegGeo, this.mats.head)
        leg.position.set(dx, 0.42, dz)
        g.add(leg)
        legs.push(leg)
      }
    } else {
      // v43: ЗАЯЦ — компактный корпус, длинные уши на пивотах,
      // мощные задние лапы, белый «помпон» (v47: вперёд по +Z)
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.46), this.mats.body)
      body.position.y = 0.3
      body.castShadow = true
      torso.add(body)
      const belly = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.3), this.mats.belly)
      belly.position.y = 0.18
      torso.add(belly)
      headPivot = new THREE.Group()
      headPivot.position.set(0, 0.4, 0.24)
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), this.mats.body)
      head.position.set(0, 0.02, 0.06)
      headPivot.add(head)
      for (const sgn of [-1, 1]) {
        // уши на пивотах: сканируют/прижимаются при бегстве
        const earPiv = new THREE.Group()
        earPiv.position.set(sgn * 0.055, 0.1, 0.0)
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.045), this.mats.ear)
        ear.position.set(0, 0.14, 0)
        earPiv.add(ear)
        earPiv.rotation.z = -sgn * 0.18
        headPivot.add(earPiv)
        ears.push(earPiv as unknown as THREE.Mesh)
      }
      torso.add(headPivot)
      // хвост-помпон
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), this.mats.tail)
      pom.position.set(0, 0.32, -0.24)
      torso.add(pom)
      // задние лапы (мощные) + передние лапки
      for (const [dx, dz] of [[0.1, -0.1], [-0.1, -0.1]]) {
        const leg = new THREE.Mesh(this.hareLegGeo, this.mats.body)
        leg.position.set(dx, 0.34, dz)
        g.add(leg)
        legs.push(leg)
      }
      for (const [dx, dz] of [[0.07, 0.14], [-0.07, 0.14]]) {
        const leg = new THREE.Mesh(this.hareArmGeo, this.mats.body)
        leg.position.set(dx, 0.2, dz)
        g.add(leg)
        legs.push(leg)
      }
    }

    g.scale.setScalar(s)
    g.position.set(x, terrainHeight(x, z), z)
    g.rotation.y = this.rand() * Math.PI * 2
    this.scene.add(g)

    const animal: Animal = {
      kind,
      pos: g.position.clone(),
      yaw: g.rotation.y,
      hp: kind === 'elk' ? 110 : kind === 'deer' ? 70 : kind === 'fox' ? 45 : 30,
      maxHp: kind === 'elk' ? 110 : kind === 'deer' ? 70 : kind === 'fox' ? 45 : 30,
      alive: true,
      state: 'graze',
      stateT: 0,
      deadT: 0,
      target: new THREE.Vector3(x, 0, z),
      home: { x, z },
      group: g,
      torso,
      legs,
      neck,
      headPivot,
      tail,
      ears,
      stride: this.rand() * Math.PI * 2,
      legPhase: 0,
      speed: 0,
      scale: s,
      chargeCd: 0,
      hitCd: 0, // v51: кулдаун тарана (см. интерфейс)
      nextT: 2 + this.rand() * 6,
      alertT: 0,
      earT: 1 + this.rand() * 4,
      earAmp: 0,
      mother: null,
      zigT: 0,
      zigDir: this.rand() < 0.5 ? -1 : 1,
      legPhase0: this.rand() * Math.PI * 2,
      mixer: null,
      mixerDead: false,
      clips: {},
      curClip: '',
    }
    // v200: HQ-модель если прототип уже готов (иначе процедурная
    // доедет retrofitHQ-ом после загрузки GLB)
    this.attachHQ(animal)
    this.animals.push(animal)
    return animal
  }

  // ---------- пуля/стрела ищет животное (сферы, как у ботов) ----------
  raycastHit(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { animal: Animal; dist: number; head: boolean } | null {
    let best: { animal: Animal; dist: number; head: boolean } | null = null
    for (const a of this.animals) {
      if (!a.alive) continue
      // v272: дальность — по оружию, не хардкод 160 (снайперские 300+ м
      // проходили сквозь животных за 160-м)
      const md = Math.max(maxDist, 160)
      if (a.pos.distanceToSquared(origin) > md * md) continue
      // v272 БАГФИКС (аудит): elk выпал из hit-сфер (достался дефолт
      // 0.3/0.32 — сфера тела висела на ~0.4 м при росте 2.35 м):
      // верхние 2/3 туши не регистрировали попадания, лося почти
      // нельзя было добыть прицеливанием по корпусу. Пропорции —
      // как у оленя (47%/76% роста, rB ~1/3 роста), масштаб 2.35 м.
      const isElk = a.kind === 'elk'
      const bodyY = isElk ? 1.1 * a.scale : a.kind === 'deer' ? 0.9 * a.scale : isFoxLike(a.kind) ? 0.5 * a.scale : 0.3 * a.scale
      const headY = isElk ? 1.75 * a.scale : a.kind === 'deer' ? 1.45 * a.scale : isFoxLike(a.kind) ? 0.75 * a.scale : 0.5 * a.scale
      const bodyC = new THREE.Vector3(a.pos.x, a.pos.y + bodyY, a.pos.z)
      const headC = new THREE.Vector3(a.pos.x, a.pos.y + headY, a.pos.z)
      const rB = (isElk ? 0.75 : a.kind === 'deer' ? 0.62 : isFoxLike(a.kind) ? 0.45 : 0.32) * a.scale
      const rH = (a.kind === 'hare' ? 0.16 : 0.24) * a.scale
      // сфера тела (вытянутая — 2 сферы вдоль корпуса)
      let dist = -1, head = false
      for (const [c, r, isHead] of [[bodyC, rB, false], [headC, rH, true], [
        new THREE.Vector3(a.pos.x - Math.sin(a.yaw) * 0.4 * a.scale, a.pos.y + bodyY, a.pos.z - Math.cos(a.yaw) * 0.4 * a.scale), rB * 0.8, false,
      ]] as [THREE.Vector3, number, boolean][]) {
        const t = raySphereLocal(origin, dir, c, r)
        if (t >= 0 && t < maxDist && (dist < 0 || t < dist)) { dist = t; head = isHead }
      }
      if (dist >= 0 && (!best || dist < best.dist)) best = { animal: a, dist, head }
    }
    return best
  }

  /** урон животному; смерть → «туша» (лежит на боку) */
  damage(a: Animal, dmg: number): { killed: boolean; actual: number } {
    if (!a.alive) return { killed: false, actual: 0 }
    const actual = Math.min(a.hp, dmg)
    a.hp -= dmg
    if (a.hp <= 0) {
      a.alive = false
      a.state = 'dead'
      a.deadT = 0
      // падение на бок (анимация в update)
      return { killed: true, actual }
    }
    // раненое животное: олень/заяц бежит, кабан — таранит обидчика
    // v201: лиса не таранит — раненая уходит в отрыв зигзагом
    if (isFoxLike(a.kind)) { a.state = 'flee'; a.stateT = 0; a.zigT = 0 }
    else { a.state = 'flee'; a.stateT = 0 }
    return { killed: false, actual }
  }

  /** выстрел/взрыв рядом — вся фауна в радиусе настораживается */
  alert(x: number, z: number) {
    for (const a of this.animals) {
      if (!a.alive) continue
      const d = Math.hypot(a.pos.x - x, a.pos.z - z)
      if (a.kind === 'deer' && d < 130) { a.state = 'flee'; a.stateT = 0 }
      else if (a.kind === 'hare' && d < 70) { a.state = 'flee'; a.stateT = 0; a.zigT = 0 }
      else if (isFoxLike(a.kind) && d < 90 && a.state !== 'stalk') { a.state = 'retreat'; a.stateT = 0 }
    }
  }

  // ---------- цель блуждания: суша, вне полотна и городов ----------
  private sampleTarget(a: Animal): THREE.Vector3 {
    const roam = a.kind === 'hare' ? 10 + this.rand() * 20 : 14 + this.rand() * 34
    for (let i = 0; i < 8; i++) {
      const ang = this.rand() * Math.PI * 2
      const r = roam
      const x = a.home.x + Math.cos(ang) * r
      const z = a.home.z + Math.sin(ang) * r
      if (terrainHeight(x, z) < 2) continue
      // v55: точка пастьбы — не в воде «ТИХОГО»
      if (waterSurfaceAt(x, z) !== null) continue
      let bad = false
      // зайцы держатся к людям ближе, чем олени
      const townPad = a.kind === 'hare' ? 8 : 25
      for (const t of TOWNS_LAYOUT) {
        if (Math.hypot(x - t.x, z - t.z) < t.radius + townPad) { bad = true; break }
      }
      if (bad) continue
      for (const rd of ROAD_AXES) {
        if (distToAxis(x, z, rd) < 7) { bad = true; break }
      }
      if (bad) continue
      return new THREE.Vector3(x, 0, z)
    }
    return new THREE.Vector3(a.home.x, 0, a.home.z)
  }

  // ---------- основной цикл ----------
  update(dt: number, playerPos: THREE.Vector3, playerAlive: boolean, playerVulnerable: boolean) {
    // v251 «TIME SLICING» (репорт юзера: «нагружает ли то, что игрок
    // не видит»): фауна за туманом не видна (видимость 250-950 м),
    // поэтому: дальше 800 м — зверь «заморожен» (полный скип, невидим),
    // 300-800 м — тик раз в 1.5 с с двойным dt (движение крупными
    // шагами, глазом не различить — за туманом), ближе 300 м —
    // каждый кадр как раньше. Убитые туши не замораживаем: игрок мог
    // подойти к недавно сражённому зверю (лут, анимация падения).
    const distA = (x: number, z: number) => Math.hypot(x - playerPos.x, z - playerPos.z)
    for (const a of this.animals) {
      let adt = dt
      if (a.alive && a.hitCd <= 0 && a.chargeCd <= 0) {
        const d = distA(a.pos.x, a.pos.z)
        if (d > 800) { a.group.visible = false; a.__sleep = 0; continue }
        a.group.visible = true
        if (d > 300) {
          a.__sleep = (a.__sleep ?? 0) - dt
          if (a.__sleep > 0) continue
          a.__sleep = 1.5
          adt = dt * 2   // шаг «раз в 1.5 с»: скорость сохранена
        }
      }
      // туша: 20 с «свежая» (лут уже выпал), потом истаивает
      if (!a.alive) {
        a.deadT += dt
        // v200: HQ-труп — клип death (у elk/hare есть) + тик микшера;
        // без клипа — прежний поворот на бок
        if (a.mixer) {
          a.mixer.update(dt)
          if (a.clips['death']) this.playClip(a, 'death')
          else {
            const fall = Math.min(1, a.deadT / 0.45)
            const ease = 1 - Math.pow(1 - fall, 3)
            a.group.rotation.z = -Math.PI / 2 * ease
            a.group.position.y = a.pos.y + 0.15 * ease
          }
          if (a.deadT > 20) a.group.visible = a.deadT < 26 ? (Math.floor(a.deadT * 6) % 2 === 0) : false
          continue
        }
        const fall = Math.min(1, a.deadT / 0.45)
        // v43: падение с «отскоком» и расслабленными ногами
        const ease = 1 - Math.pow(1 - fall, 3)
        a.group.rotation.z = -Math.PI / 2 * ease
        a.group.position.y = a.pos.y + 0.15 * ease
        for (const leg of a.legs) leg.rotation.x *= Math.max(0, 1 - dt * 6)
        if (a.neck) a.neck.rotation.x += (0.35 - a.neck.rotation.x) * Math.min(1, dt * 5)
        if (a.deadT > 20) a.group.visible = a.deadT < 26 ? (Math.floor(a.deadT * 6) % 2 === 0) : false
        continue
      }

      const distP = Math.hypot(a.pos.x - playerPos.x, a.pos.z - playerPos.z)
      const speedRun = a.kind === 'deer' ? 8.6 : isFoxLike(a.kind) ? 9.0 : 9.4
      const speedWalk = a.kind === 'deer' ? 1.5 : isFoxLike(a.kind) ? 1.3 : 0.9

      // --- страх/агрессия ---
      if (a.kind === 'deer') {
        if (playerAlive && distP < 26 && a.state !== 'flee') { a.state = 'flee'; a.stateT = 0 }
        // v43: детёнык повторяет панику матери
        if (a.mother && a.mother.state === 'flee' && a.state !== 'flee') { a.state = 'flee'; a.stateT = 0 }
      } else if (a.kind === 'hare') {
        if (playerAlive && distP < 15 && a.state !== 'flee') { a.state = 'flee'; a.stateT = 0; a.zigT = 0 }
      } else if (isFoxLike(a.kind)) {
        // v201: лиса ЛЮБОПЫТНА (как у домов на скрине юзера): при 8-25 м
        // замирает и смотрит (stalk), ближе 8 м — уходит в отрыв
        if (playerAlive && distP < 25 && distP > 8 && a.state !== 'flee' && a.chargeCd <= 0) {
          a.state = 'stalk'; a.stateT = 0
        } else if (playerAlive && distP <= 8 && a.state !== 'flee') {
          a.state = 'flee'; a.stateT = 0; a.zigT = 0
        }
      }

      a.stateT += adt
      if (a.chargeCd > 0) a.chargeCd -= adt
      if (a.hitCd > 0) a.hitCd -= adt // v51: кулдаун тарана (см. интерфейс)
      if (a.earT > 0) a.earT -= adt
      else { a.earT = 1.5 + this.rand() * 4; a.earAmp = (this.rand() - 0.5) * 0.55 }

      let speedTgt = 0
      let tgt: THREE.Vector3 | null = null
      // v43: желаемая скорость (плавный разгон в конце цикла)
      switch (a.state) {
        case 'graze':
          if (a.stateT > a.nextT) { a.state = 'wander'; a.stateT = 0; a.nextT = 12 + this.rand() * 14; a.target = this.sampleTarget(a) }
          break
        case 'wander':
          tgt = a.target
          speedTgt = speedWalk
          // v43: детёнык догоняет мать, если отстал
          if (a.mother && a.mother.alive && a.pos.distanceTo(a.mother.pos) > 9) {
            tgt = a.mother.pos.clone().add(new THREE.Vector3(-Math.sin(a.mother.yaw) * 2.4, 0, -Math.cos(a.mother.yaw) * 2.4))
          }
          // v51 БАГФИКС «вечный переход»: target — 2D-точка (y=0), а
          // pos.y = рельеф (5–30 м) — 3D-дистанция всегда ≥ высоты,
          // условие <2 ложно почти везде: зверь доходил до точки и
          // СТОЯЛ в позе перехода (шея 0.18) до таймаута 12–26 с вместо
          // пастьбы (шея 1.5). Сравнение — по XZ, как и движение
          if (Math.hypot(a.pos.x - a.target.x, a.pos.z - a.target.z) < 2 || a.stateT > a.nextT) {
            a.state = 'graze'; a.stateT = 0
            a.nextT = a.kind === 'hare' ? 2 + this.rand() * 4 : 4 + this.rand() * 7
            a.alertT = a.kind === 'hare' ? 0 : (this.rand() < 0.4 ? 1.5 + this.rand() * 2 : 0)
          }
          break
        case 'flee':
          speedTgt = speedRun
          // прочь от игрока, по дуге к дому; заяц — ЗИГЗАГОМ
          {
            const dx = a.pos.x - playerPos.x, dz = a.pos.z - playerPos.z
            const L = Math.hypot(dx, dz) || 1
            const fx = dx / L, fz = dz / L
            const hx = a.home.x - a.pos.x, hz = a.home.z - a.pos.z
            const HL = Math.hypot(hx, hz) || 1
            if (a.kind === 'hare') {
              a.zigT -= adt
              if (a.zigT <= 0) { a.zigT = 0.55 + this.rand() * 0.65; a.zigDir = -a.zigDir }
              const zig = a.zigDir * 0.6
              const rx = fx * Math.cos(zig) - fz * Math.sin(zig)
              const rz = fx * Math.sin(zig) + fz * Math.cos(zig)
              tgt = new THREE.Vector3(a.pos.x + rx * 20, 0, a.pos.z + rz * 20)
            } else {
              tgt = new THREE.Vector3(a.pos.x + fx * 22 + (hx / HL) * 8, 0, a.pos.z + fz * 22 + (hz / HL) * 8)
            }
          }
          if (distP > 90 && a.stateT > 6) { a.state = 'wander'; a.stateT = 0; a.nextT = 6 + this.rand() * 8; a.target = this.sampleTarget(a) }
          break
        case 'stalk': {
          // v201: лиса крадётся по краю (8-25 м), замирает, смотрит;
          // подошёл ближе 8 — в отрыв (выше в триггере). Добыча
          // не игрок: она «проверяет» опасность, как настоящая
          speedTgt = 0.6
          {
            // медленный широкий обход: по касательной, не в лоб
            const tang = a.legPhase0 < Math.PI ? 1 : -1
            const dxp = playerPos.x - a.pos.x, dzp = playerPos.z - a.pos.z
            const L = Math.hypot(dxp, dzp) || 1
            tgt = new THREE.Vector3(a.pos.x + (dxp / L) * 4 + (-dzp / L) * tang * 14, 0,
                                    a.pos.z + (dzp / L) * 4 + (dxp / L) * tang * 14)
          }
          if (a.stateT > 9 || distP > 55 || !playerAlive) { a.state = 'wander'; a.stateT = 0; a.nextT = 4 + this.rand() * 6; a.target = this.sampleTarget(a) }
          break
        }
        case 'retreat':
          speedTgt = speedRun * 0.7
          {
            const hx = a.home.x - a.pos.x, hz = a.home.z - a.pos.z
            const HL = Math.hypot(hx, hz) || 1
            tgt = new THREE.Vector3(a.pos.x + (hx / HL) * 18, 0, a.pos.z + (hz / HL) * 18)
          }
          if (a.stateT > 5 && a.chargeCd <= 0) { a.state = 'wander'; a.stateT = 0; a.nextT = 5 + this.rand() * 6; a.target = this.sampleTarget(a) }
          break
        default: break
      }

      // --- v43: движение с плавным разгоном и умными поворотами ---
      const accel = speedTgt > a.speed ? 5.5 : 9
      a.speed += Math.max(-accel * adt, Math.min(accel * adt, speedTgt - a.speed))
      if (a.speed < 0.02 && speedTgt === 0) a.speed = 0
      if (tgt && a.speed > 0.02) {
        const dx = tgt.x - a.pos.x, dz = tgt.z - a.pos.z
        const L = Math.hypot(dx, dz)
        if (L > 0.1) {
          let wantYaw = Math.atan2(dx, dz)
          // заяц в бегстве уже развернулся зигзагом — не доворачиваем к цели
          let dYaw = wantYaw - a.yaw
          while (dYaw > Math.PI) dYaw -= Math.PI * 2
          while (dYaw < -Math.PI) dYaw += Math.PI * 2
          // поворот тем круче, чем медленнее зверь (реалистично)
          const maxYawRate = Math.max(1.4, 4.6 - a.speed * 0.34)
          const yawStep = Math.max(-maxYawRate * adt, Math.min(maxYawRate * adt, dYaw))
          a.yaw += yawStep
          // v239 «ЗИМА»: снег слегка вязнет (шаг −12%)
          const step = a.speed * adt * (isWinter() ? 0.88 : 1)
          const nx = a.pos.x + Math.sin(a.yaw) * step
          const nz = a.pos.z + Math.cos(a.yaw) * step
          // вода или слишком крутой обрыв — ПЛАВНЫЙ доворот вдоль берега
          // v55: вода — и озеро (дно 2.5 выше порога 0.6!)
          const aheadH = terrainHeight(
            a.pos.x + Math.sin(a.yaw) * 5,
            a.pos.z + Math.cos(a.yaw) * 5,
          )
          if (waterSurfaceAt(nx, nz) !== null || terrainHeight(nx, nz) < 0.6 || aheadH < 0.4) {
            a.yaw += (a.zigDir || 1) * 2.2 * adt
          } else {
            // v43: подъём в гору замедляет
            const dh = terrainHeight(nx, nz) - a.pos.y
            const slow = dh > 0.35 ? Math.max(0.55, 1 - dh * 0.8) : 1
            a.pos.x = nx
            a.pos.z = nz
            a.pos.y = terrainHeight(nx, nz)
            // v239 «ЗИМА»: СЛЕДЫ — каждый полушаг печатает одну ногу
            // (олень 0.75 м, лиса 0.5 м, заяц 0.42 м; чередование сторон)
            if (isWinter() && this.onTrack) {
              a.trackAcc = (a.trackAcc ?? 0) + step
              const half = a.kind === 'hare' ? 0.42 : isFoxLike(a.kind) ? 0.5 : 0.75
              if (a.trackAcc >= half) {
                a.trackAcc = 0
                a.trackSide = -(a.trackSide ?? 1)
                this.onTrack(a, a.trackSide)
              }
            }
            // v54 БАГФИКС «призрачные звери»: фауна вообще не
            // резолвила коллизии — подранок-олень уходил «напрямую"
            // СКВОЗЬ стену коровника/забор, кабан проносился сквозь
            // изгородь, туши телепортировались внутрь геометрии.
            // Проверяем шаг тем же резолвером, что ботов (животных
            // мало — дёшево); упёрлись — плавный доворот
            const rc = resolveCollisions(a.pos, 0.45, 1.0, a.pos.y)
            if (rc.hit) {
              a.yaw += (a.zigDir || 1) * 1.8 * adt
              a.speed *= 0.6
            }
            if (slow < 1) a.speed *= slow
          }
        }
      } else if (a.speed > 0.02) {
        a.speed = Math.max(0, a.speed - 8 * adt)
      }

      // --- v43: отталкивание от сородичей (не слипаются в точку) ---
      // v59 БАГФИКС «вытолкнул в воду»: толчок не проверял воду —
      // оленя/кабана у кромки «ТИХОГО»/моря выпихивало ПОД зеркало
      // (до первого собственного шага он «шёл по воде»). Мокрую
      // точку — не занимаем (кто уже в воде — двигается свободно)
      if (a.kind !== 'hare') {
        for (const b of this.animals) {
          if (b === a || !b.alive || b.kind !== a.kind) continue
          const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z
          const d2 = dx * dx + dz * dz
          if (d2 < 4.8 && d2 > 0.001) {
            const d = Math.sqrt(d2)
            const push = (2.2 - d) * 0.5 * adt
            const nx2 = a.pos.x + (dx / d) * push
            const nz2 = a.pos.z + (dz / d) * push
            const aWet = waterSurfaceAt(a.pos.x, a.pos.z) !== null
            if (aWet || waterSurfaceAt(nx2, nz2) === null) {
              a.pos.x = nx2
              a.pos.z = nz2
            }
          }
        }
      }

      // --- v43: АНИМАЦИЯ ---
      this.animate(a, adt, distP)
    }
  }

  // ============================================================
  // v43 «ПОСТУПЬ»: покадровая анимация одного зверя
  // ============================================================
  private animate(a: Animal, dt: number, distP: number) {
    a.group.position.copy(a.pos)
    a.group.rotation.y = a.yaw
    // v43: зайцы видны с 260 м (мелкие), олени/кабаны — с 420 м
    const tooFar = distP > (a.kind === 'hare' ? 260 : 420)
    a.group.visible = !tooFar
    if (tooFar) return

    const gait = gaitFor(a.kind, a.speed)
    const moving = a.speed > 0.25
    // v200: HQ-животное — анимации микшером (Walk/Trot/Gallop по
    // скорости, Eating в пастьбе, Death при гибели); процедурные
    // ноги/тело пропускаем (клипы двигают всё)
    if (a.mixer) {
      // v297 «МЁРТВЫЙ ЗВЕРЬ — СТОП МИКСЕР»: после гибели клип Death
      // доигрывается ~1-2 с и туша замирает (лежит до истаивания 20 с).
      // Раньше mixer.update молотил все 20 с по пустому действию —
      // скелетный блендинг костей впустую на каждого убитого зверя.
      // Ловим событие 'finished' (клип Death играется LoopOnce из
      // прототипа) и останавливаем микшер навсегда: поза зафиксирована,
      // картинка та же. Живому зверю микшер нужен всегда (Walk/Eat).
      if (!a.alive && !a.mixerDead && a.clips['death']) {
        const cur = a.clips[a.curClip]
        if (cur && cur.isRunning() === false && a.curClip === 'death') {
          a.mixerDead = true
        }
      }
      if (!a.mixerDead) {
        a.mixer.update(dt)
        if (!a.alive) this.playClip(a, a.clips['death'] ? 'death' : 'idle')
        else if (moving) this.playClip(a, a.speed > (a.kind === 'hare' ? 3.2 : 4.2) ? 'trot' : 'walk')
        else this.playClip(a, a.state === 'graze' ? (a.clips['eat'] ? 'eat' : 'idle') : 'idle')
      }
      return
    }
    // частота шагов растёт со скоростью (база по аллюру + лёгкая
    // зависимость от скорости внутри аллюра)
    const freq = gait.amp > 0.8 ? 0.9 + a.speed * 0.045 : 0.8 + a.speed * 0.28
    if (moving) a.stride += dt * freq * Math.PI * 2
    const t = performance.now() * 0.001

    // --- ноги: фазы аллюра (шаг 4 такта / рысь диагональ / галоп парами) ---
    const galloping = gait.amp > 0.85
    for (let i = 0; i < a.legs.length; i++) {
      const ph = gait.phases[Math.min(i, 3)]
      const swing = Math.sin(a.stride + ph * Math.PI * 2)
      // задние лапы зайца мощнее передних; на галопе задние шире
      const amp = a.kind === 'hare'
        ? (i < 2 ? gait.amp * 1.15 : gait.amp * 0.45)
        : gait.amp * (a.kind === 'deer' && i > 1 && galloping ? 1.08 : 1)
      a.legs[i].rotation.x = moving ? swing * amp : a.legs[i].rotation.x * Math.max(0, 1 - dt * 5)
    }

    // --- корпус: подпрыгивание/качание (галоп — 1 прыжок на цикл,
    //     рысь — 2; заяц — высокая прыжковая дуга) ---
    let bobY = 0, pitch = 0
    if (moving && a.kind === 'hare') {
      const hop = Math.max(0, Math.sin(a.stride))
      bobY = hop * 0.2 * a.scale
      pitch = -Math.cos(a.stride) * 0.16 * (a.speed > 3 ? 1 : 0.5)
    } else if (moving && galloping) {
      bobY = Math.max(0, Math.sin(a.stride)) * 0.085 * a.scale
      pitch = Math.sin(a.stride) * 0.06
    } else if (moving) {
      bobY = Math.abs(Math.sin(a.stride)) * 0.022 * a.scale
    }
    a.torso.position.y = bobY
    // v47: в пастьбе весь корпус чуть подан носом вниз (морда ближе
    // к траве — вместе с наклоном шеи читается как настоящий выпас)
    const grazeTilt = a.state === 'graze' ? 0.1 : 0
    a.torso.rotation.x = pitch + grazeTilt + (a.state === 'stalk' ? 0.05 : 0)
    a.torso.rotation.z = 0

    // --- шея/голова: позы по состоянию, ПЛАВНЫЙ переход ---
    // v47: наклон — rotation.x (поперечная ось): ПОЛОЖИТЕЛЬНЫЙ угол
    //     опускает морду к земле (пастьба), отрицательный — вскидывает
    if (a.neck) {
      let tgtPitch = 0
      if (a.state === 'graze') {
        tgtPitch = 1.5
        // «поклёвывание»: мелкие кивки
        tgtPitch += Math.sin(t * 6.3 + a.legPhase0) * 0.06
        // тревожное вскидывание головы внутри пастьбы
        if (a.alertT > 0) {
          a.alertT -= dt
          tgtPitch = -0.25
        }
      } else if (a.state === 'flee' && a.speed > 5) {
        tgtPitch = -0.12 // шея вытянута вперёд на галопе
      } else if (a.state === 'wander') {
        tgtPitch = 0.18 + Math.sin(t * 0.7 + a.legPhase0) * 0.08 // поглядывает по сторонам
      }
      const k = Math.min(1, dt * 3.2)
      a.neck.rotation.x += (tgtPitch - a.neck.rotation.x) * k
    }
    if (a.headPivot) {
      // кабан: рыхление носом / голова низко в таране; заяц: кормление
      let tgtPitch = 0
      if (isFoxLike(a.kind)) {
        // лиса: нюхает в пастьбе, нос к земле в подкрадывании
        if (a.state === 'graze') tgtPitch = 0.5 + Math.sin(t * 5.1 + a.legPhase0) * 0.09
        else if (a.state === 'stalk') tgtPitch = 0.55
        else if (a.state === 'flee') tgtPitch = -0.12
        else tgtPitch = 0.18
      } else {
        // заяц
        if (a.state === 'graze') tgtPitch = 0.45 + Math.sin(t * 7.1 + a.legPhase0) * 0.07
        else if (a.state === 'flee') tgtPitch = 0.1
        else tgtPitch = 0.15 + Math.sin(t * 1.1 + a.legPhase0) * 0.1
      }
      const k = Math.min(1, dt * 3.5)
      a.headPivot.rotation.x += (tgtPitch - a.headPivot.rotation.x) * k
    }

    // --- хвост-«флаг» оленя: поднят при бегстве, машет в покое ---
    if (a.tail) {
      const flag = a.state === 'flee' || a.state === 'stalk' || a.state === 'retreat'
      const tgt = flag ? 0.95 : 0.12 + Math.sin(t * 2.6 + a.legPhase0) * 0.1
      a.tail.rotation.x += (tgt - a.tail.rotation.x) * Math.min(1, dt * 4)
    }

    // --- уши: прижаты при бегстве; в покое — «сканируют» + подёргивания ---
    for (let i = 0; i < a.ears.length; i++) {
      const ear = a.ears[i]
      const sgn = i % 2 === 0 ? -1 : 1
      const base = sgn * (a.kind === 'deer' ? 0.5 : isFoxLike(a.kind) ? 0.4 : 0.18)
      const scared = a.state === 'flee' || a.state === 'stalk'
      // прижаты к телу при бегстве / подняты «локаторами» в покое
      const tgtX = scared ? base * 0.35 : base
      // сканирование: медленные независимые повороты
      const scan = scared ? 0 : Math.sin(t * (0.8 + i * 0.35) + a.legPhase0 + i) * 0.22
      // подёргивание (twitch) — всплеск ~0.3 с сразу после сброса earT
      const twitch = a.earT < 0.3 ? Math.sin((0.3 - a.earT) / 0.3 * Math.PI) * a.earAmp : 0
      const k = Math.min(1, dt * 6)
      // v47: уши качаются вокруг ПРОДОЛЬНОЙ оси (rotation.z);
      //     наружу для уха на стороне sgn — знак −sgn
      ear.rotation.z += ((-tgtX - scan + twitch) - ear.rotation.z) * k
    }
  }

  /** v54: полный диспоуз фауны — scene.traverse в game.dispose()
   *  видит только ГЕОМЕТРИЮ мешей в сцене, а материалы this.mats
   *  (и геометрия снятых со сцены туш) оставались в GPU при каждой
   *  смене матча — та же утечка, что у лута в v48 */
  dispose() {
    const geos = new Set<THREE.BufferGeometry>()
    const mats = new Set<THREE.Material>()
    const sweep = (o: THREE.Object3D) => {
      o.traverse(m => {
        const mesh = m as THREE.Mesh
        if (mesh.geometry) geos.add(mesh.geometry)
        const mm = mesh.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mm)) mm.forEach(x => mats.add(x))
        else if (mm) mats.add(mm)
      })
      this.scene.remove(o)
    }
    for (const a of this.animals) sweep(a.group)
    for (const g of geos) g.dispose()
    for (const m of mats) m.dispose()
    for (const m of Object.values(this.mats)) m.dispose()
  }
}

// ---------- утилиты ----------

function raySphereLocal(origin: THREE.Vector3, dir: THREE.Vector3, center: THREE.Vector3, radius: number): number {
  const ox = origin.x - center.x, oy = origin.y - center.y, oz = origin.z - center.z
  const b = ox * dir.x + oy * dir.y + oz * dir.z
  const c = ox * ox + oy * oy + oz * oz - radius * radius
  const disc = b * b - c
  if (disc < 0) return -1
  const t = -b - Math.sqrt(disc)
  return t >= 0 ? t : -1
}

function distToAxis(x: number, z: number, r: { ax: number; az: number; bx: number; bz: number }): number {
  const abx = r.bx - r.ax, abz = r.bz - r.az
  const L2 = abx * abx + abz * abz || 1e-9
  const t = Math.max(0, Math.min(1, ((x - r.ax) * abx + (z - r.az) * abz) / L2))
  return Math.hypot(x - (r.ax + abx * t), z - (r.az + abz * t))
}
