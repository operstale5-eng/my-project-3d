// v247 «НЕБО: ЛУНА И МЛЕЧНЫЙ ПУТЬ — НАСТОЯЩИЕ» (репорт юзера: «где луна
// и млечный путь … я так и не увидел»).
//
// ЧТО БЫЛО НЕ ТАК (проверено зондом на реальных модулях, v247):
//  1. ЛУНА. У NASA CGI Moon Kit (Thomas Flynn, CC-BY-4.0) БЛИЖНЯЯ
//     сторона («моря») смотрит вдоль +X, а код разворачивал модель к
//     камере стороной +Z → игроку показывали ОБРАТНУЮ сторону Луны,
//     на которой «морей» почти нет — «ровный белый диск». Теперь
//     модель повернута: +X → к камере, север (+Y) сверху.
////  2. РАЗВЁРТКА ЛУНЫ. В moon.glb после упрощения 1,03М→51,6К трис и
//     Draco развёртка атласа NASA разрушена (зонд: диск = «вязаный
//     шум», VLM). Поэтому из ОРИГИНАЛЬНОЙ модели запечена обычная
//     экваториальная карта /models/sky/moon_albedo.webp 4096×2048
//     (scripts/v247_bake_src/bake.ts), луна — SphereGeometry + карта.
//  3. МЛЕЧНЫЙ ПУТЬ. public/models/sky/milkyway.glb после конвертации
//     v245 содержал МУСОР в буферах вершин (668 из 1677 координат —
//     значения порядка 1e+27) — купол физически не мог нарисоваться.
//     GLB больше не нужен: купол собирается из сферы + оригинальной
//     панорамы Milky Way Skybox HDRI panorama (Aliaksandr.melas,
//     CC-BY-4.0) — /models/sky/milkyway.webp.
//  4. ЗИМА. Первая ночь матча — ЯСНАЯ (weather.ts: снегопад на старте
//     днём, фронты возвращаются со второго дня) — иначе луну и
//     галактику закрывал стартовый снеговой фронт.
// Маркеры для чек-скрипта: v245Sky, v247Sky, loadMoon, loadMilkyDome, moonHiQ, milkyDome.
import * as THREE from 'three'

/** настройки неба (зонд меняет на лету — игра оставляет по умолчанию) */
export const SKY_TUNE = {
  /** поворот модели луны вокруг Y: −90° = ближняя сторона (+X) к камере */
  moonYaw: -Math.PI / 2,
  /** яркость луны (множитель карты в линейном свете) */
  moonI: 1.3,
  /** яркость купола галактики */
  milkyBoost: 1.5,
  /** перевернуть купол (тёмная половина панорамы вверх) */
  milkyFlip: false,
}

/** луна NASA на небе (null, пока GLB не догрузился) */
let moonHiQ: THREE.Group | null = null
/** купол Млечного Пути (null, пока текстура не догрузилась) */
let milkyDome: THREE.Mesh | null = null
/** состояние: 0 — не начали, 1 — грузится, 2 — готово/провал */
let moonState = 0
let milkyState = 0
/** карта луны (готова = сфера собрана) */
let moonTex: THREE.Texture | null = null

/** азимут луны в игре (daycycle.moonDirAt: azim 3.70) — купол галактики
 *  наклоняется так, чтобы полоса проходила над луной */
const MOON_AZ = 3.70
const DEG = Math.PI / 180

/** мягкая радиальная текстура для гало луны (canvas, без внешних файлов).
 *  v247: КОЛЬЦО вокруг лимба — спрайт (300 м) шире диска (радиус 92 м =
 *  0,613 полуразмера спрайта), и прежний градиент «от центра» светил
 *  ПОВЕРХ диска, заливая «моря» (зонд: контраст падал). Внутри 0,60
 *  прозрачен, свечение — только снаружи лимба */
function makeHaloTexture(): THREE.Texture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const c = cv.getContext('2d')!
  const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,0)')
  grad.addColorStop(0.6, 'rgba(255,255,255,0)')
  grad.addColorStop(0.635, 'rgba(220,232,252,0.5)')
  grad.addColorStop(0.72, 'rgba(190,212,244,0.2)')
  grad.addColorStop(0.86, 'rgba(170,198,240,0.06)')
  grad.addColorStop(1, 'rgba(160,190,235,0)')
  c.fillStyle = grad
  c.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(cv)
  tex.needsUpdate = true
  return tex
}

