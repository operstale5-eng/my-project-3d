#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v225_assemble.py — хирургия world.ts: заменить блок высотки
(15148..16180) на круглую башню «КОЛЬЦО» (части 2+3+4), сохранив
середину старого блока (забор/ворота/щит/бытoвka/городок/КТП/
прожекторы/ЛУТ) — она внутри if(hr) и использует локальные G/mats."""
import sys

SRC = '/home/z/my-project/src/lib/game/world.ts'
P2 = open('/home/z/my-project/scripts/v225_new_block.txt', encoding='utf-8').read()
P3 = open('/home/z/my-project/scripts/v225_new_part3.txt', encoding='utf-8').read()
P4 = open('/home/z/my-project/scripts/v225_new_part4.txt', encoding='utf-8').read()
src = open(SRC, encoding='utf-8').read()

# ---- маркеры-хвосты убрать ----
for mk in ('// __V225_PART2__', '// __V225_PART3__'):
    P2 = P2.replace(mk, '').rstrip() + '\n'
    P3 = P3.replace(mk, '').rstrip() + '\n'
P4 = P4.rstrip()
# из P4 срезать последнюю "}" (закрывал if(hr) — её добавит сборщик)
assert P4.endswith('}'), 'P4 must end with }'
P4 = P4[:P4.rfind('}')].rstrip() + '\n'

def line_start(s, sub):
    i = s.index(sub)
    return s.rfind('\n', 0, i) + 1

i0 = line_start(src, "const hr = towns.find(t => t.kind === 'highrise')")
i1 = line_start(src, "// v63 «ВЁСНА»: ПИОНЕРЛАГЕРЬ «ВЁСНА» — 29-я локация, лесная поляна")
head, old, tail = src[:i0], src[i0:i1], src[i1:]

# ---- середина старого блока: забор → ЛУТ (до закрывашек) ----
MID_START = "      // ---- ЗАБОР стройплощадки"
CLOSE = "\n    }\n  }\n"
j = old.index(MID_START)
k = old.rindex(CLOSE)
mid = old[j:k]
assert "x: 469.2, z: 447.7" in mid, "лут конца нет в mid"
assert "fenceLine(454, 446" in mid and "WAG(487, 452.5" in mid and "КТП" in mid or "kx0 = 497.5" in mid

new_block = P2 + P3 + P4 + "\n" + mid + CLOSE + "\n"
out = head + new_block + tail

# ---- мелкие правки по всему файлу ----
out = out.replace(
    "{ name: 'ВЫСОТКА «ДОЛГОСТРОЙ»', x: 478, z: 428, flat: 46, baseH: 10.5, tier: 'mid', buildingCount: 0, radius: 34, kind: 'highrise' },",
    "{ name: 'ВЫСОТКА «КОЛЬЦО»', x: 478, z: 428, flat: 46, baseH: 10.5, tier: 'mid', buildingCount: 0, radius: 34, kind: 'highrise' },")
out = out.replace("gc.fillText('ДОЛГОСТРОЙ · 30 ЭТАЖЕЙ', w2 / 2, 70)",
                  "gc.fillText('БАШНЯ «КОЛЬЦО» · 22 ЭТАЖА', w2 / 2, 70)")
out = out.replace("gc.fillText('30 этажей · лестница СЗ · КРАН-ЛЮЛЬКА [F]', w2 / 2, 124)",
                  "gc.fillText('22 этажа · лестница СЗ · КРАН-ЛЮЛЬКА [F]', w2 / 2, 124)")
out = out.replace("'МАГИСТРАЛЬ': ['ВЫСОТКА «ДОЛГОСТРОЙ»', 'ПОДЪЁМ — ЛЕСТНИЦА СЗ / [F] ЛЮЛЬКА'],",
                  "'МАГИСТРАЛЬ': ['ВЫСОТКА «КОЛЬЦО»', 'ПОДЪЁМ — ЛЕСТНИЦА СЗ / [F] ЛЮЛЬКА'],")
out = out.replace("name: 'МАГИСТРАЛЬ', ax: 488.3, ay: 102.3, az: 421.4,",
                  "name: 'МАГИСТРАЛЬ', ax: 488.3, ay: 77.9, az: 421.4,")
out = out.replace("  // v65 «ВЫСОТКА»: ВЫСОТКА «ДОЛГОСТРОЙ» — 31-я локация, восточная",
                  "  // v225 «КОЛЬЦО»: ВЫСОТКА — круглая 22-этажная башня (замена долгостроя")

open(SRC, 'w', encoding='utf-8').write(out)
print('OK: старый блок %d симв → новый %d симв (mid %d)' % (len(old), len(new_block), len(mid)))
print('байтов до/после:', len(src), '→', len(out))
