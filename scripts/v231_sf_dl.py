#!/usr/bin/env python3
# v231_sf_dl.py — 28 моделей С SKETCHFAB В ИСХОДНОМ КАЧЕСТВЕ
# (токен юзера, download-API). Причина «пиксельности» v230: HF-GLB —
# пережатые (РГД-5 10МБ), а SF даёт gltf-архивы с исходными
# текстурами (98МБ). Берём gltf (НЕ glb! НЕ source — это fbx/blend),
# собираем GLБ без перекодирования текстур (только PNG→WebP q92
# БЕЗ ресайза — пиксели как у автора).
# Выход: public/models/items/<slug>.glb (28, перезапись 14 + 14 новых)
import json, os, subprocess, sys, time, zipfile

TOK = open('/tmp/sf_token').read().strip()
OUT = '/home/z/my-project/public/models/items'
TMP = '/tmp/v231_sf'
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)
UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'

# id (items3d.ts) → (uid, файл)
M28 = {
  'f1':        ('7f43e31f5f764738b79c5e8757ef153e', 'f1.glb'),
  'rgd5':      ('4c1f569a73de4207a29157afcefb61d6', 'grenade_rgd_5.glb'),
  'stun':      ('7875a1ee978d4ad0bcf3b263147d7b24', 'stun.glb'),
  'ammo9':     ('0d7999325e6d4007b17e6c57e9464bdb', 'ammo9.glb'),
  'ammo40':    ('2033f98265fb45f3a50e99b8d73cbbf4', 'ammo40.glb'),
  'ammoOld':   ('563631fb7223460cabdb97bc788739a5', 'ammo_old.glb'),
  'ammoStack': ('ee3973e08bb54f35832261480fc4489d', 'ammo_stack.glb'),
  'ammoWood':  ('69e948afac224745a943db329407d746', 'ammo_box.glb'),
  'medBottle': ('44701958387b4a9f8ec76d125473c567', 'med_bottle.glb'),
  'morphine':  ('78cd0ddf66654467b4aef48e0634f1b5', 'morphine.glb'),
  'firstAidBox': ('9be7228c7dfa4ec08e8dbfea5cbd5b39', 'first_aid_box.glb'),
  'aidKitAI':  ('e1ed07c08d2044ecb841d938c275a799', 'aid_kit_ai.glb'),
  'pills1':    ('4b470d0ca2de4cb1b03d741111c89ab3', 'pill_bottle.glb'),
  'pacans':    ('d1fff02abaac4e68bd8b800cbf0a2c96', 'pacans.glb'),
  'can1':      ('38115022beba42b7a1113d5c28746121', 'canned_food.glb'),
  'soda1':     ('96aa6a20264848ab9c5be2478594ec44', 'hexaberry_soda.glb'),
  'soda2':     ('4e0be610db9646929d8be84491f1a72f', 'soda_cans.glb'),
  'knife1':    ('336801cf51f74a16aa0b0b39d4bae69b', 'knife1.glb'),
  'knife2':    ('8198fa4850f4432ab43e9fa4e42710cb', 'knife2.glb'),
  'jerrycan1': ('994fb5dd43dd47a0972abcd4e0270a29', 'jerry_can.glb'),
  'backpack':  ('5655596f9efe47deb09df57a79b44e04', 'backpack.glb'),
  'flashlight': ('336e74f39d304d748bc4cafe4670c090', 'flashlight.glb'),
  'baofeng':   ('6911c8e2419242f69574bbc748a73793', 'walkie_talkie_baofeng.glb'),
  'radio2':    ('282d16b8d5a84343953eb6d8d135722a', 'handheld_portable_radio.glb'),
  'compass1':  ('8f36fed0a3a34fae96a3de4385fe682f', 'antique_military_compass.glb'),
  'compass2':  ('c7448070b8c544608976f47b43a063ec', 'compass.glb'),
  'zippo1':    ('4394971b50ec4a789695b46125ea38ed', 'zippo1.glb'),
  'zippo2':    ('06ede3edda8a43e4a4df5b4a46542b69', 'zippo_vietnam.glb'),
}

def api(url):
    r = subprocess.run(['curl', '-s', '-m', '60', '-A', UA, '-H', f'Authorization: Token {TOK}', url], capture_output=True, text=True)
    return json.loads(r.stdout)

report = []
only = sys.argv[1:] or None   # можно передать подмножество id
for id_, (uid, fname) in M28.items():
    if only and id_ not in only: continue
    dest = f'{OUT}/{fname}'
    tdir = f'{TMP}/{id_}'
    subprocess.run(['rm', '-rf', tdir])
    os.makedirs(tdir, exist_ok=True)
    try:
        d = api(f'https://api.sketchfab.com/v3/models/{uid}/download')
        # ПРИОРИТЕТ gltf (исходные текстуры); glb — сжатый (НЕ хотим);
        # source — формат автора (fbx/blend, НЕ для three)
        kind, url = None, None
        for k in ('gltf', 'glb'):
            if d.get(k, {}).get('url'):
                kind, url = k, d[k]['url']; break
        if not kind:
            print(f'[ERR] {id_}: в download нет gltf/glb'); continue
        z = f'{tdir}/a.zip'
        subprocess.run(['curl', '-s', '-L', '-m', '600', '-A', UA, url, '-o', z], capture_output=True)
        if not os.path.exists(z) or os.path.getsize(z) < 50000:
            print(f'[ERR] {id_}: zip не скачался'); continue
        with zipfile.ZipFile(z) as zf: zf.extractall(tdir)
        os.remove(z)
        # найти .gltf/.glb
        gltf = None
        for root, _, fs in os.walk(tdir):
            for f in fs:
                if f.endswith('.gltf'): gltf = os.path.join(root, f)
        glbs = [os.path.join(r, f) for r, _, fs in os.walk(tdir) for f in fs if f.endswith('.glb')]
        if gltf:
            # сборка GLB: copy = embed всех ресурсов БЕЗ перекодирования
            # (текстуры в исходном качестве как у автора); webp q90 —
            # только переконтейнер, ресайза НЕТ
            mid = f'{tdir}/embed.glb'
            r1 = subprocess.run(['npx', 'gltf-transform', 'copy', gltf, mid], capture_output=True, text=True, cwd='/home/z/my-project')
            if not os.path.exists(mid) or os.path.getsize(mid) < 20000:
                print(f'[ERR] {id_}: copy упал: {r1.stderr[-120:]}'); continue
            r2 = subprocess.run(['npx', 'gltf-transform', 'webp', mid, dest], capture_output=True, text=True, cwd='/home/z/my-project')
            if not os.path.exists(dest) or os.path.getsize(dest) < 20000:
                # webp опция могла не сработать — просто embed
                subprocess.run(['cp', mid, dest])
        elif glbs:
            subprocess.run(['cp', glbs[0], dest])
        else:
            print(f'[ERR] {id_}: в архиве нет gltf/glb'); continue
        size = os.path.getsize(dest)
        # валидность GLB
        with open(dest, 'rb') as fh:
            ok = fh.read(4) == b'glTF'
        report.append({'id': id_, 'file': fname, 'size': size, 'kind': kind, 'ok': ok})
        print(f'[OK] {id_:12s} {fname:34s} {size//1024:6d}КБ ({kind})')
        subprocess.run(['rm', '-rf', tdir])
        time.sleep(1.5)
    except Exception as e:
        print(f'[ERR] {id_}: {e}')

json.dump(report, open(f'{TMP}/report.json', 'w'), indent=1)
print(f'готово: {len(report)}/28')