/** загрузить луну (однократно): сфера + запечённая карта NASA.
 *  Геометрия — обычная SphereGeometry(96×64): развёртка стандартная
 *  (u — долгота, v — широта, верх картинки = север), поэтому «вязаного
 *  шума» от разрушенной развёртки GLB больше нет в принципе. */
export function loadMoon(scene: THREE.Scene): void {
  if (moonState > 0 || typeof window === 'undefined') return
  moonState = 1
  new THREE.TextureLoader().load('/models/sky/moon_albedo.webp', tex => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    // материал: только карта кратеров, БЕЗ реакции на свет сцены
    // (MeshBasic) — яркость рулит nightK через color/opacity ниже
    const basic = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false,
    })
    // радиус 92 на дистанции 1250 = угловой диск 8,4° (как прежде)
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(92, 96, 64), basic)
    mesh.name = 'moonSphere'
    mesh.frustumCulled = false
    mesh.renderOrder = 4
    // v247: БЛИЖНЯЯ сторона к камере (см. шапку). lookAt() группы
    // разворачивает к камере +Z → точка (0°,0°) карты (+X сферы) → +Z,
    // север (+Y) сверху: rotation.y = −90° переводит +X в +Z
    mesh.rotation.y = SKY_TUNE.moonYaw
    const root = new THREE.Group()
    root.name = 'moonModel'
    root.add(mesh)
    const grp = new THREE.Group()
    grp.name = 'moonHiQ'
    grp.add(root)
    grp.visible = false
    // луна — ВЕРХНИЙ слой неба (4, над «морями» v33 и облаками)
    grp.renderOrder = 4
    // мягкое гало вокруг: ночное «сияние» луны
    const haloMat = new THREE.SpriteMaterial({
      map: makeHaloTexture(), color: 0xbdd0e8, transparent: true,
      opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    })
    const halo = new THREE.Sprite(haloMat)
    halo.scale.setScalar(300)
    halo.renderOrder = 3.5
    halo.name = 'moonHalo'
    haloMat.userData.baseOpacity = 0.34
    grp.add(halo)
    scene.add(grp)
    moonHiQ = grp
    moonTex = tex
    moonState = 2
    console.log('[v247Sky] луна готова: сфера 96×64 + карта NASA 4096×2048, ближняя сторона к камере')
  }, undefined, () => {
    moonState = 2
    console.warn('[v245Sky] луна не загрузилась')
  })
}

/** направление «азимут/высота» в системе игры (как daycycle.moonDirAt) */
function dirOf(az: number, el: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))
}

/** загрузить купол Млечного Пути (однократно): сфера + панорама */
export function loadMilkyDome(scene: THREE.Scene): void {
  if (milkyState > 0 || typeof window === 'undefined') return
  milkyState = 1
  new THREE.TextureLoader().load('/models/sky/milkyway.webp', tex => {
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = THREE.RepeatWrapping
    tex.anisotropy = 4
    // аддитивный «свет» поверх неба и звёзд v33: панорама НЕ закрывает
    // небо (чёрные области ничего не добавляют)
    const mat = new THREE.MeshBasicMaterial({
      map: tex, side: THREE.BackSide, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
      color: 0x000000,
    })
    const msh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), mat)
    msh.scale.setScalar(1380)   // купол звёзд v33 — 1400, небо — 1500
    msh.frustumCulled = false
    // ОРИЕНТАЦИЯ как в реальном небе ~56° с.ш.: полоса галактики —
    // большой круг, поднятый до 63° над горизонтом в стороне луны;
    // полюс полосы — вниз (−27°) к азимуту луны. Ось Y сферы (полюс
    // панорамы) → n, ось X (центр панорамы, «балдж») → b
    const n = dirOf(MOON_AZ, -27 * DEG, new THREE.Vector3())
    const b = dirOf(MOON_AZ + 80 * DEG, 17 * DEG, new THREE.Vector3())
    b.addScaledVector(n, -b.dot(n)).normalize()
    const y = SKY_TUNE.milkyFlip ? n.clone().negate() : n.clone()
    const basis = new THREE.Matrix4().makeBasis(b, y, new THREE.Vector3().crossVectors(b, y))
    msh.quaternion.setFromRotationMatrix(basis)
    // v247 ФИКС: в v245/v246 группа купола оставалась visible=false
    // навсегда (видимость переключали у вложенного меша) — купол не
    // рисовал ни одного кадра. Видимость ведёт сам меш, порядок тоже
    // (renderOrder группы на детей не наследуется)
    msh.renderOrder = -97
    const dome = new THREE.Group()
    dome.name = 'milkyDome'
    dome.add(msh)
    scene.add(dome)
    milkyDome = msh
    milkyState = 2
    console.log('[v245Sky] купол Млечного Пути готов (сфера 64×40 + панорама 2048)')
  }, undefined, () => {
    milkyState = 2
    console.warn('[v245Sky] Млечный Путь не загрузился')
  })
}

