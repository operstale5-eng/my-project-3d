// v254_props_entry.mjs — браузерный разбор пропов настоящим кодом игры
// (props.ts → loadWorldProps/buildWorldProp). Собирается esbuild в
// public/_v254_props_probe.js, открывается скриптом v254_props_browser.mjs.
// Результат — window.__probeOut (текст): размеры прототипов, дерево
// карусели/качалки/скамейки/забора/станции канатки.
import * as THREE from 'three'
import * as P from '../src/lib/game/props.ts'

function fmt(n) { return Number.isFinite(n) ? n.toFixed(3) : String(n) }

function tree(root, maxDepth, filter) {
  const out = []
  root.traverse((o) => {
    const d = (() => { let n = 0, p = o; while (p && p !== root) { n++; p = p.parent } return n })()
    if (d > maxDepth) return
    let info = ''
    if (o.isMesh && o.geometry?.attributes?.position) {
      o.geometry.computeBoundingBox()
      const b = o.geometry.boundingBox
      info = ` mesh v=${o.geometry.attributes.position.count} y ${fmt(b.min.y)}..${fmt(b.max.y)} x ${fmt(b.min.x)}..${fmt(b.max.x)} z ${fmt(b.min.z)}..${fmt(b.max.z)}`
    }
    if (filter && !filter(o, info)) return
    out.push('  '.repeat(d) + `${o.name} [${o.type}] pos(${fmt(o.position.x)},${fmt(o.position.y)},${fmt(o.position.z)})${info}`)
  })
  return out
}

async function run() {
  const out = []
  const t0 = performance.now()
  await P.loadWorldProps()
  out.push(`мировые пропы загружены за ${Math.round(performance.now() - t0)} мс`)
  const keys = ['bench_sf', 'carousel_sf', 'fence_sf', 'pumpjack_sf', 'container_sf', 'furniture_sf', 'bus_stop_sf',
    'garages_sf', 'gasstation_sf', 'substation_sf', 'residential_sf', 'hangar_sf', 'rural_house_sf', 'grain_elevator_sf',
    'excavator_sf', 'crane_sf', 'watertower_sf', 'watchtower_sf', 'fire_lookout_sf', 'meteo_sf', 'radiotower_sf', 'tuas_lighthouse_sf',
    'logcabin_sf', 'dacha_sf', 'shop_sf', 'radiotelescope_sf', 'vault_door_sf']
  for (const k of keys) {
    if (!P.worldPropReady(k)) { out.push(`${k}: НЕ ЗАГРУЖЕН`); continue }
    const b = P.buildWorldProp(k, 0)
    const g = b.group
    g.updateMatrixWorld(true)
    const bb = new THREE.Box3().setFromObject(g)
    let meshes = 0, tris = 0, mats = new Set()
    g.traverse(o => { if (o.isMesh && o.geometry?.attributes?.position) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; const m = o.material; for (const x of Array.isArray(m) ? m : [m]) mats.add(x.uuid) } })
    out.push(`\n${k}: size x ${fmt(b.size.x)} y ${fmt(b.size.y)} z ${fmt(b.size.z)} (bbox y ${fmt(bb.min.y)}..${fmt(bb.max.y)} x ${fmt(bb.min.x)}..${fmt(bb.max.x)} z ${fmt(bb.min.z)}..${fmt(bb.max.z)}) | мешей ${meshes} трисов ${Math.round(tris)} материалов ${mats.size} | клип: ${P.getWorldPropClip(k) ? P.getWorldPropClip(k).name + ' ' + P.getWorldPropClip(k).duration.toFixed(1) + ' с, треков ' + P.getWorldPropClip(k).tracks.length : 'нет'}`)
  }
  // карусель: дерево до глубины 3 без мелких деталей
  if (P.worldPropReady('carousel_sf')) {
    const c = P.buildWorldProp('carousel_sf', 0).group
    c.updateMatrixWorld(true)
    out.push('\n=== КАРУСЕЛЬ: дерево (глубина ≤ 3, без мешей-деталей)')
    for (const l of tree(c, 3, (o, info) => !o.isMesh || /Roof|Body3|Sled|Skates$/.test(o.name))) out.push(l)
    for (const nm of ['joint2_01', 'joint3_03', 'joint4_05', 'joint5_010', 'joint6_012', 'joint7_014', 'Reindeer5_02', 'Sleigh_06', 'Carousel_016', 'Roof', 'Roof2']) {
      const o = c.getObjectByName(nm)
      if (!o) { out.push(`  ${nm}: нет`); continue }
      const bb = new THREE.Box3().setFromObject(o)
      const sz = bb.getSize(new THREE.Vector3()), ce = bb.getCenter(new THREE.Vector3())
      const wp = o.getWorldPosition(new THREE.Vector3())
      out.push(`  ${nm}: мир pos (${fmt(wp.x)}, ${fmt(wp.y)}, ${fmt(wp.z)}) | bbox центр (${fmt(ce.x)}, ${fmt(ce.y)}, ${fmt(ce.z)}) размер (${fmt(sz.x)}, ${fmt(sz.y)}, ${fmt(sz.z)}) | локальная позиция (${fmt(o.position.x)}, ${fmt(o.position.y)}, ${fmt(o.position.z)}) родитель=${o.parent?.name}`)
    }
  }
  if (P.worldPropReady('pumpjack_sf')) {
    const c = P.buildWorldProp('pumpjack_sf', 7).group
    c.updateMatrixWorld(true)
    out.push('\n=== КАЧАЛКА: дерево (глубина ≤ 2)')
    for (const l of tree(c, 2, (o, info) => !o.isMesh)) out.push(l)
  }
  for (const k of ['bench_sf', 'fence_sf']) {
    if (!P.worldPropReady(k)) continue
    const c = P.buildWorldProp(k, 0).group
    c.updateMatrixWorld(true)
    out.push(`\n=== ${k}: дерево (меши с границами)`)
    for (const l of tree(c, 4, (o, info) => o.isMesh)) out.push(l)
  }
  window.__probeOut = out.join('\n')
}
run().catch((e) => { window.__probeOut = 'ERROR ' + ((e && e.stack) || e) })
