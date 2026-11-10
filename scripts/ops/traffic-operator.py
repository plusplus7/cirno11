#!/usr/bin/env python3
"""Offline, review-hash-pinned root transaction. Never enables diagnostics or deploys API."""
import argparse
import contextlib
import fcntl
import shlex
import datetime
import difflib
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import platform
import pwd
import grp
import re
import shutil
import stat
import struct
import subprocess
import sys
import tempfile

PAYLOAD=('traffic-operator.py','nginx-traffic.py','nginx-loading.py','traffic-diagnostics.py','traffic-runtime.py','traffic-diagnostics.service','traffic-diagnostics.timer','traffic-logrotate.conf','THIRD_PARTY_NOTICES.txt','goaccess-BUILD.md')
OPS='/usr/local/libexec/cirno11'
NGINX='/etc/nginx/nginx.conf'
ROTATION='/etc/logrotate.d/nginx'
DEDICATED='/etc/logrotate.d/cirno11-traffic'
ENV='/etc/cirno11/traffic-diagnostics.env'
PRIVATE='/var/www/cirno11/owner/traffic'
LOG='/var/log/nginx/cirno11-access.log'
RESOURCE_POLICY='memory-swap-combined'
MEMORY_AND_SWAP_LIMIT_BYTES=128*1024*1024
ENV_BYTES=('TRAFFIC_DIAGNOSTICS_ROOT='+PRIVATE+'\nTRAFFIC_LOG='+LOG+'\nGOACCESS_BINARY=/usr/local/bin/goaccess\nTRAFFIC_PANEL_LIMIT=200\nTRAFFIC_RESOURCE_POLICY='+RESOURCE_POLICY+'\n').encode()
MAX_BYTES=32*1024*1024

class OperatorError(Exception):pass
class Layout:
 def __init__(self,root=Path('/')):self.root=Path(root).resolve()
 def path(self,name):return self.root/name.lstrip('/')

def digest(data):return hashlib.sha256(data).hexdigest()
def read_regular(path,limit=MAX_BYTES):
 try:
  st=path.lstat()
  if not stat.S_ISREG(st.st_mode) or st.st_size>limit:raise OperatorError('nonregular-or-oversize')
  fd=os.open(str(path),os.O_RDONLY|getattr(os,'O_NOFOLLOW',0))
  with os.fdopen(fd,'rb') as stream:
   opened=os.fstat(stream.fileno())
   if (opened.st_dev,opened.st_ino)!=(st.st_dev,st.st_ino):raise OperatorError('file-race')
   data=stream.read(limit+1)
   if len(data)>limit:raise OperatorError('oversize')
   return data
 except OSError:raise OperatorError('read-failed')

def current_hash(path):
 if not path.exists() and not path.is_symlink():return None
 return digest(read_regular(path))

def trusted_file(path):
 st=Path(path).lstat()
 if not stat.S_ISREG(st.st_mode) or st.st_uid!=os.geteuid() or st.st_mode&0o022:raise OperatorError('control-file-ownership')
 return path

def read_trusted(path,limit=MAX_BYTES):
 trusted_file(path);return read_regular(Path(path),limit)

def trusted_tree(path,required_uid=0,anchor=Path('/')):
 """CLI only: root-owned executable/config parents cannot be admin replaceable."""
 path=Path(path).absolute()
 for item in (path,)+tuple(path.parents):
  st=item.lstat()
  if item.is_symlink() or st.st_uid!=required_uid or st.st_mode&0o022:raise OperatorError('root-ownership-required')
  if item==Path(anchor).absolute():break

def verify_bundle(bundle):
 bundle=Path(bundle)
 try:manifest=json.loads(read_trusted(bundle/'manifest.json',65536).decode('utf-8'))
 except (ValueError,UnicodeError):raise OperatorError('bundle-manifest')
 if manifest.get('schemaVersion')!=1 or not isinstance(manifest.get('files'),dict):raise OperatorError('bundle-manifest')
 names=set(PAYLOAD)|({'goaccess','goaccess-LICENSES.txt'} if manifest.get('goaccess',{}).get('included') is True else set())
 if set(manifest['files'])!=names:raise OperatorError('bundle-files')
 for name,sha in manifest['files'].items():
  if not re.match(r'^[0-9a-f]{64}$',str(sha)) or digest(read_trusted(bundle/name))!=sha:raise OperatorError('bundle-hash')
 for p in bundle.iterdir():
  if p.name not in names|{'manifest.json','SHA256SUMS'}:raise OperatorError('bundle-extra-file')
 if (bundle/'SHA256SUMS').exists():
  checks=dict(manifest['files']);checks['manifest.json']=digest(read_trusted(bundle/'manifest.json'))
  expected=''.join('{}  {}\n'.format(sha,name) for name,sha in sorted(checks.items())).encode('ascii')
  if read_trusted(bundle/'SHA256SUMS')!=expected:raise OperatorError('bundle-checksum-list')
 else:raise OperatorError('bundle-checksum-list')
 if 'goaccess' in names:
  info=manifest['goaccess']
  if info.get('filename')!='goaccess' or info.get('sha256')!=manifest['files']['goaccess'] or info.get('versionRequired')!='1.12' or info.get('noticesFilename')!='goaccess-LICENSES.txt':raise OperatorError('bundle-binary')
  elf_info(bundle/'goaccess')
 return manifest