/** каждый кадр: позиция/яркость луны (вызывается из блока «НОЧНАЯ
 *  СМЕНА» game.ts, когда nightK > 0). Возвращает true, если
 *  луна-модель готова и нарисована (иначе рисует старый диск).
 *  cloudK — облачность: в снегопад луна тусклее (но не пропадает). */
export function updateMoonHiQ(
  scene: THREE.Scene, camPos: THREE.Vector3, moonDir: THREE.Vector3, nightK: number, cloudK = 0,
): boolean {
  if (moonState === 0) loadMoon(scene)
  if (!moonHiQ) return false
  moonHiQ.visible = nightK > 0.02
  if (!moonHiQ.visible) return true
  moonHiQ.position.copy(camPos).addScaledVector(moonDir, 1250)
  moonHiQ.lookAt(camPos)
  // за плотной облачностью луна «в молоке»: ×0.45 при снегопаде
  const cloudy = Math.min(1, Math.max(0, (cloudK - 0.3) / 0.7))
  const dim = 1 - 0.55 * cloudy
  const mesh = moonHiQ.getObjectByName('moonSphere')
  if (mesh) mesh.rotation.y = SKY_TUNE.moonYaw
  moonHiQ.traverse(o => {
    if ((o as THREE.Sprite).isSprite) {
      const sm = (o as THREE.Sprite).material as THREE.SpriteMaterial
      sm.opacity = ((sm.userData.baseOpacity as number) ?? 0.34) * nightK * (1 - 0.4 * cloudy)
      return
    }
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const basic = m.material as THREE.MeshBasicMaterial
    basic.opacity = 0.98 * nightK
    // карта луны × яркость; на исходе ночи гаснет вместе с небом
    basic.color.setScalar(SKY_TUNE.moonI * dim * (0.35 + 0.65 * nightK))
  })
  return true
}

/** каждый кадр: купол Млечного Пути (яркость = ночь × чистота неба) */
export function updateMilkyDome(
  scene: THREE.Scene, camPos: THREE.Vector3, nightK: number, cloudK: number,
): boolean {
  if (milkyState === 0) loadMilkyDome(scene)
  if (!milkyDome) return false
  // облака гасят галактику быстрее, чем луну: полоса — слабый свет
  const k = nightK * Math.max(0, 1 - 1.35 * cloudK) * SKY_TUNE.milkyBoost
  milkyDome.visible = k > 0.02
  if (!milkyDome.visible) return true
  milkyDome.position.copy(camPos)
  const mat = (Array.isArray(milkyDome.material) ? milkyDome.material[0] : milkyDome.material) as THREE.MeshBasicMaterial
  mat.color.setScalar(k)
  return true
}

/** для тестов/зонда: готова ли луна */
export function moonHiQReady(): boolean { return moonState === 2 && !!moonHiQ }
/** для тестов/зонда: готов ли купол */
export function milkyDomeReady(): boolean { return milkyState === 2 && !!milkyDome }
/** для тестов/зонда: загрузилась ли карта 4096×2048 */
export function moonTexReady(): boolean { return !!moonTex }
