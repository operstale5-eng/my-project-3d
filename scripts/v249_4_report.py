#!/usr/bin/env python3
"""v249_4_report.py — итоговый отчёт «скачал / не скачал» по выбору юзера
из каталога v249 (номера как в репорте: 1.4, 2.0, 3.1 … 76.1,2) с прямыми
ссылками Sketchfab и местом в игре. python -I scripts/v249_4_report.py"""
import json
import os
import struct

R = '/home/z/my-project'
M = f'{R}/public/models'

# (номер, имя, uid, файл в игре, статус)
# статус: ok = скачано и в игре; dup = дубликат уже имевшегося; 404 = API не отдаёт
ROWS = [
    ('1.4', 'Хижина лесника (winter cabin)', '8d8b0e5bcc194d0f8e4a1a99a89d80ff', 'buildings/log_cabin.glb', 'ok'),
    ('2.0', 'Ёлка новогодняя с игрушками', '50cef26436b949198ab80e0664de15d4', 'nature/xmas_tree_decorated.glb', 'ok'),
    ('3.1', 'Сосульки', '79897b4d55654eac8347913f0bacfb73', 'nature/icicles.glb', 'ok'),
    ('4.0', 'Сугробы', 'c321711a643744e0a5ccd57f25c22de5', 'nature/snow_pile.glb', 'ok'),
    ('5.0', 'Заснеженный камень', 'e37252871af442e2aeb3571d1d11e65a', 'nature/rock_snow.glb', 'ok'),
    ('6.0', 'Мухоморы', '8b804eac1165473fbf80a57caf82b8cb', 'nature/amanita.glb', 'ok'),
    ('7.1', 'Снежный куст (зима)', '24cd15da71ca4cdcb18956c2682bda34', 'nature/snow_bush.glb', 'ok'),
    ('8.1', 'Маяк', 'b7d3a5b0f9ef4a268f6a29f4a8f3bc40', 'buildings/lighthouse.glb', 'ok'),
    ('9.1', 'Водонапорная башня', '70bdf8c8dc684a2cb5d1a1e9fc4269a7', 'buildings/water_tower.glb', 'ok'),
    ('10.0', 'Радиовышка', '8cf2a58e668c4b6988f59d22c3e9cf85', 'buildings/radio_tower.glb', 'ok'),
    ('11.0', 'Караулка (вышка наблюдения)', 'a4a5abf4c88347b0a42b5b8db33faa26', 'buildings/watch_tower.glb', 'ok'),
    ('12.0', 'Портальный кран', '6f5cf4b1c0094c47ac3b8ac83a1b9f28', 'buildings/harbor_crane.glb', 'ok'),
    ('13.1', 'Старый жилой дом', 'dd400ed693cf416e940c5b8e3107205e', 'buildings/residential_old.glb', 'ok'),
    ('14.2', 'Дача (вариант 2)', 'e5ce90c6e9f2463e8dbbcf3a2fbb8b0c', 'buildings/soviet_dacha.glb', 'ok'),
    ('15.2', 'Пожарная вышка (вариант 2)', '10321bc65499492091b1df4e6b5737a4', 'buildings/fire_lookout.glb', 'ok'),
    ('16.1', 'Качели-карусель', 'fa6e353954f8424f9f466571d8ae949e', 'buildings/carousel_xmas.glb', 'ok'),
    ('17.0', 'Элеватор', '21c710f0406a4b109fd0c64bcf6abe1f', 'buildings/grain_elevator.glb', 'ok'),
    ('18.1', 'Обсерватория', '054888d178794b49b4c97e2e2a13489b', '—', '404'),
    ('19.1', 'АЗС «Галоген»', '76f8b45993f14303a5071e456b668290', 'buildings/gas_station_soviet.glb', 'ok'),
    ('20.0', 'Гаражи-ряд', 'fcf453872c2d4cfbad12197d072fbfc4', 'buildings/garages_soviet.glb', 'ok'),
    ('21.0', 'Старый пирс', '3c21842960a74452a13609a584f38762', 'buildings/old_pier.glb', 'ok'),
    ('22.0', 'Подстанция', '687f2d25e1e24d1386b4cbd3f7986eb6', 'buildings/substation_soviet.glb', 'ok'),
    ('23.0', 'Магазин «Продукты»', '8a7a854f35f74cf6aae9000d3a9c6ea4', 'buildings/shop_soviet.glb', 'ok'),
    ('24.1', 'Метеостанция', 'ad8573d0135f4966951eac528f4c4d65', 'buildings/meteo_station.glb', 'ok'),
    ('25.2', 'Станция канатной дороги', 'a8fabd3e955643a2a9e9f09bd46635db', 'buildings/ski_gondola_station.glb', 'ok'),
    ('26.2', 'Дверь хранилища (bank vault)', '20d25f3bae24417a9b6cc5ba690c62f5', 'buildings/vault_door.glb', 'ok'),
    ('27.0', 'Рюкзак походный', 'bb89dfa7ec13478e85645497dfeafdcd', 'items/backpack_soviet.glb', 'ok'),
    ('28.1', 'Фонарик', '6e91c7000a8840e692ea3572aa612999', 'items/flashlight_soviet.glb', 'ok'),
    ('29.0', 'Нож охотничий', '9ea4800e3e3d4d869d5685fb2aea0815', 'items/knife_hunting.glb', 'ok'),
    ('30.0', 'Мина', 'b087652da1b6446c856494df7804503c', 'items/landmine.glb', 'ok'),
    ('31.0', 'Удочка', '78991bf44cf54acb8660bef317d72c7a', 'items/fishing_rod.glb', 'ok'),
    ('32.2', 'Радиотелескоп «MM wave Solar»', 'c26c5d32954a4908a71ff04c1be88bd4', 'buildings/radio_telescope.glb', 'ok'),
    ('33.1', 'Автобусная остановка', 'fe4d132434c24e1c8447a6d1190e8c6d', 'props/bus_stop_soviet.glb', 'ok'),
    ('33.7', 'Парковая скамейка', '01a5b64427984632bb44242da3813bb1', 'props/park_bench.glb', 'ok'),
    ('34.0', 'Мебель (интерьер)', '6888ffe47ea4447ebffc6745a2a8296f', 'props/furniture_soviet.glb', 'ok'),
    ('35.0', 'Промзона (набор)', 'e0b0d0342be24e6c923319991a2a4d3d', 'props/industrial_set.glb', 'ok'),
    ('36.0', 'Ферма (набор)', '0e91a96ca6ee44569cf94972e30b5be4', 'props/farm_set.glb', 'ok'),
    ('37.0', 'Снеговик', '7d683ce4a9c54f158cc73d65a16a9a29', 'props/snowman.glb', 'ok'),
    ('38.0', 'Конусы дорожные', 'e03b1d2dfdc0416bb8324d15573ea60c', 'props/traffic_cones.glb', 'ok'),
    ('39.1', 'Мотоцикл «Днепр» с коляской', 'e432ce10cdc948bc9398cc40e0bd3880', 'vehicles/dnepr_sidecar.glb', 'ok'),
    ('40.0', 'Рыбацкая лодка', '385b039e95754dca8d8c045ed0c515cf', 'vehicles/fisher_boat.glb', 'ok'),
    ('41.1', 'Самолёт АН-2', '1e89839f5a3a4299a776a8a4cd4a15f9', 'vehicles/an2.glb', 'ok'),
    ('42.0', 'Парамотор (мотопараплан)', '0046f6ba03fa4920ae0111a653455913', 'vehicles/paramotor.glb', 'ok'),
    ('43.0', 'Ворон', 'ec9c0ac738fd4495af334ea2092e8d89', 'fauna/raven.glb', 'ok'),
    ('44.0', 'Чайка', 'f3fa166ff6bd4ffe8133f6f6eed74d64', 'fauna/seagull.glb', 'ok'),
    ('45.0', 'Лиса стоячая', '3278bddb17024f3287aa374cc1e9f6f6', 'fauna/fox_standing.glb', 'ok'),
    ('46.4', 'Кабан (аним., 73 клипа)', '12f708036ee4452b96c0352acb1c6fbf', 'fauna/boar_anim.glb', 'ok'),
    ('47.1', 'Дрон', 'ca8f0f70a1014e77a6777dc248e9bf5a', 'fauna/drone.glb', 'ok'),
    ('48.0', 'Граната F1', '7f43e31f5f764738b79c5e8757ef153e', 'items (уже была)', 'dup'),
    ('49.0', 'Рация Baofeng', '6911c8e2419242f69574bbc748a73793', 'items (уже была)', 'dup'),
]