def elf_info(path):
 data=read_regular(Path(path))
 try:
  if len(data)<64 or data[:7]!=b'\x7fELF\x02\x01\x01' or data[7] not in (0,3):raise ValueError()
  kind,machine,version=struct.unpack_from('<HHI',data,16)
  if kind!=2 or machine!=62 or version!=1:raise ValueError()
  offset=struct.unpack_from('<Q',data,32)[0];entry,count=struct.unpack_from('<HH',data,54)
  if entry!=56 or count<1 or count>128 or offset+entry*count>len(data):raise ValueError()
  if any(struct.unpack_from('<I',data,offset+i*entry)[0] in (2,3) for i in range(count)):raise ValueError()
  return {'architecture':'x86_64','static':True,'sha256':digest(data),'bytes':len(data)}
 except (ValueError,struct.error):raise OperatorError('binary-must-be-static-x86_64-ELF')

def planner(bundle):
 spec=importlib.util.spec_from_file_location('traffic_operator_nginx',Path(bundle)/'nginx-traffic.py');module=importlib.util.module_from_spec(spec)
 old=sys.dont_write_bytecode;sys.dont_write_bytecode=True
 try:spec.loader.exec_module(module)
 finally:sys.dont_write_bytecode=old
 return module

def target_sources(manifest):
 result={NGINX:'nginx.candidate.conf',ROTATION:'logrotate.candidate.conf',DEDICATED:'traffic-logrotate.conf',ENV:'environment.candidate'}
 for name in PAYLOAD:
  if name.endswith('.py'):result[OPS+'/'+name]=name
  elif name.endswith(('.service','.timer')):result['/etc/systemd/system/'+name]=name
 if manifest.get('goaccess',{}).get('included'):result['/usr/local/bin/goaccess']='goaccess'
 return result

def prepare_plan(bundle,layout,plan_dir):
 bundle=Path(bundle).absolute();plan_dir=Path(plan_dir).absolute();manifest=verify_bundle(bundle)
 if plan_dir.exists():raise OperatorError('plan-exists')
 # Narrowing the existing wildcard must not silently abandon another logfile.
 logs=layout.path('/var/log/nginx')
 if logs.exists():
  for p in logs.glob('*log'):
   if p.name not in ('access.log','error.log','cirno11-access.log'):raise OperatorError('unreviewed-log')
 module=planner(bundle)
 try:
  nginx=module.patch_config(read_regular(layout.path(NGINX)).decode('utf-8'))
  rotation=module.patch_rotation(read_regular(layout.path(ROTATION)).decode('utf-8'))
 except (ValueError,UnicodeError):raise OperatorError('configuration-needs-review')
 plan_dir.mkdir(mode=0o700,parents=True)
 candidates={'nginx.candidate.conf':nginx.encode(),'logrotate.candidate.conf':rotation.encode(),'environment.candidate':ENV_BYTES}
 for name,data in candidates.items():write_atomic(plan_dir/name,data,0o600)
 targets={}
 for path,source in target_sources(manifest).items():
  data=candidates[source] if source in candidates else read_regular(bundle/source)
  targets[path]={'before':current_hash(layout.path(path)),'after':digest(data),'source':source}
 for live,candidate,name in [(NGINX,nginx,'nginx.diff'),(ROTATION,rotation,'logrotate.diff')]:
  old=read_regular(layout.path(live)).decode('utf-8')
  diff=''.join(difflib.unified_diff(old.splitlines(True),candidate.splitlines(True),fromfile=live,tofile=live+'.candidate'))
  write_atomic(plan_dir/name,diff.encode(),0o600)
 plan={'schemaVersion':1,'resourcePolicy':RESOURCE_POLICY,'memoryAndSwapLimitBytes':MEMORY_AND_SWAP_LIMIT_BYTES,'bundle':str(bundle),'bundleManifestSha256':digest(read_regular(bundle/'manifest.json')),'targets':targets,'defaults':{'timerEnabled':False,'serviceStarted':False,'apiDeployed':False}}
 write_atomic(plan_dir/'plan.json',json_data(plan),0o600)
 return {'resourcePolicy':RESOURCE_POLICY,'memoryAndSwapLimitBytes':MEMORY_AND_SWAP_LIMIT_BYTES,'runtimeLimitsValidated':False,'planDirectory':str(plan_dir),'planSha256':digest(read_regular(plan_dir/'plan.json')),'binaryReady':manifest['goaccess'].get('included') is True,'nextCommand':['/usr/bin/python3',str(bundle/'traffic-operator.py'),'apply','--bundle',str(bundle),'--plan-dir',str(plan_dir),'--plan-sha256',digest(read_regular(plan_dir/'plan.json'))], 'nextCommandShell':' '.join(shlex.quote(x) for x in ['/usr/bin/python3',str(bundle/'traffic-operator.py'),'apply','--bundle',str(bundle),'--plan-dir',str(plan_dir),'--plan-sha256',digest(read_regular(plan_dir/'plan.json'))])}

