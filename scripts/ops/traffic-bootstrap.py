#!/usr/bin/env python3
# coding: utf-8
"""One audited root entry point for the immutable owner-approved diagnostics bundle."""
import argparse
import contextlib
import difflib
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tarfile

ARCHIVE_SHA='e112cc9a4035432e51ba6cc518093d82c4de8de3f0f89b767a6209e9662e9668'
MANIFEST_SHA='0a6127bc5778f53a0d09ad78d4b7eac10ce2fef338a6ab7efc00f7ce16e31c02'
ARCHIVE_SIZE=828521
SOURCE=Path('/var/www/cirno11/staging/traffic-root-20261108-e112cc9a4035/traffic-root-20261108-combined.tar.gz')
ROOT=Path('/root/cirno11-traffic-bootstrap-e112cc9a4035')
PAYLOAD={'traffic-operator.py','nginx-traffic.py','nginx-loading.py','traffic-diagnostics.py','traffic-runtime.py','traffic-diagnostics.service','traffic-diagnostics.timer','traffic-logrotate.conf','THIRD_PARTY_NOTICES.txt','goaccess-BUILD.md','goaccess','goaccess-LICENSES.txt'}
MEMBERS=PAYLOAD|{'manifest.json','SHA256SUMS'}
DIFF_TARGETS={'/etc/nginx/nginx.conf':'nginx.candidate.conf','/etc/logrotate.d/nginx':'logrotate.candidate.conf','/etc/cirno11/traffic-diagnostics.env':'environment.candidate'}
MAX_FILE=8*1024*1024
MAX_EXPANDED=16*1024*1024

class BootstrapError(Exception):pass
class Settings:
 def __init__(self,root=ROOT,source=SOURCE,archive_sha=ARCHIVE_SHA,manifest_sha=MANIFEST_SHA,archive_size=ARCHIVE_SIZE,anchor=Path('/'),uid=0,source_uid=1000,system_root=Path('/')):
  self.root=Path(root).absolute();self.source=Path(source).absolute();self.archive_sha=archive_sha;self.manifest_sha=manifest_sha;self.archive_size=archive_size;self.anchor=Path(anchor).absolute();self.uid=uid;self.source_uid=source_uid;self.system_root=Path(system_root).absolute()

def sha(data):return hashlib.sha256(data).hexdigest()
def mode(name):return 0o755 if name.endswith('.py') or name=='goaccess' else 0o644

def checked(info,owners,directory=False):
 if info.st_uid not in owners or info.st_mode&0o022:raise BootstrapError('unsafe-owner-or-mode')
 if directory:
  if not stat.S_ISDIR(info.st_mode):raise BootstrapError('not-directory')
 elif not stat.S_ISREG(info.st_mode) or info.st_nlink!=1:raise BootstrapError('not-single-regular-file')

@contextlib.contextmanager
def directory(path,owners,anchor):
 path=Path(path).absolute();anchor=Path(anchor).absolute()
 try:parts=path.relative_to(anchor).parts
 except ValueError:raise BootstrapError('outside-trust-anchor')
 if '..' in parts:raise BootstrapError('unsafe-directory')
 fd=None
 try:
  fd=os.open(str(anchor),os.O_RDONLY|os.O_DIRECTORY|getattr(os,'O_NOFOLLOW',0));checked(os.fstat(fd),owners,True)
  for part in parts:
   nxt=os.open(part,os.O_RDONLY|os.O_DIRECTORY|getattr(os,'O_NOFOLLOW',0),dir_fd=fd);os.close(fd);fd=nxt;checked(os.fstat(fd),owners,True)
  yield fd
 except OSError:raise BootstrapError('unsafe-directory')
 finally:
  if fd is not None:os.close(fd)

def read_file(path,owners,anchor,limit=MAX_FILE):
 path=Path(path)
 with directory(path.parent,owners,anchor) as parent:
  fd=None
  try:
   fd=os.open(path.name,os.O_RDONLY|getattr(os,'O_NOFOLLOW',0)|getattr(os,'O_NONBLOCK',0),dir_fd=parent);before=os.fstat(fd);checked(before,owners)
   if before.st_size>limit:raise BootstrapError('file-size-limit')
   chunks=[];size=0
   while True:
    chunk=os.read(fd,min(65536,limit+1-size))
    if not chunk:break
    chunks.append(chunk);size+=len(chunk)
    if size>limit:raise BootstrapError('file-size-limit')
   after=os.fstat(fd)
   if (before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns,before.st_ctime_ns)!=(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns,after.st_ctime_ns):raise BootstrapError('file-changed')
   return b''.join(chunks)
  except OSError:raise BootstrapError('unsafe-file')
  finally:
   if fd is not None:os.close(fd)

