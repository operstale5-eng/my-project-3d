// ============================================================
// Погода. v76 «ЦИКЛОН»: погода ЖИВЁТ — фронтами.
// Вместо одной брошенной кости «дождь/туман/ясно» на весь матч
// остров получает график ключевых кадров (облачность, дождь,
// гроза, туман 0..1), который плавно разворачивается во времени:
// ясно → пасмурно → морось/ливень → прояснение. Фронты приходят
// и уходят, туман рассеивается, гроза гремит только в грозе.
//
// В БР — 2-3 фронта за матч (период 330 с); в СВОБОДНОМ МИРЕ
// фронтовал rollers бесконечно (период 240 с): погода меняется
// каждые ~4 минуты, как настоящий остров.
//
// Рендер прежний и лёгкий: дождь — ОДИН LineSegments в коробке
// вокруг камеры (интенсивность = доля нарисованных штрихов через
// setDrawRange, без аллокаций), молнии — ленты-каналы v14.
// Модуль детерминирован от rand-зерна матча (для юнит-тестов).
// ============================================================

import * as THREE from 'three'
import { terrainHeight, waterSurfaceAt } from './world'
import { isWinter } from './winter'

/** состояние погоды в каналах 0..1 */
export interface WVec {
  cloud: number   // облачность (0 ясный круг → 1 свинцовое небо)
  rain: number    // дождь (морось 0.3 → ливень 1.0)
  storm: number   // гроза (молнии только > 0.55)
  fog: number     // туман (видимость 950 → 250 м)
}

/** детерминированный PRNG (тот же mulberry32, что в world.ts —
 * свой, чтобы weather.ts не тянул 19k строк мира в тесты) */
function mulberry32(a: number) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const sm = (k: number) => k * k * (3 - 2 * k)   // smoothstep 0..1

export class WeatherSystem {
  // текущие значения (обновляются в update; game.ts читает)
  cloudK = 0.15
  rainK = 0
  stormK = 0
  fogK = 0
  /** v239 «ЗИМА»: интенсивность снегопада 0..1 — влага дождевых
   *  фронтов зимой выпадает снегом (game.ts → Snowfall) */
  snowK = 0

  /** совместимость v74: «идёт дождь» (HUD/звук/гейты) */
  get active(): boolean { return this.rainK > 0.12 }
  /** совместимость v15: «туман» */
  get foggy(): boolean { return this.fogK > 0.55 }
  /** v76: видимость ИИ — плавно (лёгкая дымка уже мешает);
   * полная = 0.45 (контракт v15 сохранён) */
  get visibilityK(): number { return 1 - 0.55 * this.fogK }
  /** v162 «ПОГОДА-ФИЗИКА»: сцепление с дорогой (1 = сухо). Дождь
   *  смачивает асфальт: сцепление падает до 0.62 в ливень (тормозной
   *  путь длиннее, занос легче сорвать) — как в реале */
  get gripK(): number { return 1 - 0.38 * this.rainK }

  private mode: 'br' | 'free'
  private period: number      // длина одного фронта, с
  private seed: number
  /** v272: кэш фронтов погоды (см. target) — детерминированные
   *  значения по индексу, чистится в dispose */
  private _targetCache = new Map<number, WVec>()
  private mesh: THREE.LineSegments | null = null
  private geo: THREE.BufferGeometry | null = null
  private positions: Float32Array | null = null
  private count = 0
  private vel = 26        // скорость падения, м/с
  private wind = 5        // снос по ветру, м/с (живой — с порывами)
  // v260 «БАЛЛИСТИКА»: направление ветра в горизонте (единичный
  // вектор XZ) — снос пуль дрейфует по фронту; порывы плавно
  // поворачивают его (медленная синусоида — ветер не «телепорти-
  // руется», а меняет курс как настоящий)
  private windDirX = 0.8
  private windDirZ = 0.6
  /** v260: ветер для баллистики — скорость, м/с */
  get windMs(): number { return this.wind }
  /** v260: направление ветра в горизонте, единичный вектор [x, z] */
  get windDir(): [number, number] { return [this.windDirX, this.windDirZ] }
  private boltT = 0       // таймер до следующей молнии
  private flashT = 0      // сколько ещё держится вспышка
  // v14 «ГРОЗА»: видимый болт — ЛЕНТА-канал (к ядру и свечению)
  // + ветвь. Лента развёрнута к камере — видна с любой точки
  private boltCore: THREE.Mesh | null = null
  private boltGlow: THREE.Mesh | null = null
  private boltBranch: THREE.Line | null = null
  private boltTTL = 0
  private boltPts: THREE.Vector3[] = []
  onThunder?: (dist: number) => void

