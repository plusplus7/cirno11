import hashlib,importlib.util,json,os,shutil,stat,struct,tempfile,unittest
from pathlib import Path

def load(name,file):
 p=Path(__file__).with_name(file)
 if not p.exists():return None
 s=importlib.util.spec_from_file_location(name,p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
op=load('geo_operator','traffic-geo-operator.py');builder=load('geo_builder','traffic-geo-bundle.py')
def digest(b):return hashlib.sha256(b).hexdigest()
def elf():
 b=bytearray(120);b[:7]=b'\x7fELF\x02\x01\x01';struct.pack_into('<HHI',b,16,2,62,1);struct.pack_into('<Q',b,32,64);struct.pack_into('<HH',b,54,56,1);struct.pack_into('<I',b,64,1);return bytes(b)

class OperatorTests(unittest.TestCase):
 def setUp(self):
  self.assertIsNotNone(op,'independent geo operator missing');self.assertIsNotNone(builder,'independent geo builder missing')
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.base=Path(self.tmp.name).resolve();self.host=self.base/'host';self.host.mkdir(mode=0o700);self.layout=op.Layout(self.host,uid=os.getuid(),admin_uid=os.getuid(),admin_gid=os.getgid());self.source=self.base/'source';self.source.mkdir();self.dataset=self.base/'dataset';self.dataset.mkdir()
  for name in builder.SCRIPTS:(self.source/name).write_text('# fixture '+name+'\n')
  (self.source/'traffic_geo_contract.py').write_bytes(Path(__file__).with_name('traffic_geo_contract.py').read_bytes())
  self.helper=self.base/'helper';self.helper.write_bytes(elf());self.license=self.base/'LICENSE';self.license.write_text('fixture license\n')
  for name,source in [('THIRD_PARTY_NOTICES.txt','THIRD_PARTY_NOTICES.txt'),('vendor/HARDENING.patch','vendor/HARDENING.patch'),('README.md','README.md')]:
   target=self.source/'geoip'/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes((Path(__file__).parent/'geoip'/source).read_bytes())
  reader=self.source/'geoip/vendor/LICENSE.md';reader.write_text('fixture license\n');self.license.write_bytes(reader.read_bytes()+b'\n'+(self.source/'geoip/THIRD_PARTY_NOTICES.txt').read_bytes())
  dataset={'schemaVersion':1,'id':'fixture-123456','provider':'ip2region','upstream':{'commit':'a'*40},'ipv4':{},'ipv6':{}}
  for version in (4,6):
   name='ipv'+str(version);size=524544+(14 if version==4 else 38);data=bytearray(size);struct.pack_into('<HHIIIHH',data,0,3,1,1700000000,524544,524544,version,4);(self.dataset/(name+'.xdb')).write_bytes(data)
   dataset[name]={'file':name+'.xdb','bytes':size,'sha256':digest(data),'builtAt':'2023-11-14T22:13:20Z','header':{'structureVersion':3,'ipVersion':version,'runtimePointerBytes':4,'createdAtUnix':1700000000}}
  dataset['helper']={'file':'traffic-geo-lookup-linux-x86_64','sha256':digest(elf()),'bytes':len(elf()),'target':'x86_64-linux-musl','static':True};dataset['sources']=[{'file':'scripts/ops/geoip/vendor/LICENSE.md','sha256':digest(reader.read_bytes())}]
  (self.dataset/'manifest.json').write_text(json.dumps(dataset));self.baseline={}
  for path in op.BASELINE_PATHS:
   data=op.OLD_ENV if path==op.ENV else ('old '+path+'\n').encode();target=self.layout.path(path);target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data);target.chmod(0o600 if path==op.ENV else 0o644);self.baseline[path]={'sha256':digest(data),'bytes':len(data)}
  self.archive=self.base/'package.tar.gz';self.bundle=self.base/'bundle';self.plan=self.base/'review';self.calls=[]
  self.evidence=builder.build_bundle(self.source,self.dataset,self.helper,self.license,self.baseline,self.archive)
  self.bundle.mkdir(mode=0o700)
  import tarfile
  with tarfile.open(str(self.archive),'r:gz') as t:
   for item in t:
    p=self.bundle/item.name;p.write_bytes(t.extractfile(item).read());p.chmod(item.mode)
  private=self.layout.path(op.PRIVATE);private.mkdir(parents=True);private.chmod(0o700);(private/'collection-started-at').write_text('2026-11-08T15:19:57+00:00\n');(private/'snapshot.json').write_text('{"old":true}')
 def runner(self,cmd,timeout=30,**kwargs):
  self.calls.append(cmd)
  if cmd[:2]==['/usr/bin/systemctl','show']:
   return 'LoadState=loaded\nActiveState=inactive\nUnitFileState=disabled\nFragmentPath=/etc/systemd/system/'+(op.TIMER if op.TIMER in cmd else op.SERVICE)+'\nDropInPaths=\nNeedDaemonReload=no\nResult=success\nExecMainStatus=0\nInvocationID=\n'
  return ''
 def prepare(self,free=2**30):return op.prepare_plan(self.bundle,self.plan,self.layout,free_bytes=free)
 def apply(self):
  p=self.prepare();return op.apply_plan(self.bundle,self.plan,p['planSha256'],self.layout,runner=self.runner,free_bytes=2**30)
 def test_plan_binds_new_manifest_policy_and_actual_old_sources_without_writes(self):
  before=self.layout.path(op.GENERATOR).read_bytes();r=self.prepare();p=json.loads((self.plan/'plan.json').read_text());self.assertEqual(p['resourcePolicy'],'memory-swap-combined');self.assertEqual(p['memoryAndSwapLimitBytes'],134217728);self.assertEqual(r['planSha256'],digest((self.plan/'plan.json').read_bytes()));self.assertEqual(before,self.layout.path(op.GENERATOR).read_bytes());self.assertEqual(self.calls,[])
  self.assertIn('TRAFFIC_GEO_ROOT=',(self.plan/'environment.candidate').read_text());self.assertIn('TRAFFIC_GEO_HELPER=',(self.plan/'environment.candidate').read_text())
 def test_disk_peak_rejects_room_for_final_only_and_never_creates_plan(self):
  with self.assertRaisesRegex(op.OperatorError,'disk-space'):self.prepare(free=512*1024*1024+100)
  self.assertFalse(self.plan.exists())
 def test_bundle_and_plan_tamper_fail_before_system_commands(self):
  p=self.prepare();(self.plan/'environment.candidate').write_text('tampered')
  with self.assertRaises(op.OperatorError):op.apply_plan(self.bundle,self.plan,p['planSha256'],self.layout,runner=self.runner,free_bytes=2**30)
  self.assertFalse(self.calls)
 def test_wrong_review_hash_refused_before_stop(self):
  self.prepare()
  with self.assertRaisesRegex(op.OperatorError,'plan-hash'):op.apply_plan(self.bundle,self.plan,'0'*64,self.layout,runner=self.runner,free_bytes=2**30)
  self.assertFalse(self.calls)
 def test_apply_preserves_legacy_records_marker_snapshot_and_never_enables(self):
  private=self.layout.path(op.PRIVATE);before={p.name:p.read_bytes() for p in private.iterdir()};legacy=self.layout.path(op.LEGACY_OPERATOR).read_bytes();self.apply()
  self.assertEqual(before,{p.name:p.read_bytes() for p in private.iterdir()});self.assertEqual(legacy,self.layout.path(op.LEGACY_OPERATOR).read_bytes());self.assertFalse(any('enable' in c for c in self.calls));self.assertFalse(any('start' in c for c in self.calls))
  self.assertTrue(self.layout.path(op.GEO_ROOT+'/current').is_symlink());self.assertEqual(self.layout.path(op.GEO_ROOT+'/current').resolve().name,'fixture-123456');self.assertEqual(self.layout.path(op.HELPER).stat().st_mode&0o777,0o750)
  self.assertTrue(op.verify(self.bundle,self.plan,self.layout,runner=self.runner)['configured'])
 def test_apply_idempotent_and_rollback_restores_original_exact_files(self):
  original={p:self.layout.path(p).read_bytes() for p in op.BASELINE_PATHS};self.apply();count=len(self.calls);p=digest((self.plan/'plan.json').read_bytes());self.assertTrue(op.apply_plan(self.bundle,self.plan,p,self.layout,runner=self.runner,free_bytes=2**30)['alreadyApplied']);self.assertTrue(all(c[:2]==['/usr/bin/systemctl','show'] for c in self.calls[count:]))
  self.assertTrue(op.rollback(self.bundle,self.plan,self.layout,runner=self.runner)['rolledBack'])
  for p,data in original.items():self.assertEqual(self.layout.path(p).read_bytes(),data)
  self.assertFalse(self.layout.path(op.GEO_ROOT+'/current').exists());self.assertFalse(self.layout.path(op.HELPER).exists());self.assertFalse(self.layout.path(op.OPS+'/traffic-geolocation.py').exists())
 def test_rollback_refuses_new_source_drift_without_commands(self):
  self.apply();self.layout.path(op.GENERATOR).write_text('unrelated operator change');self.calls=[]
  with self.assertRaisesRegex(op.OperatorError,'drift'):op.rollback(self.bundle,self.plan,self.layout,runner=self.runner)
  self.assertFalse(self.calls)
 def test_failure_compensates_and_recovery_can_be_retried(self):
  p=self.prepare();old=self.layout.path(op.GENERATOR).read_bytes();normal=op.write_target;failed=[False]
  def fail(path,*a,**kw):
   if str(path).endswith('traffic_geo_contract.py') and not failed[0]:failed[0]=True;raise op.OperatorError('synthetic-install')
   return normal(path,*a,**kw)
  from unittest.mock import patch
  with patch.object(op,'write_target',side_effect=fail):
   with self.assertRaises(op.OperatorError):op.apply_plan(self.bundle,self.plan,p['planSha256'],self.layout,runner=self.runner,free_bytes=2**30)
  self.assertEqual(self.layout.path(op.GENERATOR).read_bytes(),old);self.assertIn(op.read_state(self.plan,self.layout)['phase'],('rolled-back-after-failure','recovery-required'))
 def test_secure_paths_refuse_symlinks_and_writable_payloads(self):
  path=self.bundle/'traffic-geolocation.py';path.chmod(0o666)
  with self.assertRaises(op.OperatorError):self.prepare()
  path.chmod(0o640);self.layout.path(op.OPS).rename(self.layout.path(op.OPS+'-outside'));self.layout.path(op.OPS).symlink_to(self.layout.path(op.OPS+'-outside'),target_is_directory=True)
  with self.assertRaises(op.OperatorError):self.prepare()
 def test_stop_state_is_verified_before_any_install(self):
  p=self.prepare();before=self.layout.path(op.GENERATOR).read_bytes()
  def active(cmd,timeout=30,**kwargs):
   self.calls.append(cmd)
   return 'LoadState=loaded\nActiveState=active\nUnitFileState=enabled\n' if 'show' in cmd else ''
  with self.assertRaises(op.OperatorError):op.apply_plan(self.bundle,self.plan,p['planSha256'],self.layout,runner=active,free_bytes=2**30)
  self.assertEqual(before,self.layout.path(op.GENERATOR).read_bytes())
 def test_version_limit_refuses_third_directory_without_deleting_anything(self):
  versions=self.layout.path(op.GEO_ROOT+'/versions');versions.mkdir(parents=True)
  for name in ('older-a','older-b'):(versions/name).mkdir()
  with self.assertRaisesRegex(op.OperatorError,'version-retention'):self.prepare()
  self.assertEqual(sorted(p.name for p in versions.iterdir()),['older-a','older-b'])
 def test_trial_refuses_drift_and_never_starts_or_enables_when_invalid(self):
  self.apply();self.layout.path(op.HELPER).write_bytes(b'changed');self.calls=[]
  with self.assertRaises(op.OperatorError):op.trial(self.bundle,self.plan,self.layout,runner=self.runner)
  self.assertFalse(any('start' in c or 'enable' in c for c in self.calls))
 def test_entry_authentication_binds_executed_copy_to_manifest(self):
  path=self.base/'entry.py';path.write_bytes((self.bundle/'traffic-geo-operator.py').read_bytes());path.chmod(0o600)
  op.authenticate_entry(path,self.bundle,self.layout)
  path.write_text('print("unreviewed")')
  with self.assertRaisesRegex(op.OperatorError,'entry'):op.authenticate_entry(path,self.bundle,self.layout)
 def test_applied_rerun_refuses_enabled_timer_instead_of_claiming_false(self):
  self.apply();p=digest((self.plan/'plan.json').read_bytes())
  def active(cmd,timeout=30,**kwargs):return 'ActiveState=active\nUnitFileState=enabled\n'
  with self.assertRaises(op.OperatorError):op.apply_plan(self.bundle,self.plan,p,self.layout,runner=active,free_bytes=2**30)
 def test_failed_restore_keeps_recovery_required_and_rollback_retries(self):
  from unittest.mock import patch
  p=self.prepare();original=op.write_target;seen=[False]
  def fail(path,*a,**kw):
   if str(path).endswith('traffic_geo_contract.py'):seen[0]=True;raise op.OperatorError('install-failed')
   if seen[0] and str(path).endswith('traffic-diagnostics.py'):raise op.OperatorError('restore-failed')
   return original(path,*a,**kw)
  with patch.object(op,'write_target',side_effect=fail):
   with self.assertRaisesRegex(op.OperatorError,'recovery-required'):op.apply_plan(self.bundle,self.plan,p['planSha256'],self.layout,runner=self.runner,free_bytes=2**30)
  self.assertEqual(op.read_state(self.plan,self.layout)['phase'],'recovery-required');self.assertTrue(op.rollback(self.bundle,self.plan,self.layout,runner=self.runner)['rolledBack'])
 def trial_runner(self,mutate=None):
  snapshot=json.loads((Path(__file__).resolve().parents[2]/'tests/fixtures/traffic-geolocation.json').read_text());generation='a'*32;invocation='c'*32;manifest=json.loads((self.dataset/'manifest.json').read_text());snapshot['generationId']=generation;geo=snapshot['geolocation'];geo['generationId']=generation;geo['dataset']={'id':manifest['id'],**{k:{n:manifest[k][n] for n in ('sha256','bytes','builtAt')} for k in ('ipv4','ipv6')}}
  if mutate:mutate(snapshot)
  private=self.layout.path(op.PRIVATE);started=[False]
  metrics=dict(supported=True,cgroupVersion=1,resourcePolicy='memory-swap-combined',memoryLimitBytes=134217728,memoryAndSwapLimitBytes=134217728,peakMemoryBytes=32000000,peakMemoryAndSwapBytes=33000000,cpuQuotaFraction=.25,memoryOomEvents=3)
  def runner(cmd,timeout=30,**kwargs):
   self.calls.append(cmd)
   if cmd[:2]==['/usr/bin/systemctl','start']:
    started[0]=True
    for name,value in [('attempt.json',dict(invocationId=invocation,generationId=generation)),('status.json',dict(outcome='success',reason=None,generationId=generation)),('snapshot.json',snapshot)]:
     p=private/name;p.write_text(json.dumps(value));p.chmod(0o600)
    (private/'.lock').touch();(private/'.lock').chmod(0o600);return ''
   if cmd[0]=='/usr/bin/journalctl':
    if '--show-cursor' in cmd:return '-- cursor: do-not-print-this-cursor\n'
    return json.dumps(dict(_SYSTEMD_UNIT=op.SERVICE,_SYSTEMD_INVOCATION_ID=invocation,MESSAGE=json.dumps(metrics)))+'\n'
   text=self.runner(cmd,timeout,**kwargs)
   if started[0] and op.SERVICE in cmd and 'show' in cmd:text=text.replace('InvocationID=\n','InvocationID='+invocation+'\n')
   return text
  return runner
 def test_trial_uses_original_unit_once_and_validates_new_generation_dataset(self):
  self.apply();self.calls=[];result=op.trial(self.bundle,self.plan,self.layout,runner=self.trial_runner())
  self.assertTrue(result['trialSucceeded']);self.assertEqual(result['datasetId'],'fixture-123456');self.assertTrue(result['runtimeLimitsValidated']);self.assertEqual(sum(c[:2]==['/usr/bin/systemctl','start'] for c in self.calls),1);self.assertFalse(any('enable' in c for c in self.calls));self.assertNotIn('do-not-print',json.dumps(result));self.assertEqual(result['memoryOomEventsCumulative'],3)
 def test_trial_rejects_different_dataset_generation_without_publishing_receipt(self):
  self.apply()
  with self.assertRaisesRegex(op.OperatorError,'generation'):op.trial(self.bundle,self.plan,self.layout,runner=self.trial_runner(lambda s:s['geolocation'].update(generationId='other')))
  self.assertFalse((self.plan/'trial-report.json').exists())
 def test_private_fifo_and_external_current_are_rejected(self):
  root=self.layout.path(op.GEO_ROOT);root.mkdir(parents=True);(root/'current').symlink_to(self.base)
  with self.assertRaises(op.OperatorError):self.prepare()
 def test_manager_unit_identity_is_checked_before_stop_or_disable(self):
  p=self.prepare()
  def wrong(cmd,timeout=30,**kwargs):
   value=self.runner(cmd,timeout,**kwargs)
   return value.replace('/etc/systemd/system/'+op.SERVICE,'/etc/systemd/system/cirno11-api.service')
  with self.assertRaises(op.OperatorError):op.apply_plan(self.bundle,self.plan,p['planSha256'],self.layout,runner=wrong,free_bytes=2**30)
  self.assertFalse(any(c[:2] in (['/usr/bin/systemctl','stop'],['/usr/bin/systemctl','disable']) for c in self.calls))
 def test_installed_permission_drift_is_not_silently_accepted(self):
  self.apply();self.layout.path(op.HELPER).chmod(0o755)
  with self.assertRaisesRegex(op.OperatorError,'metadata'):op.verify(self.bundle,self.plan,self.layout,runner=self.runner)
 def test_operator_rejects_other_static_elf_even_if_payload_manifest_rehashed(self):
  helper=self.bundle/'traffic-geo-lookup';data=bytearray(helper.read_bytes());data[-1]=7;helper.write_bytes(data);manifest=json.loads((self.bundle/'manifest.json').read_text());manifest['files']['traffic-geo-lookup']['sha256']=digest(data);(self.bundle/'manifest.json').write_text(json.dumps(manifest));checks={n:row['sha256'] for n,row in manifest['files'].items()};checks['manifest.json']=digest((self.bundle/'manifest.json').read_bytes());(self.bundle/'SHA256SUMS').write_text(''.join(h+'  '+n+'\n' for n,h in sorted(checks.items())))
  with self.assertRaisesRegex(op.OperatorError,'helper-provenance'):self.prepare()
 def test_failed_atomic_pointer_does_not_leave_own_temporary_symlink(self):
  from unittest.mock import patch
  p=self.prepare();original=op.os.replace
  def fail(source,target):
   if str(source).endswith('.current-traffic-geo'):raise OSError('synthetic pointer failure')
   return original(source,target)
  with patch.object(op.os,'replace',side_effect=fail):
   with self.assertRaises(op.OperatorError):op.apply_plan(self.bundle,self.plan,p['planSha256'],self.layout,runner=self.runner,free_bytes=2**30)
  self.assertFalse(self.layout.path(op.GEO_ROOT+'/.current-traffic-geo').is_symlink());self.assertFalse(self.layout.path(op.GEO_ROOT+'/current').is_symlink())
 def test_archive_disk_gate_runs_before_root_copy_and_extraction(self):
  target=self.base/'new-extracted'
  with self.assertRaisesRegex(op.OperatorError,'disk-space'):op.unpack_bundle(self.archive,digest(self.archive.read_bytes()),self.evidence['manifestSha256'],target,self.layout,free_bytes=512*1024*1024+100)
  self.assertFalse(target.exists());self.assertFalse(target.parent.joinpath('geo-package.tar.gz').exists())
 def test_authenticated_unpack_refuses_wrong_sha_and_extracts_safe_flat_files(self):
  target=self.base/'extracted'
  with self.assertRaisesRegex(op.OperatorError,'archive'):op.unpack_bundle(self.archive,'0'*64,self.evidence['manifestSha256'],target,self.layout,free_bytes=2**30)
  self.assertFalse(target.exists())
  result=op.unpack_bundle(self.archive,digest(self.archive.read_bytes()),self.evidence['manifestSha256'],target,self.layout,free_bytes=2**30)
  self.assertEqual(result['bundleManifestSha256'],self.evidence['manifestSha256']);self.assertEqual(target.stat().st_mode&0o777,0o700);self.assertTrue(op.manifest_bundle(target,self.layout))
 def test_corrupted_backup_metadata_is_rejected_before_rollback_commands(self):
  self.apply();p=self.plan/'backup/state.json';state=json.loads(p.read_text());state['targets'][op.ENV]['uid']=os.getuid()+1;p.write_text(json.dumps(state));self.calls=[]
  with self.assertRaisesRegex(op.OperatorError,'state'):op.rollback(self.bundle,self.plan,self.layout,runner=self.runner)
  self.assertFalse(self.calls)
 def test_database_directory_metadata_drift_fails_verification(self):
  self.apply();self.layout.path(op.GEO_ROOT+'/versions').chmod(0o700)
  with self.assertRaisesRegex(op.OperatorError,'directory-metadata'):op.verify(self.bundle,self.plan,self.layout,runner=self.runner)
 def test_rollback_idempotence_does_not_claim_disabled_after_external_enable(self):
  self.apply();op.rollback(self.bundle,self.plan,self.layout,runner=self.runner)
  def active(cmd,timeout=30,**kwargs):
   text=self.runner(cmd,timeout,**kwargs)
   return text.replace('ActiveState=inactive','ActiveState=active').replace('UnitFileState=disabled','UnitFileState=enabled') if op.TIMER in cmd else text
  with self.assertRaisesRegex(op.OperatorError,'stopped'):op.rollback(self.bundle,self.plan,self.layout,runner=active)
if __name__=='__main__':unittest.main()
