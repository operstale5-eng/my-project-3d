#!/usr/bin/env python3
"""v249_3_patch_fauna.py — КАБАН возвращается (v249.3, модель
boar_anim.glb из каталога юзера) как ОТДЕЛЬНЫЙ вид 'boar' рядом с лисой
(v201 кабана заменили лисой; теперь оба). Поведение — как у лисы
(одиночка, крадётся, отрыв зигзагом): все проверки kind === 'fox' в
фауне идут через isFoxLike(). Свои точки BOAR_SPOTS, HP 60, тонировка
(модель без текстур), подписи «КАБАН» и копытный след в game.ts."""
import re

P = '/home/z/my-project/src/lib/game/'


def patch(fn, pairs, regex=()):
    s = open(P + fn, encoding='utf-8').read()
    for old, new in pairs:
        assert s.count(old) == 1, (fn, old[:70], s.count(old))
        s = s.replace(old, new)
    for pat, rep, cnt in regex:
        s, k = re.subn(pat, rep, s)
        assert k == cnt, (fn, pat, k, cnt)
    open(P + fn, 'w', encoding='utf-8').write(s)
    print('[ok]', fn, len(pairs), 'exact,', len(regex), 'regex')


patch('fauna.ts', [
    ("export type AnimalKind = 'deer' | 'fox' | 'hare'\n",
     "export type AnimalKind = 'deer' | 'fox' | 'hare' | 'boar'   // v249.3: кабан — отдельный вид\n"
     "/** v249.3: кабан ведёт себя как лиса-одиночка (v201): подкрадывается,\n"
     " *  отрывается зигзагом — все «лисьи» ветки фауны идут через это */\n"
     "const isFoxLike = (k: AnimalKind): boolean => k === 'fox' || k === 'boar'\n"),
    ("  if (kind === 'fox') {\n    if (speed < 2.0)",
     "  if (isFoxLike(kind)) {\n    if (speed < 2.0)"),
    ("      ['hare', '/models/fauna/hare_hq.glb'],\n    ]",
     "      ['hare', '/models/fauna/hare_hq.glb'],\n"
     "      // v249.3: кабан (boar_anim, 73 клипа Eat/Idle/Walk/Run/Death)\n"
     "      ['boar', '/models/fauna/boar_anim.glb'],\n    ]"),
    ("          const targetH = kind === 'deer' ? 1.9 : kind === 'fox' ? 0.55 : 0.42\n",
     "          const targetH = kind === 'deer' ? 1.9 : kind === 'boar' ? 0.95 : kind === 'fox' ? 0.55 : 0.42\n"),
    ("    const s = kind === 'deer' ? (fawn ? 0.55 : buck ? 1.12 : 0.95) : kind === 'fox' ? 0.9 : (fawn ? 0.75 : 0.95)\n",
     "    const s = kind === 'deer' ? (fawn ? 0.55 : buck ? 1.12 : 0.95) : kind === 'boar' ? 0.95 : kind === 'fox' ? 0.9 : (fawn ? 0.75 : 0.95)\n"),
    ("    } else if (kind === 'fox') {\n      // v201: ЛИСА (fallback-геометрия",
     "    } else if (isFoxLike(kind)) {\n      // v201: ЛИСА (fallback-геометрия"),
    ("      hp: kind === 'deer' ? 70 : kind === 'fox' ? 45 : 30,\n"
     "      maxHp: kind === 'deer' ? 70 : kind === 'fox' ? 45 : 30,\n",
     "      hp: kind === 'deer' ? 70 : kind === 'boar' ? 60 : kind === 'fox' ? 45 : 30,\n"
     "      maxHp: kind === 'deer' ? 70 : kind === 'boar' ? 60 : kind === 'fox' ? 45 : 30,\n"),
], regex=[
    # все поведенческие проверки «лиса» — лиса ИЛИ кабан
    (r"a\.kind === 'fox'", "isFoxLike(a.kind)", 11),
])

