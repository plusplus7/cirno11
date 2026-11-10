#!/usr/bin/env python3
"""Restore only the original hourly timer after the owner-confirmed geo trial."""
import sys
sys.dont_write_bytecode=True
import grp,hashlib,importlib.util,json,math,os,pwd,re,signal,stat,time
from pathlib import Path
HELPER=Path('/root/cirno11-traffic-geo-f5e969cbe96c/traffic-geo-operator.py')
HELPER_SHA='0875004189c668dfd63d7771c7400b2b2a4f4e1d325703a75e6b39e2f32cdeff';HELPER_BYTES=43802
MANIFEST_SHA='f5e969cbe96cce7241b158bcbed7ffe05208fd2d3be1aa0c6ec003830e6f9fa6';ROOT=HELPER.parent
GENERATOR_SHA='8e8816b9c2d63eb2c1e5e017d99703724fe027923fb00e1c06ac0ed31f66e594'
# Owner explicitly accepted all three geographic views for this verified generation.
GENERATION='dc37de2d01ed4def9e540eda8f95dff4';INVOCATION='c59569ec1fcb4756bc10f719099ff26e'
DATASET='ip2region-6a276cc7c4f9f2d7ff1d8ace14b91af59752f943'
SERVICE='traffic-diagnostics.service';TIMER='traffic-diagnostics.timer'
KEYS=['LoadState','ActiveState','UnitFileState','FragmentPath','DropInPaths','NeedDaemonReload','Result','ExecMainStatus','InvocationID']
ENABLE=['/usr/bin/systemctl','enable','--now',TIMER];DISABLE=['/usr/bin/systemctl','disable','--now',TIMER]
SCHEDULE=['/usr/bin/systemctl','show',TIMER]+['--property='+k for k in ['ActiveState','SubState','UnitFileState','NextElapseUSecRealtime','LastTriggerUSec']]
class FinishError(Exception):pass

def properties_command(unit):return ['/usr/bin/systemctl','show',unit]+['--property='+k for k in KEYS]

