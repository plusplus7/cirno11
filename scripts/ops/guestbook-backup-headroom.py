#!/usr/bin/env python3
"""Read-only online-backup start gate. Service128MiB+backup128MiB permits
256MiB aggregate; require128MiB for backup plus256MiB host memory headroom.
The actual backup/restore flock lives in the atomic SQLite snapshot CLI.
"""
import json
import os
from pathlib import Path
import subprocess
import sys


def ready(meminfo, free_bytes, diagnostics_state):
    try:
        rows = [line.split() for line in meminfo.splitlines() if line.startswith('MemAvailable:')]
        available = int(rows[0][1]) if len(rows) == 1 and rows[0][2] == 'kB' else 0
        return available >= 393216 and free_bytes >= 671088640 and diagnostics_state in ('inactive', 'failed')
    except (IndexError, ValueError):
        return False


def main():
    passed = False
    try:
        fs = os.statvfs('/var/lib/cirno11-guestbook')
        state = subprocess.check_output(['systemctl', 'show', 'traffic-diagnostics.service', '-p', 'ActiveState', '--value'], stderr=subprocess.DEVNULL, timeout=5).decode().strip()
        passed = ready(Path('/proc/meminfo').read_text(), fs.f_bavail * fs.f_frsize, state)
    except (OSError, ValueError, subprocess.SubprocessError):
        pass
    print(json.dumps({'ready': passed, 'reason': None if passed else 'online-backup-headroom-unavailable'}))
    return 0 if passed else 1


if __name__ == '__main__':
    sys.exit(main())
