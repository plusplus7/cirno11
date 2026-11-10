#!/usr/bin/env python3
import hashlib,importlib.util,io,json,os,pathlib,tarfile,tempfile,unittest
spec=importlib.util.spec_from_file_location('bootstrap',pathlib.Path(__file__).with_name('traffic-bootstrap.py'));boot=importlib.util.module_from_spec(spec)
try:spec.loader.exec_module(boot)
except FileNotFoundError:boot=None

def sha(data):return hashlib.sha256(data).hexdigest()
class Console(io.StringIO):
 def __init__(self,answer='APPLY\n'):super().__init__();self.answer=answer
 def isatty(self):return True
 def readline(self,*_):return self.answer

class BootstrapTests(unittest.TestCase):
 def setUp(self):
  self.assertIsNotNone(boot,'bootstrap must exist')
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.base=pathlib.Path(self.tmp.name).resolve();self.source=self.base/'source.tar.gz';self.system=self.base/'host';self.calls=[]
  self.system.joinpath('etc/nginx').mkdir(parents=True);self.system.joinpath('etc/nginx/nginx.conf').write_bytes(b'old nginx\n');self.system.joinpath('etc/logrotate.d').mkdir(parents=True);self.system.joinpath('etc/logrotate.d/nginx').write_bytes(b'old rotation\n')
  self.archive();self.ctx=boot.Settings(self.base/'private',self.source,sha(self.source.read_bytes()),sha(self.manifest),self.source.stat().st_size,anchor=self.base,uid=os.geteuid(),source_uid=os.geteuid(),system_root=self.system)
 def archive(self,extra=None):
  files={n:('fixture '+n+'\n').encode() for n in boot.PAYLOAD};m={'schemaVersion':1,'files':{n:sha(v) for n,v in files.items()},'goaccess':{'included':True,'filename':'goaccess','sha256':sha(files['goaccess']),'versionRequired':'1.12','elfMachine':'x86_64','noticesFilename':'goaccess-LICENSES.txt'}};self.manifest=json.dumps(m,sort_keys=True).encode();files['manifest.json']=self.manifest;files['SHA256SUMS']=''.join('{}  {}\n'.format(sha(v),n) for n,v in sorted(files.items())).encode()
  with tarfile.open(str(self.source),'w:gz') as tar:
   for n,v in files.items():
    info=tarfile.TarInfo(n);info.size=len(v);info.mode=0o7777;tar.addfile(info,io.BytesIO(v))
   if extra:
    info=tarfile.TarInfo(extra);info.size=1;tar.addfile(info,io.BytesIO(b'x'))
 def runner(self,command,timeout):
  self.assertIn('-I',command);action=command[3];self.calls.append(action);review=self.ctx.root/'review'
  if action=='preflight':return 0,{'readyForApply':True,'resourcePolicy':'memory-swap-combined','memoryAndSwapLimitBytes':134217728,'runtimeLimitsValidated':False}
  if action=='plan':
   review.mkdir(mode=0o700);targets={}
   for name,candidate in boot.DIFF_TARGETS.items():
    data=('new '+candidate+'\n').encode();(review/candidate).write_bytes(data);(review/candidate).chmod(0o600);live=self.system/name.lstrip('/');targets[name]={'before':sha(live.read_bytes()) if live.exists() else None,'after':sha(data),'source':candidate}
   plan={'resourcePolicy':'memory-swap-combined','memoryAndSwapLimitBytes':134217728,'targets':targets};data=json.dumps(plan).encode();(review/'plan.json').write_bytes(data);(review/'plan.json').chmod(0o600)
   return 0,{'planSha256':sha(data)}
  if action=='apply':
   (review/'backup').mkdir(mode=0o700);(review/'backup/state.json').write_text(json.dumps({'phase':'applied'}));return 0,{'applied':True,'timerEnabled':False}
  if action=='verify':return 0,dict(configured=True,timerVerifiedDisabled=True,serviceVerifiedStopped=True,configurationValidated=True,runtimeLimitsValidated=False)
  if action=='rollback':return 0,{'rolledBack':True}
  self.fail(action)
 def test_complete_flow_pins_hash_and_reviews_actual_diffs(self):
  console=Console();result=boot.execute(self.ctx,console,self.runner)
  self.assertTrue(result['configured']);self.assertEqual(self.calls,['preflight','plan','apply','verify']);self.assertIn('-old nginx',console.getvalue());self.assertIn('APPLY',console.getvalue())
 def test_cancel_does_not_apply_or_claim_success(self):
  result=boot.execute(self.ctx,Console('NO\n'),self.runner);self.assertTrue(result['cancelled']);self.assertEqual(self.calls,['preflight','plan'])
 def test_ready_false_stops_before_plan(self):
  def runner(command,timeout):self.calls.append(command[3]);return 2,{'readyForApply':False,'reasons':['unsupported-runtime']}
  with self.assertRaisesRegex(boot.BootstrapError,'preflight'):boot.execute(self.ctx,Console(),runner)
  self.assertEqual(self.calls,['preflight'])
 def test_verified_rerun_does_not_rewrite_plan_or_apply_again(self):
  boot.execute(self.ctx,Console(),self.runner);data=(self.ctx.root/'review/plan.json').read_bytes();self.calls=[]
  boot.execute(self.ctx,Console('NO\n'),self.runner);self.assertEqual(self.calls,['preflight','verify']);self.assertEqual((self.ctx.root/'review/plan.json').read_bytes(),data)
 def test_false_verify_even_exit_zero_is_failure(self):
  original=self.runner
  def runner(command,timeout):
   if command[3]=='verify':return 0,dict(configured=False,timerVerifiedDisabled=False,serviceVerifiedStopped=True,configurationValidated=True)
   return original(command,timeout)
  with self.assertRaisesRegex(boot.BootstrapError,'verify'):boot.execute(self.ctx,Console(),runner)
 def test_rollback_skips_platform_preflight_and_confirmation(self):
  boot.execute(self.ctx,Console(),self.runner);self.calls=[];boot.execute(self.ctx,Console('NO\n'),self.runner,rollback=True);self.assertEqual(self.calls,['rollback'])
 def test_source_symlink_or_fifo_rejected(self):
  source=self.source;link=self.base/'link';link.symlink_to(source);self.ctx.source=link
  with self.assertRaises(boot.BootstrapError):boot.execute(self.ctx,Console(),self.runner)
  link.unlink();os.mkfifo(str(link));self.ctx.source=link
  with self.assertRaises(boot.BootstrapError):boot.execute(self.ctx,Console(),self.runner)
  self.assertFalse(self.calls)
 def test_wrong_sha_refuses_before_unpack(self):
  self.ctx.archive_sha='0'*64
  with self.assertRaisesRegex(boot.BootstrapError,'archive'):boot.execute(self.ctx,Console(),self.runner)
  self.assertFalse((self.ctx.root/'bundle').exists())
 def test_extra_duplicate_and_traversal_tar_members_rejected(self):
  for extra in ['../escape','traffic-runtime.py','unknown']:
   with self.subTest(extra=extra):
    self.archive(extra);self.ctx.archive_sha=sha(self.source.read_bytes());self.ctx.archive_size=self.source.stat().st_size
    with self.assertRaises(boot.BootstrapError):boot.unpack(self.ctx,self.source.read_bytes())
 def test_modes_are_explicit_under_umask077(self):
  old=os.umask(0o077)
  try:boot.ensure_root(self.ctx);bundle=boot.unpack(self.ctx,self.source.read_bytes())
  finally:os.umask(old)
  self.assertEqual(bundle.stat().st_mode&0o777,0o700)
  for n in boot.MEMBERS:self.assertEqual((bundle/n).stat().st_mode&0o777,boot.mode(n))
 def test_existing_plan_drift_is_not_overwritten(self):
  boot.execute(self.ctx,Console('NO\n'),self.runner);plan=self.ctx.root/'review/plan.json';before=plan.read_bytes();self.system.joinpath('etc/nginx/nginx.conf').write_bytes(b'drift')
  with self.assertRaisesRegex(boot.BootstrapError,'drift'):boot.execute(self.ctx,Console(),self.runner)
  self.assertEqual(plan.read_bytes(),before);self.assertNotIn('apply',self.calls)
 def test_noninteractive_confirmation_refused(self):
  console=io.StringIO()
  with self.assertRaisesRegex(boot.BootstrapError,'terminal'):boot.execute(self.ctx,console,self.runner)
 def test_source_parent_symlink_and_root_target_symlink_refused(self):
  alias=self.base/'alias';alias.symlink_to(self.base,target_is_directory=True);self.ctx.source=alias/'source.tar.gz'
  with self.assertRaises(boot.BootstrapError):boot.execute(self.ctx,Console(),self.runner)
  self.ctx.source=self.source;outside=self.base/'outside';outside.mkdir();self.ctx.root=self.base/'root-link';self.ctx.root.symlink_to(outside,target_is_directory=True)
  with self.assertRaises(boot.BootstrapError):boot.execute(self.ctx,Console(),self.runner)
  self.assertEqual(list(outside.iterdir()),[])
if __name__=='__main__':unittest.main()
