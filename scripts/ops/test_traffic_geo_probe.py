import hashlib,importlib.util,json,os,pathlib,tempfile,types,unittest
from unittest import mock
source=pathlib.Path(__file__).with_name('traffic-geo-trial-probe.py')
if source.exists():
 spec=importlib.util.spec_from_file_location('geo_probe',source);probe=importlib.util.module_from_spec(spec);spec.loader.exec_module(probe)
else:probe=None
class GeoProbeTests(unittest.TestCase):
 def setUp(self):
  self.assertIsNotNone(probe,'root-context readonly phase probe must exist')
  self.authenticate_manifest=probe.authenticate_manifest
  patch=mock.patch.object(probe,'authenticate_manifest',return_value=None,create=True);patch.start();self.addCleanup(patch.stop)
 def helper(self,target=None):
  calls=[]
  class OperatorError(Exception):pass
  def command(cmd,timeout=30,pass_fds=()):
   self.assertLessEqual(timeout,5);self.assertGreater(timeout,0);calls.append(cmd)
   if target=='verify' or (target=='cursor' and cmd==probe.CURSOR):raise OperatorError('command-timeout')
   if '--show-cursor' in cmd:return '-- cursor: private-cursor\n'
   return 'ActiveState=inactive\nUnitFileState=disabled\nResult=success\nFragmentPath=/private/secret\nInvocationID=\n'
  helper=types.SimpleNamespace(command=command,OperatorError=OperatorError,Layout=lambda:types.SimpleNamespace(path=lambda name:pathlib.Path(name)))
  def stopped(runner):
   runner(probe.properties_command(probe.TIMER),timeout=5);runner(probe.properties_command(probe.SERVICE),timeout=5)
  helper.stopped=stopped
  helper.verify=lambda bundle,review,ctx,runner:stopped(runner)
  helper.read_file=lambda *args:b'2026-11-08T15:19:57+00:00\n'
  return helper,calls
 def test_exact_readonly_prelude_and_safe_output(self):
  helper,calls=self.helper();value=probe.diagnose(helper)
  self.assertTrue(value['probeSucceeded']);self.assertEqual(len(calls),6);self.assertFalse(value['unitStarted']);self.assertFalse(any(any(k in cmd for k in ['start','stop','enable','disable']) for cmd in calls));self.assertTrue(value['phases'][-1]['hasCursor']);self.assertNotIn('private-cursor',json.dumps(value));self.assertNotIn('/private/secret',json.dumps(value))
 def test_command_timeout_identifies_actual_phase(self):
  for target,phase,count in [('verify','verify-timer-show',1),('cursor','global-cursor',6)]:
   helper,calls=self.helper(target);value=probe.diagnose(helper)
   self.assertFalse(value['probeSucceeded']);row=next(row for row in value['phases'] if row['phase']==phase);self.assertEqual(row['safeReason'],'command-timeout');self.assertEqual(len(calls),count)
   if target=='cursor':self.assertEqual(value['phases'][-1]['phase'],'unit-cursor');self.assertTrue(value['phases'][-1]['ok'])
 def test_manifest_pin_failure_blocks_verify_and_all_commands(self):
  helper,calls=self.helper()
  with mock.patch.object(probe,'authenticate_manifest',side_effect=probe.ProbeError('manifest-trust-failed')):
   value=probe.diagnose(helper)
  self.assertFalse(value['probeSucceeded']);self.assertEqual(calls,[])
 def test_manifest_reader_rejects_same_length_digest_tamper(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp).resolve();(root/'bundle').mkdir();path=root/'bundle/manifest.json';data=b'{"fixture":true}';path.write_bytes(data);path.chmod(0o600);reader=probe.read_pinned
   def local_reader(path,expected,limit):return reader(path,expected,limit,os.getuid(),root)
   with mock.patch.object(probe,'ROOT',root),mock.patch.object(probe,'MANIFEST_SHA',hashlib.sha256(data).hexdigest()),mock.patch.object(probe,'read_pinned',side_effect=local_reader):
    self.assertEqual(self.authenticate_manifest(),data);path.write_bytes(data[:-1]+b' ')
    with self.assertRaises(probe.ProbeError):self.authenticate_manifest()
 def test_global_deadline_covers_pure_python_verify(self):
  import contextlib,io,time
  helper,calls=self.helper();helper.verify=lambda *args,**kwargs:time.sleep(4)
  stream=io.StringIO();started=time.monotonic()
  with mock.patch.object(probe,'BUDGET',1),mock.patch.object(probe,'load_helper',return_value=helper),mock.patch.object(probe.os,'geteuid',return_value=0),mock.patch.object(probe.sys,'argv',['probe']),contextlib.redirect_stdout(stream):
   code=probe.main()
  self.assertEqual(code,1);self.assertLess(time.monotonic()-started,2);self.assertEqual(calls,[]);self.assertFalse(json.loads(stream.getvalue())['unitStarted'])
 def test_unapproved_command_never_executes(self):
  helper,calls=self.helper();helper.verify=lambda *args,**kwargs:kwargs['runner'](['/usr/bin/systemctl','start',probe.SERVICE],timeout=5)
  value=probe.diagnose(helper);self.assertFalse(value['probeSucceeded']);self.assertEqual(calls,[]);self.assertFalse(value['unitStarted'])
 def test_unsafe_exception_is_not_printed(self):
  helper,calls=self.helper()
  def bad(*args,**kwargs):raise RuntimeError('/secret?signature=credential')
  helper.verify=bad;value=probe.diagnose(helper);self.assertFalse(value['probeSucceeded']);self.assertNotIn('credential',json.dumps(value))
 def test_pinned_helper_is_fd_authenticated_before_execute(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp).resolve();path=root/'op.py';data=b'def command(*args, **kwargs): return "authenticated"\n';path.write_bytes(data);path.chmod(0o600)
   with mock.patch.object(probe,'HELPER_SHA',hashlib.sha256(data).hexdigest()),mock.patch.object(probe,'HELPER_BYTES',len(data)):
    self.assertTrue(callable(probe.load_helper(path,os.getuid(),root).command));path.write_bytes(data[:-1]+b' ')
    with self.assertRaises(probe.ProbeError):probe.load_helper(path,os.getuid(),root)
 def test_total_budget_is_not_replaced_by_many_five_second_calls(self):
  helper,calls=self.helper();ticks=iter([0,24,24,24,24,24,24])
  value=probe.diagnose(helper,clock=lambda:next(ticks,24));self.assertFalse(value['probeSucceeded']);self.assertEqual(calls,[])
if __name__=='__main__':unittest.main()
