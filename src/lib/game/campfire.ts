// v269 «ЖИВОЙ КОСТЁР»: постоянный огонь у костра дозорного
// (мыс SIGNAL у южной станции канатки «ФАКЕЛ»: каменное кольцо
// + брёвна стоят со старта мира, но огня НЕ было — декорация
// «мёртвая», ночью пост тонул в темноте). Теперь: мерцающий
// PointLight (гало на камнях/брёвнах/земле), языки огня
// (additive-спрайты, тот же стиль, что fireZone у молотова),
// лёгкий дым-искры вверх, звук потрескивания не делаем (костёр
// далеко от маршрутов, звук в 3D-позиционировании игре не
// завезён — лишний аудиообъект ради 1 точки не оправдан).
// Экономика кадра: 1 PointLight + 12 спрайтов + 1 дыменный
// спрайт; на low-качестве свет не создаём (только спрайты).
import * as THREE from 'three'

export interface Campfire {
  /** тик мерцания (вызывать из update игры, dt в сек) */
  update(dt: number): void
  dispose(): void
  /** v270 «ОТДЫХ У КОСТРА»: мировая позиция очага (для геймплея —
   *  реген HP рядом; отдельные костры несут свои координаты) */
  pos: THREE.Vector3
  /** v270: радиус зоны отдыха (м от центра очага) */
  restRadius: number
}

