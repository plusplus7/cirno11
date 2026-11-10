#!/usr/bin/env python3
"""Run the installed diagnostics unit once; report only bounded, invocation-bound totals."""
import fcntl
import hashlib
import json
import math
import os
from pathlib import Path
import re
import select
import shutil
import stat
import subprocess
import sys
import time

SERVICE='traffic-diagnostics.service'
TIMER='traffic-diagnostics.timer'
PRIVATE='/var/www/cirno11/owner/traffic'
ENV='/etc/cirno11/traffic-diagnostics.env'
ENV_BYTES=b'TRAFFIC_DIAGNOSTICS_ROOT=/var/www/cirno11/owner/traffic\nTRAFFIC_LOG=/var/log/nginx/cirno11-access.log\nGOACCESS_BINARY=/usr/local/bin/goaccess\nTRAFFIC_PANEL_LIMIT=200\nTRAFFIC_RESOURCE_POLICY=memory-swap-combined\n'
BUDGET=134217728
WAIT_SECONDS=130
ANCHORS={
 '/usr/local/libexec/cirno11/traffic-runtime.py':'867606e5ac526bb2d90481ef6401c848c5797ae3d885fb56de001795597883a3',
 '/usr/local/libexec/cirno11/traffic-diagnostics.py':'63f8d1144067250c77e91315dc54041974dcb5a01b614e36704370e618348384',
 '/etc/systemd/system/traffic-diagnostics.service':'ab7f053c3e6faaa898da53492c30df6aa27f877b574b374b6a7bf63a231e8d79',
 '/etc/systemd/system/traffic-diagnostics.timer':'62c547e5214f60749a016ab7e35f434990bd724197338e1ae852dcf055d00c16',
 '/usr/local/bin/goaccess':'a7af27fd7c4c5e6ac7104612459cd7f0fe3ea1207de7b2a811ae320e7dd67cf2'}
class TrialError(Exception):
 def __init__(self,reason,validated=False):super().__init__(reason);self.validated=validated
class Settings:
 def __init__(self,root=Path('/'),uid=0,admin=1000):self.root=Path(root).resolve();self.uid=uid;self.admin=admin;self.anchors=dict(ANCHORS)
 def path(self,name):return self.root/name.lstrip('/')
def sha(data):return hashlib.sha256(data).hexdigest()

def checked(info,owners,directory=False):
 if info.st_uid not in owners or info.st_mode&0o022:raise TrialError('unsafe-owner-mode')
 if directory and not stat.S_ISDIR(info.st_mode):raise TrialError('unsafe-directory')
 if not directory and (not stat.S_ISREG(info.st_mode) or info.st_nlink!=1):raise TrialError('unsafe-file')

