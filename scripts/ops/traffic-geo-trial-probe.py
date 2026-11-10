#!/usr/bin/env python3
"""Observe the approved geo trial's read-only prelude, without starting its unit."""
import sys
sys.dont_write_bytecode=True
import hashlib,importlib.util,json,os,re,signal,stat,time
from pathlib import Path
HELPER=Path('/root/cirno11-traffic-geo-f5e969cbe96c/traffic-geo-operator.py')
HELPER_SHA='0875004189c668dfd63d7771c7400b2b2a4f4e1d325703a75e6b39e2f32cdeff'
HELPER_BYTES=43802
MANIFEST_SHA='f5e969cbe96cce7241b158bcbed7ffe05208fd2d3be1aa0c6ec003830e6f9fa6'
ROOT=HELPER.parent
SERVICE='traffic-diagnostics.service';TIMER='traffic-diagnostics.timer';BUDGET=24
KEYS=['LoadState','ActiveState','UnitFileState','FragmentPath','DropInPaths','NeedDaemonReload','Result','ExecMainStatus','InvocationID']
CURSOR=['/usr/bin/journalctl','--no-pager','--show-cursor','--lines=0']
UNIT_CURSOR=CURSOR+['--unit='+SERVICE]
REASONS={'command-timeout','command-failed','command-output-limit','probe-budget','command-not-allowed','manifest-trust-failed'}
STATES={'active','inactive','failed','activating','deactivating','reloading','enabled','disabled','static','loaded','not-found','success','exit-code','timeout','signal','core-dump','resources','protocol','watchdog','start-limit-hit','dependency'}
class ProbeError(Exception):pass

