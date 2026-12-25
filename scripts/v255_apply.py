#!/usr/bin/env python3
# v255_apply.py — интеграция 6 моделей Sketchfab (репорт юзера:
# «скачай и интегрируй вот эти»):
#   street_lamp_sf   — уличные фонари вместо процедурных (та же ночная
#                      подсветка: пятно-«натрий» и координаты остаются)
#   hay_bale_a/b_sf  — рулоны сена вместо процедурных стогов на ферме
#   pylon_sf         — ЛЭП-опоры вдоль трасс (вместо бетонных столбов)
#   storage_tanks_sf — парк резервуаров у нефтепромысла (доп. к 2 своим)
#   lighthouse_kit_sf— НОВЫЙ маяк на СЕВЕРНОМ мысу (старый Туас на месте)
# Всё ставится из NEW_SPOTS (world.ts) в game.ts через buildWorldProp.
import re, sys

def patch(path, pairs, allow_missing=()):
    s = open(path, encoding='utf-8').read()
    n = 0
    for a, b in pairs:
        if a not in s:
            if b and b in s:
                n += 1; continue            # уже применено
            if a in allow_missing:
                print(f'  skip (нет): {a[:60]!r}'); continue
            print(f'!! {path}: НЕ НАЙДЕНО: {a[:80]!r}'); sys.exit(1)
        s = s.replace(a, b, 1); n += 1
    open(path, 'w', encoding='utf-8').write(s)
    print('ok', path, n)

# ============ props.ts: регистрация моделей ============
patch('src/lib/game/props.ts', [
    ("""  ['gondola_station_sf', 'ski_gondola_station.glb', 'buildings', 1],   // v254: станция канатки (Wilin_Amaurea CC-BY)""",
     """  ['gondola_station_sf', 'ski_gondola_station.glb', 'buildings', 1],   // v254: станция канатки (Wilin_Amaurea CC-BY)
  // v255 «ЗАМЕНЫ ПО ВЫБОРУ ИГРОКА» (6 моделей, все CC-BY, выбор юзера:
  // «скачай и интегрируй вот эти»):
  ['street_lamp_sf', 'street_lamp_sf.glb', 'props', 1],        // фонарь (Yni Viar CC-BY)
  ['hay_bale_a_sf', 'hay_bale_a_sf.glb', 'props', 1],          // рулон сена (FrodoUndead CC-BY)
  ['hay_bale_b_sf', 'hay_bale_b_sf.glb', 'props', 1],          // рулон сена (Zbrojmistrz CC-BY)
  ['pylon_sf', 'pylon_sf.glb', 'buildings', 1],                // опора ЛЭП (rhcreations CC-BY)
  ['storage_tanks_sf', 'storage_tanks_sf.glb', 'buildings', 1],// парк резервуаров (Duane's Mind CC-BY)
  ['lighthouse_kit_sf', 'lighthouse_kit_sf.glb', 'buildings', 1], // маяк-кит (aresdavide94 CC-BY)"""),
])

