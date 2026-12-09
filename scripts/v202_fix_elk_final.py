#!/usr/bin/env python3
# v202 ФИНАЛЬНЫЙ elk: основа /tmp/elk_src.glb (исходник, картинки В bin),
# поверх: spec-gloss→metal-rough + анимации 53→5. Без пересборки bin!
import json, struct, os

SRC = '/tmp/elk_src.glb'   # copy(elk_x) — валиден, парсится (53 аним)
OUT = '/home/z/my-project/public/models/fauna/elk_hq.glb'

d = open(SRC, 'rb').read()
jl = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20+jl])
bin_data = d[12+8+jl+8:]

# 1) spec-gloss → metal-rough
conv = 0
for m in j.get('materials', []):
    ext = m.get('extensions') or {}
    sg = ext.get('KHR_materials_pbrSpecularGlossiness')
    if not sg:
        continue
    pbr = m.setdefault('pbrMetallicRoughness', {})
    pbr['baseColorFactor'] = sg.get('diffuseFactor', [1, 1, 1, 1])
    dt = sg.get('diffuseTexture')
    if dt and 'baseColorTexture' not in pbr:
        pbr['baseColorTexture'] = dt
    st = sg.get('specularTexture')
    if st:
        pbr['metallicRoughnessTexture'] = st
    pbr['metallicFactor'] = 0.0
    pbr['roughnessFactor'] = max(0.4, 1 - (sg.get('glossinessFactor', 0.5)))
    del ext['KHR_materials_pbrSpecularGlossiness']
    conv += 1
for key in ('extensionsUsed', 'extensionsRequired'):
    if key in j:
        j[key] = [e for e in j[key] if e != 'KHR_materials_pbrSpecularGlossiness']
print('spec-gloss→metal-rough:', conv)

# 2) анимации 53 → 5
anim = j.get('animations', [])
def base(n):
    n = n.split('_')[0].split('.')[0].split('Take')[0]
    for suf in ('L', 'R'):
        if n.endswith(suf):
            n = n[:-1]
    return n.lower().rstrip('_')
ORDER = ('stand_eating', 'eating', 'idle', 'lying', 'walk', 'trot', 'gallop', 'run', 'death')
seen, final = set(), []
for a in sorted(anim, key=lambda a: a.get('name', '')):
    b = base(a.get('name', ''))
    if b in ORDER and b not in seen:
        seen.add(b)
        final.append(a)
j['animations'] = final if len(final) >= 4 else anim
print('анимации:', [a.get('name') for a in j['animations']])

# 3) сборка GLB (bin НЕ трогаем — офсеты верны)
js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4:
    js += b' '
total = 12 + 8 + len(js) + 8 + len(bin_data)
glb = b''.join([b'glTF', struct.pack('<II', 2, total),
                struct.pack('<II', len(js), 0x4E4F534A), js,
                struct.pack('<II', len(bin_data), 0x004E4942), bin_data])
while len(glb) % 4:
    glb += b'\x00'
open(OUT, 'wb').write(glb)
print('elk:', os.path.getsize(OUT) // 1024, 'КБ | view(картинки):',
      [i.get('bufferView') for i in j['images']])
