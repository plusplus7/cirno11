#!/usr/bin/env python3
"""Runtime guard contract; real Linux integration is opt-in via --linux-docker."""
import importlib.util
import json
import pathlib
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

SCRIPT = pathlib.Path(__file__).with_name('traffic-runtime.py')

class RuntimeTests(unittest.TestCase):
    def test_runtime_cli_rejects_unsupported_host_without_running_work(self):
        result = subprocess.run([sys.executable, str(SCRIPT), 'verify'], capture_output=True, text=True)
        if sys.platform != 'linux':
            self.assertEqual(result.returncode, 1)
            self.assertEqual(result.stdout.strip(), 'unsupported-runtime')
        else:
            self.assertIn(result.returncode, (0, 1))

    def module(self):
        spec = importlib.util.spec_from_file_location('traffic_runtime', SCRIPT)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod

    def fixture(self, version):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = pathlib.Path(temporary.name)
        memory = root / 'memory' / 'traffic-diagnostics.service'; cpu = root / 'cpu' / 'traffic-diagnostics.service'
        memory.mkdir(parents=True); cpu.mkdir(parents=True)
        if version == 1:
            values = {'memory.limit_in_bytes':'9223372036854771712', 'memory.memsw.limit_in_bytes':'9223372036854771712', 'memory.use_hierarchy':'1', 'memory.oom_control':'oom_kill_disable 0\nunder_oom 0\noom_kill 0', 'memory.max_usage_in_bytes':'12345', 'memory.memsw.max_usage_in_bytes':'23456', 'memory.failcnt':'0'}
            cpus = {'cpu.cfs_period_us':'100000', 'cpu.cfs_quota_us':'-1'}
        else:
            values = {'memory.max':'max', 'memory.swap.max':'max', 'memory.swap.current':'0', 'memory.oom.group':'0', 'memory.peak':'12345', 'memory.events':'low 0\nhigh 0\nmax 0\noom 0\noom_kill 0'}
            cpus = {'cpu.max':'max 100000'}
        for key, val in values.items(): (memory/key).write_text(val)
        for key, val in cpus.items(): (cpu/key).write_text(val)
        return self.module(), {'version':version, 'memory':memory, 'cpu':cpu, 'servicePath':'/system.slice/traffic-diagnostics.service'}

    def test_v1_cannot_prove_no_swap_and_is_rejected_before_work(self):
        mod, cg = self.fixture(1)
        with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg)
        with self.assertRaises(mod.UnsupportedRuntime): mod.verify(cg)
        self.assertEqual((cg['memory']/'memory.limit_in_bytes').read_text(), '9223372036854771712')

    def test_v2_enforces_aggregate_memory_no_swap_and_cpu(self):
        mod, cg = self.fixture(2)
        mod.enforce(cg)
        self.assertEqual((cg['memory']/'memory.max').read_text(), '134217728')
        self.assertEqual((cg['memory']/'memory.swap.max').read_text(), '0')
        self.assertEqual((cg['memory']/'memory.oom.group').read_text(), '1')
        self.assertEqual((cg['cpu']/'cpu.max').read_text(), '25000 100000')
        mod.verify(cg)

    def test_missing_swap_accounting_fails_closed(self):
        mod, cg = self.fixture(1)
        (cg['memory']/'memory.memsw.limit_in_bytes').unlink()
        with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')
        self.assertEqual((cg['memory']/'memory.limit_in_bytes').read_text(), '9223372036854771712')

    def test_v1_hierarchical_accounting_required_for_children(self):
        mod, cg = self.fixture(1)
        (cg['memory']/'memory.use_hierarchy').write_text('0')
        with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')
        self.assertEqual((cg['memory']/'memory.limit_in_bytes').read_text(), '9223372036854771712')

    def test_unlimited_or_swap_enabled_runtime_rejected(self):
        for version in (2,):
            mod, cg = self.fixture(version)
            with self.assertRaises(mod.UnsupportedRuntime): mod.verify(cg)
            mod.enforce(cg)
            filename = 'memory.memsw.limit_in_bytes' if version == 1 else 'memory.swap.max'
            (cg['memory']/filename).write_text('268435456')
            with self.assertRaises(mod.UnsupportedRuntime): mod.verify(cg)

    def test_guard_refuses_root_or_unrelated_service(self):
        mod, cg = self.fixture(1)
        for path in ('/', '/system.slice/cirno11-api.service', '/system.slice/traffic-diagnostics.service/child'):
            cg['servicePath'] = path
            with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg)

    def test_metrics_use_cgroup_group_peak_and_oom_counter(self):
        for version in (2,):
            mod, cg = self.fixture(version)
            mod.enforce(cg)
            metrics = mod.metrics(cg)
            self.assertEqual(metrics['peakMemoryBytes'], 12345)
            self.assertEqual(metrics['memoryOomEvents'], 0)
            self.assertEqual(metrics['memoryLimitBytes'], 134217728)

    def test_v1_explicit_combined_enforces_memory_before_memsw_without_touching_ancestors(self):
        mod, cg = self.fixture(1)
        parent = cg['memory'].parent/'memory.limit_in_bytes'
        parent.write_text('999999999')
        original = mod.os.open
        order = []
        def kernel_open(path, flags, *args, **kwargs):
            path = pathlib.Path(path)
            if flags & mod.os.O_WRONLY:
                if path.name == 'memory.memsw.limit_in_bytes':
                    self.assertEqual((cg['memory']/'memory.limit_in_bytes').read_text(), '134217728')
                order.append(path.name)
            return original(str(path), flags, *args, **kwargs)
        with mock.patch.object(mod.os, 'open', kernel_open):
            try:
                mod.enforce(cg, 'memory-swap-combined')
            except TypeError:
                self.fail('explicit combined policy is not implemented')
        self.assertEqual((cg['memory']/'memory.memsw.limit_in_bytes').read_text(), '134217728')
        self.assertEqual(parent.read_text(), '999999999')
        self.assertEqual(order[:2], ['memory.limit_in_bytes','memory.memsw.limit_in_bytes'])
        self.assertEqual(mod.verify(cg, 'memory-swap-combined'), 134217728)

    def test_capability_accepts_uncapped_login_group_but_verify_does_not(self):
        for version in (1, 2):
            mod, cg = self.fixture(version)
            cg['servicePath'] = '/user.slice/user-1000.slice/session-1.scope'
            self.assertTrue(mod.platform_capable(cg, 'memory-swap-combined'))
            with self.assertRaises(mod.UnsupportedRuntime): mod.verify(cg, 'memory-swap-combined')
            name = 'memory.limit_in_bytes' if version == 1 else 'memory.max'
            self.assertIn((cg['memory']/name).read_text(), ('9223372036854771712','max'))

    def test_policy_default_and_explicit_opt_in_never_silently_fall_back(self):
        mod, cg = self.fixture(1)
        with mock.patch.dict('os.environ', {}, clear=True):
            self.assertEqual(mod.validated_policy(), 'strict-no-swap')
            with self.assertRaises(mod.UnsupportedRuntime): mod.platform_capable(cg)
            with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg)
        with mock.patch.dict('os.environ', {'TRAFFIC_RESOURCE_POLICY':'memory-swap-combined'}):
            mod.enforce(cg)
            self.assertEqual(mod.metrics(cg)['resourcePolicy'], 'memory-swap-combined')
            with self.assertRaises(mod.UnsupportedRuntime): mod.verify(cg, 'strict-no-swap')

    def test_unknown_policy_is_rejected_before_writing(self):
        for version in (1, 2):
            mod, cg = self.fixture(version)
            before = {str(p):p.read_text() for root in (cg['memory'],cg['cpu']) for p in root.iterdir()}
            for func in (mod.platform_capable, mod.enforce, mod.verify, mod.metrics):
                with self.assertRaises(mod.UnsupportedRuntime): func(cg, 'combined-typo')
            self.assertEqual(before, {str(p):p.read_text() for root in (cg['memory'],cg['cpu']) for p in root.iterdir()})

    def test_required_memsw_peak_and_oom_counters_cannot_be_faked_or_missing(self):
        for filename in ('memory.memsw.max_usage_in_bytes', 'memory.oom_control', 'memory.use_hierarchy', 'memory.memsw.limit_in_bytes'):
            mod, cg = self.fixture(1)
            (cg['memory']/filename).unlink()
            with self.assertRaises(mod.UnsupportedRuntime): mod.platform_capable(cg, 'memory-swap-combined')
            with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')
            self.assertEqual((cg['memory']/'memory.limit_in_bytes').read_text(), '9223372036854771712')
        mod, cg = self.fixture(1)
        (cg['memory']/'memory.oom_control').write_text('oom_kill_disable 0\nunder_oom 0')
        with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')

    def test_v1_actual_limit_cpu_hierarchy_and_oom_configuration_are_verified(self):
        bad = [('memory','memory.limit_in_bytes','268435456'),('memory','memory.memsw.limit_in_bytes','268435456'),('memory','memory.use_hierarchy','0'),('memory','memory.oom_control','oom_kill_disable 1\nunder_oom 0\noom_kill 0'),('cpu','cpu.cfs_quota_us','50000'),('cpu','cpu.cfs_quota_us','-1'),('cpu','cpu.cfs_period_us','0')]
        for controller, filename, value in bad:
            mod, cg = self.fixture(1)
            mod.enforce(cg, 'memory-swap-combined')
            (cg[controller]/filename).write_text(value)
            with self.assertRaises(mod.UnsupportedRuntime): mod.verify(cg, 'memory-swap-combined')
            if filename in ('memory.use_hierarchy','cpu.cfs_period_us'):
                with self.assertRaises(mod.UnsupportedRuntime): mod.metrics(cg, 'memory-swap-combined')
            else:
                self.assertFalse(mod.metrics(cg, 'memory-swap-combined')['supported'])

    def test_v1_combined_metrics_report_real_combined_peak_and_cpu_without_swap_zero_claim(self):
        mod, cg = self.fixture(1)
        mod.enforce(cg, 'memory-swap-combined')
        (cg['cpu']/'cpu.cfs_quota_us').write_text('10000')
        (cg['memory']/'memory.oom_control').write_text('oom_kill_disable 0\nunder_oom 0\noom_kill 2')
        metrics = mod.metrics(cg, 'memory-swap-combined')
        self.assertTrue(metrics['supported'])
        self.assertEqual(metrics['resourcePolicy'], 'memory-swap-combined')
        self.assertEqual(metrics['memoryAndSwapLimitBytes'], 134217728)
        self.assertEqual(metrics['peakMemoryAndSwapBytes'], 23456)
        self.assertEqual(metrics['peakMemoryBytes'], 12345)
        self.assertEqual(metrics['memoryOomEvents'], 2)
        self.assertEqual(metrics['cpuQuotaFraction'], .1)
        self.assertNotIn('swapAllowedBytes', metrics)
        strict = mod.metrics(cg, 'strict-no-swap')
        self.assertFalse(strict['supported'])
        self.assertEqual(strict['resourcePolicy'], 'strict-no-swap')

    def test_v2_combined_policy_keeps_stronger_no_swap_limits(self):
        mod, cg = self.fixture(2)
        mod.enforce(cg, 'memory-swap-combined')
        metrics = mod.metrics(cg, 'memory-swap-combined')
        self.assertTrue(metrics['supported'])
        self.assertEqual(metrics['resourcePolicy'], 'memory-swap-combined')
        self.assertEqual(metrics['memoryAndSwapLimitBytes'], 134217728)
        self.assertEqual(metrics['peakMemoryAndSwapBytes'], 12345)
        self.assertEqual(metrics['swapAllowedBytes'], 0)

    def test_enforcement_refuses_path_escape_and_symlinked_ancestor_controls(self):
        for name in ('/', '/system.slice/cirno11-api.service', '/system.slice/../traffic-diagnostics.service', '/system.slice/traffic-diagnostics.service/child'):
            mod, cg = self.fixture(1)
            cg['servicePath'] = name
            with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')
            self.assertEqual((cg['memory']/'memory.limit_in_bytes').read_text(), '9223372036854771712')
        mod, cg = self.fixture(1)
        ancestor = cg['memory'].parent/'memory.limit_in_bytes'; ancestor.write_text('999999999')
        control=cg['memory']/'memory.limit_in_bytes';control.unlink();control.symlink_to(ancestor)
        with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')
        self.assertEqual(ancestor.read_text(), '999999999')

    def test_enforcement_write_failure_stops_before_analysis_or_later_cpu_changes(self):
        mod, cg = self.fixture(1)
        original = mod.os.open
        def fail_write(path, flags, *args, **kwargs):
            if flags & mod.os.O_WRONLY and pathlib.Path(path).name=='memory.memsw.limit_in_bytes': raise PermissionError('synthetic kernel denial')
            return original(path, flags, *args, **kwargs)
        with mock.patch.object(mod.os, 'open', fail_write):
            with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')
        self.assertEqual((cg['cpu']/'cpu.cfs_quota_us').read_text(), '-1')

    def test_enforcement_requires_readback_and_refuses_direct_ancestor_target(self):
        mod, cg = self.fixture(1)
        original = mod.write_control
        def ignore_memsw(path, value):
            if path.name != 'memory.memsw.limit_in_bytes': original(path, value)
        with mock.patch.object(mod, 'write_control', ignore_memsw):
            with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')
        self.assertEqual((cg['memory']/'memory.memsw.limit_in_bytes').read_text(), '9223372036854771712')
        mod, cg = self.fixture(1)
        ancestor = cg['memory'].parent
        (ancestor/'memory.limit_in_bytes').write_text('999999999')
        cg['memory'] = ancestor
        with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')
        self.assertEqual((ancestor/'memory.limit_in_bytes').read_text(), '999999999')

    def test_v2_counter_swap_current_and_cpu_capability_are_checked(self):
        for filename in ('memory.peak','memory.swap.current','memory.events'):
            mod, cg = self.fixture(2)
            (cg['memory']/filename).unlink()
            with self.assertRaises(mod.UnsupportedRuntime): mod.platform_capable(cg, 'memory-swap-combined')
            with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')
            self.assertEqual((cg['memory']/'memory.max').read_text(), 'max')
        mod, cg = self.fixture(2)
        mod.enforce(cg, 'memory-swap-combined')
        (cg['cpu']/'cpu.max').write_text('10000 100000')
        self.assertEqual(mod.metrics(cg, 'memory-swap-combined')['cpuQuotaFraction'], .1)
        (cg['memory']/'memory.swap.current').write_text('4096')
        with self.assertRaises(mod.UnsupportedRuntime): mod.verify(cg, 'memory-swap-combined')
        self.assertFalse(mod.metrics(cg, 'memory-swap-combined')['supported'])

    def test_platform_resolution_allows_different_login_controllers_without_loosening_unit_paths(self):
        mod = self.module()
        groups = '9:memory:/user.slice/user-1000.slice/session-1.scope\n2:cpu,cpuacct:/user.slice\n'
        mounts = '31 24 0:28 / /sys/fs/cgroup/memory rw - cgroup cgroup rw,memory\n32 24 0:29 / /sys/fs/cgroup/cpu,cpuacct rw - cgroup cgroup rw,cpu,cpuacct\n'
        with self.assertRaises(mod.UnsupportedRuntime): mod.resolve(groups, mounts)
        platform = mod.resolve(groups, mounts, platform_only=True)
        self.assertEqual(str(platform['memory']), '/sys/fs/cgroup/memory/user.slice/user-1000.slice/session-1.scope')
        self.assertEqual(str(platform['cpu']), '/sys/fs/cgroup/cpu,cpuacct/user.slice')
        self.assertEqual(platform['cpuServicePath'], '/user.slice')
        mod, cg = self.fixture(1)
        cg['cpuServicePath'] = '/other.slice/traffic-diagnostics.service'
        with self.assertRaises(mod.UnsupportedRuntime): mod.enforce(cg, 'memory-swap-combined')
        with self.assertRaises(mod.UnsupportedRuntime): mod.verify(cg, 'memory-swap-combined')

    def test_unit_phase_budget_includes_each_v239_spawn_and_signal_wait(self):
        # v239 rearms timeout for EACH ExecStartPre/ExecStart/ExecStopPost.
        # This test guards the whole configured timer budget, not merely the
        # analyzer's subprocess timeout. Adding a phase must revise this proof.
        unit = SCRIPT.with_name('traffic-diagnostics.service').read_text()
        directives = {}
        for line in unit.splitlines():
            if line and not line.startswith(('#', '[')) and '=' in line:
                key, value = line.split('=', 1)
                directives.setdefault(key, []).append(value)
        start_commands = sum(len(directives.get(name, [])) for name in ('ExecStartPre', 'ExecStart', 'ExecStartPost'))
        post_commands = len(directives.get('ExecStopPost', []))
        self.assertEqual(start_commands, 3)
        self.assertEqual(post_commands, 2)
        self.assertNotIn('ExecStop', directives)
        self.assertEqual(directives.get('Type'), ['oneshot'])
        self.assertEqual(directives.get('Restart'), ['no'])
        self.assertEqual(directives.get('WatchdogSec'), ['0'])
        self.assertEqual(directives.get('NotifyAccess'), ['none'])
        self.assertEqual(directives.get('RemainAfterExit'), ['no'])
        self.assertEqual(directives.get('KillMode'), ['control-group'])
        self.assertEqual(directives.get('KillSignal'), ['SIGTERM'])
        self.assertEqual(directives.get('SendSIGKILL'), ['yes'])
        start = int(directives['TimeoutStartSec'][0])
        stop = int(directives['TimeoutStopSec'][0])
        self.assertEqual(start, 20)
        self.assertEqual(stop, 5)
        # STOP_SIGTERM/KILL and FINAL_SIGTERM/KILL each have their own timer.
        configured_seconds = start_commands * start + (post_commands + 4) * stop
        self.assertEqual(configured_seconds, 90)
        self.assertLessEqual(configured_seconds, 100)  # >=20s headroom to 120

    def test_mount_resolution_supports_legacy_and_namespaced_unified(self):
        mod = self.module()
        v1 = mod.resolve('9:memory:/system.slice/traffic-diagnostics.service\n2:cpu,cpuacct:/system.slice/traffic-diagnostics.service\n', '31 24 0:28 / /sys/fs/cgroup/memory rw - cgroup cgroup rw,memory\n32 24 0:29 / /sys/fs/cgroup/cpu,cpuacct rw - cgroup cgroup rw,cpu,cpuacct\n')
        self.assertEqual(v1['version'], 1)
        self.assertEqual(str(v1['memory']), '/sys/fs/cgroup/memory/system.slice/traffic-diagnostics.service')
        v2 = mod.resolve('0::/\n', '30 24 0:28 /docker/abc /sys/fs/cgroup ro - cgroup2 cgroup rw\n')
        self.assertEqual(v2['version'], 2)
        self.assertEqual(str(v2['memory']), '/sys/fs/cgroup')


