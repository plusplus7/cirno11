#!/usr/bin/env bash
set -euo pipefail
loading_root=/var/www/cirno11
loading_id=20261107-loading-144402-dirty
loading_stage=$loading_root/staging/$loading_id
loading_backup=$loading_root/backups/$loading_id
loading_oldapp=$loading_root/app-before-$loading_id
loading_runtime=$loading_root/node-v22.12.0-linux-x64/bin/node
loading_target=$(cat "$loading_backup/previous-release.txt")
test "$(readlink -f "$loading_root/current")" = "$loading_root/releases/$loading_id"
test -d "$loading_oldapp"
test ! -e "$loading_stage/app-rolledback"
source "$loading_stage/ops/api-maintenance.sh"
loading_rollback_started=0
rollback_cleanup() {
 loading_status=$?
 trap - EXIT
 if test "$loading_rollback_started" = 0; then loading_resume_frozen; fi
 if test "$loading_status" != 0; then
  if test "$loading_rollback_started" = 0 && loading_wait_api; then loading_guard_end; else printf '%s\n' 'Rollback incomplete: API maintenance flag retained; operator recovery required' >&2; fi
 fi
 exit "$loading_status"
}
trap rollback_cleanup EXIT
loading_guard_begin
loading_rollback_started=1
ln -s "$loading_target" "$loading_root/current.rollback-loading"
mv -Tf "$loading_root/current.rollback-loading" "$loading_root/current"
mv "$loading_root/app" "$loading_stage/app-rolledback"
mv "$loading_oldapp" "$loading_root/app"
cp -p "$loading_backup/publish-state.json" "$loading_root/releases/.publish/state.loading-restore"
mv -f "$loading_root/releases/.publish/state.loading-restore" "$loading_root/releases/.publish/state.json"
loading_kill_frozen
for loading_attempt in $(seq 1 35); do
 if curl --max-time 5 -fsS http://127.0.0.1:4000/api/session >/dev/null 2>&1; then break; fi
 sleep 1
done
curl --max-time 5 -fsS http://127.0.0.1:4000/api/session
systemctl is-active cirno11-api.service
test "$(readlink -f "$loading_root/current")" = "$loading_target"
loading_live_pid=$(systemctl show cirno11-api.service --property MainPID --value)
test "$(readlink -f "/proc/$loading_live_pid/cwd")" = "$loading_root/app"
ss -H -ltn 'sport = :4000' | awk '$4!="127.0.0.1:4000" {exit 1} END {if(NR!=1)exit 1}'
loading_guard_end
trap - EXIT
printf 'Application/static/state restored to %s; nginx config requires separate privileged rollback if needed.\n' "$loading_target"