def json_data(value):return (json.dumps(value,sort_keys=True,indent=2)+'\n').encode('utf-8')
def write_atomic(path,data,mode=0o644,uid=None,gid=None):
 path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
 if path.is_symlink():raise OperatorError('symlink-target')
 fd,name=tempfile.mkstemp(prefix='.traffic-operator-',dir=str(path.parent))
 try:
  os.fchmod(fd,mode)
  if uid is not None:os.fchown(fd,uid,gid)
  with os.fdopen(fd,'wb') as stream:stream.write(data);stream.flush();os.fsync(stream.fileno())
  os.replace(name,str(path))
 finally:
  if os.path.exists(name):os.unlink(name)

def require_policy(plan):
 if plan.get('resourcePolicy')!=RESOURCE_POLICY or plan.get('memoryAndSwapLimitBytes')!=MEMORY_AND_SWAP_LIMIT_BYTES:raise OperatorError('resource-policy')

def validate_plan(plan_dir,expected_sha,layout):
 plan_dir=Path(plan_dir);blob=read_trusted(plan_dir/'plan.json',1024*1024)
 if digest(blob)!=expected_sha:raise OperatorError('plan-hash')
 try:plan=json.loads(blob.decode('utf-8'))
 except ValueError:raise OperatorError('plan-json')
 require_policy(plan)
 bundle=Path(plan['bundle']);manifest=verify_bundle(bundle)
 if digest(read_regular(bundle/'manifest.json'))!=plan.get('bundleManifestSha256'):raise OperatorError('bundle-drift')
 sources=target_sources(manifest)
 if set(plan.get('targets',{}))!=set(sources):raise OperatorError('target-allowlist')
 for path,record in plan['targets'].items():
  if record.get('source')!=sources[path]:raise OperatorError('target-source')
  source=plan_dir/record['source'] if record['source'] in ('nginx.candidate.conf','logrotate.candidate.conf','environment.candidate') else bundle/record['source']
  if digest(read_trusted(source))!=record.get('after'):raise OperatorError('candidate-drift')
  if current_hash(layout.path(path))!=record.get('before'):raise OperatorError('source-drift')
 return plan,manifest

def command(command,pass_fds=()):
 result=subprocess.run(command,pass_fds=pass_fds,stdout=subprocess.PIPE,stderr=subprocess.PIPE,universal_newlines=True,timeout=30)
 if result.returncode:raise OperatorError('command-failed:'+Path(command[0]).name)
 return result.stdout

def version_as_admin(binary):
 account=pwd.getpwnam('admin');fd=os.open(str(binary),os.O_RDONLY|getattr(os,'O_NOFOLLOW',0))
 def drop():os.setgroups([]);os.setgid(account.pw_gid);os.setuid(account.pw_uid)
 try:
  result=subprocess.run(['/proc/self/fd/'+str(fd),'--version'],pass_fds=(fd,),preexec_fn=drop,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=5,env={'PATH':'/usr/bin:/bin','LC_ALL':'C'})
  return result.returncode==0 and re.match(rb'^GoAccess - 1\.12\.\s',result.stdout) is not None
 except (OSError,subprocess.SubprocessError):return False
 finally:os.close(fd)

def runtime_module(bundle):
 # Verify the complete root-owned package before executing its runtime module.
 verify_bundle(bundle)
 path=Path(bundle)/'traffic-runtime.py'
 spec=importlib.util.spec_from_file_location('traffic_operator_runtime',path);module=importlib.util.module_from_spec(spec)
 old=sys.dont_write_bytecode;sys.dont_write_bytecode=True
 try:spec.loader.exec_module(module)
 finally:sys.dont_write_bytecode=old
 return module

def probe_runtime_platform(bundle):
 runtime=runtime_module(bundle);cgroup=None
 try:
  # Login/root controller paths can differ. This parser never expands guard
  # enforcement scope and does not require the login session to be limited.
  cgroup=runtime.platform_current()
  capable=runtime.platform_capable(cgroup,RESOURCE_POLICY)
  return {'version':cgroup['version'],'capable':capable is True}
 except (runtime.UnsupportedRuntime,OSError,ValueError,AttributeError):
  return {'version':cgroup.get('version') if cgroup else None,'capable':False}

