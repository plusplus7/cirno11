#!/usr/bin/env bash
set -euo pipefail
loading_root=/var/www/cirno11
loading_id=20261107-loading-144402-dirty
loading_stage=$loading_root/staging/$loading_id
loading_candidate=$loading_stage/app-candidate
loading_release=$loading_root/releases/$loading_id
loading_backup=$loading_root/backups/$loading_id
loading_oldapp=$loading_root/app-before-$loading_id
loading_runtime=$loading_root/node-v22.12.0-linux-x64/bin/node
export PATH="$loading_root/node-v22.12.0-linux-x64/bin:$PATH"
test -f "$loading_stage/READY_FOR_NGINX"
test -f "$loading_stage/ROOT_NGINX_VERIFIED.json"
test "$(sha256sum /etc/nginx/nginx.conf | cut -d' ' -f1)" = 4e3e4cf2ea4903cbb4981b9af0de24bb161cfe45f9836fdd174b93ff6614a299
test "$(readlink -f "$loading_root/current")" = "$loading_root/releases/20261106-carriage-095200-dirty"
test ! -e "$loading_release"
test ! -e "$loading_oldapp"
test ! -e "$loading_stage/app-failed"
source "$loading_stage/ops/api-maintenance.sh"
loading_moved_old=0
loading_moved_new=0
loading_pointer_changed=0
loading_restart_started=0
rollback_app() {
 loading_status=$?
 trap - EXIT
 if test "$loading_status" != 0; then
  set -e
  if test "$loading_moved_old" = 1; then
   printf '%s\n' 'Cutover failed: restoring previous application/static/publish state while API remains guarded' >&2
   if test "$loading_restart_started" = 1; then loading_stop_api; fi
   if test "$loading_pointer_changed" = 1; then
    ln -s "$(cat "$loading_backup/previous-release.txt")" "$loading_root/current.rollback-loading"
    mv -Tf "$loading_root/current.rollback-loading" "$loading_root/current"
   fi
   if test "$loading_moved_new" = 1; then mv "$loading_root/app" "$loading_stage/app-failed"; fi
   mv "$loading_oldapp" "$loading_root/app"
   cp -p "$loading_backup/publish-state.json" "$loading_root/releases/.publish/state.loading-restore"
   mv -f "$loading_root/releases/.publish/state.loading-restore" "$loading_root/releases/.publish/state.json"
   if test "$loading_restart_started" = 1; then loading_kill_frozen; loading_wait_api; else loading_resume_frozen; fi
   touch "$loading_stage/APP_ROLLBACK_OCCURRED"
  else
   loading_resume_frozen
  fi
  if test "$loading_guard_owned" = 1; then
   if loading_wait_api; then loading_guard_end; else printf '%s\n' 'API unhealthy: maintenance flag retained; operator recovery required' >&2; fi
  fi
 fi
 exit "$loading_status"
}
trap rollback_app EXIT
loading_guard_begin
# Snapshot only after ingress exclusion, socket drain, SIGSTOP and pending check.
mkdir -p "$loading_backup"
readlink -f "$loading_root/current" > "$loading_backup/previous-release.txt"
cp -p "$loading_root/releases/.publish/state.json" "$loading_backup/publish-state.json"
systemctl cat cirno11-api.service > "$loading_backup/api-service.txt"
cd "$loading_candidate"
"$loading_runtime" --import tsx -e 'import("./src/server/publish/publishService.ts").then(async({verifyRelease})=>{await verifyRelease("./dist");await verifyRelease("/var/www/cirno11/current");console.log("candidate and static rollback verified")})'
"$loading_runtime" ../compare.mjs
"$loading_runtime" -e 'const fs=require("fs");const d=JSON.parse(fs.readFileSync("/var/www/cirno11/releases/.publish/state.json"));if(d.job.state==="pending")throw Error("Publish pending; no cutover")'
mkdir "$loading_release"
cp -a dist/. "$loading_release/"
# Content comparison proves no withdrawals; retain only hashed/static assets for old tabs.
# Never carry previous data/ or generated/ trees into the candidate.
cp -an "$loading_root/current/static/." "$loading_release/static/"
"$loading_runtime" --input-type=module - "$loading_stage" "$loading_release" "$loading_id" <<'JS'
import fs from 'node:fs/promises';
const [stage,release,id]=process.argv.slice(2);const meta=JSON.parse(await fs.readFile(stage+'/candidate-metadata.json','utf8'));
await fs.writeFile(release+'/.verified.json',JSON.stringify({version:1,id,verifiedAt:new Date().toISOString()},null,2)+'\n');
await fs.writeFile(release+'/.deployment.json',JSON.stringify({...meta,staticCarryForward:'previous static only; no data/generated; content unchanged',deployedAt:new Date().toISOString()},null,2)+'\n');
JS
"$loading_runtime" --import tsx -e 'import("./src/server/publish/publishService.ts").then(({verifyRelease})=>verifyRelease("/var/www/cirno11/releases/20261107-loading-144402-dirty"))'
# Stop only the previously recorded candidate process after verifying its cwd.
loading_candidate_pid=$(cat "$loading_stage/candidate-api.pid")
if test -e "/proc/$loading_candidate_pid/cwd"; then
 test "$(readlink -f "/proc/$loading_candidate_pid/cwd")" = "$loading_candidate"
 kill -TERM "$loading_candidate_pid"
