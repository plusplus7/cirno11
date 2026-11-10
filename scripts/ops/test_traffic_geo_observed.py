import copy,hashlib,importlib.util,json,os,pathlib,tempfile,types,unittest
from unittest import mock
path=pathlib.Path(__file__).with_name('traffic-geo-trial-observed.py')
if path.exists():
 spec=importlib.util.spec_from_file_location('geo_observed',path);observed=importlib.util.module_from_spec(spec);spec.loader.exec_module(observed)
else:observed=None
class ObservedTests(unittest.TestCase):
 def setUp(self):self.assertIsNotNone(observed,'single original trial needs safe stage observations')
 def helper(self,fail=None):
  class OperatorError(Exception):pass
  calls=[];self.report={'trialSucceeded':True,'runtimeLimitsValidated':True,'datasetId':'ip2region-'+'a'*40,'generationId':'b'*32,'memoryAndSwapLimitBytes':134217728,'peakMemoryBytes':24000000,'peakMemoryAndSwapBytes':25000000,'cpuQuotaFraction':.25,'memoryOomEventsCumulative':0,'elapsedSeconds':4.5,'workspaceBytes':9000,'timerVerifiedDisabled':True,'unitStartedOnce':True,'knownLimitations':['no-fault-injection-performed'],'secret':'do-not-print'}
  def command(cmd,timeout=30,pass_fds=()):
   calls.append((cmd,timeout,pass_fds))
   if fail=='start' and 'start' in cmd or fail=='cursor' and '--show-cursor' in cmd or fail=='metrics' and '--output=json' in cmd:raise OperatorError('command-timeout')
   return 'private-cursor 203.0.113.1 /private?sig=do-not-print'
  def trial(bundle,review,ctx,runner):
   runner(observed.properties_command(observed.TIMER),timeout=5,pass_fds=(17,))
   runner(observed.CURSOR,timeout=5)
   runner(observed.START,timeout=5)
   runner(observed.properties_command(observed.SERVICE),timeout=5)
   runner(['/usr/bin/journalctl','--unit='+observed.SERVICE,'--after-cursor=private-cursor','--no-pager','--output=json'],timeout=2.25)
   return copy.deepcopy(self.report)
  return types.SimpleNamespace(command=command,trial=trial,OperatorError=OperatorError,Layout=lambda **kwargs:object()),calls
 def test_success_keeps_verified_report_metrics_and_hides_raw_data(self):
  helper,calls=self.helper();value=observed.observe(helper,object());self.assertTrue(value['trialSucceeded']);self.assertTrue(value['startRequested']);self.assertTrue(value['startCommandReturned']);self.assertTrue(value['actualUnitStartedVerified']);self.assertEqual(value['report']['generationId'],'b'*32);self.assertEqual(value['report']['peakMemoryAndSwapBytes'],25000000);self.assertEqual(sum('start'in cmd for cmd,_,_ in calls),1);self.assertFalse(any('enable'in cmd for cmd,_,_ in calls));self.assertNotIn('203.0.113.1',json.dumps(value));self.assertNotIn('private-cursor',json.dumps(value));self.assertNotIn('do-not-print',json.dumps(value))
 def test_start_timeout_sets_requested_before_delegate_returns(self):
  helper,calls=self.helper('start');value=observed.observe(helper,object());self.assertFalse(value['trialSucceeded']);self.assertTrue(value['startRequested']);self.assertFalse(value['startCommandReturned']);self.assertFalse(value['actualUnitStartedVerified']);self.assertEqual(value['failedStage'],'start-request');self.assertEqual(value['reason'],'command-timeout')
 def test_prestart_timeout_does_not_claim_start(self):
  helper,calls=self.helper('cursor');value=observed.observe(helper,object());self.assertFalse(value['startRequested']);self.assertEqual(value['failedStage'],'global-cursor');self.assertEqual(sum('start'in cmd for cmd,_,_ in calls),0)
 def test_after_start_failure_never_claims_generation_or_verified_limits(self):
  helper,calls=self.helper('metrics');value=observed.observe(helper,object());self.assertTrue(value['startCommandReturned']);self.assertFalse(value['runtimeLimitsValidated']);self.assertNotIn('report',value);self.assertEqual(value['failedStage'],'journal-metrics')
 def test_original_timeout_pass_fds_and_arguments_unchanged(self):
  helper,calls=self.helper();observed.observe(helper,object());self.assertEqual(calls[0],(observed.properties_command(observed.TIMER),5,(17,)));self.assertEqual(calls[-1][1:],(2.25,()));self.assertFalse(any('--unit='+observed.SERVICE in c and '--show-cursor'in c for c,_,_ in calls))
 def test_original_cleanup_is_delegated_without_additional_stop(self):
  helper,calls=self.helper()
  def trial(bundle,review,ctx,runner):
   runner(observed.START,timeout=5);runner(observed.STOP,timeout=3);raise helper.OperatorError('trial-unit-failed')
  helper.trial=trial;value=observed.observe(helper,object());self.assertEqual([cmd for cmd,_,_ in calls],[observed.START,observed.STOP]);self.assertFalse(value['timerEnableAttempted'])
 def test_nonwhitelisted_message_and_command_are_not_exposed(self):
  helper,calls=self.helper();helper.trial=lambda *args,**kwargs:(_ for _ in ()).throw(RuntimeError('/private?sig=do-not-print'))
  value=observed.observe(helper,object());self.assertNotIn('do-not-print',json.dumps(value));self.assertEqual(value['reason'],'operator-validation-failed')
  helper.trial=lambda *args,**kwargs:kwargs['runner'](['/usr/bin/systemctl','enable',observed.TIMER],timeout=5)
  value=observed.observe(helper,object());self.assertEqual(calls,[]);self.assertFalse(value['startRequested'])
 def test_first_command_timeout_stays_sticky_when_original_cleanup_also_fails(self):
  helper,calls=self.helper()
  def command(cmd,timeout=30,pass_fds=()):
   calls.append((cmd,timeout,pass_fds))
   if '--output=json' in cmd:raise helper.OperatorError('command-timeout')
   if cmd==observed.properties_command(observed.SERVICE):raise helper.OperatorError('command-failed')
   return ''
  helper.command=command
  def trial(bundle,review,ctx,runner):
   runner(observed.START,timeout=5)
   try:runner(['/usr/bin/journalctl','--unit='+observed.SERVICE,'--after-cursor=private-cursor','--no-pager','--output=json'],timeout=5)
   except helper.OperatorError:runner(observed.properties_command(observed.SERVICE),timeout=5)
  helper.trial=trial;value=observed.observe(helper,object())
  self.assertEqual(value['failedStage'],'journal-metrics');self.assertEqual(value['reason'],'command-timeout');self.assertEqual(value['lastFailedStage'],'service-after-start');self.assertEqual(value['lastReason'],'command-failed');self.assertEqual(len(calls),3)
 def test_controller_deadline_after_start_keeps_attempt_flags(self):
  import contextlib,io,time
  helper,calls=self.helper()
  def trial(bundle,review,ctx,runner):runner(observed.START,timeout=5);time.sleep(4)
  helper.trial=trial;stream=io.StringIO();started=time.monotonic()
  with mock.patch.object(observed,'CONTROLLER_SECONDS',1),mock.patch.object(observed,'load_helper',return_value=helper),mock.patch.object(observed.os,'geteuid',return_value=0),mock.patch.object(observed.sys,'argv',['observed']),mock.patch.object(observed.pwd,'getpwnam',return_value=types.SimpleNamespace(pw_uid=1000)),mock.patch.object(observed.grp,'getgrnam',return_value=types.SimpleNamespace(gr_gid=1000)),contextlib.redirect_stdout(stream):
   self.assertEqual(observed.main(),1)
  value=json.loads(stream.getvalue());self.assertLess(time.monotonic()-started,2);self.assertTrue(value['startRequested']);self.assertTrue(value['startCommandReturned']);self.assertFalse(value['actualUnitStartedVerified']);self.assertEqual(value['reason'],'controller-deadline')
 def test_keyboard_interrupt_keeps_start_flags_without_new_cleanup(self):
  helper,calls=self.helper()
  def trial(bundle,review,ctx,runner):runner(observed.START,timeout=5);raise KeyboardInterrupt()
  helper.trial=trial;value=observed.observe(helper,object());self.assertTrue(value['startRequested']);self.assertTrue(value['startCommandReturned']);self.assertFalse(value['trialSucceeded']);self.assertEqual(len(calls),1)
 def test_main_preserves_shared_progress_if_interrupt_hits_final_summary(self):
  import contextlib,io
  helper,calls=self.helper()
  def trial(bundle,review,ctx,runner):runner(observed.START,timeout=5);return copy.deepcopy(self.report)
  helper.trial=trial;real_observe=observed.observe;ticks=[0]
  def clock():
   ticks[0]+=1
   if ticks[0]==4:raise KeyboardInterrupt()
   return ticks[0]/10
  def invoke(op,ctx,progress):return real_observe(op,ctx,clock=clock,progress=progress)
  stream=io.StringIO()
  with mock.patch.object(observed,'observe',side_effect=invoke),mock.patch.object(observed,'load_helper',return_value=helper),mock.patch.object(observed.os,'geteuid',return_value=0),mock.patch.object(observed.sys,'argv',['observed']),mock.patch.object(observed.pwd,'getpwnam',return_value=types.SimpleNamespace(pw_uid=1000)),mock.patch.object(observed.grp,'getgrnam',return_value=types.SimpleNamespace(gr_gid=1000)),contextlib.redirect_stdout(stream):
   self.assertEqual(observed.main(),1)
  value=json.loads(stream.getvalue());self.assertTrue(value['startRequested']);self.assertTrue(value['startCommandReturned']);self.assertTrue(value['actualUnitStartedVerified']);self.assertTrue(value['runtimeLimitsValidated']);self.assertEqual(value['report']['generationId'],'b'*32);self.assertFalse(value['trialSucceeded'])
 def test_manifest_authentication_precedes_any_operator_source_execution(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp).resolve();flag=root/'executed';source=('open('+repr(str(flag))+',"w").write("bad")\n').encode();helper=root/'op.py';helper.write_bytes(source);helper.chmod(0o600);manifest=root/'manifest.json';manifest.write_bytes(b'wrong');manifest.chmod(0o600)
   with mock.patch.object(observed,'HELPER_SHA',hashlib.sha256(source).hexdigest()),mock.patch.object(observed,'HELPER_BYTES',len(source)),mock.patch.object(observed,'MANIFEST_SHA',hashlib.sha256(b'right').hexdigest()):
    with self.assertRaises(observed.ObservationError):observed.load_helper(helper,manifest,os.getuid(),root)
   self.assertFalse(flag.exists())
if __name__=='__main__':unittest.main()