def read_file(ctx,name,private=False,limit=8*1024*1024):
 path=ctx.path(name);parts=path.relative_to(ctx.root).parts;owners={ctx.uid,ctx.admin} if private else {ctx.uid}
 fd=os.open(str(ctx.root),os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
 try:
  checked(os.fstat(fd),owners,True)
  for part in parts[:-1]:
   nxt=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);os.close(fd);fd=nxt;checked(os.fstat(fd),owners,True)
  source=os.open(parts[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
  try:
   before=os.fstat(source);checked(before,{ctx.admin if private else ctx.uid})
   if before.st_size>limit:raise TrialError('file-limit')
   data=b''
   while len(data)<=limit:
    chunk=os.read(source,min(65536,limit+1-len(data)))
    if not chunk:break
    data+=chunk
   after=os.fstat(source)
   if len(data)>limit or (before.st_ino,before.st_size,before.st_mtime_ns,before.st_ctime_ns)!=(after.st_ino,after.st_size,after.st_mtime_ns,after.st_ctime_ns):raise TrialError('file-changed')
   return data
  finally:os.close(source)
 except OSError:raise TrialError('unsafe-file')
 finally:os.close(fd)

def run(cmd,timeout):
 process=subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LC_ALL':'C','HOME':'/root'})
 deadline=time.monotonic()+timeout;chunks=[];size=0
 try:
  while True:
   remaining=deadline-time.monotonic()
   if remaining<=0 or not select.select([process.stdout],[],[],remaining)[0]:raise TrialError('command-timeout')
   chunk=os.read(process.stdout.fileno(),65536)
   if not chunk:break
   size+=len(chunk)
   if size>1024*1024:raise TrialError('command-output-limit')
   chunks.append(chunk)
  if process.wait(timeout=max(.01,deadline-time.monotonic())):raise TrialError('command-failed')
  try:return b''.join(chunks).decode('utf-8')
  except UnicodeError:raise TrialError('invalid-command-output')
 finally:
  if process.poll() is None:
   process.kill()
   try:process.wait(timeout=1)
   except subprocess.TimeoutExpired:pass
  process.stdout.close()

def properties(runner,unit,timeout=5):
 keys=['ActiveState','UnitFileState','LoadState','FragmentPath','DropInPaths','NeedDaemonReload','Result','ExecMainStatus','InvocationID']
 text=runner(['/usr/bin/systemctl','show',unit]+['--property='+key for key in keys],timeout=timeout)
 return dict(line.split('=',1) for line in text.splitlines() if '=' in line)

def timer_off(runner):
 value=properties(runner,TIMER)
 if value.get('ActiveState')!='inactive' or value.get('UnitFileState')!='disabled':raise TrialError('timer-not-disabled')

def number(value):
 if type(value) is not int or not 0<=value<2**53:raise TrialError('invalid-count')
 return value

def metric_record(text,invocation):
 candidates=[]
 for line in text.splitlines():
  try:
   entry=json.loads(line)
   if entry.get('_SYSTEMD_UNIT')!=SERVICE or entry.get('_SYSTEMD_INVOCATION_ID')!=invocation:continue
   value=json.loads(entry.get('MESSAGE',''))
   if isinstance(value,dict) and 'supported' in value and 'memoryLimitBytes' in value:candidates.append(value)
  except (ValueError,TypeError,AttributeError):continue
 if len(candidates)!=1:raise TrialError('invocation-metrics-missing-or-ambiguous')
 value=candidates[0];cpu=value.get('cpuQuotaFraction')
 valid=(value.get('supported') is True and value.get('resourcePolicy')=='memory-swap-combined' and type(cpu) in (int,float) and math.isfinite(cpu) and 0<cpu<=.25 and 0<number(value.get('memoryLimitBytes'))<=BUDGET)
 if value.get('cgroupVersion')==1:
  valid=valid and value['memoryLimitBytes']<=number(value.get('memoryAndSwapLimitBytes'))<=BUDGET
  combined_peak=number(value.get('peakMemoryAndSwapBytes'))
 elif value.get('cgroupVersion')==2:
  valid=valid and value.get('swapAllowedBytes')==0
  combined_peak=number(value.get('peakMemoryAndSwapBytes',value.get('peakMemoryBytes')))
 else:valid=False;combined_peak=0
 if not valid:raise TrialError('guard-limits-not-validated')
 return {'resourcePolicy':'memory-swap-combined','runtimeLimitsValidated':True,'memoryLimitBytes':number(value['memoryLimitBytes']),'memoryAndSwapLimitBytes':number(value.get('memoryAndSwapLimitBytes',value['memoryLimitBytes'])),'peakMemoryBytes':number(value.get('peakMemoryBytes')),'peakMemoryAndSwapBytes':combined_peak,'cpuQuotaFraction':cpu,'memoryOomEventsCumulative':number(value.get('memoryOomEvents')),'memoryLimitEventsCumulative':number(value.get('memoryLimitEvents'))}

def private_json(ctx,name,limit):
 try:
  data=read_file(ctx,PRIVATE+'/'+name,True,limit);value=json.loads(data.decode('utf-8'))
 except (ValueError,UnicodeError):raise TrialError('invalid-private-json')
 if not isinstance(value,dict):raise TrialError('invalid-private-json')
 return value,len(data)

def safe_time(value):
 if not isinstance(value,str) or len(value)>48 or not re.match(r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:[.]\d{1,6})?(?:Z|[+-]\d\d:\d\d)$',value):raise TrialError('invalid-time')
 return value

def workspace(ctx):
 directory=ctx.path(PRIVATE);info=directory.lstat()
 if not stat.S_ISDIR(info.st_mode) or info.st_uid!=ctx.admin or stat.S_IMODE(info.st_mode)!=0o700:raise TrialError('private-directory')
 total=0
 for p in directory.iterdir():
  info=p.lstat();checked(info,{ctx.admin});total+=info.st_size
  if total>32*1024*1024:raise TrialError('workspace-limit')
 return total

def journal_after(runner,cursor,timeout=5):
 return runner(['/usr/bin/journalctl','--no-pager','--output=json','--lines=128','--after-cursor='+cursor,'_SYSTEMD_UNIT='+SERVICE],timeout=timeout)

def new_journal_ids(text,old):
 ids=set()
 for line in text.splitlines():
  try:
   value=json.loads(line);identifier=value.get('_SYSTEMD_INVOCATION_ID','')
   if value.get('_SYSTEMD_UNIT')==SERVICE and isinstance(identifier,str) and re.match(r'^[a-f0-9]{32}$',identifier) and identifier!=old and identifier!='0'*32:ids.add(identifier)
  except (ValueError,AttributeError,TypeError):pass
 return ids

def lock_released(ctx):
 # Read validation rejects parent/final symlinks, nonregular files and owners.
 read_file(ctx,PRIVATE+'/.lock',True,16384)
 fd=os.open(str(ctx.path(PRIVATE+'/.lock')),os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
 try:
  checked(os.fstat(fd),{ctx.admin})
  try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
  except BlockingIOError:raise TrialError('analysis-lock-not-released')
 finally:os.close(fd)

def failure(error):
 return {'trialSucceeded':False,'runtimeLimitsValidated':getattr(error,'validated',False),'reason':str(error) if isinstance(error,TrialError) else 'trial-operation-failed','stage':getattr(error,'stage','entry-preflight'),'startRequested':getattr(error,'start_requested',False),'timerEnableAttempted':False}

def execute(ctx,runner=run,clock=time.monotonic,sleep=time.sleep):
 trace={'stage':'preflight-files','startRequested':False}
 def phase(name):
  def command(cmd,timeout):
   trace['stage']=name
   if name=='start-request':trace['startRequested']=True
   return runner(cmd,timeout=timeout)
  return command
 try:return execute_phases(ctx,phase,clock,sleep)
 except (TrialError,OSError,subprocess.SubprocessError,ValueError,TypeError,AttributeError,UnicodeError) as error:
  safe=error if isinstance(error,TrialError) else TrialError('trial-operation-failed')
  safe.stage=trace['stage'];safe.start_requested=trace['startRequested']
  raise safe

def execute_phases(ctx,phase,clock,sleep):
 for name,expected in ctx.anchors.items():
  if sha(read_file(ctx,name))!=expected:raise TrialError('installed-source-drift')
 if read_file(ctx,ENV,limit=16384)!=ENV_BYTES:raise TrialError('environment-config-drift')
 timer_off(phase('timer-before'));before=properties(phase('service-before'),SERVICE)
 if before.get('LoadState')!='loaded' or before.get('FragmentPath')!='/etc/systemd/system/'+SERVICE or before.get('DropInPaths') or before.get('NeedDaemonReload')!='no':raise TrialError('unit-config-drift')
 if before.get('ActiveState') not in ('inactive','failed'):raise TrialError('unit-already-running')
 cursor_text=phase('journal-cursor')(['/usr/bin/journalctl','--no-pager','--show-cursor','--lines=0'],timeout=5)
 match=re.search(r'^-- cursor: ([^\s]{1,2048})$',cursor_text,re.MULTILINE)
 if not match:raise TrialError('journal-cursor-unavailable')
 cursor=match.group(1);started=clock();deadline=started+WAIT_SECONDS;invocation=None;journal='';state={}
 phase('start-request')(['/usr/bin/systemctl','start','--no-block',SERVICE],timeout=5)
 while True:
  remaining=deadline-clock()
  if remaining<=0:
   if invocation and state.get('InvocationID')==invocation and state.get('ActiveState') not in ('inactive','failed'):phase('stop-overrun')(['/usr/bin/systemctl','stop','--no-block',SERVICE],timeout=3)
   raise TrialError('trial-wait-deadline')
  state=properties(phase('wait-service'),SERVICE,timeout=min(5,remaining));shown=state.get('InvocationID','')
  if re.match(r'^[0-9a-f]{32}$',shown) and shown!='0'*32 and shown!=before.get('InvocationID'):
   if invocation is not None and invocation!=shown:raise TrialError('invocation-changed')
   invocation=shown
  if state.get('ActiveState') in ('inactive','failed'):
   journal=journal_after(phase('wait-journal'),cursor,timeout=min(5,max(.01,deadline-clock())))
   ids=new_journal_ids(journal,before.get('InvocationID'))
   if len(ids)>1:raise TrialError('invocation-metrics-ambiguous')
   if ids:
    identifier=next(iter(ids))
    if invocation is not None and invocation!=identifier:raise TrialError('invocation-metrics-mismatch')
    invocation=identifier
    fresh=properties(phase('confirm-completion'),SERVICE,timeout=min(5,max(.01,deadline-clock())))
    if fresh.get('ActiveState') not in ('inactive','failed'):
     state=fresh;sleep(min(.5,max(0,deadline-clock())));continue
    final_id=fresh.get('InvocationID','')
    if final_id not in ('','0'*32,invocation):raise TrialError('invocation-changed')
    state=fresh;completed=clock();break
  sleep(min(.5,max(0,deadline-clock())))
 metrics=metric_record(journal,invocation)
 try:
  if completed-started>120:raise TrialError('trial-time-budget-exceeded')
  attempt,_=private_json(ctx,'attempt.json',16384);status,_=private_json(ctx,'status.json',16384);snapshot,output=private_json(ctx,'snapshot.json',5*1024*1024)
  generation=attempt.get('generationId')
  if attempt.get('invocationId')!=invocation or not isinstance(generation,str) or not re.match(r'^[a-f0-9]{32}$',generation) or status.get('generationId')!=generation or snapshot.get('generationId')!=generation:raise TrialError('generation-or-invocation-mismatch')
  if state.get('Result')!='success' or state.get('ExecMainStatus')!='0' or status.get('outcome')!='success' or status.get('reason') is not None:raise TrialError('trial-unit-or-generation-failed')
  if not isinstance(snapshot.get('summary'),dict) or not isinstance(snapshot.get('source'),dict):raise TrialError('invalid-snapshot-shape')
  summary={key:number(snapshot.get('summary',{}).get(key)) for key in ('requests','visitors','bytes','errorRequests')}
  if summary['visitors']>summary['requests'] or summary['errorRequests']>summary['requests']:raise TrialError('invalid-summary')
  inputs=number(snapshot.get('source',{}).get('inputBytes'))
  if inputs>32*1024*1024 or metrics['peakMemoryAndSwapBytes']>BUDGET:raise TrialError('trial-budget-exceeded')
  lock_released(ctx);timer_off(phase('timer-after'))
  return dict(metrics,trialSucceeded=True,sourceIntegrityValidated=True,elapsedSeconds=round(completed-started,3),analysisLockVerifiedReleased=True,inputBytes=inputs,outputBytes=output,workspaceBytes=workspace(ctx),diskFreeBytes=shutil.disk_usage(str(ctx.path(PRIVATE))).free,generatedAt=safe_time(snapshot.get('generatedAt')),attemptedAt=safe_time(status.get('attemptedAt')),summary=summary,timerVerifiedDisabled=True,knownLimitations=['installed-generator-resources-reason-can-be-overbroad','cumulative-kernel-counters-are-not-attributed-to-this-run','no-fault-injection-performed'])
 except TrialError as error:raise TrialError(str(error),metrics['runtimeLimitsValidated'])

def main():
 if len(sys.argv)!=1 or os.geteuid()!=0:raise SystemExit('Root execution only; no arguments accepted.')
 ctx=Settings();lock=None
 try:
  read_file(ctx,str(Path(__file__).absolute()),limit=65536)
  lock=os.open('/run/cirno11-traffic-operator.lock',os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW|os.O_NONBLOCK,0o600);checked(os.fstat(lock),{0});fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
  value=execute(ctx);print(json.dumps(value,sort_keys=True));return 0
 except (TrialError,OSError,subprocess.SubprocessError,ValueError,TypeError,AttributeError,UnicodeError) as error:
  print(json.dumps(failure(error),sort_keys=True));return 1
 finally:
  if lock is not None:os.close(lock)
if __name__=='__main__':sys.exit(main())
