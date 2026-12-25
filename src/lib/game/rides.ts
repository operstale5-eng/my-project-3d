// ============================================================
// v45 «ПРОКАТ»: ПОСАДКА НА АТТРАКЦИОНЫ парка «ЛУЧ» — колесо
// обозрения «ЛУЧ-22» и карусель с лошадками.
//
// Жалоба игрока: «Колесо обозрения и карусель — не могу
// садиться». Канатка «ЗАРЯ» (v28) уже научила мир катать
// игрока; здесь тот же приём, но по флагу riding (НЕ driving):
//  • движение заблокировано (позицию синхронизирует аттракцион),
//  • СТРЕЛЬБА РАЗРЕШЕНА — верхняя кабинка (29 м) становится
//    снайперским гнездом на ~63 с оборота (боты честно бьют
//    ответные через открытые проёмы кабинок),
//  • лечение/перезарядка/смена оружия — как обычно.
//
// КОЛЕСО: посадка F у кабинки в НИЖНЕЙ зоне (сиденье не выше
// ног+1 м — «шаг» в кабинку), сидя глаз в поясе окон (crouch).
// Выход F: внизу — чистая высадка сбоку; В ПУТИ — прыжок с
// парашютом (freefall < 85 м — купол открывается сам, как при
// прыжке из кабины канатки).
// КАРУСЕЛЬ: лошадка в 2.6 м (платформа — барьер r 5.6, заходим
// снаружи), выход в любой момент — спешиваемся наружу от
// платформы. Кабинку/лошадку держит RideSystem, геометрия и
// анимация — world.parkAnim (вращение делает game.ts).
// Синхронизация — через localToWorld ПОСЛЕ обновления вращений
// (game.ts вызывает rides.update сразу за парком-анимацией).
// ============================================================

import * as THREE from 'three'
import type { PlayerController } from './player'
import { PARK, terrainHeight } from './world'

/** высадка на рельеф (+2 см, чтобы не «залипать» в плите) */
function terrainHeightSafe(x: number, z: number): number {
  return terrainHeight(x, z) + 0.02
}

/** то, что world кладёт в parkAnim (структурный тип) */
export interface ParkAnimRef {
  wheel: THREE.Group; gondolas: THREE.Group[]
  carousel: THREE.Group; horses: THREE.Group[]; horseBaseY: number[]
  wheelSpin: number; carouselSpin: number
  /** v254: карусель-МОДЕЛЬ (carousel_sf) — вращение и прыжки фигур
   *  делает родной клип GLB; game.ts сам ничего не крутит */
  clipSpin?: boolean
  jet?: THREE.Mesh | null
  balloons?: THREE.Group | null
}

export type RideTicket = { kind: 'wheel' | 'carousel'; idx: number }

export const RIDE = {
  // КОЛЕСО: v175 HQ «Припять» — кабинки прижаты к ободу (корпуса
  // cab###, без тяг); обёртка gondolas[i] стоит в ЦЕНТРЕ корпуса,
  // пол на 0.12 модельных ниже → сиденье 0.91 модельных (глаз
  // crouch выше — над окнами кабинки). Обёртки живут ВНУТРИ
  // масштабированного спина (×5.478), поэтому localToWorld
  // домножит drop на масштаб — в rides.gondolaSeat делим НА него
  wheelSeatDrop: 0.91,
  // посадка: горизонталь до сиденья + сиденье в пределах шага
  wheelBoardR: 2.3,
  wheelStepUp: 1.0,
  // высадка: вбок от кабинки, наружу от центра колеса
  wheelExitOffset: 1.9,
  // КАРУСЕЛЬ: «стремена» на 0.55 ниже седла (глаз 1.62 —
  // над головой лошадки, обзор поверх ушей)
  horseSeatDrop: 0.55,
  carouselBoardR: 2.6,
  carouselExitR: PARK.carouselR + 1.8,
  // лошадка в пределах шага по вертикали (платформа 0.47)
  horseStepUp: 2.2,
}