fi
mv "$loading_root/app" "$loading_oldapp"
loading_moved_old=1
mv "$loading_candidate" "$loading_root/app"
loading_moved_new=1
ln -s "$loading_release" "$loading_root/current.loading-next"
mv -Tf "$loading_root/current.loading-next" "$loading_root/current"
loading_pointer_changed=1
"$loading_runtime" --input-type=module - "$loading_root" "$loading_id" <<'JS'
import fs from 'node:fs/promises';
const [root,id]=process.argv.slice(2);const filename=root+'/releases/.publish/state.json';const d=JSON.parse(await fs.readFile(filename,'utf8'));
if(d.job.state==='pending')throw Error('Publish started during cutover');
const now=new Date().toISOString();d.activeReleaseId=id;
d.releases=[{id,createdAt:now,verified:true,active:true},...d.releases.filter(r=>r.id!==id).map(r=>({...r,active:false}))];
d.job={id,state:'succeeded',startedAt:now,finishedAt:now,releaseId:id,releasePath:root+'/releases/'+id,log:'Verified loading optimization deployment; genuine production content and private server cover cache retained.\n'};
await fs.writeFile(filename+'.loading-next',JSON.stringify(d,null,2)+'\n');await fs.rename(filename+'.loading-next',filename);
JS
loading_restart_started=1
loading_kill_frozen
for loading_attempt in $(seq 1 35); do
 if curl --max-time 5 -fsS http://127.0.0.1:4000/api/session >/dev/null 2>&1; then break; fi
 sleep 1
done
curl --max-time 5 -fsS http://127.0.0.1:4000/api/session
systemctl is-active cirno11-api.service
ss -ltnp | grep ':4000'
test -z "$(ss -ltnp | grep ':4010' || true)"
test "$(readlink -f "$loading_root/current")" = "$loading_release"
cd "$loading_root/app"
NODE_ENV=production "$loading_runtime" --import tsx --input-type=module - <<'JS'
import { loadConfig } from './src/server/config/env.ts';
const base = 'http://127.0.0.1:4000/api/';
const login = await fetch(base + 'login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ password: loadConfig().adminPassword }),
  signal: AbortSignal.timeout(5000),
});
if (login.status !== 200) throw Error('Active API login failed');
const cookie = login.headers.get('set-cookie')?.split(';', 1)[0];
const csrf = (await login.json()).data?.csrfToken;
if (!cookie?.startsWith('cirno11_session=') || !csrf) throw Error('Active API login response invalid');
try {
  for (const [route, authenticated] of [['carriage-map', false], ['carriage-map', true], ['releases', true]]) {
    const r = await fetch(base + route, {
      headers: authenticated ? { Cookie: cookie } : {},
      signal: AbortSignal.timeout(5000),
    });
    const body = await r.json();
    if (r.status !== (authenticated ? 200 : 401)) throw Error('Active API check failed: ' + route);
    if (route === 'releases' && body.data.activeReleaseId !== '20261107-loading-144402-dirty') throw Error('Active release state mismatch');
    console.log(JSON.stringify({ route, authenticated, status: r.status, placements: body.data?.placements?.length, activeReleaseId: body.data?.activeReleaseId }));
  }
} finally {
  const logout = await fetch(base + 'logout', {
    method: 'POST',
    headers: { Cookie: cookie, 'X-CSRF-Token': csrf },
    signal: AbortSignal.timeout(5000),
  });
  if (logout.status !== 200) throw Error('Active API logout failed');
}
JS
loading_live_pid=$(systemctl show cirno11-api.service --property MainPID --value)
test "$(readlink -f "/proc/$loading_live_pid/cwd")" = "$loading_root/app"
ss -H -ltn 'sport = :4000' | awk '$4!="127.0.0.1:4000" {exit 1} END {if(NR!=1)exit 1}'
loading_guard_end
loading_moved_old=0
trap - EXIT
printf 'Activated %s; application rollback %s\n' "$loading_release" "$loading_oldapp"
