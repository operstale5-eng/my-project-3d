#!/usr/bin/env python3
"""v247: структурный разбор GLB (JSON-чанк) — сцены, узлы, меши, материалы,
текстуры. Без three.js: чистый struct/json. Использование:
  python -I scripts/v247_glb_info.py <file.glb> [--nodes] [--meshes] [--mats] [--imgs]
"""
import json
import struct
import sys


def main():
    path = sys.argv[1]
    flags = set(sys.argv[2:])
    with open(path, 'rb') as f:
        magic, ver, length = struct.unpack('<III', f.read(12))
        assert magic == 0x46546C67, 'not GLB'
        clen, ctype = struct.unpack('<II', f.read(8))
        js = json.loads(f.read(clen).decode('utf-8'))
    print(f'FILE {path}')
    print(f'asset: {js.get("asset")}')
    print(f'extensionsUsed: {js.get("extensionsUsed")}')
    print(f'counts: scenes={len(js.get("scenes", []))} nodes={len(js.get("nodes", []))} '
          f'meshes={len(js.get("meshes", []))} materials={len(js.get("materials", []))} '
          f'textures={len(js.get("textures", []))} images={len(js.get("images", []))} '
          f'skins={len(js.get("skins", []))} animations={len(js.get("animations", []))}')
    nodes = js.get('nodes', [])
    meshes = js.get('meshes', [])

    def tris(mi):
        m = meshes[mi]
        t = 0
        for p in m.get('primitives', []):
            if 'indices' in p:
                t += js['accessors'][p['indices']]['count'] // 3
            else:
                t += js['accessors'][p['attributes']['POSITION']]['count'] // 3
        return t

    def node_desc(i, depth, out):
        n = nodes[i]
        name = n.get('name', f'node{i}')
        extra = []
        if 'mesh' in n:
            extra.append(f'mesh={meshes[n["mesh"]].get("name", n["mesh"])} tris={tris(n["mesh"])}')
            mats = set()
            for p in meshes[n['mesh']].get('primitives', []):
                if 'material' in p:
                    mats.add(js['materials'][p['material']].get('name', str(p['material'])))
            extra.append('mats=' + '|'.join(sorted(mats)))
        if 'translation' in n:
            extra.append(f't={[round(v, 2) for v in n["translation"]]}')
        if 'scale' in n:
            extra.append(f's={[round(v, 3) for v in n["scale"]]}')
        out.append('  ' * depth + f'- {name}  ' + '  '.join(extra))
        for c in n.get('children', []):
            node_desc(c, depth + 1, out)

    print('\n== SCENES ==')
    for si, sc in enumerate(js.get('scenes', [])):
        print(f'scene[{si}] name={sc.get("name")!r} roots={[nodes[r].get("name", r) for r in sc.get("nodes", [])]}')
    if '--nodes' in flags:
        print('\n== NODE TREE (scene 0..) ==')
        for si, sc in enumerate(js.get('scenes', [])):
            out = []
            for r in sc.get('nodes', []):
                node_desc(r, 0, out)
            print(f'--- scene[{si}] {sc.get("name")!r} ({len(out)} nodes) ---')
            for line in out[:120]:
                print(line)
            if len(out) > 120:
                print(f'  ... ещё {len(out) - 120} узлов')
    if '--meshes' in flags:
        print('\n== MESHES ==')
        for i, m in enumerate(meshes):
            prims = m.get('primitives', [])
            attrs = sorted({a for p in prims for a in p.get('attributes', {})})
            mats = [js['materials'][p['material']].get('name', p['material']) for p in prims if 'material' in p]
            print(f'  [{i}] {m.get("name")!r} prims={len(prims)} tris={tris(i)} attrs={attrs} mats={mats}')
    if '--mats' in flags:
        print('\n== MATERIALS ==')
        for i, mt in enumerate(js.get('materials', [])):
            pbr = mt.get('pbrMetallicRoughness', {})
            def tex(k):
                if k not in pbr and k not in mt:
                    return None
                src = pbr if k in pbr else mt
                ti = src[k]['index']
                t = js['textures'][ti]
                return f'tex{ti}->img{t.get("source")}'
            print(f'  [{i}] {mt.get("name")!r} baseTex={tex("baseColorTexture")} '
                  f'mrTex={tex("metallicRoughnessTexture")} nrmTex={tex("normalTexture")} '
                  f'emisTex={tex("emissiveTexture")} alphaMode={mt.get("alphaMode", "OPAQUE")} '
                  f'cull={mt.get("doubleSided", False)} baseFactor={pbr.get("baseColorFactor")} '
                  f'metal={pbr.get("metallicFactor")} rough={pbr.get("roughnessFactor")} '
                  f'emis={mt.get("emissiveFactor")} ext={list(mt.get("extensions", {}).keys())}')
    if '--imgs' in flags:
        print('\n== IMAGES ==')
        for i, im in enumerate(js.get('images', [])):
            print(f'  [{i}] name={im.get("name")!r} mime={im.get("mimeType")} '
                  f'uri={"yes" if "uri" in im else "no"} bufferView={im.get("bufferView")}')
        print('\n== TEXTURES ==')
        for i, t in enumerate(js.get('textures', [])):
            print(f'  [{i}] source={t.get("source")} sampler={t.get("sampler")} ext={list(t.get("extensions", {}).keys())}')


if __name__ == '__main__':
    main()