STATUS = {
    'ok': '✅ скачано и встроено',
    'dup': '↩️ пропущено — в игре уже есть такая же модель',
    '404': '❌ НЕ скачано — Sketchfab отдаёт HTTP 404',
}


def glb_info(path):
    """размер + трис готового GLB (JSON может быть больше буфера — читаем целиком)"""
    p = f'{R}/{path if path.startswith("public") else "public/models/" + path}'
    if not os.path.exists(p):
        return ''
    b = open(p, 'rb').read()
    jl = struct.unpack('<I', b[12:16])[0]
    js = json.loads(b[20:20 + jl])
    tris = 0
    for m in js.get('meshes', []):
        for pr in m.get('primitives', []):
            tris += js['accessors'][pr['indices']]['count'] // 3
    mb = os.path.getsize(p) / 1048576
    return f'{mb:.1f} МБ, {tris:,} трис'.replace(',', ' ')


out = []
out.append('# v249 → v249.4: что скачано и что нет (Sketchfab, по выбору из каталога)')
out.append('')
out.append('Дата: 2026-12-18 · сборка игры: **v249.4** · всего по выбору: 49 позиций')
out.append('')
n_ok = sum(1 for r in ROWS if r[4] == 'ok')
n_dup = sum(1 for r in ROWS if r[4] == 'dup')
n_404 = sum(1 for r in ROWS if r[4] == '404')
out.append(f'**Итог: {n_ok} скачано и встроено · {n_dup} пропущено (дубликаты) · {n_404} скачать невозможно (404)**')
out.append('')
out.append('Формат ссылки: страницу модели можно открыть как `https://sketchfab.com/3d-models/<uid>` или через ID в URL.')
out.append('')
out.append('| № | Модель | Ссылка Sketchfab | Статус | Файл в игре (сжатый) |')
out.append('|---|--------|------------------|--------|----------------------|')
for num, name, uid, path, st in ROWS:
    url = f'https://sketchfab.com/3d-models/{uid}'
    info = glb_info(path) if st == 'ok' else '—'
    out.append(f'| {num} | {name} | {url} | {STATUS[st]} | {info} |')
