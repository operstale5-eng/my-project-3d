#!/usr/bin/env python3
"""v249_6_uidcheck2.py — ПРАВИЛЬНАЯ расшифровка номеров (по разделам
каталога v247) и сверка с игрой. python -I scripts/v249_6_uidcheck2.py"""
import glob
import json
import os
import re
import struct

M = '/home/z/my-project/public/models'

# Правильный порядок разделов каталога v247:
# 1 пихта/ель(4) 2 нар.ёлка(3) 3 гирлянда(2) 4 сосульки(2) 5 сугробы(3)
# 6 камни(4) 7 пень(2) 8 валежник(2) 9 мох(2) 10 мухомор(1) 11 зим.куст(2)
# 12 луна(2) 13 дома городов(6) 14 деревенские(6) 15 маяк(4) 16 водонапорка(3)
# 17 пож.вышка(2) 18 радиовышка(3) 19 тюремные(2) 20 колесо(2) 21 карусель(3)
# 22 элеватор(3) 23 обсерватория(2) 24 нефтепромысел(3) 25 краны(5)
# 26 экскаватор(2) 27 АЗС(3) 28 ангар(2) 29 гаражи(2) 30 пирсы(4)
# 31 подстанция(3) 32 ограды(5) 33 уличная мебель(11) 34 магазин(2)
# 35 интерьеры(7) 36 завод(4) 37 ферма(3) 38 метеостанция(2) 39 пионерлагерь(4)
# 40 джипы/мото(5) 41 снегоход(3) 42 катер(4) 43 АН-2(2) 44 парамотор(3)
# 45 канатка(2) 46 узкоколейка(6) 47 контейнеры(3) 48 ворона(2) 49 чайки(2)
# 50 бабочки(2) 51 олень(2) 52 лиса(2) 53 заяц(2) 54 кабан(2) 55 рыба(2)
# 56 краб(2) 57 дрон(2) 58 снеговик(2) 59 канистра(3) 60 бочки(3) 61 ящики(4)
# 62 конусы(2) 63 гранаты(4) 64 мины(2) 65 медикаменты(4) 66 консервы(3)
# 67 бинокль(3) 68 фонарик(4) 69 рюкзак(4) 70 рации(3) 71 ножи(2) 72 патроны(3)
# 73 рыболовство(3) 74 сейф(3) 75 палатка(2) 76 пляж(2)

PICK = {
    (1, 4): ('Ель PolyHaven fir_tree_01', 'polyhaven:fir_tree_01'),
    (3, 1): ('Гирлянда Fairy Lights', '82a67d28bc554f29b70c3300dc06bc3d'),
    (7, 1): ('Пень Stump in winter 01', '0563fd3f162a437b8a5bf72986ca35cd'),
    (8, 1): ('Валежник Pine Fallen Trunk Scan 02', 'f5ad948275cd4d13ba3ce2040b72ed47'),
    (9, 1): ('Мох Stone Oxy Moss Water 01', 'd94fd04477a24410bf4d1b10fdc87393'),
    (14, 2): ('Дача Soviet Dacha [возможно]', 'b8d2194e53ea400493d3d91eaaa156de'),
    (15, 2): ('Маяк детальный [возможно]', '3a479e4262384bbb95ff4058565fa6ea'),
    (16, 1): ('Водонапорка Tanker [возможно]', '69811beb5b2d4c31901b3c99e1fcf219'),
    (18, 1): ('Радиовышка Repeater Radio Tower', 'f17b20e7e13546efac44aff1f097ef25'),
    (19, 1): ('Тюремная вышка Watch tower', '042f327a0f4c4fc9bf458903666bb257'),
    (24, 1): ('Качалка Oil Pumpjack Animated', '7c5fdd845bf54d3e80d954bd4b08c5b5'),
    (25, 2): ('Кран Harbor crane', 'd4d582ebd707426f93f1f5a9cdd0ce03'),
    (28, 1): ('Ангар Aircraft Hangar', 'a5b17ba2e3494873abd313f720097614'),
    (32, 2): ('Забор PO-2 лёгкая', '44a71074b609419685d29f7c19100fee'),
    (33, 9): ('Гидрант PolyHaven', 'polyhaven:fire_hydrant'),
    (33, 10): ('Барьер PolyHaven', 'polyhaven:concrete_road_barrier'),
    (33, 11): ('Камера PolyHaven', 'polyhaven:security_camera_01'),
    (39, 1): ('Сруб пионерлагеря Log Cabin Free', '2657189dbdff49fdb20ba33d6ebd5c52'),
    (46, 4): ('Дрезина Handcar', '98e4e35e21444a32a3e63008cc975ac7'),
    (47, 1): ('Контейнер Classic Shipping', '772f4be391a245f699c54e6cf157c58d'),
    (50, 1): ('Бабочка Animated Flying Butterfly', '80f8d9a6dadc411e89ca366cb0cfb0d9'),
    (51, 1): ('Лось Realistic Animated Elk', '787834f9caa2474d9f1814b807c072d7'),
    (55, 1): ('Щука Northern Pike', '925bde79283242cf98b93d281259aa20'),
    (56, 1): ('Краб Blue crab', '6cf206cdd27c4b42a0fc439ffb2e7505'),
    (61, 3): ('Ящик Old Military Crate PolyHaven', 'polyhaven:old_military_crate'),
    (66, 3): ('Еда Long Life Food PolyHaven', 'polyhaven:long_life_food'),
    (67, 1): ('Бинокль Б-8 1935', '063c8a88876040959c7d99bdf1ece98d'),
    (69, 1): ('Рюкзак Old Soviet Backpack', 'bb89dfa7ec13478e85645497dfeafdcd'),
    (72, 1): ('Патроны Assorted cartridges', '5bbe41ff8c7942899a24a6c8b33590ba'),
    (73, 1): ('Удочка Fishing Rod Rigged', '78991bf44cf54acb8660bef317d72c7a'),
    (75, 1): ('Палатка Tent_Military', 'e06d68ead08a4c44bfd5f826ecca4987'),
    (76, 1): ('Пляж Beach kit', '6e0e5cc33a1542679f8383e9e260eb90'),
    (76, 2): ('Зонт Beach Umbrella', '1014ad7c8a4c4aa8ba5e88fc6151aa4f'),
}

