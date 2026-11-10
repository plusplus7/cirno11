import json
import importlib.util
import platform
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch


class PreflightTest(unittest.TestCase):
    def runtime_report(self, version='v22.12.0', runtime_platform='linux', arch=None, abi='127'):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            host_arch = {'x86_64': 'x64', 'amd64': 'x64', 'aarch64': 'arm64', 'arm64': 'arm64'}.get(platform.machine().lower(), 'unsupported')
            runtime = {'version': version, 'platform': runtime_platform, 'arch': arch or host_arch, 'abi': abi}
            executable = root / 'node-fixture'
            executable.write_text('#!' + sys.executable + '\nimport json\nprint(' + repr(json.dumps(runtime)) + ')\n')
            executable.chmod(0o700)
            result = subprocess.run([sys.executable, str(Path(__file__).with_name('guestbook-preflight.py')), '--data-root', str(root / 'absent-data'), '--node', str(executable)], stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
            self.assertEqual(result.returncode, 1)
            return json.loads(result.stdout)

    def test_unsupported_node_release_is_a_runtime_blocker(self):
        for version in ['v14.21.3', 'v22.11.99', 'v23.11.0', 'v25.0.0', 'v27.0.0', 'v22.12.0-rc.1', '22.12.0', 'malformed']:
            with self.subTest(version=version):
                self.assertIn('runtime-version-unsupported', self.runtime_report(version)['blockers'])

    def test_supported_node_22_and_24_pass_runtime_version_gate(self):
        for version in ['v22.12.0', 'v22.21.1', 'v24.0.0', 'v24.10.2']:
            with self.subTest(version=version):
                blockers = self.runtime_report(version)['blockers']
                self.assertNotIn('runtime-version-unsupported', blockers)
                self.assertNotIn('runtime-platform-unsupported', blockers)
                self.assertNotIn('runtime-architecture-mismatch', blockers)
                self.assertIn('running-service-pid-required', blockers)

    def test_non_linux_or_mismatched_architecture_is_a_runtime_blocker(self):
        self.assertIn('runtime-platform-unsupported', self.runtime_report(runtime_platform='darwin')['blockers'])
        self.assertIn('runtime-architecture-mismatch', self.runtime_report(arch='ia32')['blockers'])
        other_arch = 'x64' if platform.machine().lower() in ('arm64', 'aarch64') else 'arm64'
        self.assertIn('runtime-architecture-mismatch', self.runtime_report(arch=other_arch)['blockers'])

    def test_missing_or_invalid_module_abi_is_a_runtime_blocker(self):
        for abi in ['', 'unknown', '0']:
            with self.subTest(abi=abi):
                self.assertIn('runtime-abi-unavailable', self.runtime_report(abi=abi)['blockers'])

    def test_uses_os_glibc_version_instead_of_binary_symbol_heuristic(self):
        spec = importlib.util.spec_from_file_location('preflight', str(Path(__file__).with_name('guestbook-preflight.py')))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with patch.object(module.os, 'confstr', return_value='glibc 2.28'), patch.object(module.platform, 'libc_ver', return_value=('glibc', '2.3.4')):
            result = module.inventory('/nonexistent-guestbook-test', '/nonexistent-node-test', None)
        self.assertEqual(tuple(result['libc']), ('glibc', '2.28'))

    def test_missing_runtime_data_and_pid_block_without_creating_paths(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            result = subprocess.run([sys.executable, str(Path(__file__).with_name('guestbook-preflight.py')), '--data-root', str(root / 'absent-data'), '--node', str(root / 'absent-node')], stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
            self.assertEqual(result.returncode, 1)
            report = json.loads(result.stdout)
            self.assertFalse(report['ready'])
            self.assertIn('data-root-unavailable', report['blockers'])
            self.assertIn('runtime-unavailable', report['blockers'])
            self.assertIn('running-service-pid-required', report['blockers'])
            self.assertEqual(list(root.iterdir()), [])


if __name__ == '__main__':
    unittest.main()
