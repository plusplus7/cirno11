#!/usr/bin/env python3
# coding: utf-8
"""Authenticated one-entry geolocation update. No auto-enable, downloads or shell."""
import argparse,difflib,hashlib,json,os,pwd,grp,shutil,stat,sys,tempfile,types
from pathlib import Path
ARCHIVE_SHA='79eb3c60c14810034b819cee5e902a8defee7eab48d473865f1f535cea0a8c3f'
MANIFEST_SHA='f5e969cbe96cce7241b158bcbed7ffe05208fd2d3be1aa0c6ec003830e6f9fa6'
OPERATOR_SHA='0875004189c668dfd63d7771c7400b2b2a4f4e1d325703a75e6b39e2f32cdeff'
ARCHIVE_BYTES=11602379
STAGE=Path('/var/www/cirno11/staging/traffic-geo-root-79eb3c60c148')
ROOT=Path('/root/cirno11-traffic-geo-'+MANIFEST_SHA[:12])
FLOOR=512*1024*1024
class EntryError(Exception):pass

def digest(data):return hashlib.sha256(data).hexdigest()
def check(info,owners,directory=False):
 if info.st_uid not in owners or info.st_mode&0o022:raise EntryError('unsafe-owner-or-mode')
 if directory:
  if not stat.S_ISDIR(info.st_mode):raise EntryError('unsafe-directory')
 elif not stat.S_ISREG(info.st_mode) or info.st_nlink!=1:raise EntryError('unsafe-file')
def parent_fd(path,uid,admin_uid,anchor,source=False):
 try:parts=Path(path).absolute().relative_to(Path(anchor).absolute()).parts
 except ValueError:raise EntryError('outside-trust-anchor')
 if '..' in parts:raise EntryError('unsafe-path')
 owners={uid,admin_uid} if source else {uid};fd=os.open(str(anchor),os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
 try:
  check(os.fstat(fd),owners,True)
  for part in parts:
   nxt=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);os.close(fd);fd=nxt;check(os.fstat(fd),owners,True)
  return fd
 except Exception:os.close(fd);raise

def read_secure(path,uid,admin_uid,anchor,source=False,limit=262144):
 path=Path(path);parent=parent_fd(path.parent,uid,admin_uid,anchor,source);fd=None
 try:
  fd=os.open(path.name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=parent);before=os.fstat(fd);check(before,{uid,admin_uid} if source else {uid})
  if before.st_size>limit:raise EntryError('input-size-limit')
  data=b''
  while len(data)<=limit:
   chunk=os.read(fd,min(65536,limit+1-len(data)))
   if not chunk:break
   data+=chunk
  after=os.fstat(fd)
  if len(data)>limit or (before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns,before.st_ctime_ns)!=(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns,after.st_ctime_ns):raise EntryError('input-changed')
  return data
 except OSError:raise EntryError('unsafe-input')
 finally:
  if fd is not None:os.close(fd)
  os.close(parent)

def ensure_private(root,uid,admin_uid,anchor):
 root=Path(root);parent=parent_fd(root.parent,uid,admin_uid,anchor)
 try:
  try:os.mkdir(root.name,0o700,dir_fd=parent)
  except FileExistsError:pass
  fd=os.open(root.name,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=parent)
  try:
   info=os.fstat(fd);check(info,{uid},True)
   if stat.S_IMODE(info.st_mode)!=0o700:raise EntryError('private-root-mode')
  finally:os.close(fd)
 finally:os.close(parent)

def prepare_operator(root,source,expected,uid=0,admin_uid=1000,anchor=Path('/')):
 root=Path(root);cache=root/'traffic-geo-operator.py'
 if root.exists() or root.is_symlink():ensure_private(root,uid,admin_uid,anchor)
 if cache.exists() or cache.is_symlink():data=read_secure(cache,uid,admin_uid,anchor)
 else:
  data=read_secure(source,uid,admin_uid,anchor,True)
  if digest(data)!=expected:raise EntryError('operator-source-hash')
  if shutil.disk_usage(str(root.parent)).free<FLOOR+1024*1024:raise EntryError('disk-space-before-entry-copy')
  ensure_private(root,uid,admin_uid,anchor);fd,temporary=tempfile.mkstemp(prefix='.operator-',dir=str(root))
  try:
   os.fchmod(fd,0o600)
   with os.fdopen(fd,'wb') as stream:stream.write(data);stream.flush();os.fsync(stream.fileno())
   try:os.link(temporary,str(cache))
   except FileExistsError:pass
  finally:
   if os.path.exists(temporary):os.unlink(temporary)
  data=read_secure(cache,uid,admin_uid,anchor)
 if digest(data)!=expected:raise EntryError('operator-private-hash')
 # Execute authenticated root-private bytes, never a staging pathname or main.
 module=types.ModuleType('traffic_geo_root_authenticated');module.__file__=str(cache)
 exec(compile(data,str(cache),'exec'),module.__dict__)
 return module

def verified(value):
 return isinstance(value,dict) and all(value.get(k) is True for k in ('configured','timerVerifiedDisabled','serviceVerifiedStopped')) and value.get('runtimeLimitsValidated') is False

