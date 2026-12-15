#!/bin/bash
# ============================================================
# gh_git.sh — git поверх HTTPS с токеном из ФАЙЛА, без следа токена
# в .git/config, истории и выводе (v236).
#
# ИСПОЛЬЗОВАНИЕ:  scripts/gh_git.sh fetch origin --tags
#                 scripts/gh_git.sh push origin main
#                 scripts/gh_git.sh <любые аргументы git>
#
# Токен читается из $ROOT/.ghtokenc (chmod 600, в .gitignore);
# remote «origin» создаётся при первом запуске (URL без токена).
# ============================================================
set -euo pipefail
ROOT=/home/z/my-project
cd "$ROOT"
[ -r "$ROOT/.ghtokenc" ] || { echo "нет $ROOT/.ghtokenc" >&2; exit 2; }
OWNER="${OWNER:-operstale5-eng}"
REPO="${REPO:-my-project-3d}"
if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "https://github.com/${OWNER}/${REPO}.git"
fi
# helper читает файл сам: значение токена не попадает в argv процесса git
git -c credential.helper= \
    -c "credential.helper=!f() { echo username=${OWNER}; echo \"password=\$(cat ${ROOT}/.ghtokenc)\"; }; f" \
    "$@" 2>&1 | sed -E 's#(https://)[^/@ ]+@github\.com#\1***@github.com#g'
exit "${PIPESTATUS[0]}"
