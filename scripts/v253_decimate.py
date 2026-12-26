#!/usr/bin/env python3
# v253_decimate.py — уменьшение полигональности «тяжёлых» моделей без
# заметной потери картинки. Пайплайн: gltf-transform weld+join+simplify
# (meshopt) → повторное сжатие Draco. Использование:
#   python3 scripts/v253_decimate.py <in.glb> <out.glb> <ratio> [error]
import subprocess, sys, os, json, struct, tempfile

CLI = 'node node_modules/@gltf-transform/cli/bin/cli.js'.split()

def tris(path):
    f = open(path, 'rb').read()
    n = struct.unpack('<I', f[12:16])[0]
    j = json.loads(f[20:20 + n])
    t = 0
    for m in j.get('meshes', []):
        for p in m.get('primitives', []):
            idx = p.get('indices')
            if idx is None:
                t += j['accessors'][p['attributes']['POSITION']]['count'] // 3
            else:
                t += j['accessors'][idx]['count'] // 3
    return t

def run(args):
    r = subprocess.run(CLI + args, capture_output=True, text=True)
    if r.returncode != 0:
        print('  FAIL:', ' '.join(args), '\n', r.stdout[-400:], r.stderr[-400:])
        return False
    return True

def main():
    src, dst, ratio = sys.argv[1], sys.argv[2], float(sys.argv[3])
    err = float(sys.argv[4]) if len(sys.argv) > 4 else '0.001'
    t0 = tris(src)
    tmp = tempfile.mktemp(suffix='.glb', dir='/tmp')
    ok = run(['weld', src, tmp])
    if not ok: sys.exit(1)
    ok = run(['simplify', tmp, tmp + '.s.glb', '--ratio', str(ratio), '--error', str(err)])
    if not ok: sys.exit(1)
    ok = run(['draco', tmp + '.s.glb', dst, '--method', 'edgebreaker'])
    if not ok:
        os.replace(tmp + '.s.glb', dst)
    t1 = tris(dst)
    print(f'{os.path.basename(src)}: {t0:,} → {t1:,} трис ({t1 / max(t1, t0) * 100:.0f}%), '
          f'{os.path.getsize(src) // 1024}КБ → {os.path.getsize(dst) // 1024}КБ')
    os.path.exists(tmp) and os.remove(tmp)
    os.path.exists(tmp + '.s.glb') and os.remove(tmp + '.s.glb')

if __name__ == '__main__':
    main()
