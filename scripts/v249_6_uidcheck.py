#!/usr/bin/env python3
"""v249_6_uidcheck.py — сверка UID выбранных юзером моделей с уже
стоящими в игре GLB (asset.extras.source). Выдаёт: чего НЕ хватает
качать по списку юзера. python -I scripts/v249_6_uidcheck.py"""
import glob
import json
import os
import re
import struct

M = '/home/z/my-project/public/models'

# Выбор юзера по числам: (категория, вариант) → (имя, uid, режим)
# режим: NEW = новое в игру / REPL = замена имеющегося / MAYBE = «возможно»
PICK = {
    (1, 4): ('Ель PolyHaven fir_tree_01', 'polyhaven:fir_tree_01', 'NEW'),
    (2, 0): ('—', '—', 'SKIP'),  # юзер: 0 = не качать
    (3, 1): ('Сосульки Ice Cluster 3', '79897b4d55654eac8347913f0bacfb73', 'HAVE'),
    (4, 0): ('—', '—', 'SKIP'),
    (5, 0): ('—', '—', 'SKIP'),
    (6, 0): ('—', '—', 'SKIP'),
    (7, 1): ('Снежный куст Snow bush', '24cd15da71ca4cdcb18956c2682bda34', 'HAVE'),
    (8, 1): ('Маяк The Lighthouse', '1a85945dd2a840f594bf6cb003176a54', 'REPL'),
    (9, 1): ('Водонапорка Water Tower Tanker', '69811beb5b2d4c31901b3c99e1fcf219', 'REPL'),
    (10, 0): ('—', '—', 'SKIP'),
    (11, 0): ('—', '—', 'SKIP'),
    (12, 0): ('—', '—', 'SKIP'),
    (13, 0): ('—', '—', 'SKIP'),
    (14, 2): ('Дача Soviet Dacha (возможно)', 'b8d2194e53ea400493d3d91eaaa156de', 'MAYBE'),
    (15, 2): ('Пожарная вышка Missoula (возможно)', '10321bc65499492091b1df4e6b5737a4', 'MAYBE'),
    (16, 1): ('Карусель Christmas Carousel (возможно)', 'fa6e353954f8424f9f466571d8ae949e', 'MAYBE'),
    (17, 0): ('—', '—', 'SKIP'),
    (18, 1): ('Обсерватория Little observatory', '054888d178794b49b4c97e2e2a13489b', 'NEW'),
    (19, 1): ('Качалка Oil Pumpjack Animated', '7c5fdd845bf54d3e80d954bd4b08c5b5', 'NEW'),
    (20, 0): ('—', '—', 'SKIP'),
    (21, 0): ('—', '—', 'SKIP'),
    (22, 0): ('—', '—', 'SKIP'),
    (23, 0): ('—', '—', 'SKIP'),
    (24, 1): ('Метеостанция Meteorological research', 'ad8573d0135f4966951eac528f4c4d65', 'HAVE'),
    (25, 2): ('Канатка Ski gondola and lift station', 'a8fabd3e955643a2a9e9f09bd46635db', 'HAVE'),
    (26, 2): ('Сейф Vault Door аним.', '20d25f3bae24417a9b6cc5ba690c62f5', 'HAVE'),
    (27, 0): ('—', '—', 'SKIP'),
    (28, 1): ('Кран Port crane Sokol аним.', '4964eaa7634e47c9bac4c2a74fa91c20', 'NEW'),
    (29, 0): ('—', '—', 'SKIP'),
    (30, 0): ('—', '—', 'SKIP'),
    (31, 0): ('—', '—', 'SKIP'),
    (32, 2): ('Радиотелескоп MM wave Solar', 'c26c5d32954a4908a71ff04c1be88bd4', 'HAVE'),
    (33, 1): ('Остановка Old Soviet Bus Stop', 'fe4d132434c24e1c8447a6d1190e8c6d', 'HAVE'),
    (33, 7): ('Скамейка Classic Park Bench', '01a5b64427984632bb44242da3813bb1', 'HAVE'),
    (33, 9): ('Гидрант PolyHaven', 'polyhaven:fire_hydrant', 'NEW'),
    (33, 10): ('Барьер PolyHaven', 'polyhaven:concrete_road_barrier', 'NEW'),
    (33, 11): ('Камера PolyHaven', 'polyhaven:security_camera_01', 'NEW'),
    (34, 0): ('—', '—', 'SKIP'),
    (35, 0): ('—', '—', 'SKIP'),
    (36, 0): ('—', '—', 'SKIP'),
    (37, 0): ('—', '—', 'SKIP'),
    (38, 0): ('—', '—', 'SKIP'),
    (39, 1): ('Мотоцикл ИЖ Планета 2 скан', '3446c094b7294fda869840896bd7eb22', 'NEW'),
    (40, 0): ('—', '—', 'SKIP'),
    (41, 0): ('—', '—', 'SKIP'),
    (42, 0): ('—', '—', 'SKIP'),
    (43, 0): ('—', '—', 'SKIP'),
    (44, 0): ('—', '—', 'SKIP'),
    (45, 0): ('—', '—', 'SKIP'),
    (46, 4): ('Заяц Hare animated', '948938cd237d49a9868662213fa05543', 'NEW'),
    (47, 1): ('Дрон DJI FPV', 'd471ea8c6235457b8e131842e2cf3783', 'NEW'),
    (48, 0): ('—', '—', 'SKIP'),
    (49, 0): ('—', '—', 'SKIP'),
    (50, 1): ('Щука Northern Pike', '925bde79283242cf98b93d281259aa20', 'NEW'),
    (51, 1): ('Лось Realistic Animated Elk', '787834f9caa2474d9f1814b807c072d7', 'HAVE'),
    (52, 0): ('—', '—', 'SKIP'),
    (53, 1): ('Краб Blue crab скан', '6cf206cdd27c4b42a0fc439ffb2e7505', 'NEW'),
    (54, 0): ('—', '—', 'SKIP'),
    (55, 1): ('Бабочка Animated Flying Butterfly', '80f8d9a6dadc411e89ca366cb0cfb0d9', 'REPL'),
    (56, 1): ('Канистра Old USSR Fuel Canister', '9738849ce0c54402beb1713841afb69f', 'NEW'),
    (57, 0): ('—', '—', 'SKIP'),
    (58, 0): ('—', '—', 'SKIP'),
    (59, 0): ('—', '—', 'SKIP'),  # «у нас вроде есть» — подтверждено: есть
    (60, 2): ('Бочки Dirty oil barrel', 'b973a95ff3bb478a941ccb06a70b14bb', 'NEW'),
    (61, 3): ('Ящик Wooden Military Crate PolyHaven', 'polyhaven:wooden_military_crate', 'NEW'),
    (62, 0): ('—', '—', 'SKIP'),
    (63, 0): ('—', '—', 'SKIP'),
    (64, 0): ('—', '—', 'SKIP'),
    (65, 1): ('Конусы Traffic Cones', 'e03b1d2dfdc0416bb8324d15573ea60c', 'HAVE'),
    (66, 3): ('Еда Long Life Food PolyHaven', 'polyhaven:long_life_food', 'NEW'),
    (67, 1): ('Бинокль Б-8 СССР 1935', '063c8a88876040959c7d99bdf1ece98d', 'NEW'),
    (68, 0): ('—', '—', 'SKIP'),
    (69, 1): ('Плита Old Soviet Gas Stove', '0958b0ab4e2344cc847e14355f196512', 'NEW'),
    (70, 0): ('—', '—', 'SKIP'),
    (71, 0): ('—', '—', 'SKIP'),
    (72, 1): ('Радио Yaesu VX-8', 'aff7fc139e114b96ab81834c1ad04670', 'NEW'),
    (73, 1): ('Нож Hunting Knife 4K', '0bd89653af9a4e919e2930ea4c0e54ad', 'NEW'),
    (74, 0): ('—', '—', 'SKIP'),
    (75, 1): ('Патроны Assorted cartridges', '5bbe41ff8c7942899a24a6c8b33590ba', 'NEW'),
    (76, 1): ('Аптечка First Aid Kit Molle', '42afc71afb2943078c61b183898eca9d', 'NEW'),
    (76, 2): ('Термос PolyHaven modified_thermos', 'polyhaven:modified_thermos', 'NEW'),
}

