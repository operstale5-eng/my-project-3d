#!/usr/bin/env python3
# v239 «ЗИМА»: точечные правки world.ts — лёд вместо воды, замёрзшие
# водопады/фонтаны, полы внутри домов без снега. Каждая замена
# проверяется на единственность (assert) — файл 20k строк.
import sys

P = 'src/lib/game/world.ts'
s = open(P, encoding='utf-8').read()


def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, f'ожидалось {count} вхождений, найдено {n}: {old[:70]!r}'
    s = s.replace(old, new)


# 1) импорт зимнего модуля
rep("""  makeWaterfallTexture, loadPhotoTexture,
} from './textures'
""", """  makeWaterfallTexture, loadPhotoTexture,
} from './textures'
// v239 «ЗИМА»: флаг режима, толщина льда, ледяные текстуры
import { isWinter, ICE_T, makeIceTexture, makeIcicleTexture, patchIceMaterial } from './winter'
""")

# 2) вода: летнее зеркало / зимний лёд
rep("""export function isWater(x: number, z: number): boolean {
  return waterSurfaceAt(x, z) !== null
}
""", """export function isWater(x: number, z: number): boolean {
  // v239 «ЗИМА»: для РАЗМЕЩЕНИЯ (лут, точки высадки, деревья) водоём
  // остаётся водоёмом и под льдом — суше он не становится
  return openWaterSurfaceAt(x, z) !== null
}
""")

rep("""export function waterSurfaceAt(x: number, z: number): number | null {
  const R = RESERVOIR
  const d = Math.hypot((x - R.cx) / R.rx, (z - R.cz) / R.rz)
  if (d < 0.99) {
    return terrainHeight(x, z) < R.water - 0.15 ? R.water : null
  }
  const G = GES
  if (x > G.chX0 && x < G.chX1 && z > G.chZ0 && z < G.chZ1 + 1) {
    return terrainHeight(x, z) < R.water - 0.15 ? R.water : null
  }
  return terrainHeight(x, z) <= 0.15 ? 0 : null
}
""", """export function waterSurfaceAt(x: number, z: number): number | null {
  // v239 «ЗИМА»: вода замёрзла — ОТКРЫТОЙ воды нет: ни плавания, ни
  // «глубины» для машин и ботов, ни брызг. Лёд — твёрдая опора
  // (iceTopAt + bridges.groundHeight); само зеркало водоёма живёт
  // в openWaterSurfaceAt (геометрия льда строится по нему)
  if (isWinter()) return null
  return openWaterSurfaceAt(x, z)
}

/** летнее зеркало водоёма (м) или null — суша. Море — 0,
 *  водохранилище «ТИХОЕ» и подходной канал ГЭС — 6.5 */
export function openWaterSurfaceAt(x: number, z: number): number | null {
  const R = RESERVOIR
  const d = Math.hypot((x - R.cx) / R.rx, (z - R.cz) / R.rz)
  if (d < 0.99) {
    return terrainHeight(x, z) < R.water - 0.15 ? R.water : null
  }
  const G = GES
  if (x > G.chX0 && x < G.chX1 && z > G.chZ0 && z < G.chZ1 + 1) {
    return terrainHeight(x, z) < R.water - 0.15 ? R.water : null
  }
  return terrainHeight(x, z) <= 0.15 ? 0 : null
}

/** v239 «ЗИМА»: верх льда в точке (м) или null — суша/лето.
 *  Лёд лежит на летнем зеркале + ICE_T: море, «ТИХОЕ», канал ГЭС,
 *  пруд карьера — всё, что было водой */
export function iceTopAt(x: number, z: number): number | null {
  if (!isWinter()) return null
  const w = openWaterSurfaceAt(x, z)
  return w === null ? null : w + ICE_T
}

/** v239: уровень «поверхности водоёма» для предметов НА воде (чайки,
 *  поплавок удочки): летом — вода, зимой — верх льда */
export function waterLevelAt(x: number, z: number): number | null {
  return isWinter() ? iceTopAt(x, z) : openWaterSurfaceAt(x, z)
}
""")

