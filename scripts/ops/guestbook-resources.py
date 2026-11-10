#!/usr/bin/env python3
"""Fail-closed kernel resource gate and narrow root prestart (Python 3.6+).

Run inside the service cgroup. Default is read-only. Root-only enforce tightens
only this exact unit v1 memsw limit. v1 policy bounds
RAM+swap together; v2 policy bounds RAM with zero swap. Neither is live evidence
until executed on the real target. No environment-supplied fixtures accepted.
"""
import json
import os
from pathlib import Path
import sys

MEMORY_BYTES = 134217728


def positive(value, ceiling):
    number = int(value)
    if number <= 0 or number > ceiling:
        raise ValueError('resource outside budget')
    return number


def unescape_mount(value):
    for escaped, plain in [('\\040', ' '), ('\\011', '\t'), ('\\012', '\n'), ('\\134', '\\')]:
        value = value.replace(escaped, plain)
    return value


def controller_directories(cgroup_text, mountinfo_text):
    groups = {}
    for line in cgroup_text.splitlines():
        _, controllers, relative = line.split(':', 2)
        for controller in controllers.split(','):
            groups[controller] = relative
    mounts = []
    for line in mountinfo_text.splitlines():
        before, after = line.split(' - ', 1)
        fields, fs = before.split(), after.split()
        mounts.append((unescape_mount(fields[3]), Path(unescape_mount(fields[4])), fs[0], fs[2].split(',')))

    def directory(controller, version):
        relative = groups.get(controller)
        if relative is None:
            raise ValueError('missing controller')
        for root, mount, kind, options in mounts:
            if kind != version or (version == 'cgroup' and controller not in options):
                continue
            root_path, group_path = Path(root), Path(relative)
            # A cgroup namespace may expose a subtree mount; never traverse out.
            try:
                suffix = group_path.relative_to(root_path)
            except ValueError:
                continue
            if '..' in suffix.parts:
                raise ValueError('invalid cgroup path')
            return mount / suffix
        raise ValueError('missing controller mount')

    return groups, directory


def read(path, name):
    return (path / name).read_text().strip()


def enforce_v1_combined(cgroup_text, mountinfo_text):
    groups, directory = controller_directories(cgroup_text, mountinfo_text)
    # Only the controller this privileged helper may write must name our unit.
    # Legacy systemd leaves unrelated freezer/cpuset/net_cls controllers at '/'.
    owned_path = groups.get('' if '' in groups else 'memory', '')
    if not owned_path or Path(owned_path).name != 'cirno11-guestbook.service' or '..' in Path(owned_path).parts:
        raise ValueError('root helper must run inside its exact guestbook unit')
    if '' in groups:
        return  # systemd sets v2 controls; verification follows in main.
    path = directory('memory', 'cgroup')
    memory = positive(read(path, 'memory.limit_in_bytes'), MEMORY_BYTES)
    if read(path, 'memory.use_hierarchy') != '1':
        raise ValueError('hierarchical memory accounting required')
    combined = int(read(path, 'memory.memsw.limit_in_bytes'))
    if combined <= 0 or combined < memory:
        raise ValueError('invalid combined cap')
    if combined > MEMORY_BYTES:
        # Only tighten this unit; no parent/sibling/global controller changes.
        (path / 'memory.memsw.limit_in_bytes').write_text(str(MEMORY_BYTES))
    positive(read(path, 'memory.memsw.limit_in_bytes'), MEMORY_BYTES)


def verify_resources(cgroup_text, mountinfo_text):
    groups, directory = controller_directories(cgroup_text, mountinfo_text)
    if '' in groups:
        path = directory('', 'cgroup2')
        memory = positive(read(path, 'memory.max'), MEMORY_BYTES)
        if read(path, 'memory.swap.max') != '0':
            raise ValueError('swap is not disabled')
        quota, period = read(path, 'cpu.max').split()
        tasks = positive(read(path, 'pids.max'), 32)
        mode = 'v2-no-swap'
    else:
        memory_path = directory('memory', 'cgroup')
        memory = positive(read(memory_path, 'memory.limit_in_bytes'), MEMORY_BYTES)
        combined = positive(read(memory_path, 'memory.memsw.limit_in_bytes'), MEMORY_BYTES)
        if combined < memory or read(memory_path, 'memory.use_hierarchy') != '1':
            raise ValueError('memory hierarchy/combined policy unavailable')
        cpu_path = directory('cpu', 'cgroup')
        quota, period = read(cpu_path, 'cpu.cfs_quota_us'), read(cpu_path, 'cpu.cfs_period_us')
        tasks = positive(read(directory('pids', 'cgroup'), 'pids.max'), 32)
        mode = 'v1-memory-swap-combined'
    quota, period = int(quota), int(period)
    if quota <= 0 or period <= 0 or quota * 4 > period:
        raise ValueError('CPU limit is absent or exceeds 25 percent')
    return {'ready': True, 'mode': mode, 'memoryBytes': memory, 'cpuQuota': quota, 'cpuPeriod': period, 'tasks': tasks}


def main():
    try:
        cgroups = Path('/proc/self/cgroup').read_text()
        mounts = Path('/proc/self/mountinfo').read_text()
        if len(sys.argv) > 1:
            if sys.argv[1:] != ['enforce'] or os.geteuid() != 0:
                raise ValueError('enforce requires root and no other arguments')
            enforce_v1_combined(cgroups, mounts)
        result = verify_resources(cgroups, mounts)
    except (OSError, ValueError, IndexError):
        print(json.dumps({'ready': False, 'reason': 'kernel-resource-limits-unverified'}))
        return 1
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == '__main__':
    sys.exit(main())
