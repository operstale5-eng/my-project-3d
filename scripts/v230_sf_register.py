#!/usr/bin/env python3
# v230_sf_register.py — аккаунт Sketchfab через POST /signup:
# 1) GET /signup с кукисессией → csrftoken
# 2) POST email+password (csrfmiddlewaretoken, referer)
# 3) проверка входа: GET /settings/password → api token в странице
import subprocess, re, os, time

UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
CJ = '/tmp/sf_cookies.txt'
EMAIL = 'stalnoy.revers.bot+4@gmail.com'
PASS = 'Sr-Bot-2026x4q'

def curl(args):
    r = subprocess.run(['curl', '-s', '-m', '40', '-A', UA, '-b', CJ, '-c', CJ] + args,
                       capture_output=True, text=True)
    return r.stdout

# 1) страница + csrf
html = curl(['-L', 'https://sketchfab.com/signup'])
m = re.search(r'name="csrfmiddlewaretoken" value="([^"]+)"', html)
if not m:
    m2 = re.search(r'csrftoken\s+([A-Za-z0-9]+)', curl(['-b', CJ, 'https://sketchfab.com/']))
    csrf = m2.group(1) if m2 else None
else:
    csrf = m.group(1)
print('csrf:', csrf and csrf[:12] + '...')
# кука csrftoken из jar
jar = open(CJ).read() if os.path.exists(CJ) else ''
mc = re.search(r'csrftoken\s+([A-Za-z0-9]+)', jar)
if mc: csrf = mc.group(1); print('csrf из jar:', csrf[:12] + '...')
if not csrf:
    print('CSRF не добыт'); raise SystemExit(1)

# 2) регистрация
out = curl(['-X', 'POST', 'https://sketchfab.com/signup',
            '-H', f'Referer: https://sketchfab.com/signup',
            '-e', 'https://sketchfab.com/signup',
            '-H', 'Content-Type: application/x-www-form-urlencoded',
            '-H', f'X-CSRFToken: {csrf}',
            '--data', f'email={EMAIL.replace("+", "%2B")}&password={PASS}&csrfmiddlewaretoken={csrf}',
            '-w', '\\n---CODE:%{http_code}'])
code = re.search(r'---CODE:(\d+)', out)
print('POST code:', code and code.group(1))
# ошибки формы?
err = re.search(r'form-global-error[^>]*>\s*<[^>]*>\s*([^<]{5,120})', out)
if err: print('ошибка формы:', err.group(1)[:120])

# 3) токен со страницы настроек
settings = curl(['-L', 'https://sketchfab.com/settings/password'])
logged = 'api' in settings.lower() and 'token' in settings.lower()
mt = re.search(r'([a-f0-9]{40,64})\.([A-Za-z0-9_-]{8,})', settings)
if not mt:
    # иногда просто hex
    mt = re.search(r'>\s*([a-f0-9]{32,64})\s*<', settings)
if mt:
    tok = mt.group(0).strip('<>').strip()
    open('/tmp/sf_token', 'w').write(tok + '\n')
    print('SF-ТОКЕН ЗАПИСАН:', tok[:16] + '...')
else:
    print('вход/токен не получен; страница настроек:', len(settings), 'байт; логин:', logged)
    open('/tmp/sf_settings.html', 'w').write(settings)
