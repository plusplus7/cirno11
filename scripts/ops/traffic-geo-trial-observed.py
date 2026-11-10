#!/usr/bin/env python3
"""Observe exactly one original authenticated geo trial; never install or enable."""
import sys
sys.dont_write_bytecode=True
import collections,grp,hashlib,importlib.util,json,math,os,pwd,re,signal,stat,time
from pathlib import Path
HELPER=Path('/root/cirno11-traffic-geo-f5e969cbe96c/traffic-geo-operator.py')
HELPER_SHA='0875004189c668dfd63d7771c7400b2b2a4f4e1d325703a75e6b39e2f32cdeff'
HELPER_BYTES=43802
MANIFEST_SHA='f5e969cbe96cce7241b158bcbed7ffe05208fd2d3be1aa0c6ec003830e6f9fa6'
ROOT=HELPER.parent
SERVICE='traffic-diagnostics.service';TIMER='traffic-diagnostics.timer'
KEYS=['LoadState','ActiveState','UnitFileState','FragmentPath','DropInPaths','NeedDaemonReload','Result','ExecMainStatus','InvocationID']
CURSOR=['/usr/bin/journalctl','--no-pager','--show-cursor','--lines=0']
START=['/usr/bin/systemctl','start','--no-block',SERVICE]
STOP=['/usr/bin/systemctl','stop','--no-block',SERVICE]
CONTROLLER_SECONDS=180
REASONS={'command-timeout','command-failed','command-output-limit','trial-wait-deadline','trial-time-budget','metrics-ambiguous-or-missing','limits-not-validated','trial-unit-failed','trial-generation-mismatch','geolocation-not-validated','trial-dataset-mismatch','trial-input-limit','trial-workspace-or-disk','trial-lock-not-released','collection-marker-changed','invocation-changed','invocation-ambiguous','invocation-mismatch','journal-cursor-missing','operator-busy','service-or-timer-not-stopped','service-configuration-drift','not-applied','baseline-drift','installed-metadata-drift','version-metadata-drift','controller-deadline','controller-interrupted','command-not-allowed','duplicate-start-refused','protected-source-mismatch','invalid-verified-report'}
class ObservationError(Exception):pass

def properties_command(unit):return ['/usr/bin/systemctl','show',unit]+['--property='+k for k in KEYS]
def safe_reason(error):return 'controller-interrupted' if isinstance(error,KeyboardInterrupt) else str(error) if str(error) in REASONS else 'operator-validation-failed'

