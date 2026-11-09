// ============================================================
// v45 «ПРОКАТ»: ТИР «МИШЕНЬ» — стрелковый павильон в парке
// «ЛУЧ» (северо-западный газон, огонь на юг). Прилавок под
// полосатым навесом, табличка, 5 деревянных уток на столбах
// в 12–18 м; утки ходят вверх-вниз (прячутся за планки-бермы),
// попадание роняет утку. Каждое 3-е попадание — ПРИЗ на
// прилавок (бинт/патроны/болты — тем, кто не прошёл мимо).
//
// Попадание ловится в общей трассе пуль game.ts (рядом с
// минами v37): сфера r 0.34 вокруг утки, только когда утка
// ПОДНЯТА. Прилавок — динамический бокс-коллайдер (пули и
// игрок его не проходят). Табличка — canvas-текстура (в
// headless-тестах — просто цветная доска).
// ============================================================

import * as THREE from 'three'
import { dynamicColliders, type Collider } from './physics'
import { TIR, PARK } from './world'
import type { LootItem } from './loot'

interface Duck {
  group: THREE.Group        // вращается rotation.x при падении
  center: THREE.Vector3     // мировая точка прицеливания (столб верх)
  phase: number             // сдвиг цикла (утки ходят вразнобой)
  cycleT: number            // таймер цикла поднят/спрятана
  up: boolean               // цикл: утка поднята
  knocked: boolean          // сбита пулей (лежит за бермой)
  knockT: number            // сколько лежит
}

export interface TirHitResult {
  hits: number              // всего попаданий
  prize: LootItem[] | null  // приз (каждое prizeEvery-е попадание)
}

/** таблица призов (по кругу — детерминизм для тестов) */
const PRIZES: LootItem[][] = [
  [{ kind: 'heal', id: 'bandage', amount: 2 }],
  [{ kind: 'ammo', id: '762', amount: 30 }],
  [{ kind: 'ammo', id: '545', amount: 30 }],
  [{ kind: 'heal', id: 'energy', amount: 1 }],
  [{ kind: 'ammo', id: 'bolt', amount: 6 }],
  [{ kind: 'ammo', id: '9mm', amount: 24 }],
]

function raySphereT(o: THREE.Vector3, d: THREE.Vector3, c: THREE.Vector3, r: number): number {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z
  const b = ox * d.x + oy * d.y + oz * d.z
  const cc = ox * ox + oy * oy + oz * oz - r * r
  const disc = b * b - cc
  if (disc < 0) return -1
  const sq = Math.sqrt(disc)
  let t = -b - sq
  if (t < 0) t = -b + sq
  return t < 0 ? -1 : t
}

export class TirSystem {
  ducks: Duck[] = []
  hitsTotal = 0
  /** v59 БАГФИКС «бесконечная кормушка»: призов за матч — максимум
 *  6 (PRIZES как раз 6): утки reset-ятся бесконечно, и «каждое 3-е
 *  попадание» превращало павильон в вечный источник патронов/
 *  аптечек (~10 призов/мин бесконечно). Остальные попадания —
 *  только счёт/щепки. Тесты видят prizesLeft напрямую */
  prizesLeft = 6
  private scene: THREE.Scene
  private root = new THREE.Group()
  private collider: Collider
  private duckMat: THREE.MeshLambertMaterial
  private knockedDown = -1.45   // утка падает на спину за берму

