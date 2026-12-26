"""
v229_items_final.py — финальный отбор для каталога юзера:
- по 4-5 на категорию, ЛУЧШИЕ по смыслу (не дубли, не киберпанк-стиль)
- URL в человекочитаемом виде: /3d-models/name-uid (следует 200/202
  за canonical) — берём из API slug
- вывод: /tmp/v229/final.json с полями для каталога
"""
import json

picked = json.load(open('/tmp/v229/picked.json'))

# ручная курация по uid (из проверенных 56): живые, по теме, без фэнтези
KEEP = {
    # боеприпасы
    '2033f98265fb45f3a50e99b8d73cbbf4': ('Ammo box .40', 'деревянный ящик патронов', 'ammo', 'Боеприпасы'),
    '0d7999325e6d4007b17e6c57e9464bdb': ('Ammo Box 9MM', 'цинк 9мм — под наш тип 9mm', 'ammo', 'Боеприпасы'),
    '69e948afac224745a943db329407d746': ('AMMO BOX', 'армейский ящик боеприпасов', 'ammo', 'Боеприпасы'),
    '563631fb7223460cabdb97bc788739a5': ('Old Military Crate', 'старый военный цинк', 'ammo', 'Боеприпасы'),
    'ee3973e08bb54f35832261480fc4489d': ('Stacked Vintage Military Ammunition Crates', 'стопка цинков (декор локаций)', 'ammo', 'Боеприпасы'),
    # медикаменты
    'e1ed07c08d2044ecb841d938c275a799': ('Russian first aid kit v3', 'советская аптечка АИ — под наш стиль', 'meds', 'Медикаменты'),
    '9be7228c7dfa4ec08e8dbfea5cbd5b39': ('First Aid Kit Box', 'коробка аптечки', 'meds', 'Медикаменты'),
    '44701958387b4a9f8ec76d125473c567': ('Medicine bottle', 'пузырёк лекарств', 'meds', 'Медикаменты'),
    '78cd0ddf66654467b4aef48e0634f1b5': ('Pill Bottle Morphine', 'морфин (обезболивающее у нас есть — модель)', 'meds', 'Медикаменты'),
    '4b470d0ca2de4cb1b03d741111c89ab3': ('Pill Bottle', 'банка таблеток', 'meds', 'Медикаменты'),
    # еда
    'd1fff02abaac4e68bd8b800cbf0a2c96': ('Post-Apocalyptic Canned Foods', 'консервы ПА-стиля — 1в1 наш сеттинг', 'food', 'Еда и напитки'),
    '96aa6a20264848ab9c5be2478594ec44': ('HexaBerry Soda Cans', 'банка газировки (энергетик у нас есть)', 'food', 'Еда и напитки'),
    '4e0be610db9646929d8be84491f1a72f': ('Soda Cans', 'набор банок', 'food', 'Еда и напитки'),
    '38115022beba42b7a1113d5c28746121': ('Canned+Food', 'консерва', 'food', 'Еда и напитки'),
    # инструменты
    '336801cf51f74a16aa0b0b39d4bae69b': ('Hunting Knife', 'охотничий нож (ближний бой)', 'tools', 'Инструменты'),
    '8198fa4850f4432ab43e9fa4e42710cb': ('Hunting Knife v2', 'нож — второй вариант', 'tools', 'Инструменты'),
    '994fb5dd43dd47a0972abcd4e0270a29': ('Jerry Can', 'канистра (у нас есть fuelcan — замена/вариант)', 'tools', 'Инструменты'),
    '7b79616bd4534970a4dd6b25e28c38eb': ('Jerry Cans Model Free', 'канистры набор', 'tools', 'Инструменты'),
    'd1e4a823ff534bfe934900e0f03b80d2': ('Volcanic Axe', 'топор (заготовка дров/оружие)', 'tools', 'Инструменты'),
    # снаряжение
    '5655596f9efe47deb09df57a79b44e04': ('Backpack', 'походный рюкзак (вместимость?)', 'gear', 'Снаряжение'),
    '336e74f39d304d748bc4cafe4670c090': ('Flashlight', 'фонарь (у нас H — заменит примитив)', 'gear', 'Снаряжение'),
    '6911c8e2419242f69574bbc748a73793': ('Walkie-Talkie Baofeng MAXRadio', 'рация Баофэн (штаб/боты)', 'gear', 'Снаряжение'),
    '282d16b8d5a84343953eb6d8d135722a': ('Handheld Portable Radio', 'портативная рация', 'gear', 'Снаряжение'),
    '8f36fed0a3a34fae96a3de4385fe682f': ('Antique Military Compass', 'военный компас (навигация)', 'gear', 'Снаряжение'),
    # гранаты
    '7f43e31f5f764738b79c5e8757ef153e': ('Russian F1 grenade', 'Ф-1 — классика (у нас есть, замена)', 'weapon', 'Гранаты'),
    '4c1f569a73de4207a29157afcefb61d6': ('Grenade RGD-5', 'РГД-5 — новая граната', 'weapon', 'Гранаты'),
    '7875a1ee978d4ad0bcf3b263147d7b24': ('Stun Grenade', 'светошумовая (у нас flash есть)', 'weapon', 'Гранаты'),
    # разное
    '4394971b50ec4a789695b46125ea38ed': ('Zippo lighter', 'зажигалка (коктейль Молотова?)', 'misc', 'Разное'),
    '06ede3edda8a43e4a4df5b4a46542b69': ('Zippo Vietnam', 'зиппо — вариант 2', 'misc', 'Разное'),
    'c7448070b8c544608976f47b43a063ec': ('Compass', 'компас', 'misc', 'Разное'),
}

final = []
for it in picked:
    uid = it['uid']
    if uid not in KEEP: continue
    title, note, cat, catlabel = KEEP[uid]
    # каноничный URL со slug
    slug = it['url'].split('/')[-1]
    url = f'https://sketchfab.com/3d-models/{slug}'
    final.append({
        'uid': uid, 'title': title, 'note': note,
        'cat': cat, 'catlabel': catlabel,
        'url': url,
        'preview': it.get('preview', ''),
        'vertexCount': it.get('vertexCount', 0),
        'license': it.get('license', ''),
    })
json.dump(final, open('/tmp/v229/final.json', 'w'), ensure_ascii=False, indent=1)
byc = {}
for f in final: byc.setdefault(f['catlabel'], []).append(f)
for c, lst in byc.items():
    print(f'{c}: {len(lst)}')
    for f in lst:
        print(f"   {f['title']:28s} {f['url']}")
print('итого:', len(final))
