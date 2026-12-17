// v245 «ЗВЁЗДЫ И ЛУНА» — высококачественное ночное небо (репорт юзера:
// «нам нужно скачать звёзды и луну высококачественные как наши модели»).
// ЛУНА — NASA CGI Moon Kit (Thomas Flynn, CC-BY-4.0): сфера 51,6К трис
// с текстурой кратеров NASA (упрощено из 1,03М трис, Draco). МЛЕЧНЫЙ
// ПУТЬ — панорама Milky Way Skybox HDRI panorama (CC-BY-4.0): сфера
// с эмиссивной фотопанорамой галактики. Оба — БЕЗ замены старых
// процедурных звёзд v33 (900 точек остаются: панорама даёт ПОЛОСУ
// галактики, точки — мерцание отдельных звёзд).
// Маркеры для чек-скрипта: v245Sky, loadMoon, loadMilkyDome, moonHiQ.
import * as THREE from 'three'
import { getGLTFLoader } from './gltfLoaders'

/** луна NASA на небе (null, пока GLB не догрузился) */
let moonHiQ: THREE.Group | null = null
/** купол Млечного Пути (null, пока GLB не догрузился) */
let milkyDome: THREE.Mesh | null = null
/** состояние: 0 — не начали, 1 — грузится, 2 — готово/провал */
let moonState = 0
let milkyState = 0

/** мягкая радиальная текстура для гало луны (canvas, без внешних файлов) */
function makeHaloTexture(): THREE.Texture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const c = cv.getContext('2d')!
  const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,0.9)')
  grad.addColorStop(0.25, 'rgba(210,225,250,0.4)')
  grad.addColorStop(0.6, 'rgba(180,205,240,0.12)')
  grad.addColorStop(1, 'rgba(160,190,235,0)')
  c.fillStyle = grad
  c.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(cv)
  tex.needsUpdate = true
  return tex
}

/** загрузить луну и купол Млечного Пути (однократно, из /models/sky) */
export function loadMoon(scene: THREE.Scene): void {
  if (moonState > 0 || typeof window === 'undefined') return
  moonState = 1
  const loader = getGLTFLoader()
  fetch('/models/sky/moon.glb')
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer() })
    .then(buf => new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      const tm = setTimeout(() => reject(new Error('parse timeout')), 60_000)
      loader.parse(buf, '', g => { clearTimeout(tm); resolve(g as { scene: THREE.Group }) }, e => { clearTimeout(tm); reject(e) })
    }))
    .then(g => {
      const root = g.scene
      // модель радиусом ~10 → 92 (как прежний диск v33 на 1250 м)
      root.scale.setScalar(92 / 10)
      // материал: текстура кратеров, БЕЗ реакций на свет сцены —
      // яркость рулит nightK через opacity/цвет ниже
      root.traverse(o => {
        const m = o as THREE.Mesh
        if ((m as unknown as { isMesh?: boolean }).isMesh) {
          m.castShadow = false
          m.receiveShadow = false
          m.frustumCulled = false
          const mats = Array.isArray(m.material) ? m.material : [m.material]
          for (const mat of mats) {
            const std = mat as THREE.MeshStandardMaterial
            std.transparent = true
            std.opacity = 0
            std.depthWrite = false
            std.fog = false
            // луна светится сама (эмиссив из текстуры базового цвета)
            const tex = std.map ?? std.emissiveMap
            if (tex) std.emissiveMap = tex
            std.emissive = new THREE.Color(0xffffff)
            std.emissiveIntensity = 1
            std.toneMapped = false   // v246: кратеры без ACES-приглушения
            std.userData.baseOpacity = 0.98
          }
        }
      })
      const grp = new THREE.Group()
      grp.name = 'moonHiQ'
      grp.add(root)
      grp.visible = false
      // v246 ФИКС «ЛУНУ НЕ ВИДЕЛ»: renderOrder −95 ставил сферу НИЖЕ
      // полупрозрачных облаков (облака — 0, старая луна v33 жила на
      // 1-4) — ночью луна пряталась за облачной пеленой. Луна — ВЕРХНИЙ
      // слой неба (4, над «морями» v33), у каждого меша свой порядок
      grp.renderOrder = 4
      root.traverse(o => {
        const m = o as THREE.Mesh
        if ((m as unknown as { isMesh?: boolean }).isMesh) m.renderOrder = 4
      })
      // мягкое гало вокруг: ночное «сияние» луны, сглаживает переход
      // к небу (аддитивный спрайт чуть больше сферы)
      const haloMat = new THREE.SpriteMaterial({
        map: makeHaloTexture(), color: 0xbdd0e8, transparent: true,
        opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      })
      const halo = new THREE.Sprite(haloMat)
      halo.scale.setScalar(300)
      halo.renderOrder = 3.5
      halo.name = 'moonHalo'
      halo.userData.baseOpacity = 0.34
      grp.add(halo)
      scene.add(grp)
      moonHiQ = grp
      moonState = 2
      console.log('[v245Sky] луна NASA готова (51,6К трис)')
    })
    .catch(e => { moonState = 2; console.warn('[v245Sky] луна не загрузилась:', (e as Error).message?.slice(0, 80)) })
}

