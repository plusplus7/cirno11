"""Behavior tests: an unenforced/unsupported kernel limit must block startup."""
import importlib.util
import pathlib
import tempfile
import unittest

MODULE = pathlib.Path(__file__).with_name('guestbook-resources.py')


class ResourceGateTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def check(self, mode, changes=None):
        spec = importlib.util.spec_from_file_location('guestbook_resources', str(MODULE))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        if mode == 'v2':
            cg = '0::/system.slice/cirno11-guestbook.service\n'
            mounts = '1 0 0:1 / {0} rw - cgroup2 cgroup rw\n'.format(self.root)
            files = {'memory.max': '134217728', 'memory.swap.max': '0', 'cpu.max': '25000 100000', 'pids.max': '32'}
            path = self.root / 'system.slice/cirno11-guestbook.service'
            path.mkdir(parents=True)
            for key, value in dict(files, **(changes or {})).items():
                if value is not None:
                    (path / key).write_text(value)
        else:
            cg = '4:memory:/service\n3:cpu,cpuacct:/service\n2:pids:/service\n'
            mounts = ''
            groups = {'memory': {'memory.limit_in_bytes': '134217728', 'memory.memsw.limit_in_bytes': '134217728', 'memory.use_hierarchy': '1'}, 'cpu,cpuacct': {'cpu.cfs_quota_us': '25000', 'cpu.cfs_period_us': '100000'}, 'pids': {'pids.max': '32'}}
            for index, (group, files) in enumerate(groups.items()):
                mount = self.root / group
                path = mount / 'service'
                path.mkdir(parents=True)
                mounts += '{0} 0 0:1 / {1} rw - cgroup cgroup rw,{2}\n'.format(index + 1, mount, group)
                for key, value in files.items():
                    value = (changes or {}).get(key, value)
                    if value is not None:
                        (path / key).write_text(value)
        return module.verify_resources(cg, mounts)

    def test_v2_bounded_limits_pass(self):
        self.assertEqual(self.check('v2')['mode'], 'v2-no-swap')

    def test_v1_combined_limits_pass(self):
        self.assertEqual(self.check('v1')['mode'], 'v1-memory-swap-combined')

    def test_unlimited_or_missing_v2_limit_refuses(self):
        for changes in ({'memory.max': 'max'}, {'memory.swap.max': '1'}, {'cpu.max': 'max 100000'}, {'pids.max': 'max'}, {'cpu.max': '25001 100000'}, {'memory.max': None}, {'memory.max': '0'}):
            with self.subTest(changes=changes), self.assertRaises((ValueError, OSError)):
                self.check('v2', changes)
            self.tmp.cleanup()
            self.setUp()

    def test_v1_missing_memsw_or_hierarchy_refuses(self):
        for changes in ({'memory.memsw.limit_in_bytes': None}, {'memory.memsw.limit_in_bytes': '268435456'}, {'memory.use_hierarchy': '0'}, {'cpu.cfs_quota_us': '-1'}, {'pids.max': '33'}):
            with self.subTest(changes=changes), self.assertRaises((ValueError, OSError)):
                self.check('v1', changes)
            self.tmp.cleanup()
            self.setUp()

    def test_missing_controller_refuses(self):
        spec = importlib.util.spec_from_file_location('gate', str(MODULE))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with self.assertRaises(ValueError):
            module.verify_resources('0::/\n', '')

class V1EnforcementTest(unittest.TestCase):
    def test_root_prestart_tightens_only_this_service_memsw(self):
        spec = importlib.util.spec_from_file_location('enforce_gate', str(MODULE))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            cg = '12:freezer:/\n11:net_cls,net_prio:/\n4:cpuset:/\n1:memory:/system.slice/cirno11-guestbook.service\n'
            mount = '1 0 0:1 / {0} rw - cgroup cgroup rw,memory\n'.format(root)
            target = root / 'system.slice/cirno11-guestbook.service'
            target.mkdir(parents=True)
            (target / 'memory.limit_in_bytes').write_text('134217728')
            (target / 'memory.memsw.limit_in_bytes').write_text('9223372036854771712')
            (target / 'memory.use_hierarchy').write_text('1')
            sibling = root / 'system.slice/unrelated.service'
            sibling.mkdir()
            (sibling / 'memory.memsw.limit_in_bytes').write_text('268435456')
            module.enforce_v1_combined(cg, mount)
            self.assertEqual((target / 'memory.memsw.limit_in_bytes').read_text(), '134217728')
            self.assertEqual((sibling / 'memory.memsw.limit_in_bytes').read_text(), '268435456')

    def test_refuses_another_service_even_with_root_permission(self):
        spec = importlib.util.spec_from_file_location('enforce_gate', str(MODULE))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with self.assertRaises(ValueError):
            module.enforce_v1_combined('1:memory:/system.slice/other.service\n', '')


if __name__ == '__main__':
    unittest.main()