def preflight(bundle,layout=Layout(),binary_check=version_as_admin,runtime_probe=None):
 manifest=verify_bundle(bundle)
 runtime_facts=(runtime_probe or probe_runtime_platform)(bundle)
 free=shutil.disk_usage(str(layout.path('/'))).free
 info={'schemaVersion':1,'cgroupVersion':runtime_facts['version'],'resourcePolicy':RESOURCE_POLICY,'memoryAndSwapLimitBytes':MEMORY_AND_SWAP_LIMIT_BYTES,'runtimePlatformCapable':runtime_facts['capable'],'runtimeLimitsValidated':False,'diskFreeBytes':free,'binaryIncluded':manifest['goaccess'].get('included') is True,'binaryVersionValidated':False,'timerWillRemainDisabled':True,'reasons':[]}
 if not runtime_facts['capable']:info['reasons'].append('unsupported-runtime')
 try:validate_log_location(layout)
 except OperatorError:info['reasons'].append('log-directory-permissions')
 if free<512*1024*1024:info['reasons'].append('disk-space')
 if platform.machine() not in ('x86_64','AMD64') and str(layout.root)=='/':info['reasons'].append('architecture')
 for tool in ['/usr/sbin/nginx','/usr/sbin/logrotate','/usr/bin/setfacl','/usr/bin/getfacl','/usr/bin/systemctl','/usr/bin/systemd-analyze','/usr/bin/python3']:
  if not layout.path(tool).is_file():info['reasons'].append('missing-tool:'+Path(tool).name)
 if not info['binaryIncluded']:info['reasons'].append('missing-goaccess')
 elif not binary_check(Path(bundle)/'goaccess'):info['reasons'].append('goaccess-version')
 else:info['binaryVersionValidated']=True
 info['readyForApply']=not info['reasons']
 return info

def identities():
 return {'admin':pwd.getpwnam('admin'),'nginx':pwd.getpwnam('nginx'),'nginxGroup':grp.getgrnam('nginx')}

def mode_for(path):
 if path==ENV:return 0o600
 if path.startswith(OPS+'/') or path=='/usr/local/bin/goaccess':return 0o755
 return 0o644

def capture_backup(plan_dir,plan,layout):
 backup=Path(plan_dir)/'backup'
 if backup.exists():raise OperatorError('backup-exists')
 backup.mkdir(mode=0o700)
 state={'schemaVersion':1,'phase':'prepared','targets':{},'acl':{}}
 for i,(name,record) in enumerate(sorted(plan['targets'].items())):
  path=layout.path(name);entry={'before':record['before'],'installed':record['after'],'backup':str(i)}
  if record['before'] is not None:
   st=path.stat();entry.update(mode=stat.S_IMODE(st.st_mode),uid=st.st_uid,gid=st.st_gid)
   write_atomic(backup/str(i),read_regular(path),0o600)
  state['targets'][name]=entry
 write_atomic(backup/'state.json',json_data(state),0o600)
 return state

def read_state(plan_dir):
 try:return json.loads(read_trusted(Path(plan_dir)/'backup/state.json').decode('utf-8'))
 except (ValueError,OperatorError,OSError):raise OperatorError('backup-missing')

def restore_files(plan_dir,state,layout):
 plan=json.loads(read_trusted(Path(plan_dir)/'plan.json').decode('utf-8'));checked_parents(plan,layout)
 for name,entry in state['targets'].items():
  path=layout.path(name);checked_parents(plan,layout)
  if entry['before'] is None:
   if path.exists():path.unlink()
  else:
   data=read_trusted(Path(plan_dir)/'backup'/entry['backup'])
   if digest(data)!=entry['before']:raise OperatorError('backup-corrupt')
   write_atomic(path,data,entry['mode'],entry['uid'],entry['gid'])

def install_directories(layout):
 for name,mode in [(OPS,0o755),('/etc/cirno11',0o700)]:
  target=layout.path(name);missing=[];item=target
  while not item.exists():missing.append(item);item=item.parent
  if item.is_symlink() or not item.is_dir():raise OperatorError('system-directory')
  for directory in reversed(missing):directory.mkdir(mode=0o755);os.chmod(str(directory),0o755)
  if target.is_symlink() or not target.is_dir():raise OperatorError('system-directory')
  os.chmod(str(target),mode)

def checked_parents(plan,layout):
 if layout.root!=Path('/'):return
 for name in plan['targets']:
  path=layout.path(name)
  parent=path if path.exists() or path.is_symlink() else path.parent
  while not parent.exists() and not parent.is_symlink():parent=parent.parent
  trusted_tree(parent)