out.append('')
out.append('## Примечания')
out.append('')
out.append('- **Обсерватория (18.1)** — единственная позиция, которую скачать нельзя: API Sketchfab')
out.append('  отвечает `{"detail":"Not found."}` на запрос `/download` (проверено дважды с разницей')
out.append('  в день — модель удалена автором или закрыта). Если найдёте замену — скажите ссылку.')
out.append('- **Граната F1 (48.0) и рация Baofeng (49.0)** — не качались: точно такие же модели')
out.append('  уже лежали в игре с прошлых сессий (проверено по UID внутри GLB).')
out.append('- **Радиотелескоп (32.2)** — в прошлой сессии API его не отдавал, сегодня скачан')
out.append('  (54 МБ, 1.1 млн полигонов), ужат до 0.8 МБ и встроен в научный двор станции «МЕТЕО».')
out.append('- Все скачанные модели прошли конвейер: текстуры ≤1024 (WebP), статика — Draco,')
out.append('  анимированные — meshopt; spec/gloss материалы переведены в metal/rough.')
out.append('- Расстановка проверена «паспортом» (вода/уклон/дорога/наложение под подошвой).')
out.append('')

open(f'{R}/download/v249_отчёт_скачанное_и_ссылки.md', 'w', encoding='utf-8').write('\n'.join(out))
print(f'[ok] download/v249_отчёт_скачанное_и_ссылки.md: {n_ok} ok / {n_dup} dup / {n_404} недоступно')
