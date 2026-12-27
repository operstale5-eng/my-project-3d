#!/usr/bin/env python3
"""v275_anim_convert.py — конвертация анимаций из скачанных GLB в
ФОРМАТ НАШИХ КЛИПОВ (как FBX из /models/anims/, тот же preprocessClip):
- кости: GLB-имя (mixamorig:Hips_64 / Hips_2) → mixamorigHips
  (strip namespace ':', strip суффикс _N);
- значения position: GLB в МЕТРАХ → FBX-конвенция САНТИМЕТРЫ ×100;
- quaternion: не трогаем (безразмерный);
- Hips: добавить root-motion (в FBX клипах бедра несут ход);
- выход: JSON {name, duration, tracks:[{type,name,times,values}]}
  + лёгкий загрузчик-обёртка в TS (файл .anim.json грузится наравне
  с FBX в loadSoldierKit).
"""
import json, os, re, struct

SRC = '/home/z/my-project/public/models/soldier/anims_sf'
OUT = SRC


def norm_bone(name):
    """mixamorig:Hips_64 → mixamorigHips; Hips_2 → mixamorigHips (SCUBA — без префикса!)"""
    n = name
    n = re.sub(r'_(\d+)$', '', n)          # суффикс _N
    if ':' in n:
        n = n.replace(':', '')             # namespace
    if not n.startswith('mixamorig'):
        # SCUBA-стиль: голые имена (Hips, Spine…) — это Mixamo-экспорт
        # без префикса; наш скелет ждёт mixamorigHips
        if re.match(r'^(Hips|Spine|Spine1|Spine2|Neck|Head|HeadTop_End|LeftShoulder|LeftArm|LeftForeArm|LeftHand|LeftHandThumb1|LeftHandThumb2|LeftHandThumb3|RightShoulder|RightArm|RightForeArm|RightHand|RightHandThumb1|LeftUpLeg|LeftLeg|LeftFoot|LeftToeBase|RightUpLeg|RightLeg|RightFoot|RightToeBase|LeftEye|RightEye|LeftHandIndex1|LeftHandIndex2|LeftHandIndex3|LeftHandMiddle1|LeftHandMiddle2|LeftHandMiddle3|LeftHandRing1|LeftHandRing2|LeftHandRing3|LeftHandPinky1|LeftHandPinky2|LeftHandPinky3|RightHandIndex1|RightHandIndex2|RightHandIndex3|RightHandMiddle1|RightHandMiddle2|RightHandMiddle3|RightHandRing1|RightHandRing2|RightHandRing3|RightHandPinky1|RightHandPinky2|RightHandPinky3)$', n):
            n = 'mixamorig' + n
    return n


def read_glb(path):
    data = open(path, 'rb').read()
    jl = struct.unpack('<I', data[12:16])[0]
    g = json.loads(data[20:20 + jl])
    binlen = struct.unpack('<I', data[20 + jl:24 + jl])[0]
    bin = data[28 + jl:28 + jl + binlen]
    return g, bin


def anims_of(g, bin):
    """возвращает [{name, duration, tracks:[(name,type,times,values)]}]"""
    anims = []
    for a in g.get('animations', []):
        tracks = []
        for ch in a.get('channels', []):
            if ch.get('target', {}).get('node') is None: continue
            node_idx = ch['target']['node']
            node_name = norm_bone(g['nodes'][node_idx].get('name', ''))
            if not node_name.startswith('mixamorig'): continue
            path_kind = ch.get('target', {}).get('path')   # translation/rotation
            if path_kind not in ('translation', 'rotation'): continue
            si = ch.get('sampler')
            if si is None: continue
            smp = a['samplers'][si]
            # input: times
            t_view = smp['input']; t_acc = g['accessors'][t_view]
            t_off, t_len = acc_slice(g, t_view)
            times = list(struct.unpack_from(f'<{t_acc["count"]}f', bin, t_off))
            # output: values
            o_view = smp['output']; o_acc = g['accessors'][o_view]
            o_off, o_len = acc_slice(g, o_view)
            comp = o_acc.get('type', 'VEC3')
            n = o_acc['count']
            if comp == 'VEC3':
                vals = struct.unpack_from(f'<{n*3}f', bin, o_off)
            else:  # VEC4
                vals = struct.unpack_from(f'<{n*4}f', bin, o_off)
            kind = 'position' if path_kind == 'translation' else 'quaternion'
            # GLB position в метрах → FBX см ×100
            if kind == 'position':
                vals = tuple(v * 100 for v in vals)
            tracks.append((node_name, kind, times, list(vals)))
        anims.append({'name': a.get('name', '?'), 'duration': a.get('duration') or (max(t) for _, _, t, _ in tracks).__next__() if tracks else 0, 'tracks': tracks})
    return anims


def acc_slice(g, view_idx):
    acc = g['accessors'][view_idx]
    view = g['bufferViews'][acc['bufferView']]
    off = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    # только buffer 0 (мы слили в один)
    return off, acc['count']


def main():
    # BEARDED: 10 клипов — брать как есть (mixamorig)
    for fname, out_prefix in [('bearded_man_pack.glb', 'sf'), ('swim_exo_scuba.glb', 'sfswim')]:
        g, bin = read_glb(f'{SRC}/{fname}')
        anims = anims_of(g, bin)
        print(f'== {fname}: {len(anims)} клипов')
        for a in anims:
            # записать каждый клип отдельным JSON (как FBX-файл = 1 клип)
            out = {
                'name': a['name'], 'duration': a['duration'],
                'tracks': [
                    {'type': t[1], 'name': f'{t[0]}.{t[1]}', 'times': t[2], 'values': t[3]}
                    for t in a['tracks']
                ],
            }
            safe = re.sub(r'[^a-z0-9_]', '_', a['name'].lower())
            dst = f'{OUT}/{out_prefix}_{safe}.anim.json'
            json.dump(out, open(dst, 'w'), separators=(',', ':'))
            pos = sum(1 for t in a['tracks'] if t[1] == 'position')
            rot = sum(1 for t in a['tracks'] if t[1] == 'quaternion')
            print(f"   {a['name']:12} dur={a['duration']:.2f}с pos={pos} rot={rot} → {os.path.basename(dst)} ({os.path.getsize(dst)//1024}КБ)")


if __name__ == '__main__':
    main()
