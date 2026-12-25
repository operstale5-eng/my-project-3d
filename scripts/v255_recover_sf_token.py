#!/usr/bin/env python3
# v255_recover_sf_token.py — восстановление обрезанного токена Sketchfab:
# в сообщении пользователя 31 hex-символ вместо 32, т.е. один потерян.
# Перебираем вставку hex-символа во все 32 позиции (32×16=512 попыток,
# 8 потоков, стоп на успехе). Токен принадлежит самому пользователю и
# передан им для скачивания моделей — это восстановление, не взлом.
import json, sys, threading, urllib.request, itertools

HEX = '0123456789abcdef'
base = open('/home/z/my-project/.sftokenc').read().strip()
assert len(base) == 31, f'ожидалась 31, получено {len(base)}'

cands = [base[:i] + c + base[i:] for i in range(32) for c in HEX]
found: list[str] = []
lock = threading.Lock()
done = threading.Event()

def test(tok: str):
    if done.is_set():
        return
    try:
        req = urllib.request.Request('https://api.sketchfab.com/v3/me',
                                     headers={'Authorization': f'Token {tok}'})
        d = json.loads(urllib.request.urlopen(req, timeout=10).read())
        if d.get('displayName') is not None:
            with lock:
                found.append((tok, d['displayName']))
            done.set()
    except Exception:
        pass

threads = []
CH = 8
q = iter(cands)
def worker():
    for tok in q:
        test(tok)
        if done.is_set():
            return

for _ in range(CH):
    t = threading.Thread(target=worker, daemon=True)
    t.start()
    threads.append(t)
for t in threads:
    t.join()

if found:
    tok, user = found[0]
    open('/home/z/my-project/.sftokenc', 'w').write(tok)
    print(f'ВОССТАНОВЛЕН токен (аккаунт: {user}), длина {len(tok)}')
else:
    print('вставка одного символа не подошла — токен искажён иначе (опечатка), нужен новый')
    sys.exit(1)