  // v166 «ПОГОДНЫЙ РЕАЛИЗМ»: буквеобразное взаимодействие с погодой.
  // Лужи живут на дорожной сети (ROAD_AXES из world.ts — точки
  // вдоль дорог с накоплением воды), потёки — на краях крыш
  // ближайших зданий, брызги из-под колёс — по скорости машины.
  // Всё предвыделено: ни одной аллокации в кадре.
  private puddles: THREE.Mesh | null = null
  private puddlePos: Float32Array | null = null   // xyz × N
  private puddleK: Float32Array | null = null     // текущая вода 0..1 × N
  private puddleCap: Float32Array | null = null   // глубина лужи (размер) × N
  puddleVisible = false
  /** v166: «мокрость» мира 0..1 (мокрая машина, потёки, туман
   * лобового стекла). Растёт в дождь (~40 с до полной), сохнет
   * ~3 минуты после — как настоящий мокрый город */
  wetness = 0
  private wetTimer = 0
  /** v166: позиции луж мировыми координатами (для аквапланирования:
   * vehicles.ts спрашивает puddleDepthAt(x,z)) */
  private pxArr: number[] = []
  private pzArr: number[] = []
  private nPud = 0
  /** v166: поток с крыш (дождь стекает с водостоков) — игрок в
   *  10 м от края крыши слышит шум */
  private dripSpots: { x: number; y: number; z: number }[] = []
  private dripSys: { mesh: THREE.Points; geo: THREE.BufferGeometry; life: Float32Array } | null = null
  private dripLife: Float32Array | null = null
  /** v167: цвет неба для френель-отражения в лужах (обновляет
   *  game.ts из daycycle — как waterUniforms.uSkyTint у моря) */
  pudSkyTint: { value: THREE.Color } | null = null
  /** v167: семплер ВЕРХА дорожного полотна — лужи лежат НА
   *  асфальте (+0.03), а не под ним (v166-баг: terrainHeight+0.02
   *  был НИЖЕ плит дороги на roadLift 0.06..0.085 — depth-тест
   *  съедал лужи на дорогах, видны были только на обочинах) */
  _roadTopAt: (x: number, z: number) => number = (x, z) => this._gAt(x, z) + 0.03
  /** v167 «КРУГИ НА ВОДЕ»: пул колец-всплесков — капли дождя
   *  бьют по земле/лужам вокруг камеры (масштаб растёт, гаснет) */
  private splash: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number }[] = []
  private splashCursor = 0
  /** v170 «КОСЫЙ ДОЖДЬ»: горизонтальная мировая скорость игрока
   *  (м/с) — на скорости штрихи дождя наклоняются навстречу
   *  движению (кажущийся ветер); game.ts заполняет каждый кадр */
  camVel = { x: 0, z: 0 }
  private _tilt = new THREE.Vector3()

  /** v170: ось «вверх» для наклона дождя (косой дождь) */
  private static readonly _UP = new THREE.Vector3(0, 1, 0)
  /** v169 «РАДУГА НА БЕНЗИНЕ»: пятна топлива на мокром бетоне у
   *  колонок АЗС/промзон — тонкая плёнка с спектральными разводами;
   *  видна на мокром (wetness>0.2), тает при высыхании */
  films: THREE.Mesh | null = null
  private filmMat: THREE.MeshBasicMaterial | null = null
  private filmTex: THREE.CanvasTexture | null = null

  constructor(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra',
    rand: () => number, mode: 'br' | 'free' = 'br') {
    this.mode = mode
    this.period = mode === 'free' ? 240 : 330
    this.seed = Math.floor(rand() * 2 ** 31) || 12345

    // v76: сетку дождя создаём ВСЕГДА — фронт может прийти и
    // на 300-й секунде (раньше в «ясных» матчах меша не было и
    // дождь не смог бы начаться). Интенсивность — drawRange.
    // v167 «ГУСТОЙ ДОЖДЬ»: было 240/420/640 тонких полупрозрачных
    // штрихов на коробку 70×70×34 м — рассмотреть невозможно.
    // ×2.5 капель, длиннее штрих, заметнее цвет/альфа
    this.count = quality === 'low' ? 600 : quality === 'high' ? 1050 : 1600
    const pos = new Float32Array(this.count * 6)
    for (let i = 0; i < this.count; i++) {
      const x = (Math.random() - 0.5) * 70
      const y = Math.random() * 34
      const z = (Math.random() - 0.5) * 70
      const len = 0.75 + Math.random() * 0.55
      pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z
      pos[i * 6 + 3] = x + this.wind * 0.022
      pos[i * 6 + 4] = y - len
      pos[i * 6 + 5] = z
    }
    this.positions = pos
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const mat = new THREE.LineBasicMaterial({
      color: 0xaebfcc, transparent: true, opacity: 0.5, fog: false,
    })
    this.mesh = new THREE.LineSegments(this.geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.visible = false        // включается первым дождём
    scene.add(this.mesh)
    this.boltT = 10 + Math.random() * 14

    // v167 «КРУГИ НА ВОДЕ»: всплески капель о землю — пул колец
    // (каждому свой материал: прозрачность гаснет независимо)
    {
      const NS = quality === 'low' ? 36 : quality === 'high' ? 70 : 110
      const rGeo = new THREE.RingGeometry(0.62, 0.78, 20)
      rGeo.rotateX(-Math.PI / 2)
      for (let i = 0; i < NS; i++) {
        const m = new THREE.MeshBasicMaterial({
          color: 0xd6e6f4, transparent: true, opacity: 0,
          depthWrite: false, fog: true, side: THREE.DoubleSide,
        })
        const mesh = new THREE.Mesh(rGeo, m)
        mesh.visible = false
        mesh.renderOrder = 3
        scene.add(mesh)
        this.splash.push({ mesh, mat: m, t: 0 })
      }
    }

    // v14 «ГРОЗА»: болт — пара лент (ядро + свечение) и ветвь.
    // Геометрия — 16 точек × 2 края (заполняется при ударе)
    const mkRibbon = (color: number, opacity: number, additive: boolean) => {
      const g2 = new THREE.BufferGeometry()
      g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 2 * 3), 3))
      const idx: number[] = []
      for (let i = 0; i < 15; i++) {
        const a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1
        idx.push(a, b, c, b, d, c)
      }
      g2.setIndex(idx)
      const m2 = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, fog: false, side: THREE.DoubleSide,
        depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
      const mesh = new THREE.Mesh(g2, m2)
      mesh.frustumCulled = false
      mesh.visible = false
      scene.add(mesh)
      return mesh
    }
    this.boltCore = mkRibbon(0xf4f8ff, 0.92, false)
    this.boltGlow = mkRibbon(0x9fc0ff, 0.35, true)
    const branchGeo = new THREE.BufferGeometry()
    branchGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 3), 3))
    this.boltBranch = new THREE.Line(branchGeo, new THREE.LineBasicMaterial({ color: 0xd7e4ff, transparent: true, opacity: 0.7, fog: false }))
    this.boltBranch.frustumCulled = false
    this.boltBranch.visible = false
    scene.add(this.boltBranch)
    for (let i = 0; i < 16; i++) this.boltPts.push(new THREE.Vector3())
    // v166 «ЛУЖИ/ПОТЁКИ»: сетки создаёт game.ts ПОСЛЕ buildWorld —
    // нужны ROAD_AXES (дорожная сеть) и геометрия рельефа
    // (terrainHeight); вызывается initPuddles() снаружи
  }

  /** v166: лужи вдоль дорог + споты потёков у краёв крыш.
   *  Один раз из game.ts после buildWorld. Лужа — квада (4
   *  вершины, 2 треугольника), масштаб — пересчёт позиций при
   *  изменении воды (редко, дёшево). Потёки — Points-капли,
   *  спавнятся под краями крыш при дожде ≥ 0.35. */
  initPuddles(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra',
    roads: { ax: number; az: number; bx: number; bz: number; hw: number }[],
    groundAt: (x: number, z: number) => number,
    dripPts?: { x: number; y: number; z: number }[]) {
    if (this.puddles || !roads.length) return
    // ---- лужи: квада на лужу, радиус растёт с водой ----
    const N = quality === 'low' ? 80 : quality === 'high' ? 150 : 240
    this.puddleCap = new Float32Array(N)
    this.puddleK = new Float32Array(N)
    this.pxArr = []; this.pzArr = []
    const pos = new Float32Array(N * 4 * 3)
    const idx: number[] = []
    for (let i = 0; i < N; i++) {
      const seg = roads[Math.floor(Math.random() * roads.length)]
      const t = Math.random()
      const off = (Math.random() - 0.5) * 2 * (seg.hw + 1.8)
      const dx = seg.bx - seg.ax, dz = seg.bz - seg.az
      const L = Math.hypot(dx, dz) || 1
      const nx = -dz / L, nz = dx / L        // поперёк дороги
      const x = seg.ax + dx * t + nx * off
      const z = seg.az + dz * t + nz * off
      this.pxArr.push(x); this.pzArr.push(z)
      this.puddleCap[i] = 1.4 + Math.random() * 2.8
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 3, i * 4 + 2)
    }
    this.nPud = N
    this.puddlePos = pos
    const geo = new THREE.BufferGeometry()
    const attr = new THREE.BufferAttribute(pos, 3)
    attr.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('position', attr)
    // v167: Phong требует нормали (без них vNormal=(0,0,0)→NaN в
    // освещении) — всем вершинам «вверх»: квада горизонтальная
    const nrm = new Float32Array(N * 4 * 3)
    for (let i = 0; i < N * 4; i++) { nrm[i * 3] = 0; nrm[i * 3 + 1] = 1; nrm[i * 3 + 2] = 0 }
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
    geo.setIndex(idx)
    // v167 «ЛУЖИ-ЗЕРКАЛА»: MeshLambert — плоская клякса, блеска
    // нет. Берём Phong с френель-отражением неба (как море: у
    // горизонта небо, у ног — тёмная вода) + specular-блик солнца.
    // uSkyTint обновляется из daycycle каждый кадр (setSkyTint)
    const pudMat = new THREE.MeshPhongMaterial({
      color: 0x1c2733, shininess: 90, specular: 0xc8dcee,
      transparent: true, opacity: 0.82, depthWrite: false,
    })
    const uSkyTint = { value: new THREE.Color(0x6b8fb8) }
    pudMat.onBeforeCompile = shader => {
      shader.uniforms.uSkyTint = uSkyTint
      // three r186: чанк называется opaque_fragment (старое имя
      // output_fragment молча не матчится — френель не вшился бы)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uSkyTint;')
        .replace('#include <opaque_fragment>', `
          vec3 fdx = dFdx(vViewPosition);
          vec3 fdy = dFdy(vViewPosition);
          vec3 nrm = normalize(cross(fdx, fdy));
          float fres = pow(1.0 - abs(dot(normalize(vViewPosition), nrm)), 2.2);
          outgoingLight = mix(outgoingLight, uSkyTint, fres * 0.72);
          #include <opaque_fragment>
        `.trim())
    }
    this.pudSkyTint = uSkyTint
    const mesh = new THREE.Mesh(geo, pudMat)
    mesh.frustumCulled = false
    mesh.renderOrder = 2
    mesh.visible = false
    scene.add(mesh)
    this.puddles = mesh
    // ---- потёки с крыш: споты + активные капли ----
    if (dripPts && dripPts.length) {
      const M = Math.min(dripPts.length, 420)
      this.dripSpots = dripPts.slice(0, M)
      const dpos = new Float32Array(M * 3)
      for (let i = 0; i < M; i++) {
        dpos[i * 3] = dripPts[i].x; dpos[i * 3 + 1] = dripPts[i].y; dpos[i * 3 + 2] = dripPts[i].z
      }
      this.dripLife = new Float32Array(M)
      const dgeo = new THREE.BufferGeometry()
      const dvert = new Float32Array(M * 3)
      const dattr = new THREE.BufferAttribute(dvert, 3)
      dattr.setUsage(THREE.DynamicDrawUsage)
      dgeo.setAttribute('position', dattr)
      dgeo.setDrawRange(0, 0)
      const pmesh = new THREE.Points(dgeo, new THREE.PointsMaterial({
        color: 0xb9cfe3, size: 0.16, transparent: true, opacity: 0.55,
        sizeAttenuation: true, depthWrite: false,
      }))
      pmesh.frustumCulled = false
      pmesh.visible = false
      scene.add(pmesh)
      this.dripSys = { mesh: pmesh, geo: dgeo, life: this.dripLife }
      void dpos
    }
  }

  /** v169 «РАДУГА НА БЕНЗИНЕ»: пятна топлива на мокром асфальте/
   *  бетоне — у колонок АЗС «Галоген» и резервуаров промысла
   *  «ВЫМПЕЛ». Канвас-«радуга» рисуется один раз (кольца
   *  спектральных оттенков на тёмной плёнке), пятна статичны;
   *  переливание — медленный дрейф tex.offset. НАД лужами
   *  (y +0.07 от полотна, renderOrder 3 > 2 у луж-зеркал). */
  initFilms(scene: THREE.Scene, quality: 'low' | 'high' | 'ultra',
    spots: { x: number; z: number; r?: number }[]) {
    if (this.films || !spots.length) return
    // канвас-«радуга» 128×128: тёмная плёнка + спектральные кольца
    const cv = document.createElement('canvas')
    cv.width = 128; cv.height = 128
    const ctx = cv.getContext('2d')!
    // тёмная основа — бензин на мокром бетоне почти чёрный
    const base = ctx.createRadialGradient(64, 64, 8, 64, 64, 62)
    base.addColorStop(0, 'rgba(18,16,20,0.55)')
    base.addColorStop(0.75, 'rgba(14,13,17,0.4)')
    base.addColorStop(1, 'rgba(14,13,17,0)')
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 128, 128)
    // спектральные кольца (тонкая плёнка: интерференция) —
    // 4 несоосных кольца цветов нефтевой радуги
    const hues = [190, 45, 320, 140]   // циан/янтарь/маджента/зелёный
    for (let i = 0; i < hues.length; i++) {
      const cx = 64 + Math.cos(i * 2.4) * 14, cy = 64 + Math.sin(i * 1.7) * 12
      const rr = 34 - i * 5
      for (let k = 0; k < 3; k++) {
        ctx.beginPath()
        ctx.arc(cx, cy, rr - k * 9, 0, Math.PI * 2)
        ctx.strokeStyle = `hsla(${hues[i] + k * 18}, 70%, 55%, ${0.16 - k * 0.03})`
        ctx.lineWidth = 6 - k
        ctx.stroke()
      }
    }
    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0, depthWrite: false,
    })
    // пятна: low 3 / high 5 / ultra 8 — по 2 у колонок АЗС и
    // рассыпанные у резервуаров промысла (ближе к краю — крупнее)
    const NF = quality === 'low' ? 3 : quality === 'high' ? 5 : 8
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(NF * 4 * 3)
    const uv = new Float32Array(NF * 4 * 2)
    const idx: number[] = []
    for (let i = 0; i < NF; i++) {
      const s = spots[i % spots.length]
      const ang = i * 2.399   // золотое сечение — без скученности
      const r = s.r ?? 2.2
      const x = s.x + Math.cos(ang) * r * 0.35
      const z = s.z + Math.sin(ang) * r * 0.35
      const y = this._roadTopAt(x, z) + 0.07
      const u0 = (i * 37) % 100 / 100, v0 = (i * 61) % 100 / 100
      pos.set([x - r, y, z - r * 0.7, x + r, y, z - r * 0.7, x + r, y, z + r * 0.7, x - r, y, z + r * 0.7], i * 12)
      uv.set([u0, v0, u0 + 0.8, v0, u0 + 0.8, v0 + 0.8, u0, v0 + 0.8], i * 8)
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 3, i * 4 + 2)
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geo.setIndex(idx)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    mesh.visible = false
    scene.add(mesh)
    this.films = mesh
    this.filmMat = mat
    this.filmTex = tex
  }

  /** v169: перерисовки нет — только дрейф текстуры (переливание
   *  плёнки) и fade по мокрости; вызывается из update() */
  private updateFilms(dt: number) {
    if (!this.films || !this.filmMat || !this.filmTex) return
    // плёнка тонкая — появляется позже луж (0.08) и тает раньше
    const op = this.wetness <= 0.2 ? 0
      : Math.min(1, (this.wetness - 0.2) / 0.3) * 0.55
    this.filmMat.opacity = op
    this.films.visible = op > 0.01
    if (this.films.visible) {
      // медленный дрейф UV — плёнка «дышит», без перерисовки
      this.filmTex.offset.x += dt * 0.012
      this.filmTex.offset.y += dt * 0.007
    }
  }

  /** v76: цель фронта №i (i = −1 — стартовое состояние матча).
   * Коррелировано по-настоящему: гроза без ливня не бывает,
   * туман — под низкая облачность без дождя, как на острове */
  private target(i: number): WVec {
    // v272 ПЕРФ (аудит «ПРОКАЧАЙ ИГРУ»): stateAt зовёт target ДВАЖДЫ
    // каждый кадр, каждый вызов создавал mulberry32-замыкание и
    // перегенерировал все r()-роллы — чистое GC-давление. Значения
    // фронта детерминированы (seed + номер фронта), фронт живёт
    // период/1.6 = 200+ с — кэшируем по индексу (Map чистится в
    // dispose). Отрицательные (стартовое состояние) — как было.
    if (i >= 0) {
      const hit = this._targetCache.get(i)
      if (hit) return hit
    }
    const r = mulberry32((this.seed + Math.max(0, i + 1) * 7919) | 0)
    const roll = r()
    // v239 «ЗИМА»: стартовое состояние — снегопад (игрок попадает на
    // остров в падающий снег, а не в «ясно»)
    // v247: первая НОЧЬ — ясная (репорт: «где луна и млечный путь я так и
    // не увидел»: стартовый фронт облачности 0.74 гасил и луну, и купол
    // галактики). Снег на старте идёт ~2,5 мин daylight (блок 0 → фронт 0
    // = ясно к t≈150 с), фронты 0 и 1 ясные → вся первая ночь (t 230–480 с)
    // чистая; снегопады возвращаются со второго дня (фронты 2+)
    let out: WVec
    if (isWinter() && i < 0) out = { cloud: 0.74, rain: 0.5, storm: 0, fog: 0.02 }
    else if (isWinter() && i <= 1) out = { cloud: 0.05, rain: 0, storm: 0, fog: 0 }
    // v262 «БУРЯ» (репорт: «нужна буря очень очень сильная в снежном
    // режиме»): отдельный зимний фронт ~18% — снега максимум (0.95..1),
    // густая мгла (fog 0.5..0.75): whiteout сжимает видимость до ~35%,
    // Snowfall летит по ветру баллистики с порывами, позёмка сплошная.
    // Летом тот же roll остаётся грозой (буря — зимняя стихия)
    else if (isWinter() && roll < 0.18) {
      out = { cloud: 0.96 + r() * 0.04, rain: 0.95 + r() * 0.05, storm: 0, fog: 0.5 + r() * 0.25 }
    } else if (roll < 0.40) {          // ясный фронт
      out = { cloud: 0.08 + r() * 0.22, rain: 0, storm: 0, fog: 0 }
    } else if (roll < 0.58) {          // пасмурный фронт
      out = { cloud: 0.55 + r() * 0.3, rain: 0, storm: 0, fog: 0.04 * r() }
    } else if (roll < 0.80) {          // дождливый фронт
      out = { cloud: 0.7 + r() * 0.25, rain: 0.35 + r() * 0.5, storm: 0, fog: 0.05 * r() }
    } else if (roll < 0.88) {          // ГРОЗА
      out = { cloud: 0.95 + r() * 0.05, rain: 0.8 + r() * 0.2, storm: 0.7 + r() * 0.3, fog: 0.1 * r() }
    } else {                           // туманный фронт (утренняя дымка с моря)
      out = { cloud: 0.15 + r() * 0.2, rain: 0, storm: 0, fog: 0.75 + r() * 0.25 }
    }
    // v272: сохранить в кэш (см. голову target) — WVec иммутабелен у
    // всех потребителей (stateAt читает поля, никто не мутирует)
    if (i >= 0) this._targetCache.set(i, out)
    return out
  }

  /** v76: состояние погоды в момент t (сек матча). Блок i —
   * переход от фронта (i−1) к фронту i за период: конец блока
   * стыкуется с началом следующего БЕЗ шва (обе точки — target(i)).
   * Первый блок разгоняется в 1.6 раза быстрее — стартовое
   * состояние («что было за дверью») успевает смениться к прыжку */
  stateAt(t: number): WVec {
    const i = Math.max(0, Math.floor(t / this.period))
    const frac = (t - i * this.period) / this.period
    const a = this.target(i - 1)
    const b = this.target(i)
    const k = sm(Math.min(1, i === 0 ? frac * 1.6 : frac))
    return {
      cloud: a.cloud + (b.cloud - a.cloud) * k,
      rain: a.rain + (b.rain - a.rain) * k,
      storm: a.storm + (b.storm - a.storm) * k,
      fog: a.fog + (b.fog - a.fog) * k,
    }
  }

  /** v76: погода словами — для HUD */
  label(): string {
    if (isWinter()) {
      // v262 «БУРЯ»: самый сильный снежный фронт + густая мгла —
      // отдельная метка (это не «просто метель»)
      if (this.snowK > 0.9 && this.fogK > 0.4) return 'БУРЯ'
      if (this.fogK > 0.6) return 'МОРОЗНЫЙ ТУМАН'
      if (this.snowK > 0.62) return 'МЕТЕЛЬ'
      if (this.snowK > 0.12) return 'СНЕГОПАД'
      if (this.cloudK > 0.62) return 'ПАСМУРНО'
      if (this.cloudK > 0.32) return 'ОБЛАЧНО'
      return 'ЯСНО · МОРОЗ'
    }
    if (this.fogK > 0.6) return 'ТУМАН'
    if (this.stormK > 0.55) return 'ГРОЗА'
    if (this.rainK > 0.65) return 'ЛИВЕНЬ'
    if (this.rainK > 0.12) return 'ДОЖДЬ'
    if (this.cloudK > 0.62) return 'ПАСМУРНО'
    if (this.cloudK > 0.32) return 'ОБЛАЧНО'
    return 'ЯСНО'
  }

  /** v166: семплер высоты земли (передаётся game.ts — погода не
   *  тянет world.ts). По умолчанию — 0 (пока не назначен). */
  _gAt: (x: number, z: number) => number = () => 0

  /** v166: глубина «воды» в точке — аквапланирование для машин.
   *  0 = сухо; >0.35 — полное аквапланирование (скорость руля
   *  и тормоза падают, брызги). Локальный поиск по лужам рядом,
   *  O(N) раз в кадр на машину — при 240 лужах это дёшево. */
  puddleDepthAt(x: number, z: number): number {
    if (this.wetness < 0.08 || !this.puddleK || !this.puddleCap) return 0
    let d = 0
    for (let i = 0; i < this.nPud; i++) {
      const dx = x - this.pxArr[i], dz = z - this.pzArr[i]
      const r = this.puddleCap[i]! * (0.25 + 0.75 * this.puddleK[i]!)
      if (dx * dx + dz * dz < r * r) {
        d = Math.max(d, this.puddleK[i]!)
      }
    }
    return d
  }

  /** Обновление: дождь следует за камерой; интенсивность фронтов;
   * возвращает силу вспышки молнии 0..1 + каналы погоды */
  update(dt: number, cameraPos: THREE.Vector3, t: number): {
    flash: number; cloud: number; rain: number; storm: number; fog: number
  } {
    const s = this.stateAt(t)
    this.cloudK = s.cloud
    this.fogK = s.fog
    // v239 «ЗИМА»: дождевых фронтов нет — их влага идёт в СНЕГ;
    // дождевая сетка, брызги, потёки, лужи и гроза зимой спят
    // (rainK/stormK = 0), мир сухой и морозный
    if (isWinter()) {
      this.snowK = s.rain
      this.rainK = 0
      this.stormK = 0
    } else {
      this.snowK = 0
      this.rainK = s.rain
      this.stormK = s.storm
    }

    // v166 «МОКРОСТЬ»: интегратор воды на мире — лужи/машина/
    // потёки/сцепление следуют за ним с ИНЕРЦИЕЙ: дождь наполняет
    // ~40 с до полной, высыхает ~170 с (3 мин) — мокрый город
    // остаётся мокрым и после фронта, как в жизни
    const wetTgt = this.rainK > 0.02 ? Math.min(1, this.rainK * 1.25) : 0
    const wetRate = wetTgt > this.wetness ? 1 / 40 : 1 / 170
    this.wetness += Math.sign(wetTgt - this.wetness) * wetRate * dt
    this.wetness = Math.max(0, Math.min(1, this.wetness))

    // v166: лужи — растут с мокростью, сжимаются при высыхании;
    // обновляем только когда wetness реально меняется (±0.005)
    if (this.puddles && this.puddleK && this.puddleCap && this.puddlePos && this.nPud > 0) {
      const wDelta = Math.abs(this.wetness - this.puddleK[0]) > 0.004 || this.puddleK[0] === 0 && this.wetness > 0
      if (wDelta) {
        // каждая лужа: своя скорость наполнения (неровности)
        for (let i = 0; i < this.nPud; i++) {
          const ki = Math.min(1, this.wetness * (0.7 + 0.5 * ((i * 7919) % 13) / 13))
          this.puddleK[i] = ki
          const r = this.puddleCap[i] * (0.25 + 0.75 * ki)
          const cx = this.pxArr[i], cz = this.pzArr[i]
          // v167: НАД полотном — семплер верха дороги (+0.03), не
          // terrainHeight (лужи больше не уходят под асфальт)
          const y = this._roadTopAt(cx, cz) + 0.03
          // квада 4 вершины (r × r·0.55 — круглая «калушка»:
          // ориентация по дороге не хранится, честнее круглых
          // в случайную сторону вытянутых)
          const p = this.puddlePos
          p[i * 12] = cx - r; p[i * 12 + 1] = y; p[i * 12 + 2] = cz - r * 0.55
          p[i * 12 + 3] = cx + r; p[i * 12 + 4] = y; p[i * 12 + 5] = cz - r * 0.55
          p[i * 12 + 6] = cx + r; p[i * 12 + 7] = y; p[i * 12 + 8] = cz + r * 0.55
          p[i * 12 + 9] = cx - r; p[i * 12 + 10] = y; p[i * 12 + 11] = cz + r * 0.55
        }
        ;(this.puddles.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
        this.puddles.visible = this.wetness > 0.08
        this.puddleVisible = this.wetness > 0.08
      }
    }
    // v169: плёнки топлива у АЗС/промысла — fade по мокрости
    this.updateFilms(dt)

    // v166: ПОТЁКИ с крыш — капли срываются с краёв крыш
    // ближайших зданий в дождь; падают ~0.8 с (высота карниза),
    // у земли — исчезают. Спавн ~rainK·12 капель/с на здание.
    if (this.dripSys && this.dripLife) {
      const raining2 = this.rainK > 0.2
      const pos2 = this.dripSys.geo.attributes.position as THREE.BufferAttribute
      const arr = pos2.array as Float32Array
      const spots = this.dripSpots
      let n = 0
      if (raining2) {
        for (let i = 0; i < spots.length; i++) {
          if (this.dripLife[i] <= 0 && Math.random() < this.rainK * dt * 12) {
            this.dripLife[i] = 0.55 + Math.random() * 0.5
            arr[i * 3] = spots[i].x + (Math.random() - 0.5) * 0.3
            arr[i * 3 + 1] = spots[i].y - 0.1
            arr[i * 3 + 2] = spots[i].z + (Math.random() - 0.5) * 0.3
          }
        }
      }
      // живые капли падают; drawRange только по живым (компактно
      // пересобираем живые в начало буфера — без аллокаций)
      for (let i = 0; i < spots.length; i++) {
        if (this.dripLife[i] > 0) {
          this.dripLife[i] -= dt
          if (this.dripLife[i] > 0) {
            arr[n * 3] = arr[i * 3]
            arr[n * 3 + 1] = arr[i * 3 + 1] - (0.8 - this.dripLife[i]) * 0.35
            arr[n * 3 + 2] = arr[i * 3 + 2]
            n++
          }
        }
      }
      pos2.needsUpdate = true
      this.dripSys.geo.setDrawRange(0, n)
      this.dripSys.mesh.visible = n > 0
    }

    // v167 «КРУГИ НА ВОДЕ»: в дождь капли бьют по земле вокруг
    // камеры — кольцо растёт 0.5 с и гаснет; частота ~rainK·46/с
    if (this.splash.length) {
      const rate = this.rainK > 0.15 ? this.rainK * 46 : 0
      if (rate > 0) {
        const spawn = rate * dt
        for (let k = 0; k < spawn; k++) {
          if (Math.random() < spawn - k) {
            const sp = this.splash[this.splashCursor]
            this.splashCursor = (this.splashCursor + 1) % this.splash.length
            const x = cameraPos.x + (Math.random() - 0.5) * 46
            const z = cameraPos.z + (Math.random() - 0.5) * 46
            sp.mesh.position.set(x, this._roadTopAt(x, z) + 0.04, z)
            sp.mesh.scale.setScalar(0.25 + Math.random() * 0.4)
            sp.t = 0.5
            sp.mesh.visible = true
          }
        }
      }
      for (const sp of this.splash) {
        if (sp.t > 0) {
          sp.t -= dt
          const k = Math.max(0, sp.t / 0.5)
          sp.mat.opacity = 0.55 * k * this.rainK
          sp.mesh.scale.multiplyScalar(1 + dt * 2.4)
          if (sp.t <= 0) sp.mesh.visible = false
        }
      }
    }

    const raining = this.rainK > 0.02
    // v262 «БУРЯ»: ветер ЗИМОЙ — от силы снега (баллистика v260 и
    // наклон дыма/позёмки честные и в метель): метель 4-8 м/с,
    // БУРЯ до ~18 м/с с порывами — как настоящий буран.
    // v272 БАГФИКС (аудит): раньше летний ветер считался ТОЛЬКО в
    // ветке if(raining) ниже — после ухода ливня windMs навсегда
    // застывал на последнем штормовом значении (до 12 м/с): пули
    // сносило на 3-4 м в ясную погоду. Теперь летом ветер живёт
    // ВСЕГДА (в дождь сильнее, в ясь — бриз), а winter-ветка
    // по-прежнему выше.
    if (isWinter()) {
      this.wind = (1.5 + 16 * this.snowK * this.snowK)
        * (0.85 + 0.25 * Math.sin(t * 0.31) + 0.12 * Math.sin(t * 1.7))
      // курс ветра медленно гуляет (как v260 в дождь)
      const wobble = 0.5 * Math.sin(t * 0.05 + this.seed)
      const cxw = Math.cos(wobble), czw = Math.sin(wobble)
      const nx = this.windDirX * cxw - this.windDirZ * czw
      const nz = this.windDirX * czw + this.windDirZ * cxw
      const L = Math.hypot(nx, nz) || 1
      this.windDirX = nx / L
      this.windDirZ = nz / L
    } else if (this.mesh && this.geo && this.positions) {
      // ЛЕТО: бриз в ясную погоду, усиливается с дождём/грозой —
      // считается КАЖДЫЙ кадр независимо от флагов видимости меша
      this.wind = (2.5 + 6.5 * this.rainK + 3 * this.stormK)
        * (0.8 + 0.25 * Math.sin(t * 0.31) + 0.12 * Math.sin(t * 1.7))
    }
    if (this.mesh && this.geo && this.positions) {
      this.mesh.visible = raining
      if (raining) {
        const fall = this.vel * (0.85 + 0.3 * this.rainK) * dt
        const drift = this.wind * dt
        // все капли падают всегда (чтобы усиление дождя не
        // «выпрыгивало» из воздуха) — рисуется только доля
        for (let i = 0; i < this.count; i++) {
          const i6 = i * 6
          this.positions[i6 + 1] -= fall
          this.positions[i6 + 4] -= fall
          this.positions[i6] += drift
          this.positions[i6 + 3] += drift
          if (this.positions[i6 + 4] < -4) {
            const x = (Math.random() - 0.5) * 70
            const z = (Math.random() - 0.5) * 70
            const y = 30 + Math.random() * 8
            const len = 0.55 + Math.random() * 0.35
            this.positions[i6] = x; this.positions[i6 + 1] = y; this.positions[i6 + 2] = z
            this.positions[i6 + 3] = x + this.wind * 0.022
            this.positions[i6 + 4] = y - len
            this.positions[i6 + 5] = z
          }
        }
        this.geo.attributes.position.needsUpdate = true
        this.mesh.position.copy(cameraPos)
        // v170 «КОСОЙ ДОЖДЬ»: на движении штрихи наклоняются
        // навстречу ходу — локальная ось Y меша смотрит по вектору
        // (v_камеры, v_падения): при 20 м/с наклон ≈37°, как
        // настоящий ливень из лейки. Кэп 50° — сильнее уже маска
        {
          const h = Math.hypot(this.camVel.x, this.camVel.z)
          const fallV = this.vel * (0.85 + 0.3 * this.rainK)
          const maxH = fallV * 1.19   // tan(50°)
          let hx = this.camVel.x, hz = this.camVel.z
          if (h > maxH) { const s = maxH / h; hx *= s; hz *= s }
          this._tilt.set(hx, fallV, hz).normalize()
          this.mesh.quaternion.setFromUnitVectors(WeatherSystem._UP, this._tilt)
        }
        // v76: интенсивность = сколько штрихов рисуем (drawRange
        // — ноль аллокаций) + плотнее цвет в ливень
        const activeN = Math.round(this.count * Math.min(1, this.rainK * 1.15))
        this.geo.setDrawRange(0, activeN * 2)
        const mat = this.mesh.material as THREE.LineBasicMaterial
        mat.opacity = 0.5 * (0.3 + 0.7 * Math.min(1, this.rainK))
      }
    }

    // молнии: только в ГРОЗЕ (stormK > 0.55), чаще при пике;
    // вспышка + видимый болт + гром (с задержкой, как в жизни)
    let flash = 0
    if (this.stormK > 0.55) {
      this.boltT -= dt
      if (this.boltT <= 0) {
        this.boltT = (14 + Math.random() * 24) * (1.25 - 0.55 * this.stormK)
        this.flashT = 0.22
        const dist = 150 + Math.random() * 600
        this.spawnBolt(cameraPos, dist)
        this.onThunder?.(dist)
      }
    } else {
      // фронт ушёл — следующая гроза начинается «с нуля»
      this.boltT = Math.max(this.boltT, 8)
    }
    if (this.flashT > 0) {
      this.flashT -= dt
      flash = Math.max(0, Math.sin((0.22 - Math.max(0, this.flashT)) / 0.22 * Math.PI))
    }
    // v14: болт живёт ~0.26 с и мерцает (двойная вспышка, как настоящий)
    if (this.boltTTL > 0 && this.boltCore && this.boltGlow && this.boltBranch) {
      this.boltTTL -= dt
      const k = Math.max(0, this.boltTTL / 0.26)
      const flicker = k > 0.55 ? 1 : k > 0.42 ? 0.12 : k > 0.2 ? 0.85 : Math.max(0, k / 0.2)
      ;(this.boltCore.material as THREE.MeshBasicMaterial).opacity = 0.92 * flicker
      ;(this.boltGlow.material as THREE.MeshBasicMaterial).opacity = 0.35 * flicker
      ;(this.boltBranch.material as THREE.LineBasicMaterial).opacity = 0.7 * flicker
      if (this.boltTTL <= 0) {
        this.boltCore.visible = false
        this.boltGlow.visible = false
        this.boltBranch.visible = false
      }
    }
    return { flash, cloud: this.cloudK, rain: this.rainK, storm: this.stormK, fog: this.fogK }
  }

  /** v14 «ГРОЗА»: ломаный канал от неба до земли + ветвь.
   * Точка удара — на реальной дистанции молнии от камеры
   * (гром теперь приходит с честной задержкой dist/343 c).
   * Канал — ЛЕНТА, развёрнутая к камере: ядро ~1.2 м + свечение ~3.5 м */
  private spawnBolt(cameraPos: THREE.Vector3, dist: number) {
    if (!this.boltCore || !this.boltGlow || !this.boltBranch) return
    const ang = Math.random() * Math.PI * 2
    const gx = cameraPos.x + Math.cos(ang) * dist
    const gz = cameraPos.z + Math.sin(ang) * dist
    const topY = 185
    // v56: низ канала — над МЕСТНОЙ поверхностью (море 0 / «ТИХОЕ»
    // 6.5): раньше max(террен,0) клал болт «в воду» озера на 4 м
    const botY = Math.max(waterSurfaceAt(gx, gz) ?? terrainHeight(gx, gz), 0) + 2
    // канал: 16 точек, дрожь сильнее в середине
    for (let i = 0; i < 16; i++) {
      const t = i / 15
      const sway = (1 - Math.abs(t - 0.5) * 2) * 13
      this.boltPts[i]!.set(
        gx + (Math.random() - 0.5) * sway,
        topY + (botY - topY) * t,
        gz + (Math.random() - 0.5) * sway)
    }
    // лента развёрнута к камере: перпендикуляр к лучу камера→удар
    const toCam = new THREE.Vector3(cameraPos.x - gx, 0, cameraPos.z - gz).normalize()
    const perp = new THREE.Vector3(-toCam.z, 0, toCam.x)
    const fillRibbon = (mesh: THREE.Mesh, halfW: number) => {
      const attr = mesh.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < 16; i++) {
        const p = this.boltPts[i]!
        attr.setXYZ(i * 2, p.x + perp.x * halfW, p.y, p.z + perp.z * halfW)
        attr.setXYZ(i * 2 + 1, p.x - perp.x * halfW, p.y, p.z - perp.z * halfW)
      }
      attr.needsUpdate = true
      mesh.geometry.computeBoundingSphere()
      mesh.visible = true
    }
    // ядро 0.6 м полуширины + свечение 1.8 м (аддитивное)
    fillRibbon(this.boltCore, 0.6)
    fillRibbon(this.boltGlow, 1.8)
    // ветвь от середины канала вниз-вбок
    const bp = this.boltBranch.geometry.attributes.position as THREE.BufferAttribute
    const mid = this.boltPts[8]!
    const dirX = (Math.random() - 0.5) * 46
    const dirZ = (Math.random() - 0.5) * 46
    for (let i = 0; i < 6; i++) {
      const t = i / 5
      bp.setXYZ(i,
        mid.x + dirX * t + (Math.random() - 0.5) * 7,
        mid.y - (mid.y - botY) * 0.55 * t,
        mid.z + dirZ * t + (Math.random() - 0.5) * 7)
    }
    bp.needsUpdate = true
    this.boltBranch.geometry.computeBoundingSphere()
    this.boltBranch.visible = true
    this.boltTTL = 0.26
  }

  dispose(scene: THREE.Scene) {
    // v272: кэш фронтов (см. target) — не тащить в следующий матч
    this._targetCache.clear()
    if (this.mesh) {
      scene.remove(this.mesh)
      this.geo?.dispose()
      ;(this.mesh.material as THREE.Material).dispose()
      this.mesh = null
      this.geo = null
      this.positions = null
    }
    for (const m of [this.boltCore, this.boltGlow]) {
      if (!m) continue
      scene.remove(m)
      m.geometry.dispose()
      ;(m.material as THREE.Material).dispose()
    }
    this.boltCore = null
    this.boltGlow = null
    if (this.boltBranch) {
      scene.remove(this.boltBranch)
      this.boltBranch.geometry.dispose()
      ;(this.boltBranch.material as THREE.Material).dispose()
      this.boltBranch = null
    }
    // v272 БАГФИКС УТЕЧЕК (аудит «ПРОКАЧАЙ ИГРУ»): dispose чистил
    // только дождь и болты — ЛУЖИ (geometry + материал с
    // onBeforeCompile), ПОТЁКИ (geometry + PointsMaterial), ПЛЁНКИ
    // ДОЖДЯ НА СТЁКЛАХ (geometry + материал + CanvasTexture) и
    // ~36 splash-мешей с индивидуальными материалами оставались
    // в GPU на каждый матч. game.ts:9716 traverse-ит только
    // геометрию — материалы/текстуры не освобождались никем.
    if (this.puddles) {
      scene.remove(this.puddles)
      this.puddles.geometry.dispose()
      ;(this.puddles.material as THREE.Material).dispose()
      this.puddles = null
    }
    if (this.dripSys) {
      scene.remove(this.dripSys.mesh)
      this.dripSys.geo.dispose()
      ;(this.dripSys.mesh.material as THREE.Material).dispose()
      this.dripSys = null
    }
    if (this.films) {
      scene.remove(this.films)
      this.films.geometry.dispose()
      this.filmMat?.dispose()
      this.filmTex?.dispose()
      this.films = null
      this.filmMat = null
      this.filmTex = null
    }
    for (const sp of this.splash) {
      scene.remove(sp.mesh)
      sp.mesh.geometry.dispose()
      sp.mat.dispose()
    }
    this.splash.length = 0
  }
}
