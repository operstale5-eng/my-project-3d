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
    console.log('[windfarm] v221 load start')
    getGLTFLoader().load('/models/props/windturbine_hq.glb', g => {
      console.log('[windfarm] v221 onLoad: до нормализации')
      try {
        // v221: нормализация по БАШНЕ, а не по всему bbox (весь bbox
        // кривой из-за ноды Blades со сдвигом +7.5,5307,480 — лопасти
        // «улетали» вбок на 9 м после масштаба). Чинится так:
        //  1) в ноде Blades зануляем сдвиг (лапки в ступицу башни);
        //  2) bbox считаем ПОСЛЕ этого — он честный;
        //  3) модель «лёжа» — разворот по dominant-оси каждого меша.
        const bladesNode = g.scene.getObjectByName('Blades')
        if (bladesNode) {
          const bt = bladesNode as unknown as { position: THREE.Vector3 }
          bt.position.set(0, 0, 0)
        }
        let box = new THREE.Box3().setFromObject(g.scene)
        let size = box.getSize(new THREE.Vector3())
        let c = box.getCenter(new THREE.Vector3())
        // если модель «лежит»: ось башни смотрит по X или Z —
        // определяем по elongation и поворачиваем САМУ сцену
        if (size.x > size.y * 1.6) g.scene.rotation.z = Math.PI / 2
        else if (size.z > size.y * 1.6) g.scene.rotation.x = -Math.PI / 2
        g.scene.updateMatrixWorld(true)
        box = new THREE.Box3().setFromObject(g.scene)
        size = box.getSize(new THREE.Vector3())
        c = box.getCenter(new THREE.Vector3())
        g.scene.position.set(-c.x, -box.min.y, -c.z)
        const wrap = new THREE.Group()
        wrap.add(g.scene)
        // масштаб по высоте — точный (30 м)
        const k = WINDFARM.towerH / Math.max(0.01, size.y)
        wrap.scale.setScalar(k)
        wrap.updateMatrixWorld(true)
        // репивот после трансформаций
        const b3 = new THREE.Box3().setFromObject(wrap)
        const c3 = b3.getCenter(new THREE.Vector3())
        const inner = wrap.children[0]
        inner.position.x -= c3.x; inner.position.z -= c3.z
        inner.position.y -= b3.min.y

        console.log('[windfarm] v221 нормализация ok')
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
        // v221: УДАЛИТЬ процедурные (не visible=false): юзер прямо
        // попросил «удалить старые ветрогенераторы». hideProcedural =
        // роторы (scene) + windProc-группы (staticRoot). Коллайдер
        // башни оставляем (физика лестницы/площадки не меняется).
        for (const o of hideProcedural) {
          o.parent?.remove(o)
        }
        this.applied = true
        console.log('[windfarm] v221 HQ-турбины:', this.list.length, '| анимация:', mixer ? 'микшер' : 'spin', '| процедурных удалено:', hideProcedural.length)
      } catch (e) {
        console.warn('[windfarm] v201 HQ сломан:', e)
      }
    }, undefined, err => {
      console.warn('[windfarm] v221 HQ GLB не загрузился (остаёмся на процедурных):', err instanceof Error ? err.message : err)
    })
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