export class RideSystem {
  ride: RideTicket | null = null
  private pa: ParkAnimRef
  private _v = new THREE.Vector3()

  constructor(pa: ParkAnimRef) {
    this.pa = pa
  }

  /** мировая точка сиденья кабинки idx (низ кабинки).
   *  v175: обёртки HQ-кабинок лежат в масштабированном спине —
   *  localToWorld умножит drop на масштаб родителя, компенсируем.
   *  v272 ПЕРФ (аудит «ПРОКАЧАЙ ИГРУ»): updateMatrixWorld(true)
   *  УБРАН отсюда — его делает boardable ОДИН раз до циклов.
   *  Раньше: 8 гондол + 6 лошадок = 14 полных обходов поддерева
   *  парка с force за кадр, пока игрок в 45 м (boardable зовётся
   *  каждый кадр из промпта game.ts). */
  gondolaSeat(idx: number, out: THREE.Vector3): THREE.Vector3 {
    const sc = this.pa.gondolas[idx].parent?.scale.x || 1
    out.set(0, -RIDE.wheelSeatDrop / sc, 0)
    return this.pa.gondolas[idx].localToWorld(out)
  }

  /** мировая точка седла лошадки idx.
   *  v272 ПЕРФ: updateMatrixWorld — в boardable (см. gondolaSeat) */
  horseSeat(idx: number, out: THREE.Vector3): THREE.Vector3 {
    out.set(0, -RIDE.horseSeatDrop, 0)
    return this.pa.horses[idx].localToWorld(out)
  }

  /** можно ли сесть отсюда (и на что) — F-подсказка/посадка */
  boardable(pos: THREE.Vector3): RideTicket | null {
    // дешёвый гейт: парк далеко — даже матрицы не трогаем
    const dx0 = pos.x - PARK.x, dz0 = pos.z - PARK.z
    if (dx0 * dx0 + dz0 > 45 * 45) return null
    // v272 ПЕРФ: ОДНО обновление мира на кадр вместо 14
    // (было: gondolaSeat/horseSeat звали updateMatrixWorld(true)
    // на каждую из 8 гондол и 6 лошадок — каждый кадр)
    this.pa.wheel.updateMatrixWorld(true)
    this.pa.carousel.updateMatrixWorld(true)
    // колесо: ждём кабинку в нижней зоне (сиденье ≤ ног+1)
    let best: RideTicket | null = null
    let bd = RIDE.wheelBoardR * RIDE.wheelBoardR
    for (let i = 0; i < this.pa.gondolas.length; i++) {
      const s = this.gondolaSeat(i, this._v)
      if (s.y > pos.y + RIDE.wheelStepUp) continue
      const d2 = (s.x - pos.x) ** 2 + (s.z - pos.z) ** 2
      if (d2 < bd) { bd = d2; best = { kind: 'wheel', idx: i } }
    }
    if (best) return best
    // карусель: ближайшая лошадка (за борт платформы)
    bd = RIDE.carouselBoardR * RIDE.carouselBoardR
    for (let i = 0; i < this.pa.horses.length; i++) {
      const s = this.horseSeat(i, this._v)
      if (Math.abs(s.y - pos.y) > RIDE.horseStepUp) continue
      const d2 = (s.x - pos.x) ** 2 + (s.z - pos.z) ** 2
      if (d2 < bd) { bd = d2; best = { kind: 'carousel', idx: i } }
    }
    return best
  }

  /** посадка: возвращает подпись для тоста */
  board(t: RideTicket, player: PlayerController): string {
    this.ride = t
    player.riding = true
    // в кабинке сидим (глаз — в поясе окон); на лошадке — как есть;
    // v254: на оленях/санях модели тоже сидим (глаз 1.05 над ногами) —
    // иначе голова игрока в крыше модели (кромка на 3.5 м)
    player.crouched = t.kind === 'wheel' || !!this.pa.clipSpin
    player.prone = false
    player.cancelActions()
    this.syncPlayer(player)
    return t.kind === 'wheel'
      ? 'КОЛЕСО «ЛУЧ-22»: [F] ВЫЙТИ ВНИЗУ · В ПУТИ — ПРЫЖОК С ПАРАШЮТОМ'
      : 'КАРУСЕЛЬ «ЛУЧ»: [F] — СПЕШИТЬ'
  }

