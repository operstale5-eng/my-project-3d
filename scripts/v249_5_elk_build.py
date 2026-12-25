#!/usr/bin/env python3
"""v249_5_elk_build.py — собрать страницу elkprobe (esbuild-бандл,
symlink на public/models). python -I scripts/v249_5_elk_build.py"""
import os
import subprocess

R = '/home/z/my-project'
D = f'{R}/scripts/elkprobe/dist'
os.makedirs(D, exist_ok=True)
html = """<!DOCTYPE html><html><head><meta charset="utf-8">
<title>elk probe</title><style>body{margin:0;background:#222}</style></head>
<body><script type="module" src="./main.js"></script></body></html>"""
open(f'{D}/index.html', 'w').write(html)
r = subprocess.run([f'{R}/node_modules/.bin/esbuild', f'{R}/scripts/elkprobe/main.ts', '--bundle', '--format=esm',
                    '--platform=browser', '--target=es2022', f'--outfile={D}/main.js',
                    '--log-level=warning', '--define:process.env.NODE_ENV="production"'], capture_output=True, text=True)
print('esbuild', r.returncode, (r.stderr or '')[-1500:])
link = f'{D}/models'
if not os.path.islink(link):
    os.symlink(f'{R}/public/models', link)
print('dist:', os.listdir(D), os.path.getsize(f'{D}/main.js') // 1024, 'KB')
