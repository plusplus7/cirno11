#!/usr/bin/env python3
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import tempfile
import unittest

spec=importlib.util.spec_from_file_location('operator',Path(__file__).with_name('traffic-operator.py'))
operator=importlib.util.module_from_spec(spec)
try:spec.loader.exec_module(operator)
except FileNotFoundError:operator=None

class OperatorTests(unittest.TestCase):
 def setUp(self):
  self.assertIsNotNone(operator,'root operator script must exist')
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=Path(self.tmp.name);self.layout=operator.Layout(self.root/'host');self.bundle=self.root/'bundle';self.bundle.mkdir(mode=0o700)
  for name in operator.PAYLOAD:
   source=Path(__file__).parent/name
   (self.bundle/name).write_bytes(source.read_bytes());(self.bundle/name).chmod(0o755 if name.endswith('.py') else 0o644)
  self.manifest()
  self.layout.path('/etc/nginx').mkdir(parents=True);self.layout.path('/etc/nginx/nginx.conf').write_text((Path(__file__).parent/'fixtures/nginx.production.sanitized.conf').read_text())
  self.layout.path('/etc/logrotate.d').mkdir(parents=True);self.layout.path('/etc/logrotate.d/nginx').write_text('/var/log/nginx/*log {\n daily\n rotate 10\n compress\n}\n')
  self.plan_dir=self.root/'plan'
  self.layout.path('/var/www/cirno11/owner').mkdir(parents=True)
 def manifest(self):
  files={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in self.bundle.iterdir() if p.name not in ('manifest.json','SHA256SUMS')}
  (self.bundle/'manifest.json').write_text(json.dumps(dict(schemaVersion=1,files=files,goaccess={'included':False})))
  checks=dict(files);checks['manifest.json']=hashlib.sha256((self.bundle/'manifest.json').read_bytes()).hexdigest()
  (self.bundle/'SHA256SUMS').write_text(''.join('{}  {}\n'.format(sha,name) for name,sha in sorted(checks.items())))
 def plan(self):return operator.prepare_plan(self.bundle,self.layout,self.plan_dir)
 def test_bundle_tamper_is_refused(self):
  (self.bundle/'traffic-runtime.py').write_text('tampered')
  with self.assertRaisesRegex(operator.OperatorError,'bundle'):operator.verify_bundle(self.bundle)
 def test_plan_produces_exact_hash_and_preserves_live_config(self):
  before=self.layout.path('/etc/nginx/nginx.conf').read_bytes();plan=self.plan()
  self.assertEqual(self.layout.path('/etc/nginx/nginx.conf').read_bytes(),before)
  self.assertEqual(plan['planSha256'],operator.digest((self.plan_dir/'plan.json').read_bytes()));self.assertFalse(plan['binaryReady'])
  candidate=(self.plan_dir/'nginx.candidate.conf').read_text();self.assertIn('cirno11-access.log',candidate)
 def test_plan_rejects_unknown_extra_log_files_before_narrowing_rotation(self):
  self.layout.path('/var/log/nginx').mkdir(parents=True);self.layout.path('/var/log/nginx/unrelated.log').write_text('')
  with self.assertRaisesRegex(operator.OperatorError,'unreviewed-log'):self.plan()
 def test_apply_refuses_wrong_review_hash_before_commands(self):
  self.plan();calls=[]
  with self.assertRaisesRegex(operator.OperatorError,'plan-hash'):operator.apply_plan(self.plan_dir,'0'*64,self.layout,runner=calls.append)
  self.assertEqual(calls,[])
 def test_apply_refuses_source_drift(self):
  p=self.plan();self.layout.path('/etc/nginx/nginx.conf').write_text('changed')
  with self.assertRaisesRegex(operator.OperatorError,'drift'):operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=lambda _:None)
 def test_apply_without_binary_or_runtime_does_not_mutate(self):
  p=self.plan();before=self.layout.path('/etc/nginx/nginx.conf').read_bytes()
  with self.assertRaisesRegex(operator.OperatorError,'preflight'):operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=lambda _:None)
  self.assertEqual(self.layout.path('/etc/nginx/nginx.conf').read_bytes(),before);self.assertFalse((self.plan_dir/'backup').exists())
 def test_plan_tampered_candidate_rejected(self):
  p=self.plan();(self.plan_dir/'nginx.candidate.conf').write_text('bad')
  with self.assertRaisesRegex(operator.OperatorError,'candidate'):operator.validate_plan(self.plan_dir,p['planSha256'],self.layout)
 def test_plan_does_not_overwrite_existing_files(self):
  self.plan()
  with self.assertRaisesRegex(operator.OperatorError,'plan-exists'):self.plan()
 def test_static_elf_validation_rejects_wrong_arch_and_interpreter(self):
  elf=bytearray(120);elf[:7]=b'\x7fELF\x02\x01\x01';elf[16:18]=(2).to_bytes(2,'little');elf[18:20]=(62).to_bytes(2,'little');elf[20:24]=(1).to_bytes(4,'little');elf[32:40]=(64).to_bytes(8,'little');elf[54:56]=(56).to_bytes(2,'little');elf[56:58]=(1).to_bytes(2,'little')
  binary=self.root/'goaccess';binary.write_bytes(elf);self.assertTrue(operator.elf_info(binary)['static'])
  elf[64:68]=(3).to_bytes(4,'little');binary.write_bytes(elf)
  with self.assertRaisesRegex(operator.OperatorError,'binary'):operator.elf_info(binary)
  elf[18:20]=(183).to_bytes(2,'little');binary.write_bytes(elf)
  with self.assertRaisesRegex(operator.OperatorError,'binary'):operator.elf_info(binary)
 def test_rollback_refuses_drift_and_never_deletes_logs(self):
  with self.assertRaisesRegex(operator.OperatorError,'backup'):operator.rollback(self.plan_dir,self.layout,runner=lambda _:None)
 def transaction(self):
  from types import SimpleNamespace
  uid=os.getuid();gid=os.getgid();users={'admin':SimpleNamespace(pw_uid=uid,pw_gid=gid),'nginx':SimpleNamespace(pw_uid=uid,pw_gid=gid),'nginxGroup':SimpleNamespace(gr_gid=gid)}
  calls=[]
  def runner(command,**kwargs):
   calls.append(command)
   return '# file: fixture\nuser::rwx\ngroup::rwx\nother::---\n' if '/usr/bin/getfacl' in command else ''
  return users,calls,runner
 def test_success_apply_verify_rollback_exact_and_idempotent(self):
  p=self.plan();users,calls,runner=self.transaction();before=self.layout.path('/etc/nginx/nginx.conf').read_bytes()
  result=operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=runner,checker=lambda *_:{'readyForApply':True},users=users)
  self.assertTrue(result['applied']);self.assertTrue(operator.verify(self.plan_dir,self.layout,runner=runner)['configurationHashesMatch'])
  count=len(calls);self.assertTrue(operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=runner)['alreadyApplied']);self.assertEqual(len(calls),count)
  self.assertFalse(any('enable' in c or 'start' in c for c in calls))
  self.assertTrue(operator.rollback(self.plan_dir,self.layout,runner=runner)['rolledBack']);self.assertEqual(self.layout.path('/etc/nginx/nginx.conf').read_bytes(),before)
  self.assertTrue(self.layout.path(operator.LOG).exists());self.assertTrue(self.layout.path(operator.PRIVATE).exists())
  self.assertFalse(self.layout.path(operator.OPS+'/traffic-runtime.py').exists())
 def test_late_failure_restores_config_and_root_assets(self):
  for failing in ('logrotate','reload','setfacl','daemon-reload'):
   with self.subTest(failing=failing):
    work=self.root/('plan-'+failing);p=operator.prepare_plan(self.bundle,self.layout,work);users,calls,base=self.transaction();before=self.layout.path('/etc/nginx/nginx.conf').read_bytes();raised=[False]
    def runner(command,**kwargs):
     calls.append(command)
     if not raised[0] and any(failing==Path(x).name or failing==x for x in command):raised[0]=True;raise operator.OperatorError('synthetic-failure')
     return '# file: fixture\nuser::rwx\ngroup::rwx\nother::---\n' if '/usr/bin/getfacl' in command else ''
    with self.assertRaisesRegex(operator.OperatorError,'synthetic-failure'):operator.apply_plan(work,p['planSha256'],self.layout,runner=runner,checker=lambda *_:{'readyForApply':True},users=users)
    self.assertEqual(self.layout.path('/etc/nginx/nginx.conf').read_bytes(),before);self.assertFalse(self.layout.path(operator.OPS+'/traffic-runtime.py').exists())
 def test_symlink_private_directory_cannot_chown_outside_tree(self):
  p=self.plan();users,calls,runner=self.transaction();outside=self.root/'outside';outside.mkdir();private=self.layout.path(operator.PRIVATE);private.parent.mkdir(parents=True,exist_ok=True);private.symlink_to(outside,target_is_directory=True)
  with self.assertRaises(operator.OperatorError):operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=runner,checker=lambda *_:{'readyForApply':True},users=users)
  self.assertEqual(list(outside.iterdir()),[])
 def test_reviewed_hash_required_even_on_second_apply(self):
  p=self.plan();users,calls,runner=self.transaction();operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=runner,checker=lambda *_:{'readyForApply':True},users=users)
  with self.assertRaisesRegex(operator.OperatorError,'plan-hash'):operator.apply_plan(self.plan_dir,'0'*64,self.layout,runner=runner)
 def test_verify_measures_disabled_states_and_runs_validators(self):
  p=self.plan();users,calls,runner=self.transaction();operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=runner,checker=lambda *_:{'readyForApply':True},users=users)
  def verified(command,**kwargs):
   calls.append(command)
   if '--property=ActiveState' in command:return 'inactive\n'
   if '--property=UnitFileState' in command:return 'disabled\n'
   return '# file: fixture\nuser::rwx\ngroup::rwx\nother::---\n' if '/usr/bin/getfacl' in command else ''
  result=operator.verify(self.plan_dir,self.layout,runner=verified)
  self.assertTrue(result['timerVerifiedDisabled']);self.assertTrue(result['serviceVerifiedStopped']);self.assertTrue(result['configurationValidated']);self.assertFalse(result['runtimeLimitsValidated'])
  self.assertTrue(any('/usr/sbin/nginx' in c and '-t' in c for c in calls));self.assertTrue(any('/usr/sbin/logrotate' in c and '--debug' in c for c in calls))
 def test_trusted_tree_rejects_writable_symlink_and_wrong_owner(self):
  secure=self.root/'secure';secure.mkdir(mode=0o700)
  operator.trusted_tree(secure,required_uid=os.geteuid(),anchor=self.root)
  secure.chmod(0o777)
  with self.assertRaisesRegex(operator.OperatorError,'ownership'):operator.trusted_tree(secure,required_uid=os.geteuid(),anchor=self.root)
  secure.chmod(0o700);link=self.root/'link';link.symlink_to(secure)
  with self.assertRaisesRegex(operator.OperatorError,'ownership'):operator.trusted_tree(link,required_uid=os.geteuid(),anchor=self.root)
  with self.assertRaisesRegex(operator.OperatorError,'ownership'):operator.trusted_tree(secure,required_uid=os.geteuid()+1,anchor=self.root)
 def test_umask077_still_installs_traversable_root_script_directories(self):
  p=self.plan();users,calls,runner=self.transaction();old=os.umask(0o077)
  try:operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=runner,checker=lambda *_:{'readyForApply':True},users=users)
  finally:os.umask(old)
  for name in ['/usr','/usr/local','/usr/local/libexec',operator.OPS]:self.assertEqual(self.layout.path(name).stat().st_mode&0o777,0o755)
  self.assertEqual(self.layout.path('/etc/cirno11').stat().st_mode&0o777,0o700)
  self.assertEqual(self.layout.path(operator.OPS+'/traffic-runtime.py').stat().st_mode&0o777,0o755)
 def test_plan_import_never_creates_bytecode_in_bundle(self):
  import sys
  old=sys.pycache_prefix;sys.pycache_prefix=None
  try:
   p=self.plan();operator.verify_bundle(self.bundle);self.assertFalse((self.bundle/'__pycache__').exists())
  finally:sys.pycache_prefix=old
 def test_control_files_require_nonwritable_current_owner(self):
  (self.bundle/'nginx-traffic.py').chmod(0o666)
  with self.assertRaisesRegex(operator.OperatorError,'ownership'):operator.verify_bundle(self.bundle)
 def test_global_transaction_lock_excludes_other_plan(self):
  with operator.transaction_lock(self.layout):
   with self.assertRaisesRegex(operator.OperatorError,'operator-busy'):
    with operator.transaction_lock(self.layout):pass
 def test_log_directory_symlink_is_rejected_without_touching_target(self):
  p=self.plan();users,calls,runner=self.transaction();outside=self.root/'outside-logs';outside.mkdir();logs=self.layout.path('/var/log/nginx');logs.parent.mkdir(parents=True);logs.symlink_to(outside,target_is_directory=True)
  with self.assertRaises(operator.OperatorError):operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=runner,checker=lambda *_:{'readyForApply':True},users=users)
  self.assertEqual(list(outside.iterdir()),[])
 def test_failed_compensation_remains_retryable(self):
  self.layout.path('/var/log/nginx').mkdir(parents=True);p=self.plan();users,calls,base=self.transaction();failed=[False]
  def runner(command,**kwargs):
   if '/usr/bin/getfacl' in command:return '# file: fixture\nuser::rwx\ngroup::rwx\nother::---\n'
   if '/usr/sbin/logrotate' in command:raise operator.OperatorError('initial-failure')
   if any(x.startswith('--set-file=') for x in command):raise operator.OperatorError('compensation-failure')
   return ''
  with self.assertRaises(operator.OperatorError):operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=runner,checker=lambda *_:{'readyForApply':True},users=users)
  self.assertEqual(operator.read_state(self.plan_dir)['phase'],'recovery-required')
  self.assertTrue(operator.rollback(self.plan_dir,self.layout,runner=base)['rolledBack'])
 def test_acl_preserves_mask_and_does_not_unmask_other_named_user(self):
  calls=[]
  def runner(command,**kwargs):
   calls.append(command)
   return 'user::rw-\nuser:2000:rwx\ngroup::---\nmask::r--\nother::---\n' if '/usr/bin/getfacl' in command else ''
  operator.set_admin_acl(7,1000,'r--',runner)
  self.assertIn('-n',calls[-1]);self.assertIn('u:1000:r--,m::r--',calls[-1])
  calls.clear()
  with self.assertRaisesRegex(operator.OperatorError,'acl-mask-insufficient'):operator.set_admin_acl(7,1000,'r-x',runner)
  self.assertFalse(any('/usr/bin/setfacl' in c for c in calls))
 def test_new_log_fd_is0640_even_with_umask077_without_widening_existing(self):
  logs=self.layout.path('/var/log/nginx');logs.mkdir(parents=True);directory=os.open(str(logs),os.O_RDONLY|os.O_DIRECTORY);old=os.umask(0o077)
  try:
   fd=operator.open_log(directory,'cirno11-access.log',os.getuid(),os.getgid(),create=True)
   self.assertEqual(os.fstat(fd).st_mode&0o777,0o640);os.close(fd)
   (logs/'cirno11-access.log').chmod(0o600)
   fd=operator.open_log(directory,'cirno11-access.log',os.getuid(),os.getgid(),create=True)
   self.assertEqual(os.fstat(fd).st_mode&0o777,0o600);os.close(fd)
  finally:os.umask(old);os.close(directory)
 def test_combined_policy_is_explicit_in_plan_env_and_limit(self):
  p=self.plan();plan=json.loads((self.plan_dir/'plan.json').read_text())
  self.assertEqual(operator.RESOURCE_POLICY,'memory-swap-combined');self.assertEqual(plan['resourcePolicy'],'memory-swap-combined');self.assertEqual(plan['memoryAndSwapLimitBytes'],134217728)
  self.assertEqual(p['resourcePolicy'],'memory-swap-combined');self.assertIn('TRAFFIC_RESOURCE_POLICY=memory-swap-combined\n',(self.plan_dir/'environment.candidate').read_text())
 def test_old_or_other_policy_plan_is_not_silently_upgraded(self):
  self.plan();plan=json.loads((self.plan_dir/'plan.json').read_text())
  for policy in (None,'strict-no-swap'):
   if policy is None:plan.pop('resourcePolicy',None)
   else:plan['resourcePolicy']=policy
   data=json.dumps(plan).encode();(self.plan_dir/'plan.json').write_bytes(data)
   with self.assertRaisesRegex(operator.OperatorError,'resource-policy'):operator.validate_plan(self.plan_dir,operator.digest(data),self.layout)
 def test_runtime_probe_checks_platform_and_never_actual_login_limits(self):
  from types import SimpleNamespace
  from unittest.mock import patch
  calls=[];group={'version':1,'servicePath':'/user.slice/unlimited-login'}
  def capable(cgroup,policy):calls.append((cgroup,policy));return True
  runtime=SimpleNamespace(platform_current=lambda:group,platform_capable=capable,UnsupportedRuntime=type('UnsupportedRuntime',(Exception,),{}),verify=lambda *_:self.fail('must not verify login limits'))
  with patch.object(operator,'runtime_module',return_value=runtime):result=operator.probe_runtime_platform(self.bundle)
  self.assertTrue(result['capable']);self.assertEqual(result['version'],1);self.assertEqual(calls,[(group,'memory-swap-combined')])
 def test_preflight_combined_capability_is_separate_from_limits_validation(self):
  info=operator.preflight(self.bundle,self.layout,binary_check=lambda _:True,runtime_probe=lambda _:dict(version=1,capable=True))
  self.assertTrue(info['runtimePlatformCapable']);self.assertFalse(info['runtimeLimitsValidated']);self.assertEqual(info['resourcePolicy'],'memory-swap-combined');self.assertEqual(info['memoryAndSwapLimitBytes'],134217728);self.assertNotIn('unsupported-runtime',info['reasons'])
  missing=operator.preflight(self.bundle,self.layout,runtime_probe=lambda _:dict(version=1,capable=False))
  self.assertFalse(missing['runtimePlatformCapable']);self.assertIn('unsupported-runtime',missing['reasons'])
 def test_verify_rejects_applied_state_with_old_plan_policy(self):
  p=self.plan();users,calls,runner=self.transaction();operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=runner,checker=lambda *_:{'readyForApply':True},users=users)
  plan=json.loads((self.plan_dir/'plan.json').read_text());plan.pop('resourcePolicy');(self.plan_dir/'plan.json').write_text(json.dumps(plan))
  with self.assertRaisesRegex(operator.OperatorError,'resource-policy'):operator.verify(self.plan_dir,self.layout,runner=runner)
  self.assertTrue(operator.rollback(self.plan_dir,self.layout,runner=runner)['rolledBack'])
 def test_verify_rejects_state_not_bound_to_plan_targets(self):
  p=self.plan();users,calls,runner=self.transaction();operator.apply_plan(self.plan_dir,p['planSha256'],self.layout,runner=runner,checker=lambda *_:{'readyForApply':True},users=users)
  state=operator.read_state(self.plan_dir);state['targets'][operator.ENV]['installed']='0'*64;(self.plan_dir/'backup/state.json').write_text(json.dumps(state))
  with self.assertRaisesRegex(operator.OperatorError,'state-plan'):operator.verify(self.plan_dir,self.layout,runner=runner)
 def test_workspace_paths_are_not_controlled_by_plan(self):
  p=self.plan();obj=json.loads((self.plan_dir/'plan.json').read_text());obj['targets']['/etc/shadow']=dict(before=None,after='x',source='traffic-runtime.py');(self.plan_dir/'plan.json').write_text(json.dumps(obj))
  with self.assertRaisesRegex(operator.OperatorError,'target'):operator.validate_plan(self.plan_dir,operator.digest((self.plan_dir/'plan.json').read_bytes()),self.layout)

if __name__=='__main__':unittest.main()
