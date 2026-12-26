#!/usr/bin/env bash
# v288_restore_anims.sh — восстановление утраченных при рецикле песочницы
# FBX-анимаций из GitHub main (75 файлов в remote). Скачивает raw-файлы
# только ТЕ, которых нет на диске. Идемпотентен.
set -uo pipefail
cd /home/z/my-project
TOK=$(cat .ghtokenc)
REPO=operstale5-eng/my-project-3d
BR=main

# список файлов anims из remote
git fetch "https://$TOK@github.com/$REPO.git" "$BR" 2>/dev/null
LIST=$(git ls-tree -r FETCH_HEAD --name-only | grep '^public/models/anims/')
HAVE=0; MISS=0; FAIL=0
while read -r f; do
  [ -f "$f" ] && { HAVE=$((HAVE+1)); continue; }
  mkdir -p "$(dirname "$f")"
  url="https://raw.githubusercontent.com/$REPO/$BR/$f"
  # raw для файлов >100М не работает, но FBX мелкие; encode пробелы
  eurl=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1], safe='/:'))" "$url")
  if curl -sfL -H "Authorization: Bearer $TOK" --retry 2 -o "$f" "$eurl"; then
    MISS=$((MISS+1))
  else
    echo "FAIL: $f"
    rm -f "$f"
    FAIL=$((FAIL+1))
  fi
done <<< "$LIST"
echo "готово: на диске было $HAVE, восстановлено $MISS, ошибок $FAIL"
ls public/models/anims/*.fbx | wc -l