def read_pinned(path,expected,limit,uid=0,anchor=Path('/'),exact_size=None):
 path=Path(path).absolute();anchor=Path(anchor).absolute()
 try:parts=path.relative_to(anchor).parts
 except ValueError:raise ObservationError('protected-source-mismatch')
 if '..' in parts:raise ObservationError('protected-source-mismatch')
 fd=os.open(str(anchor),os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
 try:
  for part in parts[:-1]:
   info=os.fstat(fd)
   if not stat.S_ISDIR(info.st_mode) or info.st_uid!=uid or info.st_mode&0o022:raise ObservationError('protected-source-mismatch')
   nxt=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);os.close(fd);fd=nxt
  info=os.fstat(fd)
  if not stat.S_ISDIR(info.st_mode) or info.st_uid!=uid or info.st_mode&0o022:raise ObservationError('protected-source-mismatch')
  source=os.open(parts[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
  try:
   before=os.fstat(source)
   if not stat.S_ISREG(before.st_mode) or before.st_nlink!=1 or before.st_uid!=uid or before.st_mode&0o022 or before.st_size>limit or (exact_size is not None and before.st_size!=exact_size):raise ObservationError('protected-source-mismatch')
   data=b''
   while len(data)<=limit:
    chunk=os.read(source,min(65536,limit+1-len(data)))
    if not chunk:break
    data+=chunk
   after=os.fstat(source)
   if (before.st_size,before.st_mtime_ns,before.st_ctime_ns)!=(after.st_size,after.st_mtime_ns,after.st_ctime_ns) or len(data)>limit or hashlib.sha256(data).hexdigest()!=expected:raise ObservationError('protected-source-mismatch')
  finally:os.close(source)
 finally:os.close(fd)
 return data

def load_helper(path=HELPER,manifest=None,uid=0,anchor=Path('/')):
 source=read_pinned(path,HELPER_SHA,HELPER_BYTES,uid,anchor,HELPER_BYTES)
 read_pinned(ROOT/'bundle/manifest.json' if manifest is None else manifest,MANIFEST_SHA,65536,uid,anchor)
 helper=importlib.util.module_from_spec(importlib.util.spec_from_loader('authenticated_geo_observed_operator',loader=None));helper.__file__=str(path)
 exec(compile(source,str(path),'exec'),helper.__dict__);return helper

def clean_report(value):
 if not isinstance(value,dict):raise ObservationError('invalid-verified-report')
 result={}
 for key in ('trialSucceeded','runtimeLimitsValidated','timerVerifiedDisabled','unitStartedOnce'):
  if value.get(key) is not True:raise ObservationError('invalid-verified-report')
  result[key]=True
 for key in ('memoryAndSwapLimitBytes','peakMemoryBytes','peakMemoryAndSwapBytes','memoryOomEventsCumulative','workspaceBytes'):
  v=value.get(key)
  if type(v) is not int or not 0<=v<2**53:raise ObservationError('invalid-verified-report')
  result[key]=v
 if not 0<result['memoryAndSwapLimitBytes']<=134217728 or result['peakMemoryAndSwapBytes']>134217728 or result['workspaceBytes']>32*1024*1024:raise ObservationError('invalid-verified-report')
 for key,maximum in [('cpuQuotaFraction',.25),('elapsedSeconds',120)]:
  v=value.get(key)
  if type(v) not in (int,float) or not math.isfinite(v) or not 0<=v<=maximum:raise ObservationError('invalid-verified-report')
  result[key]=v
 for key,pattern in [('generationId',r'^[a-f0-9]{32}$'),('datasetId',r'^[a-z0-9][a-z0-9-]{3,100}$')]:
  v=value.get(key)
  if not isinstance(v,str) or not re.match(pattern,v):raise ObservationError('invalid-verified-report')
  result[key]=v
 result['knownLimitations']=[v for v in ('cumulative-kernel-counters-not-attributed-to-this-run','no-fault-injection-performed') if v in value.get('knownLimitations',[])]
 return result

def observe(helper,ctx,clock=time.monotonic,progress=None):
 started=clock();phases=collections.OrderedDict();failed=[]
 result={} if progress is None else progress
 result.update({'observedSingleTrial':True,'trialSucceeded':False,'runtimeLimitsValidated':False,'startRequested':False,'startCommandReturned':False,'actualUnitStartedVerified':False,'timerEnableAttempted':False,'controllerDeadlineSeconds':CONTROLLER_SECONDS})
 def runner(cmd,timeout=30,pass_fds=()):
  if cmd==properties_command(TIMER):stage='timer-after-start' if result['startRequested'] else 'timer-before-start'
  elif cmd==properties_command(SERVICE):stage='service-after-start' if result['startRequested'] else 'service-before-start'
  elif cmd==CURSOR:stage='global-cursor'
  elif cmd==START:
   if result['startRequested']:raise ObservationError('duplicate-start-refused')
   stage='start-request';result['startRequested']=True
  elif cmd==STOP:stage='original-cleanup-stop'
  elif len(cmd)==5 and cmd[:2]==['/usr/bin/journalctl','--unit='+SERVICE] and isinstance(cmd[2],str) and re.match(r'^--after-cursor=[^\s]{1,2048}$',cmd[2]) and cmd[3:]==['--no-pager','--output=json']:stage='journal-metrics'
  else:raise ObservationError('command-not-allowed')
  row=phases.setdefault(stage,{'stage':stage,'calls':0,'failures':0,'totalSeconds':0.0,'maxSeconds':0.0});row['calls']+=1;before=clock()
  try:
   # No budget/filter substitution: preserve the approved operator's exact call.
   text=helper.command(cmd,timeout=timeout,pass_fds=pass_fds)
   if cmd==START:result['startCommandReturned']=True
   row['lastOk']=True;return text
  except (Exception,KeyboardInterrupt) as error:
   row['failures']+=1;row['lastOk']=False;row['safeReason']=safe_reason(error);failed.append({'stage':stage,'reason':safe_reason(error)});raise
  finally:
   seconds=clock()-before;row['totalSeconds']+=seconds;row['maxSeconds']=max(row['maxSeconds'],seconds)
 try:
  report=clean_report(helper.trial(ROOT/'bundle',ROOT/'review',ctx,runner=runner))
  result.update(trialSucceeded=True,runtimeLimitsValidated=report['runtimeLimitsValidated'],actualUnitStartedVerified=report['unitStartedOnce'],report=report)
 except (Exception,KeyboardInterrupt) as error:
  result.update(reason=failed[0]['reason'] if failed else safe_reason(error),failedStage=failed[0]['stage'] if failed else 'operator-validation')
  if len(failed)>1:result.update(lastFailedStage=failed[-1]['stage'],lastReason=failed[-1]['reason'])
 result['elapsedControllerSeconds']=round(clock()-started,4)
 result['commandCount']=sum(v['calls'] for v in phases.values());result['phases']=[]
 for row in phases.values():
  row['totalSeconds']=round(row['totalSeconds'],4);row['maxSeconds']=round(row['maxSeconds'],4);result['phases'].append(row)
 return result

def expired(*args):raise ObservationError('controller-deadline')
def main():
 if os.geteuid()!=0 or len(sys.argv)!=1:raise SystemExit('Root single observed trial only; no arguments.')
 value={};previous=signal.signal(signal.SIGALRM,expired);signal.alarm(CONTROLLER_SECONDS)
 try:
  helper=load_helper();admin=pwd.getpwnam('admin');ctx=helper.Layout(admin_uid=admin.pw_uid,admin_gid=grp.getgrnam('admin').gr_gid)
  value=observe(helper,ctx,progress=value)
 except (Exception,KeyboardInterrupt) as error:
  value.update(observedSingleTrial=True,trialSucceeded=False,reason=safe_reason(error),failedStage=value.get('failedStage','authentication-or-controller'),timerEnableAttempted=False)
  for key in ('runtimeLimitsValidated','startRequested','startCommandReturned','actualUnitStartedVerified'):value.setdefault(key,False)
 finally:signal.alarm(0);signal.signal(signal.SIGALRM,previous)
 print(json.dumps(value,sort_keys=True));return 0 if value.get('trialSucceeded') else 1
if __name__=='__main__':sys.exit(main())
