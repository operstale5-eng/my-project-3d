#!/usr/bin/env python3
"""v249_4_finalize.py — версия v249.4 и блок «ЧТО НОВОГО» в README."""

import re

R = '/home/z/my-project'

C = f'{R}/src/lib/game/constants.ts'
c = open(C, encoding='utf-8').read()
m = re.search(r"export const GAME_VERSION = 'v249\.3 [^\n]*'", c)
assert m, 'строка версии v249.3 не найдена'
c = c.replace(m.group(0), "export const GAME_VERSION = 'v249.4 «РАДИОТЕЛЕСКОП МЕТЕО»'")
open(C, 'w', encoding='utf-8').write(c)

D = f'{R}/scripts/v184_dist.sh'
d = open(D, encoding='utf-8').read()
anchor = 'ЧТО НОВОГО В v249.3 — «ДОКАЧАННЫЕ МОДЕЛИ SKETCHFAB + КАБАН + МИНУС ТЕКСТУР»'
assert d.count(anchor) == 1 and 'ЧТО НОВОГО В v249.4' not in d
block = """ЧТО НОВОГО В v249.4 — «РАДИОТЕЛЕСКОП МЕТЕО»
 - РАДИОТЕЛЕСКОП «MM WAVE SOLAR» (выбор 32.2): в прошлой сборке API
   Sketchfab его не отдавал, теперь скачан — 54 МБ, 1.1 млн полигонов →
   ужат до 0.8 МБ (126 тыс. полигонов, текстура 1024, Draco). Стоит в
   научном дворе станции «МЕТЕО», тарелкой на юго-запад; коллайдер —
   «нога»-цилиндр, к телескопу можно подойти вплотную.
 - Сюда же входит всё v249.3 (39 моделей, кабан, минус 5.8 ГБ текстур).

"""
d = d.replace(anchor, block + anchor)
open(D, 'w', encoding='utf-8').write(d)
print('[ok] версия v249.4 + блок README')
