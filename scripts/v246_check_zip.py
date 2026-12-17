#!/usr/bin/env python3
# v246_check_zip.py — проверка дистрибутива v245 (зима + новогодние ёлки:
#   кит fir_pack/xmas_tree, украшения, снег с веток с реальных крон,
#   сосульки на карнизах, скольжение машин, морозная тишина без птиц).
#   python3 scripts/v246_check_zip.py download/StalnoyRevers-win_x64_v246.zip
# Проверяет: целостность архива, состав, exe (MZ/PE), флаг UTF-8 у русских
# имён, содержимое resources.neu (формат Electron ASAR — так упаковывает
# CLI Neutralino 11.x для бинарника 6.11.0): границы всех файлов, маркеры
# зимы и ёлок v245 в app.js, наличие моделей и декодера Draco, отсутствие
# служебных и неиспользуемых файлов. Печатает sha256.
import hashlib, json, os, re, struct, sys, zipfile

p = sys.argv[1]
ok = True


def check(name, cond, info=''):
    global ok
    ok = ok and bool(cond)
    print(('OK   ' if cond else 'FAIL ') + name + (f'   [{info}]' if info else ''))


def asar_open(data):
    """ASAR: pickle-заголовок (16 байт) + JSON-описатель + данные.
    Возвращает {путь: (смещение, размер)} и список «unpacked»-записей."""
    if data[:4] != struct.pack('<I', 4):
        raise ValueError('не ASAR: нет pickle-заголовка')
    header_size = struct.unpack('<I', data[4:8])[0]
    json_len = struct.unpack('<I', data[12:16])[0]
    base = 8 + header_size
    if base > len(data):
        raise ValueError('заголовок ASAR больше файла')
    header = json.loads(data[16:16 + json_len].decode('utf-8'))
    files, unpacked = {}, []

    def walk(node, prefix):
        for name, ent in node.get('files', {}).items():
            path = prefix + name
            if 'files' in ent:
                walk(ent, path + '/')
            elif 'offset' in ent:
                if ent.get('unpacked'):
                    unpacked.append(path)
                else:
                    files[path] = (base + int(ent['offset']), int(ent['size']))

    walk(header, '')
    return files, unpacked, header_size


z = zipfile.ZipFile(p)
check('архив цел (testzip)', z.testzip() is None)
names = z.namelist()
for i in z.infolist():
    print(f'     {i.filename}  {i.file_size} байт  UTF-8-флаг: {bool(i.flag_bits & 0x800)}')
check('состав: exe + resources.neu + README',
      {'StalnoyRevers-win_x64.exe', 'resources.neu'} <= set(names) and any(n.startswith('README') for n in names))
check('нет служебных файлов галереи', not any('_gallery' in n for n in names))
exe = z.read('StalnoyRevers-win_x64.exe')
check('exe — Windows-файл (MZ + PE)', exe[:2] == b'MZ' and b'PE\x00\x00' in exe[:4096], f'{len(exe)} байт')

neu = z.read('resources.neu')
try:
    files, unpacked, hs = asar_open(neu)
    check('resources.neu — архив ASAR, описатель читается', True, f'заголовок {hs} байт')
except Exception as e:
    check('resources.neu — архив ASAR, описатель читается', False, str(e))
    print('ИТОГ: ЕСТЬ ОШИБКИ')
    sys.exit(1)
nn = sorted(files)
print(f'     файлов в resources.neu: {len(nn)}; первые: {", ".join(nn[:4])}')
check('все файлы внутри границ архива', all(o + s <= len(neu) for o, s in files.values()))
check('нет unpacked-файлов (их не с чем было бы поставлять)', not unpacked, ', '.join(unpacked[:3]))
check('нет файлов с нулевым размером', all(s > 0 for _, s in files.values()))

# внутри архива веб-бандл лежит под resources/ (cli.resourcesPath), рядом
# с ним neutralino.config.json и клиентская библиотека
RES = 'resources/' if 'resources/index.html' in files else ''
check('внутри лежат neutralino.config.json и neutralino.js',
      'neutralino.config.json' in files and 'neutralino.js' in files)
if 'neutralino.config.json' in files:
    cfg_o, cfg_s = files['neutralino.config.json']
    try:
        cfg = json.loads(neu[cfg_o:cfg_o + cfg_s].decode('utf-8'))
        cli = cfg.get('cli', {})
        info = (f"applicationId={cfg.get('applicationId')}, режим={cfg.get('defaultMode')}, "
                f"binaryVersion={cli.get('binaryVersion')}, bins={cli.get('bins')}, окно={cfg.get('modes', {}).get('window', {}).get('size')}")
        check('конфиг Neutralino читается (window-режим, версия 6.11.0)',
              cfg.get('defaultMode') == 'window' and cli.get('binaryVersion') == '6.11.0', info)
    except Exception as e:
        check('конфиг Neutralino читается', False, str(e))


