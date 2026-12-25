#!/usr/bin/env python3
"""v249_3_patch_loot.py — лут v249.3 (докачанные модели Sketchfab):
  items3d.ts   — backpack2 (51.1 ОТДЕЛЬНЫЙ рюкзак), flashlight2 (50.1),
                 knife3 (57.0 охотничий нож) — дополнения к своим
  constants.ts — три новых id в пул mid
  player.ts    — подбор: knife3 → слот [4], flashlight2/backpack2
  lootglb.ts   — GLB-визуалы мины «Лепесток» (landmine) и дрона
                 «ФИЛИН» (drone) с процедурным фолбэком
  loot.ts      — ветки mine/drone через massModel (GLB | фолбэк)
Каждая замена проверяется на единственность (assert)."""
P = '/home/z/my-project/src/lib/game/'


def patch(fn, pairs):
    s = open(P + fn, encoding='utf-8').read()
    for old, new in pairs:
        assert s.count(old) == 1, (fn, old[:60], s.count(old))
        s = s.replace(old, new)
    open(P + fn, 'w', encoding='utf-8').write(s)
    print('[ok]', fn, len(pairs))


patch('items3d.ts', [
    ("  oilBarrelSF: 'oil_barrel.glb',         // 60.2 взрывная бочка\n",
     "  oilBarrelSF: 'oil_barrel.glb',         // 60.2 взрывная бочка\n"
     "  // v249.3 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (докачанное, Sketchfab CC-BY)\n"
     "  backpack2: 'backpack_soviet.glb',      // 51.1 отдельный советский рюкзак\n"
     "  flashlight2: 'flashlight_soviet.glb',  // 50.1 фонарь советский\n"
     "  knife3: 'knife_hunting.glb',           // 57.0 охотничий нож\n"),
    ("  oilBarrelSF: D('oilBarrelSF', 'Бочка (взрывная)', 'Разное', 1.7, 0, buildAmmoCrate),\n",
     "  oilBarrelSF: D('oilBarrelSF', 'Бочка (взрывная)', 'Разное', 1.7, 0, buildAmmoCrate),\n"
     "  // v249.3 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (докачанное): 51.1 рюкзак — ОТДЕЛЬНЫЙ\n"
     "  // предмет (не замена backpack), 50.1 фонарь, 57.0 охотничий нож\n"
     "  backpack2:   D('backpack2', 'Советский рюкзак', 'Снаряжение', 1.0, 0, buildAmmo40),\n"
     "  flashlight2: D('flashlight2', 'Фонарь советский', 'Снаряжение', 0.7, 0.02, buildStun),\n"
     "  knife3:      D('knife3', 'Нож охотничий', 'Инструменты', 0.9, 0, buildKnife),\n"),
])

patch('constants.ts', [
    ("    { kind: 'prop', id: 'jerrycan1', weight: 3 },\n  ],\n  military: [",
     "    { kind: 'prop', id: 'jerrycan1', weight: 3 },\n"
     "    // v249.3 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (докачанное): 51.1 отдельный\n"
     "    // советский рюкзак, 50.1 фонарь, 57.0 охотничий нож — дополнения\n"
     "    { kind: 'prop', id: 'backpack2', weight: 2 },\n"
     "    { kind: 'prop', id: 'flashlight2', weight: 3 },\n"
     "    { kind: 'prop', id: 'knife3', weight: 3 },\n"
     "  ],\n  military: ["),
])

patch('player.ts', [
    ("    if (id === 'knife1' || id === 'knife2') {\n",
     "    if (id === 'knife1' || id === 'knife2' || id === 'knife3') { // v249.3: knife3 — тот же слот [4]\n"),
    ("    if (id === 'flashlight') return 'Фонарь (в рюкзаке)'\n",
     "    if (id === 'flashlight' || id === 'flashlight2') return 'Фонарь (в рюкзаке)'\n"),
    ("    if (id === 'backpack') return 'Рюкзак (носится)'\n",
     "    if (id === 'backpack') return 'Рюкзак (носится)'\n"
     "    if (id === 'backpack2') return 'Советский рюкзак (носится)' // v249.3 (51.1): отдельный предмет\n"),
])

patch('lootglb.ts', [
    ("  foodpack:   { file: 'long_life_food_ph.glb', h: 0.22 },\n}",
     "  foodpack:   { file: 'long_life_food_ph.glb', h: 0.22 },\n"
     "  // v249.3 «ЛУТ ПОЛЬЗОВАТЕЛЯ» (докачанное, Sketchfab): визуалы\n"
     "  // мины «ЛЕПЕСТОК» (диск ~34 см) и дрона «ФИЛИН» (квадрокоптер 50 см)\n"
     "  mine:       { file: 'landmine.glb', h: 0.34 },\n"
     "  drone:      { file: 'drone.glb', h: 0.5 },\n}"),
    ("    case 'grenade': return 'grenade'\n",
     "    case 'grenade': return 'grenade'\n"
     "    case 'mine': return 'mine'       // v249.3: GLB «Лепесток»\n"
     "    case 'drone': return 'drone'     // v249.3: GLB «Филин»\n"),
])

patch('loot.ts', [
    ("      const g = new THREE.Group()\n"
     "      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.07, 10), this.mat(0x4a5a3a))\n",
     "      // v249.3: GLB-мина (landmine, SF); фолбэк — диск v37\n"
     "      mesh = this.massModel(lootGlbModel('mine'), () => {\n"
     "      const g = new THREE.Group()\n"
     "      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.07, 10), this.mat(0x4a5a3a))\n"),
    ("        whisker.rotation.set(Math.sin(ang) * 0.5, 0, Math.cos(ang) * 0.5)\n"
     "        g.add(whisker)\n"
     "      }\n"
     "      mesh = g\n"
     "      mesh.rotation.y = this.rand() * Math.PI * 2\n"
     "    } else if (item.kind === 'heal' && item.id === 'mushroom') {",
     "        whisker.rotation.set(Math.sin(ang) * 0.5, 0, Math.cos(ang) * 0.5)\n"
     "        g.add(whisker)\n"
     "      }\n"
     "      return g\n"
     "      })\n"
     "    } else if (item.kind === 'heal' && item.id === 'mushroom') {"),
    ("      const g = new THREE.Group()\n"
     "      const dark = this.mat(0x23282e)\n"
     "      const grey = this.mat(0x3a4048)\n"
     "      const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.36), dark)\n",
     "      // v249.3: GLB-дрон (drone, SF); фолбэк — квадрокоптер v63\n"
     "      mesh = this.massModel(lootGlbModel('drone'), () => {\n"
     "      const g = new THREE.Group()\n"
     "      const dark = this.mat(0x23282e)\n"
     "      const grey = this.mat(0x3a4048)\n"
     "      const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.36), dark)\n"),
    ("      led.position.set(0, 0.06, 0.17)\n"
     "      g.add(led)\n"
     "      mesh = g\n"
     "      mesh.rotation.y = this.rand() * Math.PI * 2\n"
     "    } else if (item.kind === 'pnv') {",
     "      led.position.set(0, 0.06, 0.17)\n"
     "      g.add(led)\n"
     "      return g\n"
     "      })\n"
     "    } else if (item.kind === 'pnv') {"),
])