def ensure_root(ctx):
 with directory(ctx.root.parent,{ctx.uid},ctx.anchor) as parent:
  try:os.mkdir(ctx.root.name,0o700,dir_fd=parent)
  except FileExistsError:pass
  try:fd=os.open(ctx.root.name,os.O_RDONLY|os.O_DIRECTORY|getattr(os,'O_NOFOLLOW',0),dir_fd=parent)
  except OSError:raise BootstrapError('unsafe-root-directory')
  try:
   checked(os.fstat(fd),{ctx.uid},True)
   if stat.S_IMODE(os.fstat(fd).st_mode)!=0o700:raise BootstrapError('root-directory-must-be0700')
  finally:os.close(fd)

def write_new(ctx,path,data,permissions):
 with directory(path.parent,{ctx.uid},ctx.anchor) as parent:
  fd=os.open(path.name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,'O_NOFOLLOW',0),0o600,dir_fd=parent)
  try:
   os.write(fd,data) if not data else write_all(fd,data)
   os.fchmod(fd,permissions);os.fsync(fd)
  finally:os.close(fd)

def write_all(fd,data):
 offset=0
 while offset<len(data):
  count=os.write(fd,data[offset:])
  if count<=0:raise BootstrapError('short-write')
  offset+=count

def pinned_archive(ctx):
 target=ctx.root/'traffic-root-20261108-combined.tar.gz'
 if target.exists() or target.is_symlink():
  data=read_file(target,{ctx.uid},ctx.anchor,ctx.archive_size)
  if len(data)!=ctx.archive_size or sha(data)!=ctx.archive_sha:raise BootstrapError('existing-root-archive-mismatch')
  return data
 data=read_file(ctx.source,{0,ctx.source_uid},ctx.anchor,min(MAX_FILE,ctx.archive_size))
 if len(data)!=ctx.archive_size or sha(data)!=ctx.archive_sha:raise BootstrapError('archive-hash-mismatch')
 write_new(ctx,target,data,0o600)
 return data

def validate_bundle(ctx,bundle):
 with directory(bundle,{ctx.uid},ctx.anchor):pass
 if {p.name for p in bundle.iterdir()}!=MEMBERS:raise BootstrapError('bundle-member-set')
 data={};total=0
 for name in MEMBERS:
  content=read_file(bundle/name,{ctx.uid},ctx.anchor);total+=len(content)
  if total>MAX_EXPANDED:raise BootstrapError('bundle-size-limit')
  data[name]=content
 if sha(data['manifest.json'])!=ctx.manifest_sha:raise BootstrapError('manifest-hash-mismatch')
 try:manifest=json.loads(data['manifest.json'].decode('utf-8'))
 except (ValueError,UnicodeError):raise BootstrapError('manifest-json')
 if manifest.get('schemaVersion')!=1 or set(manifest.get('files',{}))!=PAYLOAD:raise BootstrapError('manifest-schema')
 for name in PAYLOAD:
  if manifest['files'][name]!=sha(data[name]):raise BootstrapError('payload-hash-mismatch')
 checks=dict(manifest['files']);checks['manifest.json']=sha(data['manifest.json'])
 expected=''.join('{}  {}\n'.format(value,name) for name,value in sorted(checks.items())).encode('ascii')
 if data['SHA256SUMS']!=expected:raise BootstrapError('checksum-list-mismatch')
 for name in MEMBERS:
  if stat.S_IMODE((bundle/name).lstat().st_mode)!=mode(name):raise BootstrapError('bundle-file-mode')
 return bundle