# ============ world.ts: NEW_SPOTS + снятие процедурных ============
patch('src/lib/game/world.ts', [
    # 1) расширение NEW_SPOTS
    ("""export interface JackSpot { x: number; y: number; z: number; face: number }
export const NEW_SPOTS: { benches: BenchSpot[]; jacks: JackSpot[]; fences: FenceSeg[] } = { benches: [], jacks: [], fences: [] }""",
     """export interface JackSpot { x: number; y: number; z: number; face: number }
/** v255: фонарь (координаты из addStreetlight; ставит game.ts) */
export interface LampSpot { x: number; y: number; z: number; yaw: number }
/** v255: опора ЛЭП (из powerLineAlong; ставит game.ts) */
export interface PowerSpot { x: number; y: number; z: number; top: number }
/** v255: рулон сена (стога фермы; ставит game.ts) */
export interface HaySpot { x: number; y: number; z: number; yaw: number }
/** v255: парк резервуаров у промысла; yaw — вдоль линии своих цистерн */
export interface TankSpot { x: number; y: number; z: number; yaw: number }
export const NEW_SPOTS: { benches: BenchSpot[]; jacks: JackSpot[]; fences: FenceSeg[]; lamps: LampSpot[]; powerpoles: PowerSpot[]; hays: HaySpot[]; tanks: TankSpot[] } = { benches: [], jacks: [], fences: [], lamps: [], powerpoles: [], hays: [], tanks: [] }"""),
    ("""  NEW_SPOTS.fences.length = 0
""",
     """  NEW_SPOTS.fences.length = 0
  NEW_SPOTS.lamps.length = 0
  NEW_SPOTS.powerpoles.length = 0
  NEW_SPOTS.hays.length = 0
  NEW_SPOTS.tanks.length = 0
"""),
    # 2) addStreetlight: процедурный столб → точка для модели
    ("""    lampSpots.push({ x, z, y })
    const pole = new THREE.Mesh(streetPoleGeo, lightPoleMat)
    pole.position.set(x, y + 2.7, z)
    pole.castShadow = hi
    staticRoot.add(pole)
    const dx = Math.sin(ang), dz = Math.cos(ang)
    const arm = new THREE.Mesh(boxGeo, lightPoleMat)
    arm.scale.set(0.1, 0.1, 1.3)
    arm.position.set(x + dx * 0.6, y + 5.3, z + dz * 0.6)
    arm.rotation.y = ang
    staticRoot.add(arm)
    const head = new THREE.Mesh(boxGeo, lightHeadMat)
    head.scale.set(0.3, 0.14, 0.6)
    head.position.set(x + dx * 1.2, y + 5.22, z + dz * 1.2)
    head.rotation.y = ang
    staticRoot.add(head)""",
     """    lampSpots.push({ x, z, y })
    const dx = Math.sin(ang), dz = Math.cos(ang)
    // v255 «ФОНАРЬ-МОДЕЛЬ» (репорт юзера: фонарь Yni Viar CC-BY):
    // процедурный столб+кронштейн+головка СНЯТЫ, ставит game.ts
    // через NEW_SPOTS.lamps. ПЯТНО «натрия» и координаты головки
    // (лампы для ночной смены) — остаются прежними
    NEW_SPOTS.lamps.push({ x, y, z, yaw: ang })"""),
    ("""    // v33: пятно света на земле ПОД головкой (аддитив, розжиг ночью)
    const pool = new THREE.Mesh(lampPoolGeo, lampPoolMat)
    pool.rotation.x = -Math.PI / 2
    pool.position.set(x + dx * 1.2, y + 0.05, z + dz * 1.2)
    staticRoot.add(pool)
    colliders.push({ kind: 'cylinder', cx: x, cz: z, y0: y, y1: y + 5.4, r: 0.15 })""",
     """    // v33: пятно света на земле ПОД головкой (аддитив, розжиг ночью)
    const pool = new THREE.Mesh(lampPoolGeo, lampPoolMat)
    pool.rotation.x = -Math.PI / 2
    pool.position.set(x + dx * 1.2, y + 0.05, z + dz * 1.2)
    staticRoot.add(pool)
    // v255: коллайдер ставит game.ts вместе с моделью (r по столбу
    // модели 0.25 м; головка на 12.3 м — выше персонажа)"""),
    # 3) стога сена фермы → точки для моделей-рулонов
    ("""    // стога сена
    const hayMat = lam(0xc2a44e)
    const hayGeo = new THREE.CylinderGeometry(1.25, 1.35, 1.7, 10)
    for (const [hx, hz] of [[farm.x + 18, farm.z + 38], [farm.x + 42, farm.z + 55], [farm.x - 25, farm.z + 35]] as [number, number][]) {
      const hy = terrainHeight(hx, hz)
      const hay = new THREE.Mesh(hayGeo, hayMat)
      hay.position.set(hx, hy + 0.85, hz)
      hay.castShadow = hi
      staticRoot.add(hay)
      colliders.push({ kind: 'cylinder', cx: hx, cz: hz, y0: hy, y1: hy + 1.7, r: 1.35 })
    }""",
     """    // стога сена — v255: процедурные цилиндры СНЯТЫ, рулоны-модели
    // (2 вида, выбор юзера) ставит game.ts; коллайдеры — там же
    let hayI = 0
    for (const [hx, hz] of [[farm.x + 18, farm.z + 38], [farm.x + 42, farm.z + 55], [farm.x - 25, farm.z + 35], [farm.x + 30, farm.z + 30], [farm.x - 12, farm.z + 52]] as [number, number][]) {
      const hy = terrainHeight(hx, hz)
      NEW_SPOTS.hays.push({ x: hx, y: hy, z: hz, yaw: hayI * 1.7 })
      hayI++
    }"""),
    # 4) ЛЭП: столб+крестовина → точка для пайлона-модели
    ("""    for (const p of poles) {
      const poleH = p.top - p.y + 0.55   // 0.55 м столба «в земле»
      const pole = new THREE.Mesh(powerPoleGeo, powerPoleMat)
      pole.scale.y = poleH / 9
      pole.position.set(p.x, p.y + poleH / 2 - 0.55, p.z)
      pole.castShadow = hi
      staticRoot.add(pole)
      colliders.push({ kind: 'cylinder', cx: p.x, cz: p.z, y0: p.y, y1: p.top, r: 0.28 })
      const cross = new THREE.Mesh(boxGeo, powerPoleMat)
      cross.scale.set(2.6, 0.18, 0.18)
      cross.position.set(p.x, p.top, p.z)
      staticRoot.add(cross)
    }""",
     """    // v255 «ПАЙЛОН-МОДЕЛЬ» (репорт юзера: rhcreations CC-BY): бетонный
    // столб+крестовина СНЯТЫ, решётчатые опоры ставит game.ts по
    // NEW_SPOTS.powerpoles. Коллайдер — 4 ноги боксом 1.6×1.6
    // (сквозь решётку не пройти, под ней — можно)
    for (const p of poles) NEW_SPOTS.powerpoles.push({ x: p.x, y: p.y, z: p.z, top: p.top })"""),
    # 5) промысел: парк резервуаров — точка для модели (свои 2 цистерны остаются)
    ("""        // СВОИ взрывные бочки у резервуаров (промзона!)
        barrelSpots.push({ x: tanks[0][0] + 4.6, z: tanks[0][1] - 2.6 })""",
     """        // v255 «ПАРК РЕЗЕРВУАРОВ» (выбор юзера: Duane's Mind CC-BY):
        // модель 30×21 м (танковый парк с трубопроводом) — на южный
        // край промысла, вдоль линии своих цистерн; СВОИ 2 цистерны
        // остаются (поближе к вышке), модель добавляет ДАЛЬНЮЮ
        // группу — промзона становится настоящей
        {
          const [tkx, tkz] = P(-40, -40)
          NEW_SPOTS.tanks.push({ x: tkx, y: gy, z: tkz, yaw: 0.4 })
        }
        // СВОИ взрывные бочки у резервуаров (промзона!)
        barrelSpots.push({ x: tanks[0][0] + 4.6, z: tanks[0][1] - 2.6 })"""),
])

