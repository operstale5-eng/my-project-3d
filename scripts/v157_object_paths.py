#!/usr/bin/env python3
"""Шаг 2: потоковый поиск 8 хэшей в object-paths.json (карта Objaverse hash -> HF path)."""
import re, sys, json

hashes = {
    '5cd3ea8eb94c4f5597cc086b2df40e58': 'jeep (HUMMER H2)',
    'b6a04764e3ea42cc9021327fdccd45ab': 'buggy (BMW M3 NFS MW)',
    '7d446ec9135c4e35892714d117b37268': 'moto (Harley Breakout)',
    'e55c3adad31749fa8c78496048f7f191': 'pickup (Chevy Silverado)',
    'b4c755eab3d54436b7ec8f9d2fa772dc': 'truck (Kenworth T800)',
    '99d6dce2e49e4ba185ac108ab044524d': 'bike (Ardis Verona 28)',
    '5179fae82dad4ef88fab9fd683bb23bf': 'boat (Sjark i Vardo, boatQ15)',
    '673b12ee248d4ff5a919f1678517d8be': 'rowboat (Meixizhen 3)',
}

path = '/home/z/my-project/cache/object-paths.json'
pattern = re.compile(rb'"([0-9a-f]{32})"\s*:\s*"([^"]+)"')
found = {}
with open(path, 'rb') as fh:
    prev = b''
    while True:
        buf = fh.read(8 * 1024 * 1024)
        if not buf:
            break
        data = prev + buf
        for m in pattern.finditer(data):
            h = m.group(1).decode()
            if h in hashes and h not in found:
                found[h] = m.group(2).decode()
        prev = data[-200:]  # хвост на случай разреза пары

result = {}
for h, label in hashes.items():
    p = found.get(h)
    url = f'https://huggingface.co/datasets/allenai/objaverse/resolve/main/{p}' if p else None
    result[h] = {'label': label, 'path': p, 'url': url}
    print(f'{label}: path={p} url={url}')

with open('/home/z/my-project/scripts/v157_hf_paths.json', 'w') as fh:
    json.dump(result, fh, ensure_ascii=False, indent=1)
print('\nsaved -> scripts/v157_hf_paths.json')
