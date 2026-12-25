#!/usr/bin/env python3
# v236_sf_search.py — поиск настоящих записей звуков на Wikimedia Commons
# (открытый API без входа; у каждого файла есть лицензия и автор).
#   python3 scripts/v236_sf_search.py "<запрос>" ["<запрос>" …] [--n 10] [--min 1.5] [--max 600]
#        [--long] [--out файл.json]
# «Category:…» — состав категории (файлы + подкатегории), иначе полнотекстовый поиск
# по звуковым файлам. --long — оставить только записи длиннее --min секунд без
# разговорных файлов Lingua Libre (LL-Q…) и .mid, по убыванию длительности.
# Печатает: файл | длительность, с | лицензия | автор. Лицензии с NC/ND
# помечаются «!» — для распространяемой игры они не подходят.
import json, re, sys, time, urllib.error, urllib.parse, urllib.request

API = 'https://commons.wikimedia.org/w/api.php'
# Wikimedia требует осмысленный User-Agent со ссылкой/контактом — иначе HTTP 429
UA = {'User-Agent': 'StalnoyReversSoundCatalogue/1.0 (https://github.com/operstale5-eng/my-project-3d) python-urllib/3'}


def parse_args(argv):
    queries, opts = [], {'n': 10, 'min': 1.5, 'max': 600, 'long': False,
                         'out': '/home/z/my-project/scripts/v236_sf_search_result.json'}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a in ('--n', '--min', '--max', '--out'):
            opts[a[2:]] = argv[i + 1]
            i += 2
        elif a == '--long':
            opts['long'] = True
            i += 1
        else:
            queries.append(a)
            i += 1
    return queries, opts


def get(params):
    q = urllib.parse.urlencode(params)
    for attempt in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(f'{API}?{q}', headers=UA), timeout=40) as r:
                d = json.loads(r.read().decode('utf-8'))
            if 'error' in d and 'busy' in str(d['error']):   # поисковый кластер перегружен — ждём
                time.sleep(5 + attempt * 5)
                continue
            return d
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < 7:   # лимит запросов — ждём дольше
                time.sleep(4 + attempt * 5)
                continue
            return {'error': f'HTTP {e.code}'}
        except Exception as e:  # сеть — повтор
            if attempt == 7:
                return {'error': str(e)}
            time.sleep(3 + attempt * 3)
    return {'error': 'перегрузка API'}


args, opts = parse_args(sys.argv[1:])
n, mn, mx = int(opts['n']), float(opts['min']), float(opts['max'])
out = {}
for query in args:
    is_cat = query.startswith('Category:')
    if is_cat:
        # состав категории: файлы + вложенные категории
        d = get({'action': 'query', 'list': 'categorymembers', 'cmtitle': query, 'cmlimit': 500, 'format': 'json'})
        members = d.get('query', {}).get('categorymembers', [])
        print(f'\n=== {query} === файлов: {sum(1 for m in members if m["ns"] == 6)}, подкатегорий: {sum(1 for m in members if m["ns"] == 14)}')
        for m in members:
            if m['ns'] == 14:
                print('   [подкатегория]', m['title'][9:])
        titles = [m['title'] for m in members if m['ns'] == 6]
    else:
        d = get({'action': 'query', 'list': 'search', 'srnamespace': 6, 'srsearch': f'{query} filetype:audio',
                 'srlimit': max(n * 4, 12), 'format': 'json'})
        hits = d.get('query', {}).get('search', [])
        titles = [h['title'] for h in hits]
        print(f'\n=== {query} === ' + (f'ОШИБКА {d.get("error")}' if 'error' in d else f'найдено {d.get("query", {}).get("searchinfo", {}).get("totalhits", "?")}, показываю до {n}'))
    if not titles:
        continue
    info = {'query': {'pages': {}}}
    for i in range(0, len(titles), 50):   # описание файлов — порциями по 50
        part = get({'action': 'query', 'titles': '|'.join(titles[i:i + 50]), 'prop': 'imageinfo',
                    'iiprop': 'url|size|extmetadata|mime', 'format': 'json'})
        info['query']['pages'].update(part.get('query', {}).get('pages', {}))
        time.sleep(1.5)
    rows = []
    for p in info.get('query', {}).get('pages', {}).values():
        ii = (p.get('imageinfo') or [{}])[0]
        md = ii.get('extmetadata', {})
        dur = ii.get('duration') or 0
        lic = md.get('LicenseShortName', {}).get('value', '?')
        artist = md.get('Artist', {}).get('value', '?')
        artist = re.sub(r'<[^>]+>', '', artist).strip().replace('\n', ' ')[:40]
        size_mb = ii.get('size', 0) / 1048576
        flag = '!' if ('NC' in lic or 'ND' in lic) else ' '
        rows.append((flag, dur, p['title'], lic, artist, size_mb, ii.get('url', '')))
    if opts['long']:
        rows = [r for r in rows if mn <= r[1] <= mx and 'LL-Q' not in r[2] and not r[2].lower().endswith('.mid')]
        rows.sort(key=lambda r: (r[0] != ' ', -r[1]))
    elif is_cat:
        rows.sort(key=lambda r: (r[0] != ' ', r[2]))
    else:
        rows.sort(key=lambda r: (r[0] != ' ', abs(r[1] - 8)))
    for flag, dur, title, lic, artist, size_mb, url in rows[:(500 if is_cat or opts['long'] else n)]:
        print(f' {flag} {dur:6.1f} с  {size_mb:6.2f} МБ  [{lic}]  {title[5:90]}  — {artist}')
        out[title] = {'query': query, 'duration': dur, 'license': lic, 'artist': artist, 'url': url, 'size': int(size_mb * 1048576)}
    time.sleep(1.5)
json.dump(out, open(opts['out'], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'\nзаписано {len(out)} файлов → {opts["out"]}')
