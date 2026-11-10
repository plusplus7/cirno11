#!/usr/bin/env python3
"""Read-only target inventory. Exit 1 on blockers; no secrets/environment dump.

Run only after separate SSH authorization. A green report is limited to runtime,
directory and cgroup checks; it does not authorize enabling public submissions.
"""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import platform
import re
import stat
import subprocess
import sys


def inventory(data_root, node, pid):
    libc = platform.libc_ver()
    try:
        # libc_ver scans this interpreter's ELF strings and can report an old
        # symbol version (observed2.3.4 on glibc2.28). Query the running libc.
        name, version = os.confstr('CS_GNU_LIBC_VERSION').split()
        if name == 'glibc':
            libc = (name, version)
    except (AttributeError, KeyError, OSError, ValueError):
        pass
    report = {'ready': False, 'platform': platform.platform(), 'architecture': platform.machine(), 'libc': libc, 'blockers': []}
    blockers = report['blockers']
    if platform.system() != 'Linux':
        blockers.append('linux-target-required')
    try:
        result = subprocess.run([node, '-p', 'JSON.stringify({version:process.version,abi:process.versions.modules,platform:process.platform,arch:process.arch})'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=5, universal_newlines=True, check=True)
        runtime = json.loads(result.stdout)
        if not isinstance(runtime, dict):
            raise ValueError('invalid runtime inventory')
        report['runtime'] = runtime
        # Chosen production support: stable Node 22 >=22.12, or stable Node 24.
        # A version print is NOT proof that the locked SQLite binary loads.
        version = re.fullmatch(r'v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)', str(runtime.get('version', '')))
        release = tuple(int(part) for part in version.groups()) if version else ()
        if not release or not (release[0] == 24 or (release[0] == 22 and release >= (22, 12, 0))):
            blockers.append('runtime-version-unsupported')
        if runtime.get('platform') != 'linux':
            blockers.append('runtime-platform-unsupported')
        native_arch = {'x86_64': 'x64', 'amd64': 'x64', 'aarch64': 'arm64', 'arm64': 'arm64'}.get(platform.machine().lower())
        if native_arch is None or runtime.get('arch') != native_arch:
            blockers.append('runtime-architecture-mismatch')
        if not re.fullmatch(r'[1-9][0-9]*', str(runtime.get('abi', ''))):
            blockers.append('runtime-abi-unavailable')
    except (OSError, subprocess.SubprocessError, ValueError):
        blockers.append('runtime-unavailable')
    root = Path(data_root)
    try:
        info = root.lstat()
        if not stat.S_ISDIR(info.st_mode) or stat.S_IMODE(info.st_mode) != 0o700:
            blockers.append('data-root-must-be-real-directory-mode-0700')
        fs = os.statvfs(str(root))
        report['storage'] = {'availableBytes': fs.f_bavail * fs.f_frsize, 'availableInodes': fs.f_favail, 'uid': info.st_uid, 'gid': info.st_gid}
        if fs.f_bavail * fs.f_frsize < 536870912:
            blockers.append('less-than-512MiB-free')
        if fs.f_favail < 1024:
            blockers.append('insufficient-inodes')
    except OSError:
        blockers.append('data-root-unavailable')
    if pid is None:
        blockers.append('running-service-pid-required')
    else:
        try:
            if pid <= 1:
                raise ValueError('invalid pid')
            spec = importlib.util.spec_from_file_location('resource_gate', str(Path(__file__).with_name('guestbook-resources.py')))
            gate = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(gate)
            proc = Path('/proc') / str(pid)
            report['resources'] = gate.verify_resources((proc / 'cgroup').read_text(), Path('/proc/self/mountinfo').read_text())
            status = (proc / 'status').read_text()
            uid_line = next(line for line in status.splitlines() if line.startswith('Uid:'))
            uid = int(uid_line.split()[1])
            if uid == 0:
                blockers.append('service-must-not-run-as-root')
            if 'storage' in report and uid != report['storage']['uid']:
                blockers.append('service-data-owner-mismatch')
            report['serviceUid'] = uid
        except (OSError, ValueError, IndexError, StopIteration):
            blockers.append('running-service-kernel-limits-unverified')
    report['ready'] = not blockers
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data-root', default='/var/lib/cirno11-guestbook')
    parser.add_argument('--node', default='/opt/cirno11-guestbook/node/bin/node')
    parser.add_argument('--pid', type=int)
    args = parser.parse_args()
    result = inventory(args.data_root, args.node, args.pid)
    print(json.dumps(result, sort_keys=True))
    return 0 if result['ready'] else 1


if __name__ == '__main__':
    sys.exit(main())