# These tests require an EXCLUSIVELY DEDICATED, DISPOSABLE native Linux VM.
# --privileged exposes global kernel interfaces: private cgroup namespaces and
# a read-only repository bind DO NOT guarantee host isolation. Never enable
# this on Docker Desktop or any shared Docker daemon. Earlier validation was
# followed by amd64 exec-format failures; systemd-binfmt was a possible trigger,
# but host handler state was not captured and causality remains unproven.
# See output/deploy/20261108-traffic-runtime/PROVENANCE.txt and the test Dockerfile.
# Build the hardened image natively inside that VM, then explicitly attest via
# TRAFFIC_RUNTIME_DEDICATED_VM=1 plus TRAFFIC_RUNTIME_DOCKER=1. No new privileged
# run has been performed for these hardening changes on the affected host.
@unittest.skipUnless(__import__('os').environ.get('TRAFFIC_RUNTIME_DOCKER') == '1', 'set TRAFFIC_RUNTIME_DOCKER=1 for isolated Linux systemd checks')
class LinuxSystemdTests(unittest.TestCase):
    @classmethod
    def docker(cls, *args, input=None, check=True, timeout=25):
        result = subprocess.run(['docker', *args], input=input, text=True, capture_output=True, timeout=timeout)
        if check and result.returncode:
            raise AssertionError('docker command failed: ' + result.stdout + result.stderr)
        return result

    @classmethod
    def setUpClass(cls):
        import uuid
        import os
        if sys.platform != 'linux' or os.environ.get('TRAFFIC_RUNTIME_DEDICATED_VM') != '1':
            raise RuntimeError('privileged tests require an explicitly dedicated disposable native Linux VM; shared hosts and Docker Desktop are forbidden')
        if cls.docker('ps', '-q').stdout.strip():
            raise RuntimeError('dedicated test daemon must have no running containers')
        cls.name = 'cirno11-traffic-runtime-' + uuid.uuid4().hex[:10]
        ops = SCRIPT.parent.resolve()
        cls.docker('run', '-d', '--name', cls.name, '--privileged', '--cgroupns=private', '--memory=256m', '--memory-swap=256m', '--cpus=.25', '--pids-limit=128', '--tmpfs', '/run', '--tmpfs', '/tmp', '-v', str(ops) + ':/ops:ro', 'cirno11-traffic-runtime-test')
        cls.addClassCleanup(lambda: cls.docker('rm', '-f', cls.name, check=False))
        setup = r'''
import os,pathlib,shutil
root=pathlib.Path('/var/www/cirno11/owner/traffic')
for name in ('traffic-runtime.py','traffic-diagnostics.py'):
 shutil.copyfile('/ops/'+name,'/usr/local/libexec/cirno11/'+name)
for name in ('traffic-diagnostics.service','traffic-diagnostics.timer'):
 shutil.copyfile('/ops/'+name,'/etc/systemd/system/'+name)
pathlib.Path('/etc/cirno11/traffic-diagnostics.env').write_text('TRAFFIC_DIAGNOSTICS_ROOT='+str(root)+'\n')
override=pathlib.Path('/etc/systemd/system/traffic-diagnostics.service.d');override.mkdir()
(override/'test.conf').write_text('[Service]\nTimeoutStartSec=3\nTimeoutStopSec=3\nExecStart=\nExecStart=/usr/bin/python3 /usr/local/libexec/cirno11/workload.py\n')
pathlib.Path('/usr/local/libexec/cirno11/workload.py').write_text("import fcntl,os,pathlib,subprocess,sys,time\nr=pathlib.Path(os.environ['TRAFFIC_DIAGNOSTICS_ROOT'])\nf=os.open(str(r/'.lock'),os.O_CREAT|os.O_RDWR,0o600)\nfcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)\nmode=(r/'mode').read_text().strip()\ncode='import time; x=bytearray(160*1024*1024); time.sleep(60)' if mode=='oom' else 'import time; time.sleep(60)'\nsubprocess.Popen([sys.executable,'-c',code],pass_fds=(f,))\ntime.sleep(60)\n")
'''
        cls.docker('exec', '-i', cls.name, 'python3', '-', input=setup)
        cls.docker('exec', cls.name, 'systemctl', 'daemon-reload')

    def attempt(self, mode):
        setup = "import pathlib,os; r=pathlib.Path('/var/www/cirno11/owner/traffic'); (r/'mode').write_text(%r); (r/'snapshot.json').write_text('{\"sentinel\":\"previous-success\"}'); [os.chown(str(p),1000,1000) for p in r.iterdir()]" % mode
        self.docker('exec', self.name, 'python3', '-c', setup)
        self.docker('exec', self.name, 'systemctl', 'reset-failed', 'traffic-diagnostics.service', check=False)
        result = self.docker('exec', self.name, 'systemctl', 'start', 'traffic-diagnostics.service', check=False)
        self.assertNotEqual(result.returncode, 0, result.stdout + result.stderr)
        inspect = r'''import json,pathlib,fcntl,os
r=pathlib.Path('/var/www/cirno11/owner/traffic')
f=os.open(str(r/'.lock'),os.O_RDWR);fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
print(json.dumps({'status':json.loads((r/'status.json').read_text()),'snapshot':json.loads((r/'snapshot.json').read_text()),'lockReleased':True}))
'''
        try:
            output = json.loads(self.docker('exec', '-i', '-u', 'admin', self.name, 'python3', '-', input=inspect).stdout)
        except AssertionError as error:
            debug = self.docker('exec', self.name, 'journalctl', '-u', 'traffic-diagnostics.service', '--no-pager', '-n', '30', check=False)
            raise AssertionError(str(error) + '\n' + result.stdout + result.stderr + debug.stdout + debug.stderr)
        self.assertEqual(output['snapshot'], {'sentinel':'previous-success'})
        self.assertTrue(output['lockReleased'])
        self.assertEqual(output['status']['outcome'], 'failed')
        journal = self.docker('exec', self.name, 'journalctl', '-u', 'traffic-diagnostics.service', '-o', 'cat', '--no-pager', '-n', '40').stdout
        metrics = [json.loads(line) for line in journal.splitlines() if line.startswith('{') and 'cgroupVersion' in line][-1]
        self.assertEqual(metrics['memoryLimitBytes'], 134217728)
        self.assertEqual(metrics['swapAllowedBytes'], 0)
        self.assertLessEqual(metrics['cpuQuotaFraction'], .25)
        self.assertGreater(metrics['peakMemoryBytes'], 0)
        self.assertLessEqual(metrics['peakMemoryBytes'], 134217728)
        if mode == 'oom': self.assertGreater(metrics['memoryOomEvents'], 0)
        print('isolated-' + mode + ': ' + json.dumps(metrics, sort_keys=True))
        return output

    def test_child_oom_kills_only_diagnostic_group_and_finalizes_memory(self):
        output = self.attempt('oom')
        self.assertEqual(output['status']['reason'], 'memory')

    def test_timeout_kills_descendant_releases_lock_and_finalizes_timeout(self):
        output = self.attempt('timeout')
        self.assertEqual(output['status']['reason'], 'timeout')

if __name__ == '__main__': unittest.main()
