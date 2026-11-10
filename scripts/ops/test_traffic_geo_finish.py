import contextlib,copy,importlib.util,json,pathlib,types,unittest
path=pathlib.Path(__file__).with_name('traffic-geo-finish.py')
if path.exists():
 spec=importlib.util.spec_from_file_location('geo_finish',path);finish=importlib.util.module_from_spec(spec);spec.loader.exec_module(finish)
else:finish=None
class FinishTests(unittest.TestCase):
 def setUp(self):
  self.assertIsNotNone(finish,'confirmed-generation timer finish entry must exist')
  root=pathlib.Path(__file__).resolve().parents[2];self.snapshot=json.loads((root/'tests/fixtures/traffic-geolocation.json').read_text());self.snapshot['source']['goaccessVersion']='1.12';self.snapshot['generationId']=finish.GENERATION;self.snapshot['geolocation']['generationId']=finish.GENERATION;self.snapshot['geolocation']['dataset']['id']=finish.DATASET
  spec=importlib.util.spec_from_file_location('validator',pathlib.Path(__file__).with_name('traffic-diagnostics.py'));self.validator=importlib.util.module_from_spec(spec);spec.loader.exec_module(self.validator)
  self.receipt={'trialSucceeded':True,'runtimeLimitsValidated':True,'unitStartedOnce':True,'timerVerifiedDisabled':True,'generationId':finish.GENERATION,'datasetId':finish.DATASET,'memoryAndSwapLimitBytes':134217728,'peakMemoryAndSwapBytes':62849024,'cpuQuotaFraction':.25,'elapsedSeconds':10.894,'workspaceBytes':105704,'memoryOomEventsCumulative':0}
  self.attempt={'generationId':finish.GENERATION,'invocationId':finish.INVOCATION};self.status={'schemaVersion':1,'generationId':finish.GENERATION,'outcome':'success','reason':None,'attemptedAt':self.snapshot['generatedAt']};self.calls=[];self.mode=None;self.metadata_ok=True;self.baseline_ok=True
  def unit(name,state,file_state):return {'LoadState':'loaded','ActiveState':state,'UnitFileState':file_state,'FragmentPath':'/etc/systemd/system/'+name,'DropInPaths':'','NeedDaemonReload':'no','Result':'success','ExecMainStatus':'0','InvocationID':''}
  self.timer=unit(finish.TIMER,'inactive','disabled');self.service=unit(finish.SERVICE,'inactive','static');self.next='Mon 2026-11-09 15:00:25 CST';self.last=''
  class OperatorError(Exception):pass
  def command(cmd,timeout=30,pass_fds=()):
   self.calls.append(cmd);self.assertLessEqual(timeout,10)
   if cmd==finish.ENABLE:
    self.timer.update(ActiveState='active',UnitFileState='enabled',SubState='waiting')
    if self.mode=='natural-deactivating':self.service['ActiveState']='deactivating'
    if self.mode=='partial-enable':raise OperatorError('command-failed')
    if self.mode=='natural-trigger':self.service['ActiveState']='activating';self.last='Mon 2026-11-09 15:00:25 CST';self.next='n/a';self.timer['SubState']='running';self.snapshot['generationId']='new-natural-generation'
    if self.mode=='metadata-drift':self.metadata_ok=False
    if self.mode=='baseline-drift':self.baseline_ok=False
    if self.mode=='no-next':self.next=''
    return ''
   if cmd==finish.DISABLE:self.timer.update(ActiveState='inactive',UnitFileState='disabled');return ''
   if cmd[:2]==['/usr/bin/systemctl','show']:
    if cmd==finish.SCHEDULE and self.mode in ('natural-race','natural-deactivating'):
     self.timer['SubState']='running';self.next='n/a';self.last='Mon 2026-11-09 15:00:25 CST'
    row=dict(self.timer if cmd[2]==finish.TIMER else self.service)
    if cmd==finish.SCHEDULE:row.update(NextElapseUSecRealtime=self.next,LastTriggerUSec=self.last)
    return '\n'.join(k+'='+v for k,v in row.items())+'\n'
   self.fail('unexpected command')
  def properties(runner,unit):return dict(x.split('=',1) for x in runner(finish.properties_command(unit),timeout=5).splitlines())
  def verify(*args,**kwargs):
   if self.timer['UnitFileState']!='disabled':raise OperatorError('service-or-timer-not-stopped')
   return {'configured':True}
  def validate_installed(*args):
   if not self.metadata_ok:raise OperatorError('installed-metadata-drift')
  manifest={'datasetId':finish.DATASET,'files':{name+'.xdb':{'sha256':self.snapshot['geolocation']['dataset'][name]['sha256']} for name in ['ipv4','ipv6']}}
  self.dataset_manifest={'id':finish.DATASET,**{name:copy.deepcopy(self.snapshot['geolocation']['dataset'][name]) for name in ['ipv4','ipv6']}}
  for name in ['ipv4','ipv6']:manifest['files'][name+'.xdb']['bytes']=self.dataset_manifest[name]['bytes']
  def load_plan(*args,**kwargs):
   if not self.baseline_ok:raise OperatorError('baseline-drift')
   return {},manifest
  self.op=types.SimpleNamespace(command=command,OperatorError=OperatorError,properties=properties,verify=verify,load_plan=load_plan,validate_installed=validate_installed,transaction_lock=lambda ctx:contextlib.nullcontext(),read_json=lambda path,*args,**kwargs:copy.deepcopy(self.dataset_manifest if pathlib.Path(path).name=='dataset-manifest.json' else self.receipt),private_json=lambda ctx,name,limit:copy.deepcopy({'attempt.json':self.attempt,'status.json':self.status,'snapshot.json':self.snapshot}[name]))
 def run_finish(self):return finish.complete(self.op,object(),validator=lambda op,ctx,s:self.validator.validate_snapshot(s))
 def test_confirmed_proof_then_only_timer_enable(self):
  result=self.run_finish();self.assertTrue(result['timerEnabled']);self.assertEqual(result['generationVerified'],finish.GENERATION);self.assertFalse(result['analysisStartRequested']);self.assertEqual(sum(c==finish.ENABLE for c in self.calls),1);self.assertFalse(any('start'in c or 'stop'in c for c in self.calls));self.assertNotIn('2001:db8',json.dumps(result))
 def test_receipt_drift_refuses_before_enable(self):
  for change in [{'generationId':'old'},{'runtimeLimitsValidated':False},{'peakMemoryAndSwapBytes':134217729},{'datasetId':'old'},{'elapsedSeconds':121}]:
   before=copy.deepcopy(self.receipt);self.receipt.update(change)
   with self.assertRaises(finish.FinishError):self.run_finish()
   self.assertNotIn(finish.ENABLE,self.calls);self.receipt=before
 def test_snapshot_generation_invocation_or_contract_drift_refused(self):
  self.attempt['invocationId']='other'
  with self.assertRaises(finish.FinishError):self.run_finish()
  self.attempt['invocationId']=finish.INVOCATION;self.snapshot['geolocation']['locatedRequests']=99999
  with self.assertRaises(finish.FinishError):self.run_finish()
  self.assertNotIn(finish.ENABLE,self.calls)
 def test_valid_hex_dataset_sha_tampering_refused_before_enable(self):
  self.snapshot['geolocation']['dataset']['ipv4']['sha256']='c'*64
  with self.assertRaises(finish.FinishError):self.run_finish()
  self.assertNotIn(finish.ENABLE,self.calls)
 def test_missing_status_reason_is_not_a_complete_success_status(self):
  self.status.pop('reason')
  with self.assertRaises(finish.FinishError):self.run_finish()
  self.assertNotIn(finish.ENABLE,self.calls)
 def test_interrupt_after_verified_enable_keeps_sticky_progress(self):
  class InterruptedExit:
   def __enter__(self):return None
   def __exit__(self,*args):raise KeyboardInterrupt()
  self.op.transaction_lock=lambda ctx:InterruptedExit();progress={}
  with self.assertRaises(finish.FinishError):finish.complete(self.op,object(),validator=lambda op,ctx,s:self.validator.validate_snapshot(s),progress=progress)
  self.assertTrue(progress['timerEnableAttempted']);self.assertTrue(progress['timerEnabledVerified']);self.assertFalse(progress['recoveryRequired'])
 def test_late_interrupt_compensation_clears_enabled_claim(self):
  class InterruptingProgress(dict):
   interrupted=False
   def update(self,*args,**kwargs):
    super().update(*args,**kwargs)
    if kwargs.get('timerEnabled') is True and not self.interrupted:
     self.interrupted=True;raise KeyboardInterrupt()
  progress=InterruptingProgress()
  with self.assertRaises(finish.FinishError):finish.complete(self.op,object(),validator=lambda op,ctx,s:self.validator.validate_snapshot(s),progress=progress)
  self.assertTrue(progress['timerEnableAttempted']);self.assertTrue(progress['timerDisabledVerified']);self.assertFalse(progress['timerEnabled']);self.assertFalse(progress['timerEnabledVerified']);self.assertIn(finish.DISABLE,self.calls)
 def test_timer_manager_identity_drift_refused(self):
  self.timer['FragmentPath']='/unexpected'
  with self.assertRaises(finish.FinishError):self.run_finish()
  self.assertNotIn(finish.ENABLE,self.calls)
 def test_natural_start_after_enable_is_not_misclassified_or_stopped(self):
  self.mode='natural-trigger';result=self.run_finish();self.assertTrue(result['timerEnabled']);self.assertEqual(result['serviceStateAfter'],'activating');self.assertTrue(result['nextSchedulePending']);self.assertFalse(result['analysisStartRequested']);self.assertNotIn(finish.DISABLE,self.calls)
 def test_natural_tick_between_service_read_and_schedule_is_pending(self):
  self.mode='natural-race';result=self.run_finish();self.assertTrue(result['nextSchedulePending']);self.assertEqual(result['serviceStateAfter'],'inactive');self.assertNotIn(finish.DISABLE,self.calls)
 def test_natural_stop_post_is_pending_without_disabling_timer(self):
  self.mode='natural-deactivating';result=self.run_finish();self.assertTrue(result['nextSchedulePending']);self.assertEqual(result['serviceStateAfter'],'deactivating');self.assertNotIn(finish.DISABLE,self.calls)
 def test_partial_enable_is_compensated_only_for_original_timer(self):
  self.mode='partial-enable'
  with self.assertRaises(finish.FinishError):self.run_finish()
  self.assertEqual(self.timer['UnitFileState'],'disabled');self.assertEqual(sum(c==finish.DISABLE for c in self.calls),1);self.assertFalse(any(c[:2]==['/usr/bin/systemctl','stop'] for c in self.calls))
 def test_missing_next_schedule_compensated(self):
  self.mode='no-next'
  with self.assertRaises(finish.FinishError):self.run_finish()
  self.assertIn(finish.DISABLE,self.calls)
 def test_post_enable_config_drift_requires_recovery_no_unsafe_disable(self):
  self.mode='metadata-drift'
  with self.assertRaisesRegex(finish.FinishError,'recovery-required'):self.run_finish()
  self.assertNotIn(finish.DISABLE,self.calls)
 def test_post_enable_original_baseline_drift_blocks_compensation(self):
  self.mode='baseline-drift'
  with self.assertRaisesRegex(finish.FinishError,'recovery-required'):self.run_finish()
  self.assertNotIn(finish.DISABLE,self.calls)
 def test_repeat_when_enabled_refuses_without_mutating_timer(self):
  self.timer.update(ActiveState='active',UnitFileState='enabled',SubState='waiting')
  with self.assertRaises(finish.FinishError):self.run_finish()
  self.assertNotIn(finish.ENABLE,self.calls);self.assertNotIn(finish.DISABLE,self.calls)
if __name__=='__main__':unittest.main()