def dispatch(op,bundle,review,ctx,console,action,expected_manifest):
 manifest,mhash=op.manifest_bundle(bundle,ctx)
 if mhash!=expected_manifest:raise EntryError('bundle-manifest-anchor')
 op.authenticate_entry(op.__file__,bundle,ctx)
 if action=='rollback':
  value=op.rollback(bundle,review,ctx)
  if value.get('rolledBack') is not True:raise EntryError('rollback-not-verified')
  return value
 if action=='trial':
  value=op.trial(bundle,review,ctx)
  if any(value.get(k) is not True for k in ('trialSucceeded','runtimeLimitsValidated','timerVerifiedDisabled')):raise EntryError('trial-not-verified')
  return value
 if action=='verify':
  value=op.verify(bundle,review,ctx)
  if not verified(value):raise EntryError('configuration-not-verified')
  return value
 state_path=Path(review)/'backup/state.json'
 if state_path.exists() or state_path.is_symlink():
  state=op.read_state(review,ctx)
  if state.get('phase')!='applied':raise EntryError('transaction-exists-use--rollback')
  value=op.verify(bundle,review,ctx)
  if not verified(value):raise EntryError('configuration-not-verified')
  return value
 if not console.isatty():raise EntryError('interactive-terminal-required')
 facts=op.preflight(bundle,ctx);console.write(json.dumps(facts,sort_keys=True)+'\n')
 if facts.get('readyForUpdate') is not True or facts.get('resourcePolicy')!='memory-swap-combined' or facts.get('memoryAndSwapLimitBytes')!=134217728:raise EntryError('preflight-not-ready')
 if not Path(review).exists() and not Path(review).is_symlink():
  response=op.prepare_plan(bundle,review,ctx)
  plan,unused=op.load_plan(bundle,review,ctx)
  plan_sha=op.sha(op.read_file(Path(review)/'plan.json',ctx))
  if response.get('planSha256')!=plan_sha:raise EntryError('plan-response-hash')
 else:
  plan,unused=op.load_plan(bundle,review,ctx);plan_sha=op.sha(op.read_file(Path(review)/'plan.json',ctx))
 console.write('Dataset: '+manifest['datasetId']+'\nPlan SHA256: '+plan_sha+'\n')
 console.write('RAM+swap <=128MiB; original unit and 20-second analysis phase unchanged. Timer will remain disabled.\n')
 for target in (op.GENERATOR,op.ENV):
  source=plan['targets'][target]['source'];before=op.read_file(ctx.path(target),ctx).decode('utf-8');after=op.read_file(Path(review)/source if target==op.ENV else Path(bundle)/source,ctx).decode('utf-8')
  console.write(''.join(difflib.unified_diff(before.splitlines(True),after.splitlines(True),fromfile=target,tofile=target+'.candidate')))
 for target,row in sorted(plan['targets'].items()):console.write(json.dumps({'target':target,'before':row['before'],'after':row['after']},sort_keys=True)+'\n')
 console.write('\n输入 APPLY 应用以上地理更新；其他输入取消。不会自动试跑或启用定时器：');console.flush()
 if console.readline(64).rstrip('\r\n')!='APPLY':return {'cancelled':True,'configurationChanged':False,'timerEnableAttempted':False}
 applied=op.apply_plan(bundle,review,plan_sha,ctx)
 if applied.get('applied') is not True:raise EntryError('apply-not-verified')
 value=op.verify(bundle,review,ctx)
 if not verified(value):raise EntryError('configuration-not-verified-use--rollback')
 return value

class Terminal:
 def __init__(self):
  self.reader=open('/dev/tty','r',encoding='utf-8',buffering=1)
  try:self.writer=open('/dev/tty','w',encoding='utf-8',buffering=1)
  except Exception:self.reader.close();raise
 def isatty(self):return self.reader.isatty() and self.writer.isatty()
 def write(self,text):return self.writer.write(text)
 def flush(self):self.writer.flush()
 def readline(self,size):return self.reader.readline(size)
 def __enter__(self):return self
 def __exit__(self,*args):self.reader.close();self.writer.close()

def main():
 p=argparse.ArgumentParser(description=__doc__);group=p.add_mutually_exclusive_group();group.add_argument('--trial',action='store_true');group.add_argument('--rollback',action='store_true');group.add_argument('--verify',action='store_true');a=p.parse_args()
 if os.geteuid()!=0:p.error('root required; first copy and authenticate this entry in /root')
 admin=pwd.getpwnam('admin');action='trial' if a.trial else 'rollback' if a.rollback else 'verify' if a.verify else 'update';op=None
 try:
  read_secure(Path(__file__).absolute(),0,admin.pw_uid,Path('/'))
  op=prepare_operator(ROOT,STAGE/'traffic-geo-operator.py',OPERATOR_SHA,0,admin.pw_uid)
  ctx=op.Layout(admin_uid=admin.pw_uid,admin_gid=grp.getgrnam('admin').gr_gid);bundle=ROOT/'bundle';review=ROOT/'review'
  if not bundle.exists() and not bundle.is_symlink():
   if action in ('rollback','trial','verify'):raise EntryError('no-installed-geo-transaction')
   result=op.unpack_bundle(STAGE/'traffic-geo-root.tar.gz',ARCHIVE_SHA,MANIFEST_SHA,bundle,ctx)
  if action=='update':
   with Terminal() as terminal:value=dispatch(op,bundle,review,ctx,terminal,action,MANIFEST_SHA)
  else:value=dispatch(op,bundle,review,ctx,sys.stdout,action,MANIFEST_SHA)
  print(json.dumps(value,sort_keys=True));return 0
 except Exception as error:
  safe=str(error) if isinstance(error,EntryError) or (op is not None and isinstance(error,op.OperatorError)) else 'geo-entry-operation-failed'
  print(json.dumps({'ok':False,'reason':safe,'timerEnableAttempted':False}));return 1
if __name__=='__main__':sys.exit(main())
