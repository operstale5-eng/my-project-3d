#!/usr/bin/env python3
# v239 «ЗИМА»: физика игрока — снег вязнет (ход −22%, бег −28%,
# выносливость тратится быстрее, камера «проваливается» на 6 см),
# лёд скользит (инерция тела), следы ботинок, хруст снега.
import sys

P = 'src/lib/game/player.ts'
s = open(P, encoding='utf-8').read()


def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, f'ожидалось {count} вхождений, найдено {n}: {old[:70]!r}'
    s = s.replace(old, new)


rep("""import { terrainHeight, floorHeight, resolveCollisions, groundHeight, raycastColliders, waterSurfaceAt, bridgeAt, roadSurfaceY, inTunnelVoid } from './world'
""", """import { terrainHeight, floorHeight, resolveCollisions, groundHeight, raycastColliders, waterSurfaceAt, bridgeAt, roadSurfaceY, inTunnelVoid, iceTopAt } from './world'
// v239 «ЗИМА»: снег/лёд под ногами
import { isWinter, winterSurfaceAt } from './winter'
""")

rep("""  stamina = 100
  private sprintLock = false
""", """  stamina = 100
  private sprintLock = false

  // v239 «ЗИМА»: скольжение по льду — горизонтальная скорость ТЕЛА
  // (м/с). На льду она меняется медленно (опора не держит: разгон
  // 2.4 м/с², торможение 0.6 м/с²), на снегу гаснет сразу
  slideX = 0
  slideZ = 0
  /** «проваливание» в снег (м): камера ниже, бег по снегу дороже */
  snowSink = 0
  private printDist = 0
  private printSide = 1
  /** v239: отпечаток ботинка на снегу (x, y, z, yaw) */
  onFootprint?: (x: number, y: number, z: number, yaw: number) => void
""")

# высота глаз: в снегу ноги утопают на 6 см
rep("""    const targetEye = this.prone ? 0.45 : this.crouched ? 1.05 : this.eyeH
""", """    // v239 «ЗИМА»: в снегу ноги утопают — глаза на 6 см ниже
    const targetEye = (this.prone ? 0.45 : this.crouched ? 1.05 : this.eyeH) - this.snowSink
""")

# выносливость: бег по снегу дороже
rep("""    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 9)
""", """    if (this.sprinting) {
      // v239 «ЗИМА»: бег по снегу — выносливость тратится на 30% быстрее
      this.stamina = Math.max(0, this.stamina - dt * 9 * (this.snowSink > 0.02 ? 1.3 : 1))
""")

# скорость по поверхности
rep("""    if (wsSpd !== null && waterTh < wsSpd + 0.2) speed *= 0.52
    speed *= boostSpeed
""", """    if (wsSpd !== null && waterTh < wsSpd + 0.2) speed *= 0.52
    speed *= boostSpeed
    // v239 «ЗИМА»: снег вязнет — шаг −22%, бег −28% (ноги тонут);
    // лёд замедления не даёт (зато скользит — ниже). На палубе моста
    // и на полу дома снега нет — там летняя скорость
    const wIceTop = isWinter() ? iceTopAt(this.pos.x, this.pos.z) : null
    const wSurf = winterSurfaceAt(this.pos.y, wIceTop)
    if (wSurf === 'snow') speed *= this.sprinting ? 0.72 : 0.78
    this.snowSink += ((wSurf === 'snow' ? 0.06 : 0) - this.snowSink) * Math.min(1, dt * 6)
""")

