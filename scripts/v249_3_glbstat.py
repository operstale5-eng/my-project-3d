#!/usr/bin/env python3
"""v249_3_glbstat.py — трисы/вершины/сжатие GLB по JSON-заголовку
(контроль после повторного optimize в v249_3_texcut.py).
python -I scripts/v249_3_glbstat.py key ... (без аргументов — все новые)"""
import glob
import json
import os
import struct
import sys

M = '/home/z/my-project/public/models'
NEW = ['xmas_tree_decorated', 'icicles', 'snow_pile', 'rock_snow', 'amanita', 'snow_bush',
       'residential_old', 'fire_lookout', 'carousel_xmas', 'grain_elevator', 'gas_station_soviet',
       'garages_soviet', 'old_pier', 'substation_soviet', 'shop_soviet', 'meteo_station',
       'ski_gondola_station', 'vault_door', 'bus_stop_soviet', 'park_bench', 'furniture_soviet',
       'industrial_set', 'farm_set', 'snowman', 'traffic_cones', 'dnepr_sidecar', 'fisher_boat',
       'an2', 'paramotor', 'raven', 'seagull', 'fox_standing', 'boar_anim', 'drone',
       'backpack_soviet', 'flashlight_soviet', 'knife_hunting', 'landmine', 'fishing_rod']

tot = 0
for k in (sys.argv[1:] or NEW):
    f = glob.glob(f'{M}/*/{k}.glb')
    if not f:
        print(k, 'НЕТ')
        continue
    d = open(f[0], 'rb').read()
    cl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + cl].decode('utf-8'))
    tris = verts = 0
    draco = 0
    prims = 0
    for m in j.get('meshes', []):
        for p in m['primitives']:
            prims += 1
            if 'indices' in p:
                tris += j['accessors'][p['indices']]['count'] // 3
            verts += j['accessors'][p['attributes']['POSITION']]['count']
            if 'KHR_draco_mesh_compression' in p.get('extensions', {}):
                draco += 1
    ext = sorted(j.get('extensionsUsed', []))
    tot += tris
    print(f'{k:20} {os.path.getsize(f[0]) / 1048576:6.2f} МБ  tris {tris:8d}  verts {verts:8d}  draco {draco}/{prims}  img {len(j.get("images", []))}  anim {len(j.get("animations", []))}  {"/".join(e.replace("KHR_", "") for e in ext)}')
print('ИТОГО трис:', tot)