  constructor(scene: THREE.Scene, hi: boolean) {
    this.scene = scene
    const gy = PARK.baseH
    const steel = new THREE.MeshLambertMaterial({ color: 0x61666e })
    const wood = new THREE.MeshLambertMaterial({ color: 0x7d5838 })
    const woodD = new THREE.MeshLambertMaterial({ color: 0x5e4228 })
    const red = new THREE.MeshLambertMaterial({ color: 0xb03028 })
    const white = new THREE.MeshLambertMaterial({ color: 0xe8e4da })
    this.duckMat = new THREE.MeshLambertMaterial({ color: 0xd8b830 })
    const beakMat = new THREE.MeshLambertMaterial({ color: 0xd86820 })

    // ---- ПАВИЛЬОН СТРЕЛКА (прилавок + навес + табличка) ----
    {
      const cx = TIR.x, cz = TIR.z
      const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 0.8), wood)
      counter.position.set(cx, gy + 1.02, cz)
      counter.castShadow = hi; counter.receiveShadow = hi
      this.root.add(counter)
      // фартук прилавка (лицевая доска)
      const apron = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.95, 0.1), woodD)
      apron.position.set(cx, gy + 0.5, cz - 0.36)
      this.root.add(apron)
      // 4 стойки навеса
      for (const sx of [-1.55, 1.55]) for (const sz of [-0.55, 0.75]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.7, 8), steel)
        post.position.set(cx + sx, gy + 1.35, cz + sz)
        post.castShadow = hi
        this.root.add(post)
      }
      // навес в полоску (полосы — сегментыbox-ов)
      for (let s = 0; s < 6; s++) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 2.6), s % 2 ? white : red)
        seg.position.set(cx - 1.55 + 0.31 + s * 0.62, gy + 2.72, cz + 0.1)
        seg.rotation.x = -0.12
        seg.castShadow = hi
        this.root.add(seg)
      }
      // табличка «ТИР • МИШЕНЬ» (canvas; headless — цветная доска)
      const boardMat = typeof document !== 'undefined' ? this.signMaterial() : red
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.62, 0.08), boardMat)
      board.position.set(cx, gy + 3.15, cz + 0.35)
      this.root.add(board)
      // прилавок — динамический коллайдер (пули/игрок не проходят)
      this.collider = { kind: 'box', cx, cz, y0: gy, y1: gy + 1.1, hx: 1.75, hz: 0.55 }
      dynamicColliders.push(this.collider)
    }

    // ---- ЛИНИЯ УТОК (столбы + бермы + утки) ----
    for (let i = 0; i < TIR.ducks.length; i++) {
      const d = TIR.ducks[i]
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, TIR.duckY, 8), steel)
      post.position.set(d.x, gy + TIR.duckY / 2, d.z)
      post.castShadow = hi
      this.root.add(post)
      // берма-планка ЗА уткой (от стрелка): сбитая утка прячется
      const berm = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, 0.09), woodD)
      berm.position.set(d.x, gy + TIR.duckY + 0.14, d.z + 0.22)
      berm.castShadow = hi
      this.root.add(berm)
      // берма на двух ножках
      for (const lx of [-0.5, 0.5]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), woodD)
        leg.position.set(d.x + lx, gy + 0.31, d.z + 0.22)
        this.root.add(leg)
      }

      // утка: тело + голова + клюв (носом к стрелку — на север)
      // v52 БАГФИКС: rotation.y=π разворачивал клюв ЮГ — от стрелка
      // (нос модели на локальном −Z: без поворота = мир −Z = север)
      const g = new THREE.Group()
      g.position.set(d.x, gy + TIR.duckY + 0.08, d.z)
      g.rotation.y = 0
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.52), this.duckMat)
      body.castShadow = hi
      g.add(body)
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.22), this.duckMat)
      head.position.set(0, 0.26, -0.26)
      g.add(head)
      const beak = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.14), beakMat)
      beak.position.set(0, 0.24, -0.42)
      g.add(beak)
      // крыло-полоска по бокам (силуэт «деревянной галерейной» утки)
      for (const sgn of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.3), this.duckMat)
        wing.position.set(sgn * 0.17, 0.02, 0.02)
        g.add(wing)
      }
      this.root.add(g)
      this.ducks.push({
        group: g,
        center: new THREE.Vector3(d.x, gy + TIR.duckY + 0.12, d.z),
        phase: i * 1.7,
        cycleT: i * 1.7,
        up: true,
        knocked: false,
        knockT: 0,
      })
    }
    scene.add(this.root)
  }

  /** canvas-табличка «ТИР • МИШЕНЬ» (браузер) */
  private signMaterial(): THREE.MeshLambertMaterial {
    const cnv = document.createElement('canvas')
    cnv.width = 512; cnv.height = 144
    const gc = cnv.getContext('2d')!
    gc.fillStyle = '#b03028'
    gc.fillRect(0, 0, 512, 144)
    gc.strokeStyle = '#ffe9a8'
    gc.lineWidth = 8
    gc.strokeRect(10, 10, 492, 124)
    gc.fillStyle = '#ffe9a8'
    gc.font = 'bold 84px Arial'
    gc.textAlign = 'center'
    gc.textBaseline = 'middle'
    gc.fillText('ТИР «МИШЕНЬ»', 256, 78)
    const tex = new THREE.CanvasTexture(cnv)
    tex.colorSpace = THREE.SRGBColorSpace
    return new THREE.MeshLambertMaterial({ map: tex })
  }

  /** цикл уток + анимация падения (каждый кадр) */
  update(dt: number) {
    for (const d of this.ducks) {
      if (d.knocked) {
        d.knockT += dt
        // плавно падает на спину
        d.group.rotation.x = Math.max(this.knockedDown, d.group.rotation.x - dt * 9)
        if (d.knockT > TIR.knockRest) {
          d.knocked = false
          d.cycleT = 0
          d.up = true
          d.group.rotation.x = 0
        }
        continue
      }
      d.cycleT += dt
      if (d.up && d.cycleT > TIR.upT) { d.up = false; d.cycleT = 0 }
      else if (!d.up && d.cycleT > TIR.downT) { d.up = true; d.cycleT = 0 }
      const target = d.up ? 0 : this.knockedDown
      const cur = d.group.rotation.x
      d.group.rotation.x = Math.abs(target - cur) < 0.02 ? target : cur + Math.sign(target - cur) * Math.min(Math.abs(target - cur), dt * (d.up ? 3.4 : 5.2))
    }
  }

  /** луч против поднятых уток (r 0.34) — попадание пули.
   *  v49 БАГФИКС «неуязвимая на спуске»: флаг d.up переключался
   *  МГНОВЕННО на границе цикла, а анимация наклона шла ещё 0.28–0.43 с
   *  (3.4–5.2 рад/с) — в это время ЗАМЕТНО торчащая утка была уже
   *  «неуязвимой», пуля регистрировалась как промах в берму. Теперь
   *  поражаемость следует за АНИМАЦИЕЙ (наклонена > ~30° — уже нет) */
  raycastHit(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): { idx: number; dist: number } | null {
    let best: { idx: number; dist: number } | null = null
    for (let i = 0; i < this.ducks.length; i++) {
      const d = this.ducks[i]
      if (d.knocked || d.group.rotation.x < -0.55) continue
      const t = raySphereT(origin, dir, d.center, 0.34)
      if (t >= 0 && t < maxDist && (!best || t < best.dist)) {
        best = { idx: i, dist: t }
      }
    }
    return best
  }

  /** утка сбита: fall + счёт + приз (каждое prizeEvery-е) */
  hit(idx: number): TirHitResult {
    const d = this.ducks[idx]
    if (!d || d.knocked) return { hits: this.hitsTotal, prize: null }
    d.knocked = true
    d.knockT = 0
    this.hitsTotal++
    let prize: LootItem[] | null = null
    if (this.hitsTotal % TIR.prizeEvery === 0 && this.prizesLeft > 0) {
      // v59: приз выдаётся, пока есть призовой лимит (см. поле)
      this.prizesLeft--
      prize = PRIZES[Math.floor(this.hitsTotal / TIR.prizeEvery - 1) % PRIZES.length]
    }
    return { hits: this.hitsTotal, prize }
  }

  /** точка спавна призов — на прилавке */
  get prizeSpot(): THREE.Vector3 {
    return new THREE.Vector3(TIR.x, PARK.baseH + 1.12, TIR.z + 0.35)
  }

  dispose() {
    const i = dynamicColliders.indexOf(this.collider)
    if (i >= 0) dynamicColliders.splice(i, 1)
    this.scene.remove(this.root)
    this.root.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.geometry.dispose()
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        for (const mm of mats) {
          const map = (mm as THREE.MeshLambertMaterial).map
          if (map) map.dispose()
          mm.dispose()
        }
      }
    })
    this.ducks.length = 0
  }
}
