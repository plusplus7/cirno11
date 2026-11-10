"""Opt-in cgroup v2 kernel exercises in disposable unprivileged containers.
Does not emulate the production cgroup v1 kernel. No host resource mutations.
"""
import json
import os
from pathlib import Path
import subprocess
import unittest
import uuid

GATE = str(Path(__file__).with_name('guestbook-resources.py').resolve())
LIMITS = ['--memory=128m', '--memory-swap=128m', '--cpus=.25', '--pids-limit=32']


@unittest.skipUnless(os.environ.get('GUESTBOOK_DOCKER_TESTS') == '1', 'explicit isolated Docker opt-in required')
class KernelLimitsTest(unittest.TestCase):
    def run_python(self, code=None, limits=None):
        command = ['docker', 'run', '--rm'] + (LIMITS if limits is None else limits)
        command += ['--mount', 'type=bind,src={0},dst=/guard.py,readonly'.format(GATE), 'python:3.11-slim', 'python']
        command += ['/guard.py'] if code is None else ['-c', code]
        return subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True, timeout=20)

    def test_actual_kernel_gate_accepts_bounded_and_rejects_missing_controls(self):
        result = self.run_python()
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertTrue(json.loads(result.stdout)['ready'])
        for limits in [LIMITS[:2] + ['--pids-limit=32'], LIMITS[:3], ['--cpus=.25', '--pids-limit=32']]:
            result = self.run_python(limits=limits)
            self.assertEqual(result.returncode, 1, result.stderr + result.stdout)
            self.assertFalse(json.loads(result.stdout)['ready'])

    def test_cpu_consumption_is_throttled(self):
        result = self.run_python('import time; start=time.monotonic(); cpu=time.process_time();\nwhile time.monotonic()-start < 2: pass\nprint((time.process_time()-cpu)/(time.monotonic()-start))')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertLess(float(result.stdout), .45)

    def test_child_process_budget_is_enforced(self):
        result = self.run_python('''import subprocess
children=[]
try:
 for i in range(48): children.append(subprocess.Popen(['sleep','10']))
 print('UNBOUNDED')
except OSError:
 print('BOUNDED',len(children))
finally:
 for child in children: child.terminate()
 for child in children: child.wait()
''')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(result.stdout.startswith('BOUNDED '), result.stdout)
        self.assertLess(int(result.stdout.split()[1]), 32)

    def test_memory_overrun_oom_kills_only_disposable_container(self):
        name = 'guestbook-oom-test-' + uuid.uuid4().hex[:12]
        try:
            result = subprocess.run(['docker', 'run', '--name', name] + LIMITS + ['python:3.11-slim', 'python', '-c', 'x=bytearray(256*1024*1024)'], stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=20)
            self.assertEqual(result.returncode, 137)
            state = json.loads(subprocess.check_output(['docker', 'inspect', name]))[0]['State']
            self.assertTrue(state['OOMKilled'])
        finally:
            subprocess.run(['docker', 'rm', '-f', name], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


if __name__ == '__main__':
    unittest.main()