def owner_prepare(layout,admin,marker=False):
 """Only the owner uid creates/chmods private data; never root path chown."""
 if os.geteuid()!=admin.pw_uid:
  if layout.root!=Path('/'):raise OperatorError('owner-helper-user')
  def drop():os.setgroups([]);os.setgid(admin.pw_gid);os.setuid(admin.pw_uid)
  result=subprocess.run(['/usr/bin/python3',OPS+'/traffic-operator.py','owner-mark' if marker else 'owner-prepare'],preexec_fn=drop,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=5,env={'PATH':'/usr/bin:/bin','LC_ALL':'C'})
  if result.returncode:raise OperatorError('owner-helper-failed')
  return
 private=layout.path(PRIVATE)
 for parent in private.parents:
  if parent.is_symlink():raise OperatorError('private-symlink')
 if private.is_symlink():raise OperatorError('private-symlink')
 if not private.exists():private.mkdir(mode=0o700)
 info=private.lstat()
 if not stat.S_ISDIR(info.st_mode) or info.st_uid!=admin.pw_uid:raise OperatorError('private-owner')
 os.chmod(str(private),0o700)
 if marker:
  path=private/'collection-started-at'
  try:fd=os.open(str(path),os.O_CREAT|os.O_EXCL|os.O_WRONLY|getattr(os,'O_NOFOLLOW',0),0o600)
  except FileExistsError:
   info=path.lstat()
   if not stat.S_ISREG(info.st_mode) or info.st_uid!=admin.pw_uid or info.st_mode&0o077:raise OperatorError('marker-owner')
   return
  with os.fdopen(fd,'w') as stream:stream.write(datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')+'\n');stream.flush();os.fsync(stream.fileno())

def stop_existing(runner,unit,disable=False):
 load=(runner(['/usr/bin/systemctl','show',unit,'--property=LoadState','--value']) or '').strip()
 if load in ('','not-found'):return
 if load!='loaded':raise OperatorError('unexpected-unit-state')
 runner(['/usr/bin/systemctl','disable','--now',unit] if disable else ['/usr/bin/systemctl','stop',unit])

def _apply_locked(plan_dir,expected_sha,layout=Layout(),runner=command,checker=preflight,users=None):
 plan_dir=Path(plan_dir)
 plan_blob=read_trusted(plan_dir/'plan.json')
 if digest(plan_blob)!=expected_sha:raise OperatorError('plan-hash')
 require_policy(json.loads(plan_blob.decode('utf-8')))
 if (plan_dir/'backup/state.json').exists():
  state=read_state(plan_dir)
  if state.get('phase')=='applied' and all(current_hash(layout.path(k))==v['installed'] for k,v in state['targets'].items()):return {'applied':True,'alreadyApplied':True,'timerEnabled':False,'resourcePolicy':RESOURCE_POLICY,'memoryAndSwapLimitBytes':MEMORY_AND_SWAP_LIMIT_BYTES}
  raise OperatorError('backup-exists-use-fresh-plan')
 plan,manifest=validate_plan(plan_dir,expected_sha,layout);checked_parents(plan,layout);validate_log_location(layout)
 facts=checker(Path(plan['bundle']),layout)
 if not facts['readyForApply']:raise OperatorError('preflight:'+','.join(facts['reasons']))
 runner(['/usr/sbin/nginx','-t','-c',str(plan_dir/'nginx.candidate.conf')])
 runner(['/usr/bin/systemd-analyze','verify',str(Path(plan['bundle'])/'traffic-diagnostics.service'),str(Path(plan['bundle'])/'traffic-diagnostics.timer')])
 users=users or identities();admin=users['admin'];nginx=users['nginx'];nginx_group=users['nginxGroup']
 state=capture_backup(plan_dir,plan,layout)
 try:
  validate_log_location(layout,nginx.pw_uid)
  with log_directory(layout,nginx.pw_uid) as directory_fd:
   state['acl']['/var/log/nginx']=get_acl_fd(directory_fd,runner)
   if layout.path(LOG).exists():
    file_fd=open_log(directory_fd,Path(LOG).name,nginx.pw_uid,nginx_group.gr_gid)
    try:state['acl'][LOG]=get_acl_fd(file_fd,runner)
    finally:os.close(file_fd)
  # Durable pre-change journal supports recovery after a killed root session.
  write_atomic(plan_dir/'backup/state.json',json_data(state),0o600)
  stop_existing(runner,'traffic-diagnostics.timer',True);stop_existing(runner,'traffic-diagnostics.service')
  install_directories(layout)
  for name,record in plan['targets'].items():
   checked_parents(plan,layout)
   source=plan_dir/record['source'] if record['source'] in ('nginx.candidate.conf','logrotate.candidate.conf','environment.candidate') else Path(plan['bundle'])/record['source']
   write_atomic(layout.path(name),read_regular(source),mode_for(name),os.geteuid(),os.getegid())
  owner_prepare(layout,admin)
  manage_log_acls(layout,users,runner,create=True)
  runner(['/usr/sbin/logrotate','--debug',str(layout.path('/etc/logrotate.conf'))])
  runner(['/usr/sbin/nginx','-t','-c',str(layout.path(NGINX))]);runner(['/usr/sbin/nginx','-s','reload'])
  owner_prepare(layout,admin,marker=True)
  runner(['/usr/bin/systemctl','daemon-reload'])
  state['phase']='applied';write_atomic(plan_dir/'backup/state.json',json_data(state),0o600)
  return {'applied':True,'resourcePolicy':RESOURCE_POLICY,'memoryAndSwapLimitBytes':MEMORY_AND_SWAP_LIMIT_BYTES,'timerEnabled':False,'serviceStarted':False,'runtimeLimitsValidated':False,'apiDeployed':False,'backup':str(plan_dir/'backup')}
 except Exception as original:
  state['phase']='recovery-required';state['failure']='apply-failed';write_atomic(plan_dir/'backup/state.json',json_data(state),0o600)
  try:
   restore_files(plan_dir,state,layout)
   restore_acls(plan_dir,state,runner,layout,users)
   runner(['/usr/sbin/nginx','-t','-c',str(layout.path(NGINX))]);runner(['/usr/sbin/nginx','-s','reload']);runner(['/usr/bin/systemctl','daemon-reload'])
  except Exception:
   state['compensationFailure']='recovery-failed';write_atomic(plan_dir/'backup/state.json',json_data(state),0o600)
   raise OperatorError('apply-failed-recovery-required')
  state['phase']='rolled-back-after-failure';write_atomic(plan_dir/'backup/state.json',json_data(state),0o600)
  raise original

@contextlib.contextmanager
def transaction_lock(layout):
 path=layout.path('/run/cirno11-traffic-operator.lock');path.parent.mkdir(parents=True,exist_ok=True)
 if layout.root==Path('/'):trusted_tree(path.parent)
 fd=os.open(str(path),os.O_CREAT|os.O_RDWR|getattr(os,'O_NOFOLLOW',0),0o600)
 try:
  st=os.fstat(fd)
  if st.st_uid!=os.geteuid() or not stat.S_ISREG(st.st_mode) or st.st_nlink!=1:raise OperatorError('lock-ownership')
  os.fchmod(fd,0o600)
  try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
  except BlockingIOError:raise OperatorError('operator-busy')
  yield
 finally:os.close(fd)

def apply_plan(plan_dir,expected_sha,layout=Layout(),runner=command,checker=preflight,users=None):
 with transaction_lock(layout):return _apply_locked(plan_dir,expected_sha,layout,runner,checker,users)


def restore_acls(plan_dir,state,runner,layout,users=None):
 users=users or (identities() if layout.root==Path('/') else None)
 nginx_uid=users['nginx'].pw_uid if users else os.geteuid();gid=users['nginxGroup'].gr_gid if users else os.getegid()
 with log_directory(layout,nginx_uid) as directory_fd:
  for name,acl in state.get('acl',{}).items():
   if not acl:continue
   if name not in ('/var/log/nginx',LOG):raise OperatorError('backup-acl-target')
   file_fd=directory_fd if name=='/var/log/nginx' else open_log(directory_fd,Path(LOG).name,nginx_uid,gid)
   try:
    text=re.sub(r'^# file:.*$', '# file: /proc/self/fd/'+str(file_fd),acl,flags=re.MULTILINE)
    temp=Path(plan_dir)/'acl.restore';write_atomic(temp,text.encode(),0o600)
    try:runner(['/usr/bin/setfacl','-n','--set-file='+str(temp),'/proc/self/fd/'+str(file_fd)],pass_fds=(file_fd,))
    finally:temp.unlink()
    if file_fd!=directory_fd:assert_identity(file_fd,Path(LOG).name,directory_fd)
   finally:
    if file_fd!=directory_fd:os.close(file_fd)

def _rollback_locked(plan_dir,layout=Layout(),runner=command):
 state=read_state(plan_dir)
 if state.get('phase')=='rolled-back':return {'rolledBack':True,'alreadyRolledBack':True}
 if state.get('phase') not in ('applied','prepared','recovery-required'):raise OperatorError('backup-not-applied')
 for name,entry in state['targets'].items():
  if current_hash(layout.path(name)) not in (entry['before'],entry['installed']):raise OperatorError('rollback-drift')
 stop_existing(runner,'traffic-diagnostics.timer',True);stop_existing(runner,'traffic-diagnostics.service')
 restore_files(plan_dir,state,layout)
 restore_acls(plan_dir,state,runner,layout)
 runner(['/usr/sbin/nginx','-t','-c',str(layout.path(NGINX))]);runner(['/usr/sbin/nginx','-s','reload']);runner(['/usr/bin/systemctl','daemon-reload'])
 state['phase']='rolled-back';write_atomic(Path(plan_dir)/'backup/state.json',json_data(state),0o600)
 return {'rolledBack':True,'preservedLogs':True,'preservedOwnerData':True,'timerEnabled':False}

def rollback(plan_dir,layout=Layout(),runner=command):
 with transaction_lock(layout):return _rollback_locked(plan_dir,layout,runner)

def validate_log_location(layout,nginx_uid=None):
 directory=layout.path('/var/log/nginx');nginx_uid=pwd.getpwnam('nginx').pw_uid if nginx_uid is None and layout.root==Path('/') else (os.geteuid() if nginx_uid is None else nginx_uid)
 for item in (directory,)+tuple(directory.parents):
  if item.exists() or item.is_symlink():
   st=item.lstat()
   allowed={os.geteuid(),nginx_uid} if item==directory else {os.geteuid()}
   if item.is_symlink() or not stat.S_ISDIR(st.st_mode) or st.st_uid not in allowed or (item!=directory and st.st_mode&0o022):raise OperatorError('log-directory-permissions')
  if item==layout.root:break
 log=layout.path(LOG)
 if log.exists() or log.is_symlink():
  st=log.lstat()
  if not stat.S_ISREG(st.st_mode) or st.st_nlink!=1 or st.st_uid not in {os.geteuid(),nginx_uid}:raise OperatorError('logfile-identity')

def assert_identity(fd,path,directory_fd=None):
 opened=os.fstat(fd)
 try:current=os.stat(str(path),dir_fd=directory_fd,follow_symlinks=False)
 except OSError:raise OperatorError('logfile-race')
 if (opened.st_dev,opened.st_ino)!=(current.st_dev,current.st_ino):raise OperatorError('logfile-race')

@contextlib.contextmanager
def log_directory(layout,nginx_uid):
 validate_log_location(layout,nginx_uid)
 path=layout.path('/var/log/nginx')
 if not path.exists():
  missing=[];item=path
  while not item.exists():missing.append(item);item=item.parent
  for item in reversed(missing):item.mkdir(mode=0o755);os.chmod(str(item),0o755)
 fd=os.open(str(path),os.O_RDONLY|os.O_DIRECTORY|getattr(os,'O_NOFOLLOW',0))
 try:
  assert_identity(fd,path);yield fd
  assert_identity(fd,path)
 finally:os.close(fd)

def open_log(fd,name,nginx_uid,nginx_gid,create=False):
 flags=os.O_RDONLY|getattr(os,'O_NOFOLLOW',0)|getattr(os,'O_NONBLOCK',0)
 if create:
  try:
   file_fd=os.open(name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,'O_NOFOLLOW',0),0o640,dir_fd=fd)
   os.fchown(file_fd,nginx_uid,nginx_gid);os.fchmod(file_fd,0o640);return file_fd
  except FileExistsError:pass
 try:file_fd=os.open(name,flags,dir_fd=fd)
 except OSError:raise OperatorError('logfile-identity')
 info=os.fstat(file_fd)
 if not stat.S_ISREG(info.st_mode) or info.st_nlink!=1 or info.st_uid not in {os.geteuid(),nginx_uid}:
  os.close(file_fd);raise OperatorError('logfile-identity')
 assert_identity(file_fd,name,fd);return file_fd