export function createCampfire(
  scene: THREE.Scene,
  x: number, y: number, z: number,
  quality: 'low' | 'high' | 'ultra',
): Campfire {
  const base = new THREE.Vector3(x, y, z)
  const t0 = Math.random() * 20

  // --- v270 «УГЛИ» (замена старого): в мире под костром уже лежит
  // плоский золы-круг из world.ts (CircleGeometry darkM) — он мёртвый
  // и при свете костра выглядит серым пятном. Ставим ПОВЕРХ него
  // тлеющие угли: 7-9 «головёшек»-обломков (эмиссивный материал
  // без света — дешевле) с пульсирующим свечением в такт мерцанию
  // света. Без фактических файлов текстур, геометрия из коробки.
  const embers: { m: THREE.Mesh; ph: number }[] = []
  {
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0x2a1812, emissive: 0xff5a1e, emissiveIntensity: 0.9,
      roughness: 0.9, metalness: 0,
    })
    const emberMatShared = emberMat
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + Math.random() * 0.4
      const r = 0.14 + Math.sqrt(Math.random()) * 0.4
      const isLog = i % 3 === 0
      const m = new THREE.Mesh(
        isLog
          ? new THREE.CylinderGeometry(0.07, 0.09, 0.5 + Math.random() * 0.3, 6)
          : new THREE.DodecahedronGeometry(0.09 + Math.random() * 0.06, 0),
        emberMatShared,
      )
      m.position.set(x + Math.cos(a) * r, y + 0.06 + (isLog ? 0.08 : 0.04), z + Math.sin(a) * r)
      m.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * 0.8)
      scene.add(m)
      embers.push({ m, ph: Math.random() * 6.28 })
    }
  }

  // --- свет (не на low: 3 динамических источника в кадре дорого) ---
  let light: THREE.PointLight | null = null
  if (quality !== 'low') {
    light = new THREE.PointLight(0xff8a38, 0, 18, 1.8)
    light.position.copy(base).add(new THREE.Vector3(0, 1.0, 0))
    scene.add(light)
  }

  // --- языки огня: additive-спрайты (как fireZone, но бесконечно) ---
  const flames: { s: THREE.Sprite; ph: number; h: number; sway: number }[] = []
  const fireTex = makeFireTexture()
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.SpriteMaterial({
      map: fireTex,
      color: [0xffd060, 0xff8a20, 0xff5510][i % 3],
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    const s = new THREE.Sprite(mat)
    const ang = (i / 12) * Math.PI * 2
    const r = 0.18 + Math.sqrt(Math.random()) * 0.34
    s.position.set(base.x + Math.cos(ang) * r, base.y + 0.22, base.z + Math.sin(ang) * r)
    s.scale.set(0.55, 1.0, 1)
    scene.add(s)
    flames.push({ s, ph: Math.random() * 6.28, h: 0.35 + Math.random() * 0.55, sway: 0.2 + Math.random() * 0.3 })
  }

  // --- дым: один полупрозрачный спрайт, медленно всплывает/растёт ---
  const smokeMat = new THREE.SpriteMaterial({
    map: makeSmokeTexture(),
    color: 0x8a8a8a, transparent: true, opacity: 0.16,
    depthWrite: false,
  })
  const smoke = new THREE.Sprite(smokeMat)
  smoke.position.copy(base).add(new THREE.Vector3(0, 1.9, 0))
  smoke.scale.set(1.6, 1.1, 1)
  scene.add(smoke)

  let dead = false
  let emberMat: THREE.MeshStandardMaterial | null = null
  const emberMatRef = embers.length ? (embers[0].m.material as THREE.MeshStandardMaterial) : null
  if (emberMatRef) emberMat = emberMatRef
  return {
    pos: base,
    restRadius: 4.5,
    update(dt: number) {
      if (dead) return
      const t = t0 + performance.now() / 1000
      // мерцание света: два слоя шума — быстрый треск + медленное дыхание
      if (light) {
        const flick = 0.82 + Math.sin(t * 11.3) * 0.1 + Math.sin(t * 2.7 + 1.3) * 0.08
        light.intensity = 3.1 * flick
      }
      // v270: угли пульсируют в такт (тот же flick, сдвиг фазы по головёшке)
      if (emberMat) {
        const flick = 0.82 + Math.sin(t * 11.3) * 0.1 + Math.sin(t * 2.7 + 1.3) * 0.08
        emberMat.emissiveIntensity = 0.65 + 0.45 * flick
      }
      for (const f of flames) {
        f.ph += dt * (3.4 + f.h * 3)
        const jump = 0.5 + 0.5 * Math.sin(f.ph)
        f.s.position.y = base.y + 0.22 + jump * f.h * 0.55
        f.s.scale.set(0.4 + jump * 0.35, 0.75 + jump * 0.6, 1)
        // лёгкий снос «ветром» (общий для острова — северо-запад)
        f.s.position.x = base.x + Math.sin(f.ph * 0.7) * f.sway
      }
      // дым: медленный подъём + вращение + разбухание по фазе
      const smPh = (t * 0.35) % 1
      smoke.position.y = base.y + 1.6 + smPh * 1.5
      smoke.material.opacity = 0.05 + 0.13 * (1 - smPh)
      smoke.scale.set(1.3 + smPh * 1.4, 0.9 + smPh * 1.1, 1)
    },
    dispose() {
      dead = true
      if (light) { scene.remove(light); light.dispose() }
      for (const f of flames) { scene.remove(f.s); (f.s.material as THREE.Material).dispose() }
      for (const e of embers) scene.remove(e.m)
      if (emberMat) emberMat.dispose()
      scene.remove(smoke)
      smokeMat.dispose()
    },
  }
}

/** мягкое пятно без текстурного файла: радиальный градиент на canvas */
function makeFireTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const rg = g.createRadialGradient(32, 40, 2, 32, 36, 30)
  rg.addColorStop(0, 'rgba(255,240,180,1)')
  rg.addColorStop(0.35, 'rgba(255,160,60,0.85)')
  rg.addColorStop(0.75, 'rgba(255,80,20,0.25)')
  rg.addColorStop(1, 'rgba(255,60,10,0)')
  g.fillStyle = rg
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function makeSmokeTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  for (let i = 0; i < 7; i++) {
    const cx = 20 + Math.random() * 24, cy = 20 + Math.random() * 24
    const rr = 9 + Math.random() * 10
    const rg = g.createRadialGradient(cx, cy, 1, cx, cy, rr)
    rg.addColorStop(0, 'rgba(255,255,255,0.5)')
    rg.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = rg
    g.fillRect(0, 0, 64, 64)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