# --- тониировка кабана + свои клипы + точки спавна ---
s = open(P + 'fauna.ts', encoding='utf-8').read()
old = "          const box = new THREE.Box3().setFromObject(root)\n          const size = box.getSize(new THREE.Vector3())\n          const c = box.getCenter(new THREE.Vector3())\n          root.position.set(-c.x, -box.min.y, -c.z)\n"
assert s.count(old) == 1
new = """          // v249.3: boar_anim без текстур (белый) — тонируем в буро-серый
          if (kind === 'boar') {
            root.traverse(o => {
              const m = o as THREE.Mesh
              if (!(m as unknown as { isMesh?: boolean }).isMesh) return
              for (const mt of (Array.isArray(m.material) ? m.material : [m.material])) {
                const sm = mt as THREE.MeshStandardMaterial
                if (!sm.map) sm.color = new THREE.Color(0x6b5544)
              }
            })
          }
""" + old
s = s.replace(old, new)
old2 = "    for (const [slot, needles] of clipMap) {\n      const c = find(...needles)\n"
assert s.count(old2) == 1
new2 = """    // v249.3: кабачьи клипы — точные (Arm_Boar|Eat_loop_1 / Idle_1 /
    // Walk_F_IP / Run_F_IP / Death_L), иначе «walk» цеплял Dig_walk_IP
    const boarMap: [string, string[]][] = [
      ['eat', ['eat_loop_1', 'eat']], ['idle', ['idle_1', 'idle']],
      ['walk', ['walk_f_ip', 'walk']], ['trot', ['run_f_ip', 'run']], ['death', ['death_l', 'death']],
    ]
    for (const [slot, needles] of (a.kind === 'boar' ? boarMap : clipMap)) {
      const c = find(...needles)
"""
s = s.replace(old2, new2)
old3 = "    for (const h of HARE_SPOTS) {\n      // джиттер ±14 может закинуть на полотно/в воду — до 6 ретраев\n"
assert s.count(old3) == 1
new3 = """    // v249.3 «КАБАН ВЕРНУЛСЯ» (boar_anim.glb — выбор юзера из каталога):
    // 4 секрета-одиночки на сухих точках вне городов/дорог (spawnOk);
    // мокрая точка после ретраев — пропуск (как у лис v59)
    for (const b of BOAR_SPOTS) {
      let x = b.x + (rand() - 0.5) * 10, z = b.z + (rand() - 0.5) * 10
      for (let tries = 0; tries < 6 && !this.spawnOk(x, z); tries++) {
        x = b.x + (rand() - 0.5) * 10
        z = b.z + (rand() - 0.5) * 10
      }
      if (this.spawnOk(x, z)) this.spawn('boar', x, z, false, false)
    }
""" + old3
s = s.replace(old3, new3)
old4 = "/** v43: зайцы — луга/опушки (ближе к людям, чем олени); точки\n"
assert s.count(old4) == 1
new4 = """/** v249.3: кабаны-одиночки — сухой лес/высокие склоны, вне городов
 *  (r+25) и дорог (spawnOk): северо-восточные леса, гребень к северу
 *  от Дубков, западная роща над Тюрьмой, восточная целина */
const BOAR_SPOTS: { x: number; z: number }[] = [
  { x: -420, z: 40 },
  { x: 300, z: -300 },
  { x: -260, z: 640 },
  { x: 480, z: 560 },
]
""" + old4
s = s.replace(old4, new4)
open(P + 'fauna.ts', 'w', encoding='utf-8').write(s)
print('[ok] fauna.ts тинт/клипы/споты')

# --- game.ts: подписи, добыча, высота тела, след ---
patch('game.ts', [], regex=[
    (r"(\w+(?:\.\w+)*)\.kind === 'deer' \? 'ОЛЕНЬ' : \1\.kind === 'fox' \? 'ЛИСА' : 'ЗАЯЦ'",
     r"\1.kind === 'deer' ? 'ОЛЕНЬ' : \1.kind === 'fox' ? 'ЛИСА' : \1.kind === 'boar' ? 'КАБАН' : 'ЗАЯЦ'", 4),
    (r"(\w+(?:\.\w+)*)\.kind === 'deer' \? 3 : \1\.kind === 'fox' \? 1 : 1",
     r"\1.kind === 'deer' ? 3 : \1.kind === 'boar' ? 2 : 1", 4),
])
s = open(P + 'game.ts', encoding='utf-8').read()
old = "      const bodyY = a.kind === 'deer' ? 0.9 * a.scale : a.kind === 'fox' ? 0.5 * a.scale : 0.3 * a.scale\n"
assert s.count(old) == 1
s = s.replace(old, "      const bodyY = a.kind === 'deer' ? 0.9 * a.scale : a.kind === 'boar' ? 0.55 * a.scale : a.kind === 'fox' ? 0.5 * a.scale : 0.3 * a.scale\n")
old = "        const kind: FootKind = a.kind === 'deer' ? 'hoof' : a.kind === 'hare' ? 'hare' : 'paw'\n        const lat = a.kind === 'hare' ? 0.05 : a.kind === 'deer' ? 0.17 : 0.09\n"
assert s.count(old) == 1
s = s.replace(old, "        const kind: FootKind = a.kind === 'deer' || a.kind === 'boar' ? 'hoof' : a.kind === 'hare' ? 'hare' : 'paw'   // v249.3: кабан — копытный\n        const lat = a.kind === 'hare' ? 0.05 : a.kind === 'deer' ? 0.17 : a.kind === 'boar' ? 0.14 : 0.09\n")
open(P + 'game.ts', 'w', encoding='utf-8').write(s)
print('[ok] game.ts подписи/след')
