#!/bin/bash
# ждёт снятия 429, качает по 1 файлу/90с, конвертит в public/sounds
cd /home/z/my-project
until curl -s -o /dev/null -w "%{http_code}" -A "Mozilla/5.0" "https://upload.wikimedia.org/wikipedia/commons/0/05/9_mm_gunshot-mike-koenig-123.wav" | grep -q 200; do
  sleep 120
done
bash scripts/v220_fetch.sh > /tmp/v220_fetch.log 2>&1
