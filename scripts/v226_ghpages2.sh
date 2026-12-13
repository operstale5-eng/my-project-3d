#!/bin/bash
# v226_ghpages2.sh — gh-pages через git worktree (изолированно, без
# риска подхватить рабочие файлы проекта). Стенд: index/zvuki/postroyki/sounds.
set -euo pipefail
cd /home/z/my-project
SRC=/tmp/ghpages_v226
WT=/tmp/wt_ghpages
OUT=gh-pages-out

rm -rf "$WT"
git worktree add --detach "$WT" main
cd "$WT"
git checkout --orphan gh-pages
git rm -rq --cached . 2>/dev/null || true
# в worktree нет ничего лишнего — просто чистим всё и кладём стенд
find . -mindepth 1 -not -path './.git*' -delete 2>/dev/null || true
cp -r "$SRC/." .
git add -A
git -c user.email=z@container -c user.name="Z User" commit -qm "gh-pages: каталоги v225 (звук 37+история, постройки 20) — стенд v224_site_build"
git push -q -f origin gh-pages
echo PUSHED