# 3) материал воды: летом — волны, зимой — лёд
rep("""  const waterGeo = new THREE.PlaneGeometry(MAP_SIZE * 2, MAP_SIZE * 2, hi ? 200 : 130, hi ? 200 : 130)
  waterGeo.rotateX(-Math.PI / 2)
  const waterMat = new THREE.MeshPhongMaterial({
    color: 0x3d6e90,
    shininess: 64,
    specular: 0xd4e6f2,
    transparent: true,
    opacity: 0.93,
  })
""", """  const waterGeo = new THREE.PlaneGeometry(MAP_SIZE * 2, MAP_SIZE * 2, hi ? 200 : 130, hi ? 200 : 130)
  waterGeo.rotateX(-Math.PI / 2)
  // v239 «ЗИМА»: вместо волн — ЛЕДЯНАЯ ПЛИТА (трещины, пузырьки,
  // снежные заструги — winter.ts); у всех трёх планов (море,
  // «ТИХОЕ», канал) уровень поднят на толщину льда ICE_T
  const winterIce = isWinter()
  const waterMat = winterIce
    ? patchIceMaterial(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x8fb4cc, shininess: 42 }), makeIceTexture())
    : new THREE.MeshPhongMaterial({
      color: 0x3d6e90,
      shininess: 64,
      specular: 0xd4e6f2,
      transparent: true,
      opacity: 0.93,
    })
""")
rep("""  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime
""", """  if (!winterIce) waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime
""")
rep("""  const waterMesh = new THREE.Mesh(waterGeo, waterMat)
  waterMesh.position.y = 0.0
  scene.add(waterMesh)
""", """  const waterMesh = new THREE.Mesh(waterGeo, waterMat)
  waterMesh.position.y = winterIce ? ICE_T : 0.0
  scene.add(waterMesh)
""")
rep("""    lakeMesh.position.y = RESERVOIR.water
""", """    lakeMesh.position.y = RESERVOIR.water + (winterIce ? ICE_T : 0)
""")
rep("""    chMesh.position.set((GES.chX0 + GES.chX1) / 2, RESERVOIR.water - 0.015, (GES.chZ0 + GES.chZ1) / 2)
""", """    chMesh.position.set((GES.chX0 + GES.chX1) / 2, RESERVOIR.water - 0.015 + (winterIce ? ICE_T + 0.015 : 0), (GES.chZ0 + GES.chZ1) / 2)
""")

