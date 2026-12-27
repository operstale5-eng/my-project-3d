#!/usr/bin/env python3
"""v249_3_sources.py — источники (Sketchfab UID) уже лежащих в игре GLB
предметов/фауны: сверка с выбором юзера (совпадает = не дублируем).
python -I scripts/v249_3_sources.py"""
import json, struct, os, re
M = '/home/z/my-project/public/models'
U = {
    'f1': '7f43e31f5f764738b79c5e8757ef153e', 'landmine': 'b087652da1b6446c856494df7804503c',
    'flashlight_soviet': '6e91c7000a8840e692ea3572aa612999', 'backpack_soviet': 'bb89dfa7ec13478e85645497dfeafdcd',
    'radio_baofeng': '6911c8e2419242f69574bbc748a73793', 'knife_hunting': '9ea4800e3e3d4d869d5685fb2aea0815',
    'boar_anim': '12f708036ee4452b96c0352acb1c6fbf', 'fox_standing': '3278bddb17024f3287aa374cc1e9f6f6',
    'drone': 'ca8f0f70a1014e77a6777dc248e9bf5a', 'fishing_rod': '78991bf44cf54acb8660bef317d72c7a',
}
rev = {v: k for k, v in U.items()}
for d in ['items', 'fauna', 'weapons']:
    for f in sorted(os.listdir(f'{M}/{d}')):
        if not f.endswith('.glb'):
            continue
        try:
            b = open(f'{M}/{d}/{f}', 'rb').read(400000)
            jl = struct.unpack('<I', b[12:16])[0]
            js = json.loads(b[20:20 + jl])
            src = (js.get('asset', {}).get('extras', {}) or {}).get('source', '')
            m = re.search(r'-([0-9a-f]{32})', src)
            uid = m.group(1) if m else ''
            tag = f'  == ВЫБОР ЮЗЕРА: {rev[uid]}' if uid in rev else ''
            print(f'{d}/{f:34} {uid or "(нет source)":36}{tag}')
        except Exception as e:  # noqa: BLE001
            print(f'{d}/{f:34} ОШИБКА {e}')