def get_acl_fd(fd,runner):
 return runner(['/usr/bin/getfacl','--absolute-names','--numeric','/proc/self/fd/'+str(fd)],pass_fds=(fd,)) or ''

def set_admin_acl(fd,uid,permissions,runner):
 before=get_acl_fd(fd,runner)
 mask=None;group=None
 for line in before.splitlines():
  if line.startswith('mask::'):mask=line.split(':',2)[2].split()[0]
  if line.startswith('group::'):group=line.split(':',2)[2].split()[0]
 mask=mask or group
 # No effective rights of other named users/groups are broadened.
 if mask is None or not set(permissions.replace('-','')).issubset(set(mask)):raise OperatorError('acl-mask-insufficient')
 runner(['/usr/bin/setfacl','-n','-m','u:{}:{},m::{}'.format(uid,permissions,mask),'/proc/self/fd/'+str(fd)],pass_fds=(fd,))
 return before

def manage_log_acls(layout,users,runner,create=False):
 nginx_uid=users['nginx'].pw_uid;gid=users['nginxGroup'].gr_gid;uid=users['admin'].pw_uid;captured={}
 with log_directory(layout,nginx_uid) as directory_fd:
  captured['/var/log/nginx']=get_acl_fd(directory_fd,runner)
  set_admin_acl(directory_fd,uid,'r-x',runner)
  names=[Path(LOG).name] if create else sorted(name for name in os.listdir(directory_fd) if re.match(r'^cirno11-access\.log(?:[.-][0-9]+(?:\.gz)?)?$',name))
  for name in names:
   file_fd=open_log(directory_fd,name,nginx_uid,gid,create=create)
   try:
    captured['/var/log/nginx/'+name]=get_acl_fd(file_fd,runner)
    set_admin_acl(file_fd,uid,'r--',runner);assert_identity(file_fd,name,directory_fd)
   finally:os.close(file_fd)
 return captured