# движение: инерция на льду + следы
rep("""    const len = Math.hypot(mx, mz)
    let moveX = 0, moveZ = 0
    if (len > 0) {
      mx /= len; mz /= len
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
      // вперёд = -Z в локальных координатах
      moveX = (mx * cos - mz * sin)
      moveZ = (-mx * sin - mz * cos)
      // движение подтактами (≤0.22 м за такт): стены нельзя «проскочить»
      // ни на каком FPS, коллизия решается на каждом подтакте
      const dist = speed * dt
      const steps = Math.max(1, Math.min(24, Math.ceil(dist / 0.22)))
      for (let s = 0; s < steps; s++) {
        this.pos.x += moveX * dist / steps
        this.pos.z += moveZ * dist / steps
        resolveCollisions(this.pos, 0.4, 1.8, this.pos.y)
      }
      // шаги
      this.stepDist += speed * dt
      const stepLen = this.sprinting ? 2.6 : this.crouched ? 3.4 : 2.0
      if (this.stepDist > stepLen) {
        this.stepDist = 0
""", """    const len = Math.hypot(mx, mz)
    let moveX = 0, moveZ = 0
    let vx = 0, vz = 0
    if (len > 0) {
      mx /= len; mz /= len
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
      // вперёд = -Z в локальных координатах
      moveX = (mx * cos - mz * sin)
      moveZ = (-mx * sin - mz * cos)
      vx = moveX * speed
      vz = moveZ * speed
    }
    // v239 «ЗИМА»: на льду тело несёт ИНЕРЦИЯ — скорость догоняет
    // ввод медленно (разгон/поворот с запаздыванием), после
    // отпускания клавиш игрок скользит ещё 2-4 с. Снег/лето: скорость
    // следует за вводом мгновенно (как до v239)
    const sliding = isWinter() && (wSurf === 'ice' || Math.hypot(this.slideX, this.slideZ) > 0.04)
    if (sliding) {
      const onIce = wSurf === 'ice'
      const rate = len > 0 ? (onIce ? 2.4 : 12) : (onIce ? 0.6 : 10)
      const f = 1 - Math.exp(-rate * dt)
      this.slideX += (vx - this.slideX) * f
      this.slideZ += (vz - this.slideZ) * f
      vx = this.slideX
      vz = this.slideZ
    } else {
      this.slideX = 0
      this.slideZ = 0
    }
    const vSpd = Math.hypot(vx, vz)
    if (len > 0 || vSpd > 0.04) {
      const ux = vSpd > 0 ? vx / vSpd : 0
      const uz = vSpd > 0 ? vz / vSpd : 0
      // движение подтактами (≤0.22 м за такт): стены нельзя «проскочить»
      // ни на каком FPS, коллизия решается на каждом подтакте
      const dist = vSpd * dt
      const steps = Math.max(1, Math.min(24, Math.ceil(dist / 0.22)))
      for (let s = 0; s < steps; s++) {
        this.pos.x += ux * dist / steps
        this.pos.z += uz * dist / steps
        resolveCollisions(this.pos, 0.4, 1.8, this.pos.y)
      }
      // v239 «ЗИМА»: СЛЕДЫ — каждый полушаг печатает одну ногу
      // (лево/право чередуются), носок по ходу движения
      if (wSurf === 'snow' && len > 0) {
        this.printDist += vSpd * dt
        const half = (this.sprinting ? 2.6 : this.crouched ? 3.4 : 2.0) / 2
        if (this.printDist >= half) {
          this.printDist = 0
          this.printSide = -this.printSide
          const lx = uz * this.printSide * 0.13
          const lz = -ux * this.printSide * 0.13
          this.onFootprint?.(this.pos.x + ux * 0.22 + lx, this.pos.y, this.pos.z + uz * 0.22 + lz, Math.atan2(ux, uz))
        }
      }
    }
    if (len > 0) {
      // шаги
      this.stepDist += vSpd * dt
      const stepLen = this.sprinting ? 2.6 : this.crouched ? 3.4 : 2.0
      if (this.stepDist > stepLen) {
        this.stepDist = 0
""")

# звук шага по поверхности: снег/лёд
rep("""  private stepSurface(): 'grass' | 'metal' | 'wood' | 'dirt' | 'gravel' | 'concrete' | 'water' | undefined {
    try {
      const { x, y, z } = this.pos
      // мосты: палуба — металл (у всех наших мостов стальная)
      const b = bridgeAt(x, z)
      if (b) {
        const deckY = roadSurfaceY(x, z)
        if (deckY !== null && Math.abs(y - deckY) < 2.5) return 'metal'
      }
""", """  private stepSurface(): 'grass' | 'metal' | 'wood' | 'dirt' | 'gravel' | 'concrete' | 'water' | 'snow' | 'ice' | undefined {
    try {
      const { x, y, z } = this.pos
      // мосты: палуба — металл (у всех наших мостов стальная);
      // v239 «ЗИМА»: зимой палуба под снегом
      const b = bridgeAt(x, z)
      if (b) {
        const deckY = roadSurfaceY(x, z)
        if (deckY !== null && Math.abs(y - deckY) < 2.5) return isWinter() ? 'snow' : 'metal'
      }
""")
rep("""      // подземка — бетонный пол
      if (inTunnelVoid(x, y, z)) return 'concrete'
""", """      // подземка — бетонный пол
      if (inTunnelVoid(x, y, z)) return 'concrete'
      // v239 «ЗИМА»: под открытым небом — лёд (звон) или снег (хруст)
      if (isWinter()) {
        const it = iceTopAt(x, z)
        if (it !== null && y <= it + 0.35) return 'ice'
        return 'snow'
      }
""")

open(P, 'w', encoding='utf-8').write(s)
print('player.ts: зимняя физика внесена')