# ============ game.ts: установка всех 6 ============
patch('src/lib/game/game.ts', [
    # якорь — лог v254 (после него вставляем блок v255)
    ("""          console.log('[props] v254 забор-модель: плит', nf, 'из', this.world.newSpots.fences.length, '| канатка:', gst,
            '| воксельные коллайдеры:', JSON.stringify(vxStat))""",
     """          console.log('[props] v254 забор-модель: плит', nf, 'из', this.world.newSpots.fences.length, '| канатка:', gst,
            '| воксельные коллайдеры:', JSON.stringify(vxStat))
          // ======================================================
          // v255 «6 МОДЕЛЕЙ ПО ВЫБОРУ ИГРОКА» — установка
          // ======================================================
          let nlamp = 0, npole = 0, nhay = 0
          // 1) ФОНАРИ street_lamp_sf (Yni Viar CC-BY): высота 10.4 м
          //    (столб 10.5 + головка на кронштейне); пятно «натрия» и
          //    ночные лампы — старые (world.ts), модель только вид
          if (this.world.newSpots.lamps.length && worldPropReady('street_lamp_sf')) {
            const root = new THREE.Group()
            for (const s of this.world.newSpots.lamps) {
              const b = buildWorldProp('street_lamp_sf', 0)
              if (!b) continue
              b.group.position.set(s.x, s.y, s.z)
              b.group.rotation.y = s.yaw
              root.add(b.group)
              // головка модели торчит по +X кронштейна; ночные
              // «лампы» world.ts рассчитаны на старую головку
              // (y+5.22, вынос 1.2) — оставляем как есть: пятно на
              // земле остаётся у дороги, как задумано v33
              lateCols.push({ kind: 'cylinder', cx: s.x, cz: s.z, y0: s.y, y1: s.y + 10.4, r: 0.25 })
              nlamp++
            }
            if (nlamp) { this.scene.add(root); if (SF_MERGE) mergeQueue.push(root) }
          }
          // 2) ЛЭП-ПАЙЛОНЫ pylon_sf (rhcreations CC-BY): модель 20.3 м,
          //    ноги ±5.2×2.6 м; провода (LineSegments) и верхушки
          //    остаются прежними — пайлон визуально их «держит»
          if (this.world.newSpots.powerpoles.length && worldPropReady('pylon_sf')) {
            const root = new THREE.Group()
            for (const s of this.world.newSpots.powerpoles) {
              const b = buildWorldProp('pylon_sf', 0)
              if (!b) continue
              // модель чуть выше опорных верхушек проводов (top):
              // масштабируем к top−y+1 м, чтобы траверсы выше провода
              const h = Math.max(8, s.top - s.y + 1)
              const b2 = buildWorldProp('pylon_sf', h)
              const g2 = b2!.group
              g2.position.set(s.x, s.y, s.z)
              root.add(g2)
              // ноги: решётка редкая, но сквозь неё не пройти
              lateCols.push({ kind: 'box', cx: s.x, cz: s.z, y0: s.y, y1: s.y + 3, hx: 1.4, hz: 1.4 })
              npole++
            }
            if (npole) { this.scene.add(root); if (SF_MERGE) mergeQueue.push(root) }
          }
          // 3) РУЛОНЫ СЕНА hay_bale_a/b_sf (FrodoUndead, Zbrojmistrz
          //    CC-BY): a — 3.5×1.8 м «колбаска», b — 1.1×0.6 «рулон»;
          //    чередуем по точкам фермы
          if (this.world.newSpots.hays.length && worldPropReady('hay_bale_a_sf')) {
            const root = new THREE.Group()
            let i = 0
            for (const s of this.world.newSpots.hays) {
              const key = i % 2 === 0 ? 'hay_bale_a_sf' : 'hay_bale_b_sf'
              const b = buildWorldProp(key, 0)
              if (!b) continue
              b.group.position.set(s.x, s.y, s.z)
              b.group.rotation.y = s.yaw
              root.add(b.group)
              const r = Math.max(b.size.x, b.size.z) / 2
              lateCols.push({ kind: 'cylinder', cx: s.x, cz: s.z, y0: s.y, y1: s.y + b.size.y, r })
              nhay++; i++
            }
            if (nhay) { this.scene.add(root); if (SF_MERGE) mergeQueue.push(root) }
          }
          // 4) ПАРК РЕЗЕРВУАРОВ storage_tanks_sf (Duane's Mind CC-BY):
          //    30×21 м с трубопроводом и лестницами; свои 2 цистерны
          //    промысла остаются у вышки, модель — дальняя группа
          if (this.world.newSpots.tanks.length && worldPropReady('storage_tanks_sf')) {
            const root = new THREE.Group()
            for (const s of this.world.newSpots.tanks) {
              const b = buildWorldProp('storage_tanks_sf', 0)
              if (!b) continue
              b.group.position.set(s.x, s.y - 0.15, s.z)
              b.group.rotation.y = s.yaw
              root.add(b.group)
              // общий контур парка (внутри — свои цилиндры по voxelColliders)
              try { for (const c of voxelColliders(b.group)) lateCols.push(c) } catch { /* декор */ }
            }
            if (root.children.length) { this.scene.add(root); if (SF_MERGE) mergeQueue.push(root) }
          }
          // 5) НОВЫЙ МАЯК lighthouse_kit_sf (aresdavide94 CC-BY) — НЕ
          //    замена Туасу: Туас стоит на РУМБЕ (западный мыс, лучи
          //    крутятся), новый — на СЕВЕРНОМ мысу «Студёный» (который
          //    раньше был пуст), как второй навигационный огонь пролива
          if (worldPropReady('lighthouse_kit_sf')) {
            const LX = -95, LZ = -640
            const gy2 = meshY(LX, LZ)
            if (isFinite(gy2) && gy2 > 2) {
              const b = buildWorldProp('lighthouse_kit_sf', 0)
              if (b) {
                b.group.position.set(LX, gy2 - 0.2, LZ)
                this.scene.add(b.group)
                try { for (const c of voxelColliders(b.group)) lateCols.push(c) } catch { /* декор */ }
                console.log('[props] v255 маяк-кит на северном мысу:', LX, LZ, 'y', gy2.toFixed(1))
              }
            }
          }
          console.log('[props] v255 модели игрока: фонарей', nlamp, '/', this.world.newSpots.lamps.length,
            '| ЛЭП-опор', npole, '/', this.world.newSpots.powerpoles.length,
            '| рулонов сена', nhay, '/', this.world.newSpots.hays.length)"""),
])
print('ВСЁ ПРИМЕНЕНО')