def unpack(ctx,archive):
 ensure_root(ctx);bundle=ctx.root/'bundle'
 if bundle.exists() or bundle.is_symlink():return validate_bundle(ctx,bundle)
 pending=ctx.root/'bundle.pending'
 if not pending.exists() and not pending.is_symlink():pending.mkdir(mode=0o700)
 with directory(pending,{ctx.uid},ctx.anchor):pass
 seen=set();total=0
 try:
  with tarfile.open(fileobj=io.BytesIO(archive),mode='r:gz') as tar:
   for member in tar:
    if member.name not in MEMBERS or member.name in seen or not member.isfile():raise BootstrapError('unsafe-tar-member')
    seen.add(member.name);total+=member.size
    if member.size<0 or member.size>MAX_FILE or total>MAX_EXPANDED:raise BootstrapError('tar-size-limit')
    stream=tar.extractfile(member)
    if stream is None:raise BootstrapError('tar-read')
    data=stream.read(member.size+1)
    if len(data)!=member.size:raise BootstrapError('tar-truncated')
    path=pending/member.name
    if path.exists() or path.is_symlink():
     if read_file(path,{ctx.uid},ctx.anchor)!=data:raise BootstrapError('pending-bundle-mismatch')
     # Resume only authenticated identical files inside our private pending dir.
     with directory(pending,{ctx.uid},ctx.anchor) as parent:
      fd=os.open(member.name,os.O_RDONLY|getattr(os,'O_NOFOLLOW',0),dir_fd=parent)
      try:os.fchmod(fd,mode(member.name))
      finally:os.close(fd)
    else:write_new(ctx,path,data,mode(member.name))
 except (tarfile.TarError,EOFError,OSError):raise BootstrapError('tar-read')
 if seen!=MEMBERS:raise BootstrapError('tar-incomplete')
 validate_bundle(ctx,pending)
 if bundle.exists() or bundle.is_symlink():raise BootstrapError('bundle-appeared')
 os.rename(str(pending),str(bundle))
 return bundle

@contextlib.contextmanager
def lock(ctx):
 path=ctx.root/'.bootstrap.lock'
 with directory(ctx.root,{ctx.uid},ctx.anchor) as parent:
  fd=os.open(path.name,os.O_RDWR|os.O_CREAT|getattr(os,'O_NOFOLLOW',0)|getattr(os,'O_NONBLOCK',0),0o600,dir_fd=parent)
  try:
   checked(os.fstat(fd),{ctx.uid});os.fchmod(fd,0o600)
   try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
   except BlockingIOError:raise BootstrapError('bootstrap-already-running')
   yield
  finally:os.close(fd)