  /** каждый кадр (после обновления вращений парка) */
  update(player: PlayerController) {
    if (this.ride) this.syncPlayer(player)
  }

  private syncPlayer(player: PlayerController) {
    if (!this.ride) return
    // v272: обновление матриц перенесено из сидений (см. boardable).
    // Здесь — точечно для АКТИВНОГО аттракциона (один вызов на кадр,
    // только пока игрок катается): rotation уже новый из анимации
    // парка, а matrixWorld обновится лишь при рендере — без этого
    // localToWorld брал бы матрицы прошлого кадра (отставание ~2 см)
    if (this.ride.kind === 'wheel') {
      this.pa.wheel.updateMatrixWorld(true)
      this.gondolaSeat(this.ride.idx, this._v)
    } else {
      this.pa.carousel.updateMatrixWorld(true)
      this.horseSeat(this.ride.idx, this._v)
    }
    player.pos.set(this._v.x, this._v.y, this._v.z)
  }

  /** F: выход; подпись для тоста */
  exit(player: PlayerController): string {
    const t = this.ride
    if (!t) return ''
    this.ride = null
    player.riding = false
    player.crouched = false
    if (t.kind === 'carousel') {
      // спешиваемся НАРУЖУ от платформы (барьер-цилиндр не толкает)
      const cx = PARK.carouselX, cz = PARK.carouselZ
      const dx = player.pos.x - cx, dz = player.pos.z - cz
      const len = Math.hypot(dx, dz) || 1
      const ex = cx + dx / len * RIDE.carouselExitR
      const ez = cz + dz / len * RIDE.carouselExitR
      player.pos.set(ex, terrainHeightSafe(ex, ez), ez)
      player.setState('ground')
      player.grounded = true
      player.vel.set(0, 0, 0)
      return 'КАРУСЕЛЬ: ПОКАТАЛИСЬ!'
    }
    // колесо: внизу — чистая высадка; в пути — прыжок с парашютом
    this.gondolaSeat(t.idx, this._v)
    if (this._v.y <= PARK.baseH + RIDE.wheelStepUp) {
      // направление высадки: наружу от оси колеса; в НИЖНЕЙ точке
      // кабинка ровно под ступицей — горизонтальная радиаль
      // вырождается, выходим вбок по X (между кабиной и опорами)
      let dx = this._v.x - PARK.wheelX, dz = this._v.z - PARK.wheelZ
      const hlen = Math.hypot(dx, dz)
      if (hlen < 0.5) { dx = 1; dz = 0 }
      else { dx /= hlen; dz /= hlen }
      const ex = this._v.x + dx * RIDE.wheelExitOffset
      const ez = this._v.z + dz * RIDE.wheelExitOffset
      player.pos.set(ex, terrainHeightSafe(ex, ez), ez)
      player.setState('ground')
      player.grounded = true
      player.vel.set(0, 0, 0)
      return 'ВЫШЛИ У НИЖНЕЙ ТОЧКИ'
    }
    // с высоты колеса (< 85 м над рельефом) купол открывается сам
    player.setState('freefall')
    player.vel.set(0, 0, 0)
    return 'ПРЫЖОК С КОЛЕСА — ПАРАШЮТ!'
  }

  /** смерть/конец матча: аккуратно освободить аттракцион */
  detachPlayer(player: PlayerController) {
    if (!this.ride) return
    this.ride = null
    player.riding = false
    player.crouched = false
  }

  get riding(): RideTicket | null {
    return this.ride
  }
}