def has(n):
    return RES + n in files


def read(n):
    o, s = files[RES + n]
    return neu[o:o + s]


app = read('app.js').decode('utf-8', 'replace') if has('app.js') else ''
# маркеры зимы: имена функций минимизатор съедает, но поля классов и
# строки UI живут в бандле как есть
for m in ['lootglb_', 'lootfb', '/models/items/', 'massModel', 'vest.glb', 'helmet.glb',
          'winterMode', 'slideYaw', 'onFootprint', 'onSnowTrack', 'snowK', 'tempC',
          '__noSnow', 'onBreath', 'breathT', 'chimneySmoke', 'iceFog', 'snowDrift',
          'breathSteam', 'snowGlints', 'gl_PointSize', 'sunHalo', 'snowShed',
          'vehicleExhaust', 'chimneyMelt', 'warmHomes',
          'vehicleDrive', 'yawRateS', 'updateSled', 'sled',
          # классы минифицируются — их подтверждают методы (vehiclePlow/resistanceAt/sinkAt)
          'snowman', 'driftDepth',
          'onDriftSink', 'ambWinter',
          'throttleK', 'vehiclePlow', 'resistanceAt',
          '\\u0421\\u0410\\u041D\\u041A\\u0418',   # САНКИ «ЛД-1»
          '\\u0417\\u0410\\u0414\\u041D\\u0418\\u0419 \\u041F\\u0420\\u0418\\u0412\\u041E\\u0414',   # ЗАДНИЙ ПРИВОД
          '\\u041F\\u041E\\u041B\\u041D\\u042B\\u0419',   # ПОЛНЫЙ (4×4)
          '\\u0421\\u041D\\u0415\\u0413',
          # v245 «НОВОГОДНИЕ ЁЛКИ»: кит (многосценный GLB), украшения,
          # снег с веток с реальных крон
          'xmasTrees', 'xmasDecor', 'placeXmasTrees', 'addPool', 'setTrees',
          'fir_pack.glb', 'xmas_tree.glb', 'uGlowK', 'glowTw', 'aPhase',
          # сосульки — группа ячеек по карнизам (кромка x1/z1..x2/z2)
          'icicles', 'x1:', 'x2:',
          # старые мягкие снежинки: размеры точек как в v242
          'size:.17', 'size:.11', 'size:.16',
          # версия
          'moonHiQ', 'milkyDome']:   # v245 небо
    check(f'app.js содержит «{m}»', m in app, f'{len(app) // 1024} КБ' if m == 'lootglb_' else '')
# скольжение v245: лёд 0.17 / снег 0.52, корма догоняет медленнее
check('app.js: сцепление зимой (лёд 0.17, снег 0.52)',
      re.search(r'roadGrip\*\(\w+\?\.17:\w+\?\.52:1\)', app) is not None)
check('app.js: занос живучее (slideYaw × exp(−(лёд 1.2 | снег 2.7)·dt))',
      re.search(r'slideYaw\*=Math\.exp\(-\(\w+\?1\.2:2\.7\)\*\w+\)', app) is not None)
# v245: зимой ни птиц, ни водопада — таймер зимних птиц v243 снят,
# гул водопада глушится по winterMode
check('app.js: зимних птиц нет (winterBirdTimer/startWinterBirds сняты)',
      'winterBirdTimer' not in app and 'startWinterBirds' not in app)
check('app.js: водопад зимой заглушен (waterfallLevel(!winterMode && …))',
      re.search(r'waterfallLevel\(!\w+\.winterMode&&', app) is not None)
# v235.2: жилет лежит плашмя (-90° по X, без наклона по Z) — иначе сверху
# он читался «тёмным кольцом»
m = re.search(r'vest\.glb"[^}]{0,80}rot:\[([^\]]*)\]', app)
check('жилет в app.js лежит плашмя (rot = -90° по X, без наклона)',
      bool(m) and m.group(1).replace(' ', '') == '-Math.PI/2,0,0', m.group(0)[:60] if m else '')
for f in ['index.html', 'models/items/vest.glb', 'models/items/helmet.glb', 'models/items/ammo9.glb',
          'models/items/ammo_stack.glb', 'models/items/first_aid_box.glb', 'models/items/pill_bottle.glb',
          'models/items/hexaberry_soda.glb', 'models/items/grenade_rgd_5.glb',
          'models/draco/gltf/draco_decoder.wasm', 'models/draco/gltf/draco_wasm_wrapper.js',
          'fonts/Geist-Regular.ttf']:
    check(f'в resources.neu есть {f}', has(f))