def read_pinned(path,expected,limit,uid=0,anchor=Path('/'),exact_size=None):
 path=Path(path).absolute();anchor=Path(anchor).absolute()
 try:parts=path.relative_to(anchor).parts
 except ValueError:raise FinishError('protected-source-mismatch')
 if '..' in parts:raise FinishError('protected-source-mismatch')
 fd=os.open(str(anchor),os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
 try:
  for part in parts[:-1]:
   info=os.fstat(fd)
   if not stat.S_ISDIR(info.st_mode) or info.st_uid!=uid or info.st_mode&0o022:raise FinishError('protected-source-mismatch')
   nxt=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);os.close(fd);fd=nxt
  info=os.fstat(fd)
  if not stat.S_ISDIR(info.st_mode) or info.st_uid!=uid or info.st_mode&0o022:raise FinishError('protected-source-mismatch')
  source=os.open(parts[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
  try:
   before=os.fstat(source)
   if not stat.S_ISREG(before.st_mode) or before.st_nlink!=1 or before.st_uid!=uid or before.st_mode&0o022 or before.st_size>limit or (exact_size is not None and before.st_size!=exact_size):raise FinishError('protected-source-mismatch')
   data=b''
   while len(data)<=limit:
    chunk=os.read(source,min(65536,limit+1-len(data)))
    if not chunk:break
    data+=chunk
   after=os.fstat(source)
   if (before.st_size,before.st_mtime_ns,before.st_ctime_ns)!=(after.st_size,after.st_mtime_ns,after.st_ctime_ns) or len(data)>limit or hashlib.sha256(data).hexdigest()!=expected:raise FinishError('protected-source-mismatch')
  finally:os.close(source)
 finally:os.close(fd)
 return data

def load_helper(path=HELPER,manifest=None,uid=0,anchor=Path('/')):
 source=read_pinned(path,HELPER_SHA,HELPER_BYTES,uid,anchor,HELPER_BYTES)
 read_pinned(ROOT/'bundle/manifest.json' if manifest is None else manifest,MANIFEST_SHA,65536,uid,anchor)
 helper=importlib.util.module_from_spec(importlib.util.spec_from_loader('authenticated_geo_finish_operator',loader=None));helper.__file__=str(path)
 exec(compile(source,str(path),'exec'),helper.__dict__);return helper

def manager(op,runner):
 timer=op.properties(runner,TIMER);service=op.properties(runner,SERVICE)
 for name,row in [(TIMER,timer),(SERVICE,service)]:
  if row.get('LoadState')!='loaded' or row.get('FragmentPath')!='/etc/systemd/system/'+name or row.get('DropInPaths') or row.get('NeedDaemonReload')!='no':raise FinishError('manager-identity-drift')
 return timer,service

def full_validator(op,ctx,snapshot):
 path=ROOT/'bundle/traffic-diagnostics.py';source=op.read_file(path,ctx)
 if hashlib.sha256(source).hexdigest()!=GENERATOR_SHA:raise FinishError('validator-source-drift')
 namespace={'__name__':'geo_finish_authenticated_validator','__file__':str(path)}
 exec(compile(source,str(path),'exec'),namespace);namespace['validate_snapshot'](snapshot)

def proof(op,ctx,validator):
 receipt=op.read_json(ROOT/'review/trial-report.json',ctx,16384)
 for key in ('trialSucceeded','runtimeLimitsValidated','unitStartedOnce','timerVerifiedDisabled'):
  if receipt.get(key) is not True:raise FinishError('trial-proof-invalid')
 if receipt.get('generationId')!=GENERATION or receipt.get('datasetId')!=DATASET:raise FinishError('trial-proof-invalid')
 for key,expected in [('memoryAndSwapLimitBytes',134217728),('peakMemoryAndSwapBytes',62849024),('workspaceBytes',105704),('memoryOomEventsCumulative',0)]:
  if type(receipt.get(key)) is not int or receipt[key]!=expected:raise FinishError('trial-proof-invalid')
 for key,expected in [('cpuQuotaFraction',.25),('elapsedSeconds',10.894)]:
  v=receipt.get(key)
  if type(v) not in (int,float) or not math.isfinite(v) or v!=expected:raise FinishError('trial-proof-invalid')
 attempt=op.private_json(ctx,'attempt.json',16384);status=op.private_json(ctx,'status.json',16384);snapshot=op.private_json(ctx,'snapshot.json',5*1024*1024)
 if any(v.get('generationId')!=GENERATION for v in (attempt,status,snapshot)) or attempt.get('invocationId')!=INVOCATION:raise FinishError('snapshot-proof-invalid')
 if set(status)!={'schemaVersion','generationId','attemptedAt','outcome','reason'} or type(status.get('schemaVersion')) is not int or status['schemaVersion']!=1 or status.get('outcome')!='success' or status.get('reason') is not None or not isinstance(status.get('attemptedAt'),str) or not re.match(r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:[.]\d{1,6})?(?:Z|[+-]\d\d:\d\d)$',status['attemptedAt']):raise FinishError('snapshot-proof-invalid')
 try:validator(op,ctx,snapshot)
 except Exception:raise FinishError('snapshot-proof-invalid')
 geo=snapshot.get('geolocation',{})
 if geo.get('availability')!='ready' or geo.get('generationId')!=GENERATION or geo.get('dataset',{}).get('id')!=DATASET:raise FinishError('snapshot-proof-invalid')
 return snapshot

def schedule(runner):
 row=dict(line.split('=',1) for line in runner(SCHEDULE,timeout=5).splitlines() if '=' in line)
 for key in ('NextElapseUSecRealtime','LastTriggerUSec'):
  value=row.get(key,'')
  if not isinstance(value,str) or len(value)>100 or (value!='n/a' and not re.match(r'^[A-Za-z0-9+:. -]*$',value)):raise FinishError('timer-schedule-invalid')
 return row

def complete(op,ctx,validator=full_validator,progress=None):
 progress={} if progress is None else progress
 progress.update(timerEnableAttempted=False,timerDisabledVerified=False,timerEnabledVerified=False,recoveryRequired=False,analysisStartRequested=False)
 def runner(cmd,timeout=5,pass_fds=()):
  if cmd not in (ENABLE,DISABLE,SCHEDULE,properties_command(TIMER),properties_command(SERVICE)) or pass_fds or timeout>10:raise FinishError('command-not-allowed')
  return op.command(cmd,timeout=timeout,pass_fds=pass_fds)
 def recheck():
  plan,manifest=op.load_plan(ROOT/'bundle',ROOT/'review',ctx,check_sources=False)
  if manifest.get('datasetId')!=DATASET:raise FinishError('installed-proof-drift')
  op.validate_installed(plan,manifest,ctx);return manager(op,runner)
 def annotated(error):
  error.enable_attempted=progress['timerEnableAttempted'];error.timer_disabled=progress['timerDisabledVerified'];error.recovery_required=progress['recoveryRequired'];return error
 try:
  with op.transaction_lock(ctx):
   if op.verify(ROOT/'bundle',ROOT/'review',ctx,runner=runner).get('configured') is not True:raise FinishError('configuration-not-verified')
   plan,manifest=op.load_plan(ROOT/'bundle',ROOT/'review',ctx,check_sources=False);timer,before=manager(op,runner)
   if timer.get('ActiveState')!='inactive' or timer.get('UnitFileState')!='disabled' or before.get('ActiveState')!='inactive' or before.get('Result')!='success' or before.get('ExecMainStatus')!='0':raise FinishError('initial-state-invalid')
   snapshot=proof(op,ctx,validator)
   if manifest.get('datasetId')!=DATASET:raise FinishError('snapshot-proof-invalid')
   dataset=op.read_json(ROOT/'bundle/dataset-manifest.json',ctx,65536)
   if dataset.get('id')!=DATASET:raise FinishError('dataset-proof-invalid')
   for name in ('ipv4','ipv6'):
    actual=snapshot['geolocation']['dataset'][name];expected=dataset[name];file=manifest['files'][name+'.xdb']
    if actual.get('sha256')!=file.get('sha256') or actual.get('bytes')!=file.get('bytes') or any(actual.get(key)!=expected.get(key) for key in ('sha256','bytes','builtAt')):raise FinishError('dataset-proof-invalid')
   try:
    progress['timerEnableAttempted']=True;runner(ENABLE,timeout=10)
    # Recheck full trust chain, not private generation: a natural tick may run.
    timer,after=recheck();next_run=schedule(runner)
    pending=next_run.get('NextElapseUSecRealtime','') in ('','n/a') and next_run.get('SubState')=='running' and next_run.get('LastTriggerUSec','') not in ('','n/a')
    if timer.get('ActiveState')!='active' or timer.get('UnitFileState')!='enabled' or next_run.get('ActiveState')!='active' or next_run.get('UnitFileState')!='enabled' or (next_run.get('NextElapseUSecRealtime','') in ('','n/a') and not pending):raise FinishError('timer-not-enabled-or-scheduled')
    progress.update(timerEnabled=True,timerEnabledVerified=True,generationVerified=GENERATION,datasetId=DATASET,rootTrialReceiptVerified=True,fullSnapshotContractVerified=True,serviceStateBefore=before.get('ActiveState'),serviceStateAfter=after.get('ActiveState'),nextSchedulePending=pending,nextElapse=next_run.get('NextElapseUSecRealtime',''),lastTrigger=next_run.get('LastTriggerUSec',''))
    return progress
   except (Exception,KeyboardInterrupt):
    # Only compensate our enable, with original baseline and manager identity intact.
    try:
     recheck();runner(DISABLE,timeout=10);timer,_=manager(op,runner)
     if timer.get('ActiveState')!='inactive' or timer.get('UnitFileState')!='disabled':raise FinishError('disable-not-verified')
    except (Exception,KeyboardInterrupt):
     progress['recoveryRequired']=True;raise annotated(FinishError('enable-recovery-required'))
    progress.update(timerDisabledVerified=True,timerEnabled=False,timerEnabledVerified=False);raise annotated(FinishError('enable-failed-timer-disabled'))
 except FinishError as error:raise annotated(error)
 except (Exception,KeyboardInterrupt):raise annotated(FinishError('finish-verification-failed'))

def expired(*args):raise FinishError('finish-controller-deadline')
def main():
 if os.geteuid()!=0 or len(sys.argv)!=1:raise SystemExit('Root timer finish only; no arguments.')
 progress={};previous=signal.signal(signal.SIGALRM,expired);signal.alarm(90)
 try:
  op=load_helper();admin=pwd.getpwnam('admin');ctx=op.Layout(admin_uid=admin.pw_uid,admin_gid=grp.getgrnam('admin').gr_gid);value=complete(op,ctx,progress=progress);code=0
 except (Exception,KeyboardInterrupt) as error:
  reason=str(error) if isinstance(error,FinishError) else 'finish-verification-failed'
  progress.update(ok=False,reason=reason,analysisStartRequested=False)
  for key,attribute in [('timerEnableAttempted','enable_attempted'),('timerDisabledVerified','timer_disabled'),('recoveryRequired','recovery_required')]:progress.setdefault(key,getattr(error,attribute,False))
  value=progress;code=1
 finally:signal.alarm(0);signal.signal(signal.SIGALRM,previous)
 print(json.dumps(value,sort_keys=True));return code
if __name__=='__main__':sys.exit(main())
