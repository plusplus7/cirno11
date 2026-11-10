#!/usr/bin/env python3
"""Fail-closed resource guard for the private, disposable diagnostics cgroup.

Compatible with Python 3.6 / systemd 239. Strict zero-swap is the default.
Explicit legacy compatibility bounds aggregate RAM+swap instead; it does not
claim that swap is disabled.
No service manager or configuration changes are made. `enforce` only writes this service's cgroup.
"""
import argparse
import json
import os
import pathlib
import re
import sys

MEMORY_BYTES = 128 * 1024 * 1024
CPU_PERIOD = 100000
CPU_QUOTA = 25000
SERVICE = 'traffic-diagnostics.service'
STRICT_NO_SWAP = 'strict-no-swap'
MEMORY_SWAP_COMBINED = 'memory-swap-combined'
DEFAULT_POLICY = STRICT_NO_SWAP

class UnsupportedRuntime(Exception):
    pass


def unescape_mount(value):
    return re.sub(r'\\([0-7]{3})', lambda match: chr(int(match.group(1), 8)), value)


def resolve(cgroup_text, mountinfo_text, platform_only=False):
    """Resolve own memory/CPU cgroups, including a container mount namespace."""
    groups = {}
    for line in cgroup_text.splitlines():
        parts = line.split(':', 2)
        if len(parts) != 3:
            raise UnsupportedRuntime()
        for controller in parts[1].split(','):
            groups[controller] = parts[2]
    mounts = []
    for line in mountinfo_text.splitlines():
        before, marker, after = line.partition(' - ')
        if not marker:
            continue
        left, right = before.split(), after.split()
        if len(left) < 6 or len(right) < 3:
            continue
        mounts.append((right[0], unescape_mount(left[3]), unescape_mount(left[4]), right[2].split(',')))

    def mounted(kind, controller, group):
        matches = [m for m in mounts if m[0] == kind and (kind == 'cgroup2' or controller in m[3])]
        if len(matches) != 1 or not group.startswith('/') or '..' in group.split('/'):
            raise UnsupportedRuntime()
        _, root, mount, _ = matches[0]
        if root == '/':
            suffix = group.lstrip('/')
        elif group == root:
            suffix = ''
        elif group.startswith(root.rstrip('/') + '/'):
            suffix = group[len(root):].lstrip('/')
        elif group == '/':
            # A cgroup namespace presents its own group as / while mountinfo
            # may still name the host root of that particular mount.
            suffix = ''
        else:
            raise UnsupportedRuntime()
        return pathlib.Path(mount) / suffix

    if '' in groups and any(m[0] == 'cgroup2' for m in mounts):
        group = groups['']
        target = mounted('cgroup2', '', group)
        return {'version': 2, 'memory': target, 'cpu': target, 'servicePath': group}
    if 'memory' in groups and 'cpu' in groups:
        if groups['memory'] != groups['cpu'] and not platform_only:
            raise UnsupportedRuntime()
        return {'version': 1, 'memory': mounted('cgroup', 'memory', groups['memory']),
                'cpu': mounted('cgroup', 'cpu', groups['cpu']), 'servicePath': groups['memory'],
                'cpuServicePath': groups['cpu']}
    raise UnsupportedRuntime()


def current(platform_only=False):
    if sys.platform != 'linux':
        raise UnsupportedRuntime()
    try:
        return resolve(pathlib.Path('/proc/self/cgroup').read_text(), pathlib.Path('/proc/self/mountinfo').read_text(), platform_only=platform_only)
    except (OSError, ValueError):
        raise UnsupportedRuntime()


def platform_current():
    """Resolve controller paths independently for read-only host preflight."""
    return current(platform_only=True)


def read(path):
    try:
        if path.is_symlink():
            raise UnsupportedRuntime()
        return path.read_text().strip()
    except OSError:
        raise UnsupportedRuntime()


def number(path):
    try:
        value = int(read(path))
        if value < 0:
            raise ValueError()
        return value
    except ValueError:
        raise UnsupportedRuntime()


def key_values(path):
    try:
        return {line.split()[0]: int(line.split()[1]) for line in read(path).splitlines()}
    except (ValueError, IndexError):
        raise UnsupportedRuntime()


def validated_policy(policy=None):
    if policy is None:
        policy = os.environ.get('TRAFFIC_RESOURCE_POLICY', DEFAULT_POLICY)
    if not isinstance(policy, str) or policy not in (STRICT_NO_SWAP, MEMORY_SWAP_COMBINED):
        raise UnsupportedRuntime()
    return policy


