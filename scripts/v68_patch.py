#!/usr/bin/env python3
# v68 «КОЛОС»: подмена блока часовни «НИКОЛА» на блок ЭЛЕВАТОРА в world.ts
import re, sys

WORLD = '/home/z/my-project/src/lib/game/world.ts'
BLOCK = '/home/z/my-project/scripts/v68_block.ts'

src = open(WORLD, encoding='utf-8').read()
blk = open(BLOCK, encoding='utf-8').read()

start_marker = '  // ============================================================\n  // v64 «ФАСАД»: ЧАСОВНЯ «НИКОЛА» — 30-я локация, холм у Радиостанции'
end_marker = '\n  // ============================================================\n  // v65 «ВЫСОТКА»'

i0 = src.find(start_marker)
if i0 < 0:
    sys.exit('START NOT FOUND')
i1 = src.find(end_marker, i0)
if i1 < 0:
    sys.exit('END NOT FOUND')

src = src[:i0] + blk.rstrip('\n') + src[i1:]
open(WORLD, 'w', encoding='utf-8').write(src)

# самопроверка: маркеры сноса/нового
assert start_marker not in src, 'old chapel header still present'
for probe in ['ЭЛЕВАТОР «КОЛОС»', 'ELEVATOR_ANIM.beltTex = beltTex', "kind: 'elevator'"]:
    assert probe in src, 'probe missing: ' + probe
print('OK: chapel block replaced with elevator block; new size', len(src))