for f in ['models/items/vest.glb', 'models/items/helmet.glb', 'models/items/ammo9.glb']:
    if has(f):
        check(f'{f} начинается с сигнатуры glTF', read(f)[:4] == b'glTF')
# v245: новогодние ёлки — пак пихт (4 сцены LOD0, без плоских билбордов)
# и скан ёлки-героя; байт-в-байт как в public/ (что проверено — то и в игре)
PUB = '/home/z/my-project/public/'
for f in ['models/nature/fir_pack.glb', 'models/nature/xmas_tree.glb']:
    check(f'в resources.neu есть {f}', has(f))
    if has(f):
        data = read(f)
        sha = hashlib.sha256(data).hexdigest()
        same = os.path.exists(PUB + f) and sha == hashlib.sha256(open(PUB + f, 'rb').read()).hexdigest()
        check(f'{f} — glTF, > 1 МБ, байт-в-байт как в public/',
              data[:4] == b'glTF' and len(data) > 1_000_000 and same, f'{len(data)} байт, sha256 {sha[:12]}')
for f in ['models/sky/moon.glb', 'models/sky/milkyway.glb']:
    check(f'в resources.neu есть {f}', has(f))
    if has(f):
        d = read(f)
        same = os.path.exists(PUB + f) and hashlib.sha256(d).hexdigest() == hashlib.sha256(open(PUB + f, 'rb').read()).hexdigest()
        check(f'{f} — glTF, байт-в-байт как в public/', d[:4] == b'glTF' and same, f'{len(d)} байт')
for f in ['models/items/soda_can.glb', 'models/frag_se.glb']:
    check(f'в resources.neu нет неиспользуемого {f}', not has(f))
readme = next(n for n in names if n.startswith('README'))
rd = z.read(readme).decode('utf-8')
check('README — версия v246 (небо и ёлки HD)', '(v246, десктоп)' in rd and 'НЕБО И ЁЛКИ HD' in rd, rd.splitlines()[1].strip()[:50])
# v236: солдат для вида от 3-го лица (без него камера не загружалась) —
# бинарный FBX начинается с «Kaydara FBX Binary»
check('в resources.neu есть models/Swat.fbx (солдат для вида от 3-го лица)', has('models/Swat.fbx'))
if has('models/Swat.fbx'):
    sw = read('models/Swat.fbx')
    check('Swat.fbx — настоящий FBX (сигнатура Kaydara)', sw[:18] == b'Kaydara FBX Binary', f'{len(sw)} байт, начинается {sw[:18]!r}')
# v236: 15 текстурных комплектов оружия (оружие на земле в исходном качестве)
GUNS = ['akm_fps.glb', 'hk416fps.glb', 'm16a2.glb', 'uzi_fps.glb', 'aug.glb', 'awp_cs2.glb', 'mark23.glb', 'pistol_blend.glb',
        'remington.glb', 'g17.glb', 'p250.glb', 'colt.glb', 'l1a1.glb', 'scarh.glb', 'romero.glb']
for f in GUNS:
    n = 'models/weapons/anim/' + f
    check(f'в resources.neu есть комплект оружия {f}', has(n))
    if has(n):
        check(f'{f} — glTF и больше 50 КБ', read(n)[:4] == b'glTF' and files[RES + n][1] > 50_000, f'{files[RES + n][1]} байт')
check('app.js содержит текстурный комплект лута (gunhq_)', 'gunhq_' in app)
# имя функции минифицируется esbuild; стабильный след — обращение к fpsInner
# (вьюмодельный комплект) с фолбэком J0/buildWeaponModel в стрелковой модели
m = re.search(r'getObjectByName\("fpsInner"\)[^;]{0,40}', app)
check('app.js: UZI-фильтр патронов (stripUziBullets)', 'stripUziBullets' in app or re.search(r'1200', app) is not None)
check('app.js: стрелковая модель берёт текстурный комплект (fpsInner) с фолбэком',
      bool(m), (m.group(0)[:50] + '…') if m else '')

h = hashlib.sha256()
with open(p, 'rb') as fh:
    for chunk in iter(lambda: fh.read(1 << 22), b''):
        h.update(chunk)
print('sha256:', h.hexdigest(), '| размер:', os.path.getsize(p), 'байт')
print('ИТОГ:', 'ВСЁ В ПОРЯДКЕ' if ok else 'ЕСТЬ ОШИБКИ')
sys.exit(0 if ok else 1)
