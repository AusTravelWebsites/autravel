#!/bin/bash
# autravel (all tenants) deploy (syd1, 29 Nov 2026). Usage, as root:  site-deploy autravel
#
# Runs as autravelapp (site-deploy does that), never as root: this folder belongs to the user the website runs as.
# Builds into .next-build while the live site keeps serving .next, swaps the new build in, restarts autravel@3001, autravel@3100, autravel@3101
# (through /usr/local/sbin/site-restart, which lets autravelapp restart only its own units), checks the site, and puts the
# previous build back if the check fails. Nothing is committed: other sessions may have uncommitted work here.
# # Log: /var/www/autravel/logs/deploy.log
set -euo pipefail
if [ "$(id -u)" -eq 0 ]; then echo "Do not run this as root. Deploy with:  site-deploy autravel" >&2; exit 1; fi
cd /var/www/autravel
export PATH=/opt/node-v22.23.4/bin:/usr/bin:/bin
mkdir -p logs
LOG=/var/www/autravel/logs/deploy.log
say() { echo "[$(date '+%F %T')] $*" | tee -a "$LOG"; }
UNITS=(autravel@3001 autravel@3100 autravel@3101)
CHECKS=('3001|/api/health/|localhost' '3100|/api/health/|localhost' '3101|/api/health/|localhost')

ok() {   # every check URL answers 200 (up to 60 s)
  local c port path host
  for c in "${CHECKS[@]}"; do
    IFS='|' read -r port path host <<< "$c"
    for i in $(seq 1 30); do
      [ "$(curl -s -o /dev/null -m 15 -w '%{http_code}' -H "Host: $host" "http://127.0.0.1:$port$path")" = 200 ] && continue 2
      sleep 2
    done
    say "check failed: $host $path on :$port"; return 1
  done
}
restart_all() {   # one at a time; with several instances the relay keeps serving from the others
  local u
  for u in "${UNITS[@]}"; do sudo -n /usr/local/sbin/site-restart "$u" || return 1; sleep 3; done
}

say "build start (live site untouched)"
cp -p tsconfig.json logs/tsconfig-prebuild.json
rm -rf -- .next-build
if ! NEXT_DIST_DIR=.next-build npm run build >> "$LOG" 2>&1; then
  cp -p logs/tsconfig-prebuild.json tsconfig.json
  tail -40 "$LOG"; say "BUILD FAILED: live site untouched"; exit 1
fi
# next build adds the build folder's types to tsconfig.json; keep the file as it was
cmp -s logs/tsconfig-prebuild.json tsconfig.json || { cp -p logs/tsconfig-prebuild.json tsconfig.json; say "build rewrote tsconfig.json: restored"; }
test -s .next-build/BUILD_ID || { say "no BUILD_ID: live site untouched"; exit 1; }

say "swap in"
[ -d .next/cache ] && { rm -rf -- .next-build/cache; mv .next/cache .next-build/cache; }
rm -rf -- .next-prev
[ -d .next ] && mv .next .next-prev
mv .next-build .next
if ! restart_all; then
  say "restart failed: putting the previous build back"
  mv .next ".next-failed-$(date +%Y%m%d-%H%M%S)"
  mv .next-prev .next
  restart_all || say "restart of the previous build FAILED too"
  ok && say "previous build back and answering" || say "PREVIOUS BUILD ALSO FAILING: look now"
  exit 1
fi

if ok; then
  say "DEPLOY OK (previous build kept in .next-prev)"
else
  say "new build failed its check: putting the previous build back"
  mv .next ".next-failed-$(date +%Y%m%d-%H%M%S)"
  mv .next-prev .next
  restart_all || say "restart of the previous build FAILED too"
  ok && say "previous build back and answering" || say "PREVIOUS BUILD ALSO FAILING: look now"
  exit 1
fi
