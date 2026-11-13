# v80: конвертация Quaternius Ultimate Gun Pack (.blend, CC0) -> GLB
# Запуск: /tmp/bpyenv/bin/python /home/z/my-project/scripts/convert_guns.py
import bpy, os, glob, json, time, mathutils

SRC = '/tmp/quat_guns/Ultimate Gun Pack - July 2019/Blends'
OUT = '/tmp/quat_guns/glb'
os.makedirs(OUT, exist_ok=True)

# включить экспортер glTF (в bpy-модуле аддоны выключены по умолчанию)
try:
    bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
    print('gltf addon enabled')
except Exception as e:
    print('addon_enable issue:', e)

files = sorted(glob.glob(f'{SRC}/*.blend')) + sorted(glob.glob(f'{SRC}/Accessories/*.blend'))
report = {}
t0 = time.time()
for f in files:
    name = os.path.basename(f)[:-6]
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.wm.open_mainfile(filepath=f)
        # статистика: объекты, трис, материалы, bbox в мировых координатах
        mesh_objs = [o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.polygons) > 0]
        mats = sorted({m.name for o in mesh_objs for m in (o.data.materials or []) if m})
        tris = 0
        bb_min = mathutils.Vector((1e9, 1e9, 1e9))
        bb_max = mathutils.Vector((-1e9, -1e9, -1e9))
        for o in mesh_objs:
            me = o.data
            tris += len(me.polygons)
            for v in me.vertices:
                w = o.matrix_world @ v.co
                bb_min.x = min(bb_min.x, w.x); bb_min.y = min(bb_min.y, w.y); bb_min.z = min(bb_min.z, w.z)
                bb_max.x = max(bb_max.x, w.x); bb_max.y = max(bb_max.y, w.y); bb_max.z = max(bb_max.z, w.z)
        out = f'{OUT}/{name}.glb'
        bpy.ops.export_scene.gltf(
            filepath=out,
            export_format='GLB',
            export_yup=True,
            export_apply=True,       # применить модификаторы
            export_cameras=False,
            export_lights=False,
            export_animations=False,
            export_extras=False,
            export_materials='EXPORT',
        )
        sz = os.path.getsize(out)
        report[name] = {
            'objs': len(mesh_objs), 'tris': tris, 'mats': mats,
            'bb_min': [round(x, 3) for x in bb_min], 'bb_max': [round(x, 3) for x in bb_max],
            'glb_kb': round(sz / 1024, 1),
        }
        print(f'OK {name}: objs={len(mesh_objs)} tris={tris} mats={len(mats)} {sz//1024}KB')
    except Exception as e:
        print(f'FAIL {name}: {e}')
        report[name] = {'error': str(e)}

json.dump(report, open('/tmp/quat_guns/report.json', 'w'), indent=1)
print(f'done in {time.time()-t0:.1f}s, files: {len(report)}')