have = {}
for f in glob.glob(f'{M}/*/*.glb'):
    try:
        b = open(f, 'rb').read()
        jl = struct.unpack('<I', b[12:16])[0]
        js = json.loads(b[20:20 + jl])
        src = (js.get('asset', {}).get('extras', {}) or {}).get('source', '')
        m = re.search(r'-([0-9a-f]{32})', src)
        if m:
            have.setdefault(m.group(1), []).append(os.path.relpath(f, M))
    except Exception:  # noqa: BLE001
        pass

# что стоит сейчас в спорных категориях (для замены/сравнения)
CHECK_FILES = {
    'радиовышка': 'buildings/radio_tower.glb', 'тюремная вышка': 'buildings/watch_tower.glb',
    'качалка': 'buildings/pumpjack.glb', 'кран': 'buildings/harbor_crane.glb',
    'ангар': 'buildings/hangar.glb', 'забор': 'props/fence.glb',
    'сруб': 'buildings/log_cabin.glb', 'контейнер': 'props/container.glb',
    'бабочка': 'fauna/butterfly.glb', 'маяк': 'buildings/lighthouse.glb',
    'водонапорка': 'buildings/water_tower.glb', 'дача': 'buildings/soviet_dacha.glb',
}
print('=== ТЕКУЩИЕ МОДЕЛИ В СПОРНЫХ КАТЕГОРИЯХ (UID) ===')
for label, rel in CHECK_FILES.items():
    p = f'{M}/{rel}'
    if not os.path.exists(p):
        print(f'  {label:14} НЕТ ФАЙЛА {rel}')
        continue
    b = open(p, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    js = json.loads(b[20:20 + jl])
    src = (js.get('asset', {}).get('extras', {}) or {}).get('source', '')
    m = re.search(r'-([0-9a-f]{32})', src)
    print(f'  {label:14} {rel:34} uid={m.group(1) if m else "нет"}')

print('\n=== ВЫБОР ЮЗЕРА (правильная нумерация) ===')
to_dl = []
for (cat, var), (name, uid) in sorted(PICK.items()):
    in_game = have.get(uid, [])
    status = 'есть' if in_game else 'КАЧАТЬ'
    if not in_game:
        to_dl.append((f'{cat}.{var}', name, uid))
    print(f'  [{status:6}] {cat}.{var:<4} {name:42} {in_game[0] if in_game else ""}')

print(f'\nИТОГО к докачке: {len(to_dl)}')
for t, n, u in to_dl:
    print(f'  {t:6} {n:44} {u}')
json.dump(to_dl, open('/home/z/my-project/sf_raw/to_dl.json', 'w'), ensure_ascii=False, indent=1)
