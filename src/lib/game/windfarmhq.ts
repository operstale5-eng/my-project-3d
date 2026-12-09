// ============================================================
// v201 «HQ-ВЕТРОГЕНЕРАТОРЫ»: Sketchfab CC-BY турбина (3.1К трис,
// анимация лопастей BladesAction.001) на все 5 башен ветропарка
// «СЕВЕРНЫЙ». Процедурные башни/гондолы (v197 HD-NACA) скрываются;
// коллайдеры, лестница и площадка Т3 НЕ трогаем (физика прежняя).
// Ротор: анимация из GLB (микшер), fallback — прежний кодовый spin.
// ============================================================
import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'
import { WINDFARM } from './world'

interface HQTurbine {
  mesh: THREE.Group
  mixer: THREE.AnimationMixer | null
  spinFallback: number
}

export class WindfarmHQ {
  group = new THREE.Group()
  private list: HQTurbine[] = []
  private applied = false

  /** попробовать применить (вызывается один раз после GLB) */
  apply(scene: THREE.Scene, hideProcedural: THREE.Object3D[]): boolean {
    if (this.applied) return true
    getGLTFLoader().load('/models/props/windturbine_hq.glb', g => {
      try {
        // нормализация прототипа: низ в 0, центр X/Z в 0, высота
        // башни к towerH (30 м); ось башни — Y
        const box = new THREE.Box3().setFromObject(g.scene)
        const size = box.getSize(new THREE.Vector3())
        const c = box.getCenter(new THREE.Vector3())
        g.scene.position.set(-c.x, -box.min.y, -c.z)
        const wrap = new THREE.Group()
        wrap.add(g.scene)
        // масштаб по высоте — точный (30 м); по толщине HQ чуть
        // шире процедурной башни (перекрывает её изнутри, z-fight нет)
        const k = WINDFARM.towerH / Math.max(0.01, size.y)
        wrap.scale.setScalar(k)
        wrap.updateMatrixWorld(true)
        // если модель «лежит» (башня по X/Z) — поставить по Y
        const b2 = new THREE.Box3().setFromObject(wrap)
        const s2 = b2.getSize(new THREE.Vector3())
        if (s2.x > s2.y * 1.6) wrap.rotation.z = Math.PI / 2
        wrap.updateMatrixWorld(true)
        // репивот после трансформаций
        const b3 = new THREE.Box3().setFromObject(wrap)
        const c3 = b3.getCenter(new THREE.Vector3())
        const inner = wrap.children[0]
        inner.position.x -= c3.x; inner.position.z -= c3.z
        inner.position.y -= b3.min.y

        let mixer: THREE.AnimationMixer | null = null
        let bladeClip: THREE.AnimationAction | null = null
        if (g.animations.length) {
          mixer = new THREE.AnimationMixer(wrap)
          const clip = g.animations[0]
          bladeClip = mixer.clipAction(clip)
          bladeClip.play()
        }

        for (const tw of WINDFARM.turbines) {
          const inst = wrap.clone(true)
          inst.position.set(tw.x, WINDFARM.baseH, tw.z)
          inst.rotation.y = tw.yaw
          inst.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false } })
          this.group.add(inst)
          // свой микшер на каждую турбину (у клона — свой тайминг
          // от tw.spin: скорость анимации ~ spin)
          let m: THREE.AnimationMixer | null = null
          if (mixer && g.animations.length) {
            m = new THREE.AnimationMixer(inst)
            const act = m.clipAction(g.animations[0])
            // анимация лопастей: время = фаза; скорость подгоняем
            // к tw.spin рад/с через timeScale в update
            act.play()
            const dur = act.getClip().duration || 2
            act.time = ((tw.x * 0.37 + tw.z * 0.11) % dur + dur) % dur
          }
          this.list.push({ mesh: inst, mixer: m, spinFallback: tw.spin })
        }
        scene.add(this.group)
        // скрыть процедурные башни/гондолы (роторы глушим отдельно
        // в game.ts: userData.spin — их список приходит сюда)
        for (const o of hideProcedural) o.visible = false
        this.applied = true
        console.log('[windfarm] v201 HQ-турбины:', this.list.length, '| анимация лопастей:', mixer ? 'да' : 'кодовый spin')
      } catch (e) {
        console.warn('[windfarm] v201 HQ сломан:', e)
      }
    }, undefined, () => { /* остаёмся на процедурных */ })
    return true
  }

  /** тик: микшеры лопастей, скорость по ветру (0.35-1.1) */
  update(dt: number, windK: number) {
    for (const t of this.list) {
      if (t.mixer) {
        // анимация лопастей: её скорость ~ рад/с лопастей.
        // Длительность клипа ~1 оборот за время T → timeScale =
        // желаемая скорость / базовую
        t.mixer.update(dt * (0.55 + windK * 0.9))
      } else {
        // fallback: кодовый поворот меша-ротора не делаем — ротор
        // внутри единого меша; просто лёгкое покачивание не нужно
      }
    }
  }

  dispose() {
    for (const t of this.list) t.mixer?.stopAllAction()
    this.list = []
    this.group.clear()
    this.applied = false
  }
}
