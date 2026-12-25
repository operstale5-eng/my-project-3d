#!/usr/bin/env python3
"""v284_fbx_probe.py — разбор бинарного FBX: где лежат AnimationStack,
какие у них имена/props (FBXLoader может не найти стек в некоторых файлах
Adobe 2020 экспорта). Запуск: python3 scripts/v284_fbx_probe.py <file.fbx>"""
import struct
import sys


def read_fbx(path):
    data = open(path, 'rb').read()
    # FBX binary: 21-байтовый magic + \x00\x1a\x00 (23) + u32 version
    pos = 23
    (ver,) = struct.unpack_from('<I', data, pos)
    pos += 4
    big = ver >= 7500

    def read_node(pos):
        if big:
            end_off, num_props, _prop_len = struct.unpack_from('<QQQ', data, pos)
            hdr = 25
        else:
            end_off, num_props, _prop_len = struct.unpack_from('<III', data, pos)
            hdr = 13
        name_len = data[pos + hdr - 1]
        name = data[pos + hdr:pos + hdr + name_len].decode('utf8', 'replace')
        p = pos + hdr + name_len
        props = []
        for _ in range(num_props):
            t = data[p:p + 1].decode()
            p += 1
            if t == 'I':
                props.append(struct.unpack_from('<i', data, p)[0]); p += 4
            elif t == 'L':
                props.append(struct.unpack_from('<q', data, p)[0]); p += 8
            elif t == 'D':
                props.append(struct.unpack_from('<d', data, p)[0]); p += 8
            elif t == 'F':
                props.append(struct.unpack_from('<f', data, p)[0]); p += 4
            elif t == 'Y':
                props.append(struct.unpack_from('<h', data, p)[0]); p += 2
            elif t == 'C':
                props.append(data[p:p + 1].decode()); p += 1
            elif t == 'S':
                ln = struct.unpack_from('<I', data, p)[0]; p += 4
                props.append(data[p:p + ln].decode('utf8', 'replace')); p += ln
            elif t == 'R':
                ln = struct.unpack_from('<I', data, p)[0]; p += 4
                props.append(data[p:p + ln]); p += ln
            elif t == 'd':
                ln = struct.unpack_from('<I', data, p)[0]; p += 4
                props.append(('[double x%d]' % ln,)); p += ln * 8
            elif t == 'f':
                ln = struct.unpack_from('<I', data, p)[0]; p += 4
                props.append(('[float x%d]' % ln,)); p += ln * 4
            elif t == 'i':
                ln = struct.unpack_from('<I', data, p)[0]; p += 4
                props.append(('[int x%d]' % ln,)); p += ln * 4
            elif t == 'l':
                ln = struct.unpack_from('<I', data, p)[0]; p += 4
                props.append(('[long x%d]' % ln,)); p += ln * 8
            elif t == 'b':
                ln = struct.unpack_from('<I', data, p)[0]; p += 4
                props.append(('[bool x%d]' % ln,)); p += ln
            else:
                raise ValueError('prop type %r at %d' % (t, p))
        children = []
        nullrec = b'\x00' * 25 if big else b'\x00' * 13
        while p < end_off:
            if data[p:p + len(nullrec)] == nullrec:
                p += len(nullrec)
                break
            # следующий вложенный узор: u64 end > p и разумный namelen
            if p + len(nullrec) > len(data):
                break
            nxt_end = struct.unpack_from('<Q', data, p)[0] if big else struct.unpack_from('<I', data, p)[0]
            if nxt_end <= p or nxt_end > len(data) + 1:
                break
            ch, p2 = read_node(p)
            children.append(ch)
            p = p2
        return (name, props, children), end_off

    roots = []
    nullrec = b'\x00' * 25 if big else b'\x00' * 13
    while pos < len(data):
        if data[pos:pos + len(nullrec)] == nullrec:
            break
        node, pos = read_node(pos)
        roots.append(node)
    return roots, ver


def walk(n, path=''):
    yield path + '/' + n[0], n
    for c in n[2]:
        yield from walk(c, path + '/' + n[0])


if __name__ == '__main__':
    for f in sys.argv[1:]:
        roots, ver = read_fbx(f)
        print('==', f, 'version', ver, 'roots:', [r[0] for r in roots])
        if not roots:
            continue
        n_nodes = 0
        for path, n in walk(roots[0]):
            n_nodes += 1
            if 'AnimationStack' in path and n[1]:
                print('  STACK:', path, '=>', n[1])
            if n[0] == 'Take':
                print('  TAKE:', path, '=>', [p for p in n[1] if isinstance(p, str)][:3])
                for c in n[2]:
                    print('     ', c[0], [p for p in c[1] if isinstance(p, str)][:3])
        print('  total nodes:', n_nodes)