def cpu_values(cgroup):
    cpu = cgroup['cpu']
    try:
        if cgroup['version'] == 1:
            quota = int(read(cpu / 'cpu.cfs_quota_us'))
            period = number(cpu / 'cpu.cfs_period_us')
            if quota != -1 and quota <= 0:
                raise UnsupportedRuntime()
            quota = None if quota == -1 else quota
        elif cgroup['version'] == 2:
            words = read(cpu / 'cpu.max').split()
            if len(words) != 2:
                raise UnsupportedRuntime()
            quota = None if words[0] == 'max' else int(words[0])
            period = int(words[1])
            if quota is not None and quota <= 0:
                raise UnsupportedRuntime()
        else:
            raise UnsupportedRuntime()
    except ValueError:
        raise UnsupportedRuntime()
    if period <= 0:
        raise UnsupportedRuntime()
    return quota, period


def numeric_limit(path):
    value = read(path)
    if value == 'max':
        return None
    return number(path)


def _features(cgroup):
    """Read supported controls/counters without requiring current caps."""
    memory = cgroup['memory']
    quota, period = cpu_values(cgroup)
    values = {'quota': quota, 'period': period}
    if cgroup['version'] == 1:
        values.update({
            'memory': number(memory / 'memory.limit_in_bytes'),
            'combined': number(memory / 'memory.memsw.limit_in_bytes'),
            'peak': number(memory / 'memory.max_usage_in_bytes'),
            'combinedPeak': number(memory / 'memory.memsw.max_usage_in_bytes'),
            'limitEvents': number(memory / 'memory.failcnt'),
        })
        # This is needed for descendant accounting, not a request to mutate
        # the login cgroup or any ancestor during platform preflight.
        if number(memory / 'memory.use_hierarchy') != 1:
            raise UnsupportedRuntime()
        counters = key_values(memory / 'memory.oom_control')
        if not {'oom_kill', 'oom_kill_disable'}.issubset(counters):
            raise UnsupportedRuntime()
        if any(value < 0 for value in counters.values()) or counters['oom_kill_disable'] not in (0, 1):
            raise UnsupportedRuntime()
        values['oomEvents'] = counters['oom_kill']
        values['oomDisabled'] = counters['oom_kill_disable']
    elif cgroup['version'] == 2:
        values.update({
            'memory': numeric_limit(memory / 'memory.max'),
            'swap': numeric_limit(memory / 'memory.swap.max'),
            'swapCurrent': number(memory / 'memory.swap.current'),
            'oomGroup': number(memory / 'memory.oom.group'),
            'peak': number(memory / 'memory.peak'),
        })
        counters = key_values(memory / 'memory.events')
        if not {'oom_kill', 'max'}.issubset(counters) or any(value < 0 for value in counters.values()):
            raise UnsupportedRuntime()
        if values['oomGroup'] not in (0, 1):
            raise UnsupportedRuntime()
        values['oomEvents'], values['limitEvents'] = counters['oom_kill'], counters['max']
    else:
        raise UnsupportedRuntime()
    return values


def platform_capable(cgroup, policy=None):
    """Read-only feature gate, distinct from actual service limit validation.

    Success returns True; unsupported policy/controllers/accounting raise
    UnsupportedRuntime. Root/login controller paths may differ and may be
    unlimited. No cgroup file or ancestor is written.
    """
    policy = validated_policy(policy)
    if cgroup['version'] == 1 and policy != MEMORY_SWAP_COMBINED:
        raise UnsupportedRuntime()
    _features(cgroup)
    return True


def _matching_paths(cgroup):
    if cgroup.get('cpuServicePath', cgroup['servicePath']) != cgroup['servicePath']:
        raise UnsupportedRuntime()


def _verify_values(cgroup, policy, values):
    _matching_paths(cgroup)
    if cgroup['version'] == 1:
        if policy != MEMORY_SWAP_COMBINED:
            raise UnsupportedRuntime()
        if not 0 < values['memory'] <= values['combined'] <= MEMORY_BYTES or values['oomDisabled'] != 0:
            raise UnsupportedRuntime()
    elif cgroup['version'] == 2:
        if values['memory'] is None or not 0 < values['memory'] <= MEMORY_BYTES:
            raise UnsupportedRuntime()
        # Stronger than combined: RAM bounded and no current/new swap.
        if values['swap'] != 0 or values['swapCurrent'] != 0 or values['oomGroup'] != 1:
            raise UnsupportedRuntime()
    else:
        raise UnsupportedRuntime()
    quota, period = values['quota'], values['period']
    if quota is None or quota * 4 > period:
        raise UnsupportedRuntime()
    return values['memory']