/** загрузить купол Млечного Пути (однократно) */
export function loadMilkyDome(scene: THREE.Scene): void {
  if (milkyState > 0 || typeof window === 'undefined') return
  milkyState = 1
  const loader = getGLTFLoader()
  fetch('/models/sky/milkyway.glb')
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer() })
    .then(buf => new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      const tm = setTimeout(() => reject(new Error('parse timeout')), 60_000)
      loader.parse(buf, '', g => { clearTimeout(tm); resolve(g as { scene: THREE.Group }) }, e => { clearTimeout(tm); reject(e) })
    }))
    .then(g => {
      let mesh: THREE.Mesh | null = null
      g.scene.traverse(o => {
        const m = o as THREE.Mesh
        if (!mesh && (m as unknown as { isMesh?: boolean }).isMesh) mesh = m
      })
      const msh = mesh as THREE.Mesh | null
      if (!msh) throw new Error('меш не найден')
      // сфера радиусом 1 → 1380 (купол звёзд v33 на 1400)
      msh.scale.setScalar(1380)
      msh.frustumCulled = false
      const mat = (Array.isArray(msh.material) ? msh.material[0] : msh.material) as THREE.MeshStandardMaterial
      mat.transparent = true
      mat.opacity = 0
      mat.depthWrite = false
      mat.fog = false
      mat.side = THREE.BackSide   // панорама — ИЗНУТРИ сферы
      // v246 ФИКС «МЛЕЧНЫЙ ПУТЬ НЕ УВИДЕЛ»: у панорамы из GLB НЕТ
      // baseColor-карты — только emissiveTexture (так устроен исходник
      // Milky Way Skybox HDRI). Прежний код копировал map→emissiveMap,
      // но map=null, и emissiveMap перезаписывался пустым → купол был
      // ТЁМНЫМ. Теперь: берём ту карту, что есть (emissiveMap уже
      // назначен загрузчиком из GLB; если его нет — берём map)
      if (!mat.emissiveMap && mat.map) { mat.emissiveMap = mat.map }
      mat.emissive = new THREE.Color(0xffffff)
      mat.emissiveIntensity = 2.4   // v246: полоса галактики ×72 ярче фона — поднимаем до «фото»
      mat.color = new THREE.Color(0x000000)
      mat.toneMapped = false   // фотопанорама без ACES-приглушения
      const dome = new THREE.Group()
      dome.name = 'milkyDome'
      dome.add(msh)
      dome.visible = false
      dome.renderOrder = -97
      scene.add(dome)
      milkyDome = msh
      milkyState = 2
      console.log('[v245Sky] купол Млечного Пути готов')
    })
    .catch(e => { milkyState = 2; console.warn('[v245Sky] Млечный Путь не загрузился:', (e as Error).message?.slice(0, 80)) })
}

/** каждый кадр: позиция/яркость луны и купола (вызывается из блока
 *  «НОЧНАЯ СМЕНА» game.ts, когда nightK > 0). Возвращает true, если
 *  луна-модель готова и нарисована (иначе рисует старый диск). */
export function updateMoonHiQ(
  scene: THREE.Scene, camPos: THREE.Vector3, moonDir: THREE.Vector3, nightK: number,
): boolean {
  if (moonState === 0) loadMoon(scene)
  if (!moonHiQ) return false
  moonHiQ.visible = nightK > 0.02
  if (!moonHiQ.visible) return true
  moonHiQ.position.copy(camPos).addScaledVector(moonDir, 1250)
  moonHiQ.lookAt(camPos)
  moonHiQ.traverse(o => {
    // v246: гало (Sprite) и сфера — общий nightK, у каждого своя база
    const base = (o.userData.baseOpacity as number) ?? null
    if (base !== null) {
      if ((o as THREE.Sprite).isSprite) {
        const sm = (o as THREE.Sprite).material as THREE.SpriteMaterial
        sm.opacity = base * nightK
      }
      return
    }
    const m = o as THREE.Mesh
    if (!(m as unknown as { isMesh?: boolean }).isMesh) return
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial
      std.opacity = ((std.userData.baseOpacity as number) ?? 0.98) * nightK
      // v246: ярче к полуночи — кратеры читаются, но не «фонарь»
      std.emissiveIntensity = 0.65 + 0.75 * nightK
    }
  })
  return true
}

/** каждый кадр: купол Млечного Пути (яркость = ночь × чистота неба) */
export function updateMilkyDome(
  scene: THREE.Scene, camPos: THREE.Vector3, nightK: number, cloudK: number,
): boolean {
  if (milkyState === 0) loadMilkyDome(scene)
  if (!milkyDome) return false
  const k = nightK * Math.max(0, 1 - 1.35 * cloudK)
  milkyDome.visible = k > 0.03
  if (!milkyDome.visible) return true
  milkyDome.position.copy(camPos)
  const mat = (Array.isArray(milkyDome.material) ? milkyDome.material[0] : milkyDome.material) as THREE.MeshStandardMaterial
  // v246: купол ЯРЧЕ (0.85→1.0, эмиссив 1.35) — панорама галактики
  // читается и при лёгкой дымке, полоса не «проваливается»
  mat.opacity = Math.min(1, 1.0 * k)
  mat.emissiveIntensity = 2.4
  // медленный дрейф купола — небо «живёт»
  const parent = milkyDome.parent
  if (parent) parent.rotation.y = performance.now() * 0.0000035
  return true
}

/** для тестов/зонда: готова ли луна */
export function moonHiQReady(): boolean { return moonState === 2 && !!moonHiQ }
/** для тестов/зондов: готов ли купол */
export function milkyDomeReady(): boolean { return milkyState === 2 && !!milkyDome }