# 1) собрать UID всех GLB в игре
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

print('=== ВЫБОР ЮЗЕРА vs ИГРА ===')
to_dl, to_repl, missing = [], [], []
for (cat, var), (name, uid, mode) in sorted(PICK.items()):
    if mode == 'SKIP':
        continue
    in_game = have.get(uid, [])
    tag = f'{cat}.{var}'
    if in_game:
        print(f'  [есть]  {tag:6} {name:38} → {in_game[0]}')
        if mode == 'REPL':
            to_repl.append((tag, name, uid, in_game[0]))
    else:
        print(f'  [НЕТ]   {tag:6} {name:38}')
        if mode in ('NEW', 'REPL'):
            to_dl.append((tag, name, uid, mode))
        elif mode == 'MAYBE':
            missing.append((tag, name, uid))

print(f'\nк докачке ({len(to_dl)}):')
for t, n, u, m in to_dl:
    print(f'  {t:6} {n:38} {u[:12]}… {m}')
print(f'\nзамены уже стоящих ({len(to_repl)}): см. выше')
print(f'«возможно», не в игре ({len(missing)}): {[m[0] for m in missing]}')

json.dump({'to_dl': to_dl, 'to_repl': to_repl, 'maybe_missing': missing},
          open('/home/z/my-project/sf_raw/uidcheck.json', 'w'), ensure_ascii=False, indent=1)
