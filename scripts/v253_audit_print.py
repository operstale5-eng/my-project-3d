# v253: печать аудита сцены (зонд v253_probe.mjs → /tmp/render/v253_probe.json)
import json, sys
j = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/render/v253_probe.json'))
a = j['audit']
v = a['views']
if isinstance(v, dict) and 'err' in v:
    print(v); sys.exit(0)
print('meshesInScene', v['meshesInScene'], 'instanced', v['instancedMeshes'])
for s in v['views']:
    print('\n### вид из', s['pos'], '| вызовов', s['calls'], '| треугольников', s['tris'])
    print('  -- по вызовам:')
    for c in s['byCalls'][:20]:
        print('   %-46s calls=%-5d tris=%-10d meshes=%-5d %s' % (c['cat'][:46], c['calls'], c['tris'], c['meshes'], c['mats'][:70]))
    print('  -- по треугольникам:')
    for c in s['byTris'][:10]:
        print('   %-46s tris=%-10d calls=%-5d' % (c['cat'][:46], c['tris'], c['calls']))
b = a['big']
print('\n### крупные меши (>250 м):', len(b) if isinstance(b, list) else b)
for x in (b if isinstance(b, list) else [])[:14]:
    print('   %-40s size=%s y0=%s mat=%s tris=%s inst=%s' % (x['o'][:40], x['size'], x['y0'], x['mat'], x['tris'], x['inst']))