def verify(cgroup, policy=None):
    policy = validated_policy(policy)
    return _verify_values(cgroup, policy, _features(cgroup))


def _service_scope(cgroup):
    _matching_paths(cgroup)
    group = cgroup['servicePath']
    if not isinstance(group, str) or not group.startswith('/'):
        raise UnsupportedRuntime()
    parts = group.split('/')[1:]
    if not parts or any(part in ('', '.', '..') for part in parts) or parts[-1] != SERVICE:
        raise UnsupportedRuntime()
    for controller in ('memory', 'cpu'):
        path = cgroup[controller]
        if path.name != SERVICE or path.is_symlink() or '..' in path.parts:
            raise UnsupportedRuntime()


def write_control(path, value):
    # No O_CREAT; a missing controller cannot become a misleading plain file.
    flags = os.O_WRONLY | os.O_TRUNC | getattr(os, 'O_NOFOLLOW', 0)
    fd = os.open(str(path), flags)
    with os.fdopen(fd, 'w') as handle:
        handle.write(value)


def enforce(cgroup, policy=None):
    policy = validated_policy(policy)
    _service_scope(cgroup)
    platform_capable(cgroup, policy)
    memory, cpu = cgroup['memory'], cgroup['cpu']
    if cgroup['version'] == 1:
        if key_values(memory / 'memory.oom_control')['oom_kill_disable'] != 0:
            raise UnsupportedRuntime()
        # Kernel requires lowering RAM before lowering memory+swap. Both
        # controls apply to this unit and descendants (use_hierarchy=1).
        changes = [(memory / 'memory.limit_in_bytes', str(MEMORY_BYTES)),
                   (memory / 'memory.memsw.limit_in_bytes', str(MEMORY_BYTES)),
                   (cpu / 'cpu.cfs_period_us', str(CPU_PERIOD)),
                   (cpu / 'cpu.cfs_quota_us', str(CPU_QUOTA))]
    else:
        changes = [(memory / 'memory.max', str(MEMORY_BYTES)),
                   (memory / 'memory.swap.max', '0'),
                   (memory / 'memory.oom.group', '1'),
                   (cpu / 'cpu.max', '{} {}'.format(CPU_QUOTA, CPU_PERIOD))]
    try:
        for path, value in changes:
            read(path)
            write_control(path, value)
    except OSError:
        raise UnsupportedRuntime()
    verify(cgroup, policy)


def metrics(cgroup, policy=None):
    policy = validated_policy(policy)
    values = _features(cgroup)
    try:
        _verify_values(cgroup, policy, values)
        supported = True
    except UnsupportedRuntime:
        supported = False
    result = {'cgroupVersion': cgroup['version'], 'resourcePolicy': policy,
              'supported': supported, 'memoryLimitBytes': values['memory'],
              'peakMemoryBytes': values['peak'], 'memoryOomEvents': values['oomEvents'],
              'memoryLimitEvents': values['limitEvents'],
              'cpuQuotaFraction': None if values['quota'] is None else values['quota'] / float(values['period'])}
    if not supported:
        result['reason'] = 'unsupported-runtime'
    if cgroup['version'] == 1:
        # Do not label equality of the v1 RAM/memsw limits as swap disabled.
        result['memoryAndSwapLimitBytes'] = values['combined']
        result['peakMemoryAndSwapBytes'] = values['combinedPeak']
    else:
        result['swapAllowedBytes'] = values['swap']
        result['memoryAndSwapLimitBytes'] = values['memory'] if values['swap'] == 0 else None
        result['peakMemoryAndSwapBytes'] = values['peak'] if values['swap'] == 0 and values['swapCurrent'] == 0 else None
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['enforce', 'verify', 'report'])
    args = parser.parse_args()
    try:
        cgroup = current()
        if args.command == 'enforce':
            if os.geteuid() != 0:
                raise UnsupportedRuntime()
            enforce(cgroup)
        elif args.command == 'verify':
            verify(cgroup)
        else:
            print(json.dumps(metrics(cgroup), sort_keys=True))
        return 0
    except (UnsupportedRuntime, OSError, ValueError):
        print('unsupported-runtime')
        return 1

if __name__ == '__main__':
    sys.exit(main())
