import importlib.util
from pathlib import Path
import unittest


class HeadroomTest(unittest.TestCase):
    def test_refuses_insufficient_memory_disk_or_running_diagnostics(self):
        spec = importlib.util.spec_from_file_location('headroom', str(Path(__file__).with_name('guestbook-backup-headroom.py')))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        self.assertTrue(module.ready('MemAvailable: 393216 kB\n', 671088640, 'inactive'))
        self.assertTrue(module.ready('MemAvailable: 400000 kB\n', 700000000, 'failed'))
        for memory, disk, state in [('MemAvailable: 393215 kB\n', 671088640, 'inactive'), ('MemAvailable: 400000 kB\n', 671088639, 'inactive'), ('MemAvailable: 400000 kB\n', 700000000, 'active'), ('MemAvailable: 400000 kB\n', 700000000, 'activating'), ('garbage', 700000000, 'inactive')]:
            with self.subTest(memory=memory, disk=disk, state=state):
                self.assertFalse(module.ready(memory, disk, state))


if __name__ == '__main__':
    unittest.main()
