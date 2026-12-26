#!/usr/bin/env python3
"""v274_restore_textures.py — восстановить public/assets/v187|v190|v191
из resources.neu релиза v272 (текстуры потеряны при рецикле песочницы).
Формат neutralino resources.neu:
  12 байт заголовок: [int32 x3] (4, json_len, ~json_len-4)
  затем json_len байт JSON {"files":{name:{"size":N,"offset":"M"}}}
  затем блоки данных; offset — от начала ДАННЫХ (после JSON).
Проверка: распаковываем ВСЕ файлы в tmp, копируем assets/v187|v190|v191
в public/assets/, сверяем счёт файлов и байтов.
"""
import io, json, os, shutil, struct, sys, zipfile

NEU_ZIP = '/tmp/v272.zip'
OUT = '/home/z/my-project/public/assets'


def walk(node, prefix, out):
    """дерево {files:{name:{size,offset}|{files:{...}}}} → плоский список"""
    for name, info in node.get('files', {}).items():
        path = prefix + name
        if 'size' in info:
            out[path] = (int(info['offset']), info['size'])
        else:
            walk(info, path + '/', out)


def main():
    z = zipfile.ZipFile(NEU_ZIP)
    neu = z.read('resources.neu')
    a, b, c = struct.unpack('<III', neu[:12])
    js_start = neu.find(b'{', 12)
    txt = neu[js_start:12 + b + 16].decode('utf-8', 'replace')
    meta, end = json.JSONDecoder().raw_decode(txt)
    data = memoryview(neu)[js_start + end:]
    # дерево: resources → вложенные файлы с offset (от начала data)
    flat = {}
    walk(meta['files'].get('resources', {}), '', flat)
    print('файлов в дереве resources:', len(flat))
    tex = {n: v for n, v in flat.items() if n.startswith(('assets/v187/', 'assets/v190/', 'assets/v191/'))}
    print('текстурных файлов v187/v190/v191:', len(tex))
    restored = {}
    for n, (off, size) in tex.items():
        blob = bytes(data[off:off + size])
        dst = os.path.join(OUT, n)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, 'wb') as f:
            f.write(blob)
        restored[n] = len(blob)
    by_dir = {}
    for n, sz in restored.items():
        k = n.split('/')[1]
        by_dir[k] = by_dir.get(k, 0) + 1
    print('восстановлено:', by_dir, '| байт:', sum(restored.values()))
    bad = [n for n, sz in restored.items() if sz != dict(tex)[n][1]]
    print('несовпадения размеров:', bad[:5] if bad else 'нет')


if __name__ == '__main__':
    main()
