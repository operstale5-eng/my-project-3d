#!/bin/bash
# v199: фикс белых папоротников — KHR_materials_pbrSpecularGlossiness
# конвертируется в pbrMetallicRoughness (three.js не поддерживает
# SpecGloss → материал белый). Прогон по всем nature-GLБ.
set -uo pipefail
cd /home/z/my-project
GT="node_modules/.bin/gltf-transform"
for f in public/models/nature/*.glb; do
  # есть ли SpecGloss в файле?
  if grep -qa "pbrSpecularGlossiness" "$f"; then
    name=$(basename "$f")
    tmp="/tmp/render/specg_${name}"
    # 1) вырезаем SpecGloss-расширение, переносим diffuse → baseColor
    "$GT" dedup "$f" "$tmp" >/dev/null 2>&1 || cp "$f" "$tmp"
    # python-конвертация расширения (glTF JSON-патч)
    python3 - "$tmp" <<'PY'
import json, struct, sys
p = sys.argv[1]
data = bytearray(open(p,'rb').read())
jlen = struct.unpack('<I', data[12:16])[0]
j = json.loads(data[20:20+jlen])
need = False
for m in j.get('materials', []):
    ext = (m.get('extensions') or {}).pop('KHR_materials_pbrSpecularGlossiness', None)
    if ext:
        need = True
        pbr = m.setdefault('pbrMetallicRoughness', {})
        if 'diffuseTexture' in ext:
            pbr['baseColorTexture'] = ext['diffuseTexture']
        if 'diffuseFactor' in ext:
            pbr['baseColorFactor'] = ext['diffuseFactor']
        if 'specularFactor' in ext or 'glossinessFactor' in ext:
            g = ext.get('glossinessFactor', 0.5)
            # roughness ≈ 1 - glossiness (растение: шероховатое)
            pbr['roughnessFactor'] = round(max(0.5, 1 - g), 2)
            pbr['metallicFactor'] = 0.0
    if 'extensions' in m and not m['extensions']: del m['extensions']
if need:
    # вычистить из extensionsUsed
    j['extensionsUsed'] = [e for e in j.get('extensionsUsed', []) if e != 'KHR_materials_pbrSpecularGlossiness']
    if 'extensionsRequired' in j:
        j['extensionsRequired'] = [e for e in j['extensionsRequired'] if e != 'KHR_materials_pbrSpecularGlossiness']
        if not j['extensionsRequired']: del j['extensionsRequired']
    js = json.dumps(j, separators=(',',':')).encode()
    if len(js) > jlen:
        # JSON вырос — пересобрать GLB с новым BIN-чанком
        # структура: header 12 + json-чанк (pad до 4) + bin-чанк
        binOff = 20 + jlen + ((4 - jlen % 4) % 4)
        binChunk = bytes(data[binOff+8:])
        newJson = js
        pad = (4 - len(newJson) % 4) % 4
        newJson += b' ' * pad
        total = 12 + 8 + len(newJson) + 8 + len(binChunk)
        out = bytearray()
        out += struct.pack('<III', 0x46546C67, 2, total)
        out += struct.pack('<II', len(newJson), 0x4E4F534A)
        out += newJson
        out += struct.pack('<II', len(binChunk), 0x004E4942)
        out += binChunk
        open(p,'wb').write(bytes(out))
    else:
        js += b' ' * (jlen - len(js))
        data[20:20+jlen] = js
        open(p,'wb').write(bytes(data))
    print(f'  [{p.split("/")[-1]}] SpecGloss → PBR: сконвертировано')
PY
    cp "$tmp" "$f"
    echo "[fix] $name"
  fi
done
echo "SpecGloss-фикс завершён"
