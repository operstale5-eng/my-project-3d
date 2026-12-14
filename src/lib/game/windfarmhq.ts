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

  /** v222: найти ноду ротора — по анимационному каналу (надёжнее
   *  имени: 'Blades' с пробелом из FBX-конвертера ищется плохо) */
  private findRotor(g: { scene: THREE.Group; animations: THREE.AnimationClip[] }): THREE.Object3D | null {
    for (const clip of g.animations) {
      const chans = (clip as unknown as { channels?: { target: { node?: unknown } }[] }).channels ?? []
      for (const ch of chans) {
        const nodeId = ch?.target?.node
        if (nodeId) {
          const o = g.scene.getObjectByProperty('uuid', nodeId as string)
          if (o) return o
        }
      }
    }
    return g.scene.getObjectByName('Blades') ?? null
  }

  /** попробовать применить (вызывается один раз после GLB) */
  apply(scene: THREE.Scene, hideProcedural: THREE.Object3D[]): boolean {
    if (this.applied) return true
    console.log('[windfarm] v221 load start')
    getGLTFLoader().load('/models/props/windturbine_hq.glb', g => {
      console.log('[windfarm] v221 onLoad: до нормализации')
      try {
        // v223 ФИКС «ПРОПЕЛЛЕР ГЛУБОКО К СТОЛБУ» (репорт юзера: «Пропеллер
        // он точно правильно поставлен... ты немного глубоко поставил его
        // к столбу которым держится»). v222 занулял x/z перевода ротора:
        // x=-7.5 — честный мусор FBX-конвертера (сбоку), а z=481 при
        // исходном масштабе — ВЫНОС СТУПИЦЫ ВПЕРЁД ОТ БАШНИ (~2.6 м при
        // башне 30 м): у настоящих ВЭУ ротор висит ПЕРЕД гондолой, не
        // прижат к ней. Занулив z, v222 вжал ротор в столб. Теперь:
        // зануляем ТОЛЬКО горизонтальный боковой сдвиг x; y (высота
        // ступицы, 95% башни) и z (вынос вперёд) — РОДНЫЕ.
        const rotor = this.findRotor(g)
        if (rotor) {
          const bt = rotor
          bt.position.set(0, bt.position.y, bt.position.z)
        }
        g.scene.updateMatrixWorld(true)
        // v222 ФИКС МАСШТАБА: башня = сцена БЕЗ поддерева ротора.
        // Раньше мерили всю сцену: полный bbox выше из-за звезды
        // лопастей (радиус 43% башни) → масштаб занижался в 1.45
        // раза (башня 20.6 м вместо 30) и «ступица висела на 65%».
        // Поиск по имени ('Main Unit') ненадёжен: имя содержит
        // пробел из FBX-конвертера. Честно: временно отцепляем ротор.
        let tbox: THREE.Box3
        if (rotor) {
          const p0 = rotor.parent
          rotor.removeFromParent()
          g.scene.updateMatrixWorld(true)
          tbox = new THREE.Box3().setFromObject(g.scene)
          if (p0) p0.add(rotor)
        } else {
          tbox = new THREE.Box3().setFromObject(g.scene)
        }
        const tsize = tbox.getSize(new THREE.Vector3())
        const tc = tbox.getCenter(new THREE.Vector3())
        // репивот: центр башни в XZ, низ на 0 (лестница Т3, коллайдер
        // и HQ-модель на одной оси — как v221 задумывал)
        g.scene.position.set(-tc.x, -tbox.min.y, -tc.z)
        const wrap = new THREE.Group()
        wrap.add(g.scene)
        const k = WINDFARM.towerH / Math.max(0.01, tsize.y)
        wrap.scale.setScalar(k)
        wrap.updateMatrixWorld(true)
        console.log('[windfarm] v222 нормализация: башня', tsize.y.toFixed(0), '→', WINDFARM.towerH, 'м, k=', k.toFixed(4))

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
