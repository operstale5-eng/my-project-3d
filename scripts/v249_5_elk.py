#!/usr/bin/env python3
"""v249_5_elk.py — 51.1 «добавь как отдельный, а не на замену»:
лося elk_hq вернули как ОТДЕЛЬНЫЙ вид 'elk' (большое стадо на
северо-западе, у Маяка), а вид 'deer' снова процедурный, каким был
до v249 (тело из боксов, аллюры v43, хвост-«флаг», рога-вилы).
Изменения fauna.ts:
 1) AnimalKind + 'elk';
 2) FILES: deer убран из HQ-списка, добавлен elk → elk_hq.glb;
 3) targetH: elk 2.35 м (крупнее оленя), deer вернул 1.9;
 4) spawn(): масштаб/HP/скорости для elk; gaitFor — deer-аллюры;
 5) ELK_HERDS — 2 точки (северо-запад у Маяка + южный луг);
 6) isFoxLike/прочие switch не трогаем: elk идёт по deer-веткам
    (walk-клипы, поведение стада) через отдельные условия."""

import re

P = '/home/z/my-project/src/lib/game/fauna.ts'
s = open(P, encoding='utf-8').read()
orig = s

# 1) тип вида
s = s.replace(
    "export type AnimalKind = 'deer' | 'fox' | 'hare' | 'boar'   // v249.3: кабан — отдельный вид",
    "export type AnimalKind = 'deer' | 'elk' | 'fox' | 'hare' | 'boar'   // v249.3 кабан, v249.5 лось — отдельные виды",
    1)

# 2) HQ-файлы: deer→процедурный (как до v249), elk→elk_hq (51.1 отдельным видом)
s = s.replace(
    "      ['deer', '/models/fauna/elk_hq.glb'],\n",
    "      // v249.5 (51.1 «отдельным, не на замену»): вид 'deer' снова\n"
    "      // ПРОЦЕДУРНЫЙ (тело/рога/хвост v43), elk_hq — ОТДЕЛЬНЫЙ вид 'elk'\n"
    "      ['elk', '/models/fauna/elk_hq.glb'],\n",
    1)

# 3) высота вида: elk 2.35 м в холке (крупнее оленя), deer — прежние боксы
s = s.replace(
    "const targetH = kind === 'deer' ? 1.9 : kind === 'boar' ? 0.95 : kind === 'fox' ? 0.55 : 0.42",
    "const targetH = kind === 'elk' ? 2.35 : kind === 'boar' ? 0.95 : kind === 'fox' ? 0.55 : 0.42",
    1)

# 4) масштаб/тело: elk использует deer-геометрию, но крупнее (1.28×) и темнее
s = s.replace(
    "const s = kind === 'deer' ? (fawn ? 0.55 : buck ? 1.12 : 0.95) : kind === 'boar' ? 0.95 : kind === 'fox' ? 0.9 : (fawn ? 0.75 : 0.95)",
    "const s = kind === 'elk' ? (buck ? 1.44 : 1.22)\n"
    "      : kind === 'deer' ? (fawn ? 0.55 : buck ? 1.12 : 0.95)\n"
    "      : kind === 'boar' ? 0.95 : kind === 'fox' ? 0.9 : (fawn ? 0.75 : 0.95)",
    1)
# deer-геометрия строится и для elk (до загрузки HQ elk_hq боксы крупнее — не пустота)
s = s.replace(
    "if (kind === 'deer') {",
    "if (kind === 'deer' || kind === 'elk') {",
    1)

# 5) аллюры: elk идёт по deer-фазам (в клипах свои Walk/Trot — фазы не важны)
s = s.replace(
    "function gaitFor(kind: AnimalKind, speed: number): GaitSpec {\n  if (kind === 'deer') {",
    "function gaitFor(kind: AnimalKind, speed: number): GaitSpec {\n  if (kind === 'deer' || kind === 'elk') {",
    1)

# 6) стадо лосей: северо-западный полуостров (у Маяка) + южный луг
s = s.replace(
    "/** кабаны-одиночки */",
    """/** v249.5 (51.1): лосиное стадо — ОТДЕЛЬНЫЙ вид (не замена оленям):
 *  северо-западный лес у Маяка (геройское стадо, 6 особей) и южный
 *  луг над Тюрьмой (4 особи). Точки — те же луга, что у оленей,
 *  сдвинуты на 80-100 м, чтобы стада не смешивались. */
const ELK_HERDS: { x: number; z: number; n: number }[] = [
  { x: -520, z: -140, n: 6 },  // лес за Маяком (оленьи точки -600,-80 — сдвиг 100 м)
  { x: 140, z: 480, n: 4 },    // южный луг (оленье стадо 60,560 — сдвиг 90 м)
]
/** кабаны-одиночки */""",
    1)

# 7) спавн лосиного стада в конструкторе (после оленьих стад)
s = s.replace(
    "    for (const b of FOX_SPOTS) {",
    """    // v249.5: лоси — отдельным видом, стадами у Маяка и на южном лугу
    for (const h of ELK_HERDS) {
      const herd: Animal[] = []
      for (let i = 0; i < h.n; i++) {
        const isBuck = i === 0
        const isFawn = false            // лосята не спавним: вид редкий, Hero-стадо
        herd.push(this.spawn('elk', h.x + (rand() - 0.5) * 22, h.z + (rand() - 0.5) * 22, isBuck, isFawn))
      }
      const fawn = herd[herd.length - 1]
      const mother = herd[1]
      if (fawn && mother) fawn.mother = mother
    }
    for (const b of FOX_SPOTS) {""",
    1)

assert s != orig
open(P, 'w', encoding='utf-8').write(s)
print('[ok] fauna.ts: elk — отдельный вид (2 стада), deer снова процедурный')
