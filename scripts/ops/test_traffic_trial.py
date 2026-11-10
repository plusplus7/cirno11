#!/usr/bin/env python3
import importlib.util,json,os,pathlib,tempfile,unittest
spec=importlib.util.spec_from_file_location('trial',pathlib.Path(__file__).with_name('traffic-trial.py'));trial=importlib.util.module_from_spec(spec)
try:spec.loader.exec_module(trial)
except FileNotFoundError:trial=None
ID='a'*32;GEN='b'*32
class TrialTests(unittest.TestCase):
 def setUp(self):
  self.assertIsNotNone(trial,'single-run trial entry must exist')
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=pathlib.Path(self.tmp.name).resolve();self.ctx=trial.Settings(self.root,os.geteuid(),os.geteuid());self.calls=[];self.started=False
  self.ctx.anchors={}
  for name in trial.ANCHORS:
   p=self.ctx.path(name);p.parent.mkdir(parents=True,exist_ok=True);p.write_text('pinned '+name);p.chmod(0o644);self.ctx.anchors[name]=trial.sha(p.read_bytes())
  private=self.ctx.path(trial.PRIVATE);private.mkdir(parents=True,mode=0o700);(private/'.lock').write_bytes(b'');(private/'.lock').chmod(0o600)
  env=self.ctx.path(trial.ENV);env.parent.mkdir(parents=True,mode=0o700);env.write_bytes(trial.ENV_BYTES);env.chmod(0o600)
  self.metric={'resourcePolicy':'memory-swap-combined','cgroupVersion':1,'supported':True,'memoryLimitBytes':134217728,'memoryAndSwapLimitBytes':134217728,'peakMemoryBytes':12000000,'peakMemoryAndSwapBytes':12000000,'memoryOomEvents':0,'memoryLimitEvents':0,'cpuQuotaFraction':.25}
 def runner(self,cmd,timeout):
  self.calls.append(cmd)
  if 'start' in cmd:
   self.started=True;private=self.ctx.path(trial.PRIVATE)
   for name,value in {'attempt.json':{'invocationId':ID,'generationId':GEN},'status.json':{'schemaVersion':1,'generationId':GEN,'attemptedAt':'2026-11-08T16:00:00+00:00','outcome':'success','reason':None},'snapshot.json':{'schemaVersion':1,'generationId':GEN,'generatedAt':'2026-11-08T16:00:01+00:00','windowStart':'2026-11-02T00:00:00+08:00','dataThrough':'2026-11-08T23:50:00+08:00','source':{'inputBytes':231},'summary':{'requests':1,'visitors':1,'bytes':100,'errorRequests':0}}}.items():
    p=private/name;p.write_text(json.dumps(value));p.chmod(0o600)
   return ''
  if '--show-cursor' in cmd:return '-- cursor: cursor1\n'
  if cmd[0].endswith('journalctl'):return json.dumps({'_SYSTEMD_UNIT':'traffic-diagnostics.service','_SYSTEMD_INVOCATION_ID':ID,'MESSAGE':json.dumps(self.metric)})+'\n'
  if 'traffic-diagnostics.timer' in cmd:return 'ActiveState=inactive\nUnitFileState=disabled\n'
  return 'ActiveState=inactive\nLoadState=loaded\nFragmentPath=/etc/systemd/system/traffic-diagnostics.service\nDropInPaths=\nNeedDaemonReload=no\nResult=success\nExecMainStatus=0\nInvocationID='+ (ID if self.started else '0'*32)+'\n'
 def test_command_timeouts_identify_fixed_stage_and_start_request(self):
  for target,stage,requested in [('timer','timer-before',False),('service','service-before',False),('cursor','journal-cursor',False),('start','start-request',True),('wait','wait-service',True),('metrics','wait-journal',True),('confirm','confirm-completion',True),('after','timer-after',True)]:
   self.started=False;original=self.runner;service_reads=[0]
   def runner(cmd,timeout):
    self.assertLessEqual(timeout,5)
    if 'show' in cmd and trial.SERVICE in cmd:service_reads[0]+=1
    hit=((target=='timer' and trial.TIMER in cmd and not self.started) or (target=='service' and trial.SERVICE in cmd and 'show' in cmd and not self.started) or (target=='cursor' and '--show-cursor' in cmd) or (target=='start' and 'start' in cmd) or (target=='wait' and self.started and 'show' in cmd and trial.SERVICE in cmd) or (target=='metrics' and cmd[0].endswith('journalctl') and '--show-cursor' not in cmd) or (target=='confirm' and service_reads[0]==3) or (target=='after' and self.started and trial.TIMER in cmd))
    if hit:raise trial.TrialError('command-timeout')
    return original(cmd,timeout)
   with self.subTest(target=target):
    with self.assertRaises(trial.TrialError) as caught:trial.execute(self.ctx,runner)
    value=trial.failure(caught.exception)
    self.assertEqual(value['reason'],'command-timeout');self.assertEqual(value['stage'],stage);self.assertEqual(value['startRequested'],requested)
 def test_unexpected_command_failure_does_not_expose_arguments(self):
  def runner(cmd,timeout):raise OSError('/secret?ip=203.0.113.1')
  with self.assertRaises(trial.TrialError) as caught:trial.execute(self.ctx,runner)
  value=trial.failure(caught.exception);self.assertEqual(value['stage'],'timer-before');self.assertFalse(value['startRequested']);self.assertNotIn('203.0.113.1',json.dumps(value))
 def test_success_runs_once_and_limits_come_from_invocation_metrics(self):
  value=trial.execute(self.ctx,self.runner);self.assertTrue(value['runtimeLimitsValidated']);self.assertEqual(value['summary']['requests'],1);self.assertEqual(sum('start' in c for c in self.calls),1);self.assertFalse(any('enable' in c for c in self.calls));self.assertNotIn('/blog',json.dumps(value))
 def test_timer_enabled_refuses_before_start(self):
  original=self.runner
  def runner(cmd,timeout):return 'ActiveState=active\nUnitFileState=enabled\n' if 'traffic-diagnostics.timer' in cmd else original(cmd,timeout)
  with self.assertRaisesRegex(trial.TrialError,'timer'):trial.execute(self.ctx,runner)
  self.assertFalse(self.started)
 def test_source_drift_refuses_before_start(self):
  self.ctx.path(next(iter(self.ctx.anchors))).write_text('changed')
  with self.assertRaisesRegex(trial.TrialError,'source'):trial.execute(self.ctx,self.runner)
  self.assertFalse(self.started)
 def test_stale_invocation_metric_is_never_accepted(self):
  original=self.runner
  def runner(cmd,timeout):
   if cmd[0].endswith('journalctl') and '--show-cursor' not in cmd:return json.dumps({'_SYSTEMD_UNIT':'traffic-diagnostics.service','_SYSTEMD_INVOCATION_ID':'c'*32,'MESSAGE':json.dumps(self.metric)})
   return original(cmd,timeout)
  with self.assertRaisesRegex(trial.TrialError,'metrics'):trial.execute(self.ctx,runner)
 def test_report_unsupported_does_not_hardcode_validated(self):
  self.metric['supported']=False
  with self.assertRaisesRegex(trial.TrialError,'guard'):trial.execute(self.ctx,self.runner)
 def test_old_snapshot_or_attempt_generation_rejected(self):
  original=self.runner
  def runner(cmd,timeout):
   result=original(cmd,timeout)
   if 'start' in cmd:
    p=self.ctx.path(trial.PRIVATE)/'snapshot.json';value=json.loads(p.read_text());value['generationId']='c'*32;p.write_text(json.dumps(value))
   return result
  with self.assertRaisesRegex(trial.TrialError,'generation'):trial.execute(self.ctx,runner)
 def test_only_safe_summary_is_returned(self):
  original=self.runner
  def runner(cmd,timeout):
   result=original(cmd,timeout)
   if 'start' in cmd:
    p=self.ctx.path(trial.PRIVATE)/'snapshot.json';value=json.loads(p.read_text());value['panels']={'ips':['203.0.113.1'],'paths':['/secret?sig=credential']};p.write_text(json.dumps(value))
   return result
  value=trial.execute(self.ctx,runner);text=json.dumps(value);self.assertNotIn('203.0.113.1',text);self.assertNotIn('/secret',text);self.assertNotIn('credential',text)
 def test_env_drift_refuses_before_root_guard_start(self):
  self.ctx.path(trial.ENV).write_bytes(trial.ENV_BYTES+b'PYTHONPATH=/untrusted\n')
  with self.assertRaisesRegex(trial.TrialError,'environment'):trial.execute(self.ctx,self.runner)
  self.assertFalse(self.started)
 def test_corrupt_summary_is_safe_error(self):
  original=self.runner
  def runner(cmd,timeout):
   result=original(cmd,timeout)
   if 'start' in cmd:
    p=self.ctx.path(trial.PRIVATE)/'snapshot.json';value=json.loads(p.read_text());value['summary']=[];p.write_text(json.dumps(value))
   return result
  with self.assertRaises(trial.TrialError):trial.execute(self.ctx,runner)
 def test_inactive_cleared_invocation_uses_cursor_bound_journal(self):
  original=self.runner
  def runner(cmd,timeout):
   result=original(cmd,timeout)
   if 'show' in cmd and 'traffic-diagnostics.service' in cmd and self.started:result=result.replace(ID,'0'*32)
   return result
  self.assertTrue(trial.execute(self.ctx,runner)['runtimeLimitsValidated'])
 def test_completed_run_over120_seconds_not_accepted(self):
  tick=[0]
  def clock():tick[0]+=1;return 0 if tick[0]==1 else 121
  with self.assertRaisesRegex(trial.TrialError,'time-budget'):trial.execute(self.ctx,self.runner,clock=clock)
 def test_lock_release_is_actually_checked(self):
  import fcntl
  fd=os.open(str(self.ctx.path(trial.PRIVATE)/'.lock'),os.O_RDONLY)
  try:
   fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
   with self.assertRaisesRegex(trial.TrialError,'lock'):trial.execute(self.ctx,self.runner)
  finally:os.close(fd)
 def test_command_output_is_stream_bounded(self):
  import sys
  with self.assertRaisesRegex(trial.TrialError,'output-limit'):trial.run([sys.executable,'-c','import sys;sys.stdout.buffer.write(b"x"*2097152)'],2)
 def test_invalid_output_encoding_is_safe(self):
  import sys
  with self.assertRaisesRegex(trial.TrialError,'invalid-command-output'):trial.run([sys.executable,'-c','import sys;sys.stdout.buffer.write(bytes([255]))'],2)
 def test_previous_nonzero_id_then_inactive_zero_uses_new_journal_id(self):
  original=self.runner
  def runner(cmd,timeout):
   result=original(cmd,timeout)
   if 'show' in cmd and 'traffic-diagnostics.service' in cmd:return result.replace(ID,'0'*32) if self.started else result.replace('0'*32,'c'*32)
   return result
  self.assertTrue(trial.execute(self.ctx,runner)['runtimeLimitsValidated'])
if __name__=='__main__':unittest.main()