def read_pinned(path,expected,limit,uid=0,anchor=Path('/'),exact_size=None):
 path=Path(path).absolute();anchor=Path(anchor).absolute()
 try:parts=path.relative_to(anchor).parts
 except ValueError:raise ProbeError('helper-trust-failed')
 if '..' in parts:raise ProbeError('helper-trust-failed')
 fd=os.open(str(anchor),os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
 try:
  for part in parts[:-1]:
   info=os.fstat(fd)
   if not stat.S_ISDIR(info.st_mode) or info.st_uid!=uid or info.st_mode&0o022:raise ProbeError('helper-trust-failed')
   nxt=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);os.close(fd);fd=nxt
  info=os.fstat(fd)
  if not stat.S_ISDIR(info.st_mode) or info.st_uid!=uid or info.st_mode&0o022:raise ProbeError('helper-trust-failed')
  source=os.open(parts[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
  try:
   before=os.fstat(source)
   if not stat.S_ISREG(before.st_mode) or before.st_nlink!=1 or before.st_uid!=uid or before.st_mode&0o022 or before.st_size>limit or (exact_size is not None and before.st_size!=exact_size):raise ProbeError('helper-trust-failed')
   data=b''
   while len(data)<=limit:
    chunk=os.read(source,min(65536,limit+1-len(data)))
    if not chunk:break
    data+=chunk
   after=os.fstat(source)
   if (before.st_size,before.st_mtime_ns,before.st_ctime_ns)!=(after.st_size,after.st_mtime_ns,after.st_ctime_ns) or len(data)>limit or hashlib.sha256(data).hexdigest()!=expected:raise ProbeError('helper-trust-failed')
  finally:os.close(source)
 finally:os.close(fd)
 return data

def load_helper(path=HELPER,uid=0,anchor=Path('/')):
 data=read_pinned(path,HELPER_SHA,HELPER_BYTES,uid,anchor,HELPER_BYTES)
 helper=importlib.util.module_from_spec(importlib.util.spec_from_loader('authenticated_geo_probe_operator',loader=None));helper.__file__=str(path)
 exec(compile(data,str(path),'exec'),helper.__dict__);return helper

def authenticate_manifest():
 try:return read_pinned(ROOT/'bundle/manifest.json',MANIFEST_SHA,65536)
 except (ProbeError,OSError):raise ProbeError('manifest-trust-failed')

def properties_command(unit):return ['/usr/bin/systemctl','show',unit]+['--property='+k for k in KEYS]
def safe_reason(error):return str(error) if str(error) in REASONS else 'probe-operation-failed'

def diagnose(helper,clock=time.monotonic):
 started=clock();phases=[];section=['manifest'];result={'readOnlyProbe':True,'helperSha256':HELPER_SHA,'unitStarted':False,'configurationChanged':False,'phases':phases}
 def readonly(cmd,timeout=5,pass_fds=()):
  if pass_fds:raise ProbeError('command-not-allowed')
  if cmd==CURSOR:name='global-cursor'
  elif cmd==UNIT_CURSOR:name='unit-cursor'
  elif cmd==properties_command(TIMER):name=section[0]+'-timer-show'
  elif cmd==properties_command(SERVICE):name=section[0]+'-service-show'
  else:raise ProbeError('command-not-allowed')
  remaining=BUDGET-(clock()-started)
  if remaining<=.05:raise ProbeError('probe-budget')
  before=clock();row={'phase':name};phases.append(row)
  try:
   text=helper.command(cmd,timeout=min(5,timeout,remaining))
   row.update(ok=True,stdoutBytes=len(text.encode('utf-8')))
   if name in ('global-cursor','unit-cursor'):row['hasCursor']=bool(re.search(r'^-- cursor: [^\s]{1,2048}$',text,re.MULTILINE))
   else:
    values=dict(line.split('=',1) for line in text.splitlines() if '=' in line)
    row['safeState']={k:v for k,v in values.items() if k in ('LoadState','ActiveState','UnitFileState','Result') and v in STATES}
  except Exception as error:row.update(ok=False,safeReason=safe_reason(error));raise
  finally:row['seconds']=round(clock()-before,4)
  return text
 try:
  authenticate_manifest();result['bundleManifestAuthenticated']=True;section[0]='verify'
  ctx=helper.Layout();helper.verify(ROOT/'bundle',ROOT/'review',ctx,runner=readonly);result['installedVerifyPassed']=True
  section[0]='pre-start';helper.stopped(readonly)
  section[0]='collection-marker';helper.read_file(ctx.path('/var/www/cirno11/owner/traffic/collection-started-at'),ctx,128,True);result['markerReadable']=True
  section[0]='global-cursor';first_error=None;error_section=None
  try:readonly(CURSOR,timeout=5)
  except Exception as error:first_error=error;error_section='global-cursor'
  if BUDGET-(clock()-started)>5.1:
   section[0]='unit-cursor'
   try:readonly(UNIT_CURSOR,timeout=5)
   except Exception as error:
    if first_error is None:first_error=error;error_section='unit-cursor'
  else:phases.append({'phase':'unit-cursor','skipped':True,'safeReason':'probe-budget'})
  if first_error is not None:section[0]=error_section;raise first_error
  result['probeSucceeded']=True
 except Exception as error:result.update(probeSucceeded=False,stoppedAt=section[0],safeReason=safe_reason(error))
 result['elapsedSeconds']=round(clock()-started,4);return result

def expired(*args):raise ProbeError('probe-budget')
def main():
 if os.geteuid()!=0 or len(sys.argv)!=1:raise SystemExit('Root read-only probe only; no arguments.')
 previous=signal.signal(signal.SIGALRM,expired);signal.alarm(BUDGET)
 try:value=diagnose(load_helper())
 except (Exception,KeyboardInterrupt):value={'readOnlyProbe':True,'probeSucceeded':False,'safeReason':'helper-trust-or-probe-budget-failed','unitStarted':False,'configurationChanged':False}
 finally:signal.alarm(0);signal.signal(signal.SIGALRM,previous)
 print(json.dumps(value,sort_keys=True));return 0 if value.get('probeSucceeded') else 1
if __name__=='__main__':sys.exit(main())
