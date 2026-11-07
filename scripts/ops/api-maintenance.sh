#!/usr/bin/env bash
# Source from a deployment transaction with an EXIT trap already installed.
# Requires loading_root, loading_runtime and loading_id; never source .env here.
loading_guard_owned=0
loading_frozen_pid=
loading_guard_file=$loading_root/.api-maintenance
loading_guard_token=$loading_id:$$
loading_api_connections() {
 ss -Htn state established '( sport = :4000 or dport = :4000 )'
}
loading_api_quiet() {
 loading_socket_snapshot=$(loading_api_connections) || return 1
 test -z "$loading_socket_snapshot"
}
loading_guard_begin() {
 # Do not take over another operator's maintenance window.
 (set -o noclobber; umask 022; printf '%s\n' "$loading_guard_token" > "$loading_guard_file")
 loading_guard_owned=1
 test "$(curl --max-time 15 -sS -o /dev/null -w '%{http_code}' https://plusplus7.com/api/session)" = 503
 test "$(curl --max-time 15 -sS -X POST -o /dev/null -w '%{http_code}' https://plusplus7.com/api/publish)" = 503
 loading_quiet=0
 for loading_attempt in $(seq 1 30); do
  if loading_api_quiet; then loading_quiet=$((loading_quiet+1)); else loading_quiet=0; fi
  if test "$loading_quiet" -ge 2; then break; fi
  sleep 1
 done
 test "$loading_quiet" -ge 2
 loading_stop_api
}
loading_stop_api() {
 test "$(systemctl show cirno11-api.service --property WatchdogUSec --value)" = 0
 test "$(systemctl show cirno11-api.service --property RuntimeMaxUSec --value)" = infinity
 loading_pid=$(systemctl show cirno11-api.service --property MainPID --value)
 case "$loading_pid" in ''|0) printf '%s\n' 'No active API PID' >&2; return 1;; esac
 test "$(readlink -f "/proc/$loading_pid/cwd")" = "$loading_root/app"
 kill -STOP "$loading_pid"
 loading_frozen_pid=$loading_pid
 # STOP is asynchronous: wait until kernel confirms stopped, then recheck sockets.
 for loading_attempt in $(seq 1 20); do
  if awk '$1=="State:" {exit $2!="T"}' "/proc/$loading_pid/status"; then break; fi
  sleep 0.1
 done
 awk '$1=="State:" {exit $2!="T"}' "/proc/$loading_pid/status"
 loading_api_quiet
 "$loading_runtime" -e 'const fs=require("fs");const d=JSON.parse(fs.readFileSync(process.argv[1]));if(d.job.state==="pending")throw Error("Pending publish: resume API and drain; transaction refused")' "$loading_root/releases/.publish/state.json"
 printf 'API isolated and stopped at PID %s; no upstream sockets or pending publish\n' "$loading_pid"
}
loading_api_healthy() {
 curl --max-time 5 -fsS http://127.0.0.1:4000/api/session >/dev/null
 systemctl is-active --quiet cirno11-api.service
}
loading_wait_api() {
 for loading_attempt in $(seq 1 35); do
  if loading_api_healthy 2>/dev/null; then return 0; fi
  sleep 1
 done
 return 1
}
loading_guard_end() {
 test "$loading_guard_owned" = 1
 test "$(cat "$loading_guard_file")" = "$loading_guard_token"
 loading_api_healthy
 rm "$loading_guard_file"
 if ! loading_public_status=$(curl --max-time 15 -sS -o /dev/null -w '%{http_code}' https://plusplus7.com/api/session) || test "$loading_public_status" != 200; then
  # A failed public probe must re-close ingress before any recovery/state change.
  (set -o noclobber; umask 022; printf '%s\n' "$loading_guard_token" > "$loading_guard_file") || true
  printf '%s\n' 'Public API reopening failed; maintenance guard restored' >&2
  return 1
 fi
 loading_guard_owned=0
}
loading_resume_frozen() {
 if test -n "$loading_frozen_pid" && test -e "/proc/$loading_frozen_pid/status"; then
  kill -CONT "$loading_frozen_pid"
 fi
 loading_frozen_pid=
}
loading_kill_frozen() {
 test -n "$loading_frozen_pid"
 kill -KILL "$loading_frozen_pid"
 loading_frozen_pid=
}
