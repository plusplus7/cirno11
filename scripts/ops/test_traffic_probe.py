import hashlib,importlib.util,json,os,pathlib,tempfile,types,unittest
spec=importlib.util.spec_from_file_location('probe',pathlib.Path(__file__).with_name('traffic-trial-probe.py'));probe=importlib.util.module_from_spec(spec)
try:spec.loader.exec_module(probe)
except FileNotFoundError:probe=None
class ProbeTests(unittest.TestCase):
 def setUp(self):self.assertIsNotNone(probe,'read-only probe must exist')
 def helper(self,fail=False):
  calls=[]
  class TrialError(Exception):pass
  def run(cmd,timeout):
   calls.append(cmd);self.assertLessEqual(timeout,5)
   if '--show-cursor' in cmd:
    if fail:raise TrialError('command-timeout')
    return '-- cursor: hidden-cursor\n'
   return 'ActiveState=inactive\nUnitFileState=disabled\nFragmentPath=/secret/file\nInvocationID=\n'
  return types.SimpleNamespace(run=run,TrialError=TrialError,TIMER='traffic-diagnostics.timer',SERVICE='traffic-diagnostics.service'),calls
 def test_exact_readonly_commands_and_safe_output(self):
  helper,calls=self.helper();value=probe.diagnose(helper)
  self.assertEqual(len(calls),3);self.assertFalse(any('start' in c or 'enable' in c for c in calls));self.assertFalse(value['unitStarted']);self.assertEqual(value['phases'][-1]['phase'],'global-cursor');self.assertTrue(value['phases'][-1]['hasCursor']);self.assertNotIn('/secret',json.dumps(value));self.assertNotIn('hidden-cursor',json.dumps(value))
 def test_timeout_is_reported_at_actual_phase_not_fixed(self):
  helper,calls=self.helper(True);value=probe.diagnose(helper)
  self.assertEqual(value['phases'][-1]['safeError'],'command-timeout');self.assertEqual(value['phases'][-1]['phase'],'global-cursor');self.assertEqual(len(calls),3)
 def test_only_pinned_root_style_helper_loaded(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp).resolve();path=root/'trial.py';data=b'def run(*args, **kwargs): return \"authenticated\"\n';path.write_bytes(data);path.chmod(0o600)
   from unittest.mock import patch
   with patch.object(probe,'HELPER_SHA',hashlib.sha256(data).hexdigest()),patch.object(probe,'HELPER_BYTES',len(data)):
    helper=probe.load_helper(path,os.getuid(),root);self.assertTrue(callable(helper.run))
    path.write_bytes(data[:-1]+b' ')
    with self.assertRaises(probe.ProbeError):probe.load_helper(path,os.getuid(),root)
 def test_unexpected_exception_message_is_not_exposed(self):
  helper,_=self.helper()
  def run(*_,**__):raise RuntimeError('/secret?sig=credential')
  helper.run=run;value=probe.diagnose(helper);self.assertNotIn('credential',json.dumps(value))
if __name__=='__main__':unittest.main()