# 4) водослив ГЭС: зимой — ледяной панцирь + сосульки, без пены
rep("""        const sheet = new THREE.Mesh(
          new THREE.PlaneGeometry(5.9, 10.8),
          new THREE.MeshBasicMaterial({
            map: makeWaterfallTexture(), transparent: true, opacity: 0.92,
            depthWrite: false, side: THREE.DoubleSide,
          }))
        sheet.position.set(gxc, 3.4, G.axisZ + 4.0)
        sheet.rotation.x = -0.30
        staticRoot.add(sheet)
        gesAnim.sheets.push(sheet)
""", """        // v239 «ЗИМА»: водослив ЗАМЁРЗ — вместо бегущей воды ледяной
        // панцирь (непрозрачный, с натёками) и сосульки по кромке;
        // анимации полотнища нет (в gesAnim.sheets не попадает)
        const frozenFall = isWinter()
          ? new THREE.MeshPhongMaterial({ map: makeIcicleTexture(), shininess: 80, specular: 0xeaf6ff })
          : null
        const sheet = new THREE.Mesh(
          new THREE.PlaneGeometry(5.9, 10.8),
          frozenFall ?? new THREE.MeshBasicMaterial({
            map: makeWaterfallTexture(), transparent: true, opacity: 0.92,
            depthWrite: false, side: THREE.DoubleSide,
          }))
        sheet.position.set(gxc, 3.4, G.axisZ + 4.0)
        sheet.rotation.x = -0.30
        staticRoot.add(sheet)
        if (frozenFall) {
          for (let k = 0; k < 9; k++) {
            const len = 0.9 + ((k * 37) % 5) * 0.55
            const ic = new THREE.Mesh(new THREE.ConeGeometry(0.2 + (k % 3) * 0.06, len, 6), frozenFall)
            ic.rotation.x = Math.PI
            ic.position.set(gxc - 2.6 + k * 0.65, 7.75 - len / 2, G.axisZ + 3.5 + (k % 2) * 0.25)
            staticRoot.add(ic)
          }
        }
        if (!frozenFall) gesAnim.sheets.push(sheet)
""")
rep("""        // «кипение» у подошвы — белые пятна в бухте (VLM-урок:
        // r 3.4/0.5 было незаметно — увеличиваем и усиливаем)
        const foam = new THREE.Mesh(
""", """        // «кипение» у подошвы — белые пятна в бухте (VLM-урок:
        // r 3.4/0.5 было незаметно — увеличиваем и усиливаем)
        // v239 «ЗИМА»: зимой пены нет — вода под льдом
        const foam = frozenFall ? null : new THREE.Mesh(
""")
rep("""        foam.rotation.x = -Math.PI / 2
        foam.position.set(gxc, 0.14, G.axisZ + 8.6)
        staticRoot.add(foam)
        gesAnim.foam.push(foam)
        const foam2 = new THREE.Mesh(
          new THREE.CircleGeometry(2.4, 10),
          new THREE.MeshBasicMaterial({ color: 0xf6fbfd, transparent: true, opacity: 0.9, depthWrite: false }))
        foam2.rotation.x = -Math.PI / 2
        foam2.position.set(gxc, 0.16, G.axisZ + 6.9)
        staticRoot.add(foam2)
        gesAnim.foam.push(foam2)
""", """        if (foam) {
          foam.rotation.x = -Math.PI / 2
          foam.position.set(gxc, 0.14, G.axisZ + 8.6)
          staticRoot.add(foam)
          gesAnim.foam.push(foam)
        }
        const foam2 = frozenFall ? null : new THREE.Mesh(
          new THREE.CircleGeometry(2.4, 10),
          new THREE.MeshBasicMaterial({ color: 0xf6fbfd, transparent: true, opacity: 0.9, depthWrite: false }))
        if (foam2) {
          foam2.rotation.x = -Math.PI / 2
          foam2.position.set(gxc, 0.16, G.axisZ + 6.9)
          staticRoot.add(foam2)
          gesAnim.foam.push(foam2)
        }
""")

# 5) фонтаны: вода в чашах замёрзла, струя стоит
rep("""      const water = new THREE.Mesh(fountainWaterGeo, lam(0x4a7d94))
""", """      // v239 «ЗИМА»: чаша фонтана замёрзла (мутный лёд вместо воды)
      const water = new THREE.Mesh(fountainWaterGeo, lam(isWinter() ? 0xb3cfdf : 0x4a7d94))
""")
rep("""        const waterMat = new THREE.MeshLambertMaterial({
          color: 0x5a94b8, transparent: true, opacity: 0.82,
        })
""", """        // v239 «ЗИМА»: вода в чашах — мутный лёд, струя замёрзла
        const waterMat = new THREE.MeshLambertMaterial({
          color: isWinter() ? 0xb3cfdf : 0x5a94b8, transparent: !isWinter(), opacity: 0.82,
        })
""")
rep("""        jet.position.set(fx, fy + 1.58, fz)
        scene.add(jet)
""", """        jet.position.set(fx, fy + 1.58, fz)
        jet.visible = !isWinter()
        scene.add(jet)
""")

# 6) полы внутри домов — без снега (материалы детальные, не склеиваются
#    в VC-бакет — маркер доезжает до winter.patchSnowMaterial)
rep("""  applyWorldTexture(concreteFloorMat, loadPhotoTexture('concrete_diff.webp', makeConcreteTexture), 0.26, 0.55)
""", """  applyWorldTexture(concreteFloorMat, loadPhotoTexture('concrete_diff.webp', makeConcreteTexture), 0.26, 0.55)
  // v239 «ЗИМА»: полы внутри домов остаются без снега
  if (isWinter()) {
    ;(woodFloorMat as unknown as { __noSnow?: boolean }).__noSnow = true
    ;(concreteFloorMat as unknown as { __noSnow?: boolean }).__noSnow = true
  }
""")

open(P, 'w', encoding='utf-8').write(s)
print('world.ts: зимние правки внесены')
