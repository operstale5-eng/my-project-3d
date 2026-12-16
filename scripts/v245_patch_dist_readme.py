#!/usr/bin/env python3
# v245_patch_dist_readme.py — README-запуск.txt в scripts/v184_dist.sh
# на v245: секция «ЧТО НОВОГО», версия, авторы луны и Млечного Пути.
# Плюс: в файл лицензий дописываются модели неба v245.
import os

ROOT = '/home/z/my-project'
P = os.path.join(ROOT, 'scripts', 'v184_dist.sh')
s = open(P, encoding='utf-8').read()


def rep(old, new):
    global s
    assert s.count(old) == 1, f'якорь не найден/не один: {old[:60]!r} x{s.count(old)}'
    s = s.replace(old, new)


rep('VER="${VER:-v244}"', 'VER="${VER:-v245}"')
rep('  СТАЛЬНОЙ РЕВЕРС — ОСТРОВ ГРОЗЫ  (v244, десктоп)', '  СТАЛЬНОЙ РЕВЕРС — ОСТРОВ ГРОЗЫ  (v245, десктоп)')

a = s.index('ЧТО НОВОГО В v244 — «ЗИМА · НОВОГОДНИЕ ЁЛКИ»')
b_end = '  машину нужно держать рулём, как настоящую.\n'
b = s.index(b_end) + len(b_end)
NEW = '''ЧТО НОВОГО В v245 — «ЗИМА · ЗВЁЗДЫ И ЛУНА» (репорт юзера: ёлки,
  луна и звёзды, зимняя карта):
- ЛУНА НАСТОЯЩАЯ: ночью в небе сфера с рельефом кратеров NASA —
  модель «NASA CGI Moon Kit» (Thomas Flynn), 51,6 тыс. полигонов,
  текстура кратеров NASA. Бледный диск из старых версий остаётся
  только до загрузки модели.
- МЛЕЧНЫЙ ПУТЬ — ФОТОГРАФИЯ: ночное небо накрыто панорамой
  галактики «Milky Way Skybox HDRI» — над точечными звёздами
  теперь туман галактики, как на снимках длинной выдержкой.
  В облачную ночь галактика тускнеет.
- ЁЛКИ ПОЧИНЕНЫ: из-за ошибки загрузчика новогодние ёлки и пихты
  НЕ появлялись на острове (кит растительности стартовал «летним»
  раньше выбора режима). Теперь ёлки-герои на площадях, рощицы
  пихт с гирляндами, снеговики у ёлок — на месте в каждом зимнем
  матче.
- ЗИМНЯЯ МИНИКАРТА: в режиме «ЗИМА» карта зимняя — море льдом,
  остров снегом, дороги припорошены. Летние режимы не изменились.

ЧТО БЫЛО В v244 — «ЗИМА · НОВОГОДНИЕ ЁЛКИ» (репорт юзера: сосульки,
  зимние звуки, ёлки, снежинки, скольжение машин):
- НОВОГОДНИЕ ЁЛКИ: на площадях городов нарядная ёлка-герой (скан
  модели «XMas Tree») с хороводом из трёх снеговиков, по острову
  рощицы объёмных пихт с гирляндами, шарами и звёздами — ночью
  огоньки светятся и подсвечивают снег.
- Снег с веток падает с настоящих крон пихт и ёлок, сосульки
  висят по краю карниза, снежинки — прежние мягкие хлопья.
- Зимой тишина: без птиц и шума воды (морозная тишина, ветер,
  скрип снега, метель). Транспорт скользит сильнее — на льду
  и снегу машину нужно держать рулём.
'''
s = s[:a] + NEW + s[b:]

rep('  Новогодняя ёлка «XMas Tree» — anybody; пихты «Realistic fir trees\n'
    '  pack» — LOLIPOP (обе — Sketchfab).\n',
    '  Новогодняя ёлка «XMas Tree» — anybody; пихты «Realistic fir trees\n'
    '  pack» — LOLIPOP; луна «NASA CGI Moon Kit» — Thomas Flynn;\n'
    '  панорама Млечного Пути «Milky Way Skybox HDRI panorama»\n'
    '  (все — Sketchfab).\n')
rep('Версия игры: v244 (полный офлайн', 'Версия игры: v245 (полный офлайн')
open(P, 'w', encoding='utf-8').write(s)
print('v184_dist.sh: README переведён на v245,', len(s), 'символов')

L = os.path.join(ROOT, 'download', 'v235_модели_лицензии.txt')
t = open(L, encoding='utf-8').read()
if 'moon.glb' not in t:
    t = t.rstrip('\n') + '''

МОДЕЛИ НЕБА (новые в v245; данные из license.txt архивов Sketchfab):
moon.glb                  NASA CGI Moon Kit — луна с кратерами
    автор: Thomas Flynn | лицензия: CC Attribution (CC-BY-4.0) | Author must be credited. Commercial use is allowed.
    https://sketchfab.com/3d-models/nasa-cgi-moon-kit-1c496b3b57304526b5b9d1cf9c1087fc
milkyway.glb              Milky Way Skybox HDRI panorama — панорама галактики
    автор: Aliaksandr.melas | лицензия: CC Attribution (CC-BY-4.0) | Author must be credited. Commercial use is allowed.
    https://sketchfab.com/3d-models/milky-way-skybox-hdri-panorama-b57711d6a450410ca612c4a36f08ce21
'''
    open(L, 'w', encoding='utf-8').write(t)
print('лицензии: луна и Млечный Путь в списке')
