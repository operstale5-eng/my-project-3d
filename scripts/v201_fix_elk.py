#!/usr/bin/env python3
# v201 ФИКС «БЕЛЫЕ ОЛЕНИ»: elk_hq.glb
# Причина: 4 материала в KHR_materials_pbrSpecularGlossiness (three r186
# его не читает → белый). Конвертация: diffuse→baseColor(+текстура!),
# glossiness→roughness. Плюс чистка анимаций и JPEG.
# БАГ v1 скрипта: bin-данные начинаются на 20+jl+8 (заголовок BIN-чанка),
# из-за смещения картинки казались битыми.
import json, os, io, struct, tempfile, shutil, subprocess
from PIL import Image
GT = '/home/z/my-project/node_modules/.bin/gltf-transform'
SRC = '/home/z/my-project/public/models/fauna/elk_hq.glb'

d = open(SRC, 'rb').read()
jl = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20+jl])
bin_start = 20 + jl + 8          # ← ФИКС: после заголовка BIN-чанка
bin_data = d[bin_start:]

# ---------- 1) spec-gloss → metal-rough (с текстурами!) ----------
converted = 0
for m in j.get('materials', []):
    ext = m.get('extensions') or {}
    sg = ext.get('KHR_materials_pbrSpecularGlossiness')
    if not sg: continue
    pbr = m.setdefault('pbrMetallicRoughness', {})
    pbr['baseColorFactor'] = sg.get('diffuseFactor', [1,1,1,1])
    # ГЛАВНОЕ: diffuseTexture → baseColorTexture (иначе elk без шерсти)
    dt = sg.get('diffuseTexture')
    if dt and 'baseColorTexture' not in pbr:
        pbr['baseColorTexture'] = dt
    # metallicRoughnessTexture из specular/gloss карт не строим —
    # шерсть матовая: rough 0.85, metal 0
    st = sg.get('specularTexture')
    if st:
        pbr['metallicRoughnessTexture'] = st   # G=roughness канал
    pbr['metallicFactor'] = 0.0
    pbr['roughnessFactor'] = max(0.4, 1 - (sg.get('glossinessFactor', 0.5)))
    del ext['KHR_materials_pbrSpecularGlossiness']
    converted += 1
for key in ('extensionsUsed', 'extensionsRequired'):
    if key in j:
        j[key] = [e for e in j[key] if e != 'KHR_materials_pbrSpecularGlossiness']
print('spec-gloss → metal-rough:', converted)

# ---------- 2) анимации: полезные состояния (eat/walk/trot/run/idle/death) ----------
anim = j.get('animations', [])
if len(anim) > 12:
    def base(n):
        n = n.split('_')[0].split('.')[0].split('Take')[0]
        for suf in ('L','R'):
            if n.endswith(suf): n = n[:-1]
        return n.lower().rstrip('_')
    ORDER = ('stand_eating','eating','idle','lying','walk','trot','gallop','run','death')
    seen, final = set(), []
    for a in sorted(anim, key=lambda a: a.get('name','')):
        b = base(a.get('name',''))
        if b in ORDER and b not in seen:
            seen.add(b); final.append(a)
    if len(final) >= 4:
        j['animations'] = final
        print(f'анимаций {len(anim)} → {len(final)}:', [a.get('name') for a in final])

# ---------- 3) PNG-текстуры из bin → JPEG-файлы (правильный offset!) ----------
tmp = tempfile.mkdtemp(prefix='elkfix2_')
bufs = j.get('bufferViews', [])
newbin = bytearray(bin_data)
for img in j.get('images', []):
    bv = img.get('bufferView')
    if not isinstance(bv, int): continue
    if img.get('mimeType') == 'image/jpeg': continue
    v = bufs[bv]
    off, ln = v.get('byteOffset', 0), v['byteLength']
    raw = bytes(bin_data[off:off+ln])
    try:
        im = Image.open(io.BytesIO(raw))
        im.load()
    except Exception as e:
        print('  [битая?]', img.get('name'), e); continue
    if max(im.size) > 1024:
        k = 1024 / max(im.size)
        im = im.resize((max(1,int(im.size[0]*k)), max(1,int(im.size[1]*k))), Image.LANCZOS)
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        b = io.BytesIO(); im.save(b, 'PNG'); mime = 'image/png'
    else:
        im = im.convert('RGB')
        b = io.BytesIO(); im.save(b, 'JPEG', quality=85); mime = 'image/jpeg'
    name = f"elk_tex_{off}.{'png' if mime=='image/png' else 'jpg'}"
    open(os.path.join(tmp, name), 'wb').write(b.getvalue())
    img['uri'] = name; img['mimeType'] = mime
    del img['bufferView']
    print(f'  {name}: {ln//1024}КБ → {len(b.getvalue())//1024}КБ')

json.dump(j, open(f'{tmp}/scene.gltf', 'w'))
open(f'{tmp}/scene.bin', 'wb').write(bin_data)

# GLB вручную: JSON-чанк (pad пробелами до 4) + BIN-чанк (pad нулями)
# (gltf-transform copy падал «reading 'buffer'» — зависит не от нас)
OUT = SRC
js = json.dumps(j, separators=(',', ':')).encode('utf-8')
while len(js) % 4: js += b' '
bin_pad = bytes(bin_data)
while len(bin_pad) % 4: bin_pad += b'\x00'
glb = b''.join([
    b'glTF', struct.pack('<II', 2, 12 + len(js) + 8 + len(bin_pad)),
    struct.pack('<II', len(js), 0x4E4F534A), js,
    struct.pack('<II', len(bin_pad), 0x004E4942), bin_pad,
])
open(OUT, 'wb').write(glb)
import shutil as _sh; _sh.rmtree(tmp, ignore_errors=True)

# ---- проверка результата ----
d2 = open(OUT, 'rb').read()
jl2 = struct.unpack('<I', d2[12:16])[0]
jj = json.loads(d2[20:20+jl2])
mats = jj.get('materials', [])
spec_left = sum(1 for m in mats if 'KHR_materials_pbrSpecularGlossiness' in (m.get('extensions') or {}))
withtex = sum(1 for m in mats if (m.get('pbrMetallicRoughness') or {}).get('baseColorTexture'))
anims = [a.get('name') for a in jj.get('animations', [])]
print(f'[elk ИТОГ] {os.path.getsize(OUT)//1024}КБ | материалов {len(mats)} | spec-gloss осталось {spec_left} | с baseColorTexture {withtex} | аним {len(anims)}: {anims}')
shutil.rmtree(tmp, ignore_errors=True)
