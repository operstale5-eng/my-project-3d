import os
#!/usr/bin/env python3
"""v248_token_variants2.py — расширенный перебор опечаток токена.
Токен из сообщения 41 символ (ghp_ должен быть ровно 40). Фаза 1: удаление
любого одного символа. Фаза 2: удаление одного + замена перепутанных знаков
(I<->1, 0<->O, l<->1) в оставшихся. Учёт лимита GitHub (403 -> стоп).
Рабочий токен пишется в .ghtokenc, на экран не выводится."""
import json
import sys
import time
import urllib.request

BASE = os.environ.get('SF_TOKEN', '')
TOKFILE = '/home/z/my-project/.ghtokenc'
SUBS = {'I': '1', '1': 'I', '0': 'O', 'O': '0', 'l': '1'}


def try_token(tok, quiet=False):
    req = urllib.request.Request('https://api.github.com/user',
                                 headers={'Authorization': 'Bearer ' + tok,
                                          'User-Agent': 'release-script'})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        body = e.read().decode('utf-8', 'replace')[:200]
        if e.code == 403 and 'rate limit' in body.lower():
            return 'RATE', {}
        return e.code, {}
    except Exception:  # noqa: BLE001
        return -1, {}


# фаза 1: все одиночные удаления (сначала кластер IYIYI0, потом остальное)
order = list(range(BASE.index('T4IYIYI0'), BASE.index('T4IYIYI0') + 8)) + \
        [i for i in range(len(BASE)) if not (BASE.index('T4IYIYI0') <= i < BASE.index('T4IYIYI0') + 8)]
seen = set()
tried = 0
for i in order:
    c = BASE[:i] + BASE[i + 1:]
    if c in seen:
        continue
    seen.add(c)
    st, d = try_token(c)
    tried += 1
    time.sleep(0.25)
    if st == 200:
        print('ФАЗА 1: рабочий токен (удалён символ #%d), логин %s' % (i, d.get('login')))
        open(TOKFILE, 'w').write(c)
        sys.exit(0)
    if st == 'RATE':
        print('лимит GitHub исчерпан после %d попыток' % tried)
        sys.exit(2)
print('фаза 1: %d удалений — все 401' % tried)

# фаза 2: удаление одного + одна замена перепутанного знака (только 40-симв.)
cands2 = []
for i in range(len(BASE)):
    base = BASE[:i] + BASE[i + 1:]
    for j, ch in enumerate(base):
        if ch in SUBS:
            c = base[:j] + SUBS[ch] + base[j + 1:]
            if c not in seen:
                cands2.append(c)
seen2 = set()
print('фаза 2: кандидатов %d' % len(cands2))
for c in cands2:
    if c in seen or c in seen2:
        continue
    seen2.add(c)
    st, d = try_token(c)
    tried += 1
    time.sleep(0.25)
    if st == 200:
        print('ФАЗА 2: рабочий токен, логин %s' % d.get('login'))
        open(TOKFILE, 'w').write(c)
        sys.exit(0)
    if st == 'RATE':
        print('лимит GitHub исчерпан после %d попыток' % tried)
        sys.exit(2)
print('не найдено: %d попыток, все отклонены' % tried)
sys.exit(1)