def verify(plan_dir,layout=Layout(),runner=command):
 plan=json.loads(read_trusted(Path(plan_dir)/'plan.json').decode('utf-8'));require_policy(plan)
 state=read_state(plan_dir)
 if set(state.get('targets',{}))!=set(plan.get('targets',{})) or any(entry.get('installed')!=plan['targets'][name].get('after') or entry.get('before')!=plan['targets'][name].get('before') for name,entry in state['targets'].items()):raise OperatorError('state-plan-mismatch')
 mismatches=[name for name,entry in state['targets'].items() if current_hash(layout.path(name))!=entry['installed']]
 checks={'nginxValidated':False,'rotationValidated':False,'timerVerifiedDisabled':False,'serviceVerifiedStopped':False};reasons=[]
 for name,cmd in [('nginxValidated',['/usr/sbin/nginx','-t','-c',str(layout.path(NGINX))]),('rotationValidated',['/usr/sbin/logrotate','--debug',str(layout.path('/etc/logrotate.conf'))])]:
  try:runner(cmd);checks[name]=True
  except (OperatorError,OSError,subprocess.SubprocessError):reasons.append(name)
 timer_state='unknown';unit_file_state='unknown';service_state='unknown'
 try:
  timer_state=(runner(['/usr/bin/systemctl','show','traffic-diagnostics.timer','--property=ActiveState','--value']) or '').strip()
  unit_file_state=(runner(['/usr/bin/systemctl','show','traffic-diagnostics.timer','--property=UnitFileState','--value']) or '').strip()
  service_state=(runner(['/usr/bin/systemctl','show','traffic-diagnostics.service','--property=ActiveState','--value']) or '').strip()
  checks['timerVerifiedDisabled']=timer_state=='inactive' and unit_file_state=='disabled'
  checks['serviceVerifiedStopped']=service_state in ('inactive','failed')
 except (OperatorError,OSError,subprocess.SubprocessError):reasons.append('unit-state')
 hashes=state.get('phase')=='applied' and not mismatches
 return dict(checks,resourcePolicy=RESOURCE_POLICY,memoryAndSwapLimitBytes=MEMORY_AND_SWAP_LIMIT_BYTES,configured=hashes and all(checks.values()),configurationHashesMatch=hashes,configurationValidated=checks['nginxValidated'] and checks['rotationValidated'],driftCount=len(mismatches),timerState=timer_state,timerUnitFileState=unit_file_state,serviceState=service_state,runtimeLimitsValidated=False,apiDeploymentSeparate=True,reasons=reasons)

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('action',choices=['preflight','plan','apply','verify','rollback','owner-prepare','owner-mark','log-acl']);parser.add_argument('--bundle',default=str(Path(__file__).absolute().parent));parser.add_argument('--plan-dir');parser.add_argument('--plan-sha256');args=parser.parse_args()
 if args.action in ('owner-prepare','owner-mark'):
  admin=pwd.getpwnam('admin')
  if os.geteuid()!=admin.pw_uid:parser.error('owner helper requires admin uid')
  owner_prepare(Layout(),admin,args.action=='owner-mark');return 0
 if os.geteuid()!=0:parser.error('run reviewed bundle from root-owned directory as root')
 try:
  trusted_tree(Path(__file__).absolute());trusted_tree(Path(args.bundle).absolute())
  if args.plan_dir:
   target=Path(args.plan_dir).absolute()
   trusted_tree(target if target.exists() else target.parent)
  if args.action=='log-acl':
   manage_log_acls(Layout(),identities(),command);print(json.dumps({'aclApplied':True}));return 0
  if args.action=='preflight':result=preflight(Path(args.bundle))
  elif args.action=='plan':
   if not args.plan_dir:parser.error('--plan-dir required')
   result=prepare_plan(Path(args.bundle),Layout(),Path(args.plan_dir))
  else:
   if not args.plan_dir:parser.error('--plan-dir required')
   if args.action=='apply':
    if not args.plan_sha256:parser.error('--plan-sha256 required: copy exact hash printed by plan')
    result=apply_plan(Path(args.plan_dir),args.plan_sha256)
   elif args.action=='verify':result=verify(Path(args.plan_dir))
   else:result=rollback(Path(args.plan_dir))
  print(json.dumps(result,sort_keys=True));return 0 if args.action!='preflight' or result['readyForApply'] else 2
 except (OperatorError,OSError,ValueError,KeyError,subprocess.SubprocessError) as error:
  print(json.dumps({'ok':False,'reason':str(error) if isinstance(error,OperatorError) else 'operation-failed'}));return 1

if __name__=='__main__':sys.exit(main())
