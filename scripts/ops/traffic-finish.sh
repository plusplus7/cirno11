#!/bin/bash
# Root operator only: validate dedicated rotation, then enable hourly scheduling.
(
set -euo pipefail
umask 077
traffic_stage=preflight
traffic_enable_requested=false
traffic_debug='not-created'
trap 'printf "finishFailed=true stage=%s timerEnableRequested=%s debugLog=%s\n" "$traffic_stage" "$traffic_enable_requested" "$traffic_debug" >&2' ERR
[[ $EUID -eq 0 ]]
traffic_log=/var/log/nginx/cirno11-access.log
traffic_archive="$traffic_log-$(date +%Y%m%d).gz"
traffic_marker=/var/www/cirno11/owner/traffic/collection-started-at
for traffic_file in /etc/logrotate.d/cirno11-traffic /etc/logrotate.d/nginx /etc/nginx/nginx.conf /usr/local/libexec/cirno11/traffic-operator.py; do
    [[ -f "$traffic_file" && ! -L "$traffic_file" && $(stat -c %u "$traffic_file") -eq 0 ]]
    [[ $(( 8#$(stat -c %a "$traffic_file") & 8#022 )) -eq 0 ]]
done
printf '%s\n' \
 'f0d752078b58db9fd8dc5b2b10331ede756f12cced29207aa44cd22975dfaca0  /etc/logrotate.d/cirno11-traffic' \
 '5a1b8309782c3ce016d2b29410dd47a6c678cca8590bac06e6bde39e4b10de3d  /usr/local/libexec/cirno11/traffic-operator.py' \
 '193faf746501e7e67055684aec8632df31e1789da88ec25f9eff7471fc1985ab  /etc/logrotate.d/nginx' \
 '5ebf8c1a235f2d111bd70c229eb5c3fca782f6e3bad350388b29b15f28957778  /etc/nginx/nginx.conf' | sha256sum -c -
[[ $(systemctl is-enabled traffic-diagnostics.timer) == disabled ]]
[[ $(systemctl show traffic-diagnostics.timer -p ActiveState --value) == inactive ]]
[[ $(systemctl show traffic-diagnostics.service -p ActiveState --value) == inactive ]]
traffic_debug=$(mktemp /root/traffic-rotation-debug.XXXXXX)
traffic_stage=rotation-debug
logrotate --debug /etc/logrotate.conf >"$traffic_debug" 2>&1
[[ ! -e "$traffic_archive" && ! -L "$traffic_archive" && ! -e "${traffic_archive%.gz}" && ! -L "${traffic_archive%.gz}" ]]
[[ -f "$traffic_log" && ! -L "$traffic_log" && $(stat -c %h "$traffic_log") -eq 1 ]]
runuser -u admin -- test -r "$traffic_log"
traffic_old_inode=$(stat -c %i "$traffic_log")
traffic_old_bytes=$(stat -c %s "$traffic_log")
traffic_marker_before=$(sha256sum "$traffic_marker" | cut -d' ' -f1)
traffic_stage=dedicated-rotation
logrotate --force /etc/logrotate.d/cirno11-traffic
sleep 1
curl --max-time 10 -fsS -o /dev/null https://plusplus7.com/
traffic_stage=rotation-validation
[[ -f "$traffic_log" && ! -L "$traffic_log" && $(stat -c %h "$traffic_log") -eq 1 ]]
[[ -f "$traffic_archive" && ! -L "$traffic_archive" && $(stat -c %h "$traffic_archive") -eq 1 ]]
runuser -u admin -- test -r "$traffic_log"
runuser -u admin -- gzip -t "$traffic_archive"
[[ $(stat -c %i "$traffic_log") != "$traffic_old_inode" && $(stat -c %s "$traffic_log") -gt 0 ]]
traffic_archived_bytes=$(runuser -u admin -- gzip -cd "$traffic_archive" | wc -c)
[[ $traffic_archived_bytes -ge $traffic_old_bytes ]]
[[ $(sha256sum "$traffic_marker" | cut -d' ' -f1) == "$traffic_marker_before" ]]
traffic_stage=enable-timer
traffic_enable_requested=true
systemctl enable --now traffic-diagnostics.timer
[[ $(systemctl is-enabled traffic-diagnostics.timer) == enabled ]]
[[ $(systemctl show traffic-diagnostics.timer -p ActiveState --value) == active ]]
printf 'rotationVerified=true oldBytes=%s archivedBytes=%s activeBytes=%s markerUnchanged=true timerEnabled=true debugLog=%s\n' "$traffic_old_bytes" "$traffic_archived_bytes" "$(stat -c %s "$traffic_log")" "$traffic_debug"
systemctl list-timers --all traffic-diagnostics.timer
systemctl show traffic-diagnostics.timer -p ActiveState -p UnitFileState -p NextElapseUSecRealtime -p LastTriggerUSec
)