def run(command,timeout):
 result=subprocess.run(command,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LC_ALL':'C','HOME':'/root'})
 if len(result.stdout)>65536 or len(result.stderr)>65536:raise BootstrapError('operator-output-limit')
 try:value=json.loads(result.stdout.decode('utf-8'))
 except (ValueError,UnicodeError):raise BootstrapError('operator-response')
 if not isinstance(value,dict):raise BootstrapError('operator-response')
 return result.returncode,value

def invoke(ctx,bundle,action,runner,sha_value=None):
 validate_bundle(ctx,bundle)
 command=[sys.executable,'-I',str(bundle/'traffic-operator.py'),action,'--bundle',str(bundle)]
 if action!='preflight':command+=['--plan-dir',str(ctx.root/'review')]
 if sha_value is not None:command+=['--plan-sha256',sha_value]
 code,value=runner(command,timeout=600)
 return code,value

def load_plan(ctx):
 review=ctx.root/'review';data=read_file(review/'plan.json',{ctx.uid},ctx.anchor,1024*1024)
 try:plan=json.loads(data.decode('utf-8'))
 except (ValueError,UnicodeError):raise BootstrapError('plan-json')
 if plan.get('resourcePolicy')!='memory-swap-combined' or plan.get('memoryAndSwapLimitBytes')!=134217728:raise BootstrapError('plan-policy')
 return plan,sha(data)

def display_diffs(ctx,console,plan):
 for live,candidate in DIFF_TARGETS.items():
  record=plan.get('targets',{}).get(live,{})
  if record.get('source')!=candidate:raise BootstrapError('plan-target')
  new=read_file(ctx.root/'review'/candidate,{ctx.uid},ctx.anchor,1024*1024)
  if sha(new)!=record.get('after'):raise BootstrapError('candidate-drift')
  path=ctx.system_root/live.lstrip('/')
  old=read_file(path,{ctx.uid},ctx.anchor,1024*1024) if path.exists() or path.is_symlink() else b''
  if (sha(old) if path.exists() else None)!=record.get('before'):raise BootstrapError('source-drift')
  try:text=''.join(difflib.unified_diff(old.decode('utf-8').splitlines(True),new.decode('utf-8').splitlines(True),fromfile=live,tofile=live+'.candidate'))
  except UnicodeError:raise BootstrapError('config-encoding')
  console.write('\n'+(text or live+': unchanged\n'))


def verified(value):
 return all(value.get(name) is True for name in ('configured','timerVerifiedDisabled','serviceVerifiedStopped','configurationValidated')) and value.get('runtimeLimitsValidated') is False

def execute(ctx,console,runner=run,rollback=False):
 ensure_root(ctx)
 with lock(ctx):
  if not rollback and shutil.disk_usage(str(ctx.root)).free<512*1024*1024:raise BootstrapError('disk-space')
  bundle=unpack(ctx,pinned_archive(ctx));review=ctx.root/'review'
  if rollback:
   code,value=invoke(ctx,bundle,'rollback',runner)
   if code or value.get('rolledBack') is not True:raise BootstrapError('rollback-failed')
   console.write(json.dumps(value,ensure_ascii=False)+'\n');return value
  state_file=review/'backup/state.json';state=None
  if state_file.exists() or state_file.is_symlink():
   try:state=json.loads(read_file(state_file,{ctx.uid},ctx.anchor,1024*1024).decode('utf-8'))
   except (ValueError,UnicodeError):raise BootstrapError('state-json')
   if state.get('phase')!='applied':raise BootstrapError('existing-transaction-use--rollback-or-review')
  code,facts=invoke(ctx,bundle,'preflight',runner);console.write(json.dumps(facts,ensure_ascii=False)+'\n')
  if code or facts.get('readyForApply') is not True:raise BootstrapError('preflight-not-ready')
  if state is not None:
   load_plan(ctx);code,value=invoke(ctx,bundle,'verify',runner)
   if code or not verified(value):raise BootstrapError('verify-failed-existing-state')
   console.write(json.dumps(value,ensure_ascii=False)+'\n');return value
  if not review.exists() and not review.is_symlink():
   code,value=invoke(ctx,bundle,'plan',runner)
   if code:raise BootstrapError('plan-failed')
   plan,plan_sha=load_plan(ctx)
   if value.get('planSha256')!=plan_sha:raise BootstrapError('plan-response-hash')
  else:plan,plan_sha=load_plan(ctx)
  if not console.isatty():raise BootstrapError('interactive-terminal-required')
  console.write('Resource policy: memory-swap-combined; RAM + swap <= 128 MiB.\n')
  console.write('Plan SHA256: '+plan_sha+'\n')
  display_diffs(ctx,console,plan)
  console.write('\n输入 APPLY 应用以上计划；其他输入取消。诊断定时器保持停用，API发布单独处理：');console.flush()
  if console.readline(64).rstrip('\r\n')!='APPLY':console.write('\n已取消，计划保留。\n');return {'cancelled':True}
  code,value=invoke(ctx,bundle,'apply',runner,plan_sha)
  if code or value.get('applied') is not True:raise BootstrapError('apply-failed-use--rollback-if-required')
  code,value=invoke(ctx,bundle,'verify',runner)
  if code or not verified(value):raise BootstrapError('verify-failed-use--rollback')
  console.write(json.dumps(value,ensure_ascii=False)+'\n');return value


class Terminal:
 def __init__(self,path='/dev/tty'):
  try:
   self.reader=open(path,'r',encoding='utf-8',buffering=1)
   try:self.writer=open(path,'w',encoding='utf-8',buffering=1)
   except Exception:self.reader.close();raise
  except OSError:raise BootstrapError('interactive-terminal-required')
 def isatty(self):return self.reader.isatty() and self.writer.isatty()
 def write(self,value):return self.writer.write(value)
 def flush(self):self.writer.flush()
 def readline(self,size):return self.reader.readline(size)
 def __enter__(self):return self
 def __exit__(self,*_):self.reader.close();self.writer.close()

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--rollback',action='store_true');args=parser.parse_args()
 if os.geteuid()!=0:parser.error('root required; copy and verify this entry before execution')
 ctx=Settings()
 try:
  read_file(Path(__file__).absolute(),{0},Path('/'),65536)
  if args.rollback:execute(ctx,sys.stdout,rollback=True)
  else:
   with Terminal() as console:execute(ctx,console)
  return 0
 except (BootstrapError,OSError,subprocess.SubprocessError) as error:
  print(json.dumps({'ok':False,'reason':str(error) if isinstance(error,BootstrapError) else 'bootstrap-operation-failed'},ensure_ascii=False));return 1

if __name__=='__main__':sys.exit(main())
