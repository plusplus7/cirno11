#!/usr/bin/env python3
"""Read-only phase timing of the already approved root trial command wrapper."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import stat
import sys
import time

HELPER=Path('/root/cirno11-traffic-trial.py')
HELPER_SHA='6168ff6f38daf31b52aea2d5eda08b5d199385621c6dc1a3b9d1b4b510219741'
HELPER_BYTES=13824
class ProbeError(Exception):pass

def load_helper(path=HELPER,uid=0,anchor=Path('/')):
 path=Path(path).absolute();anchor=Path(anchor).absolute()
 try:parts=path.relative_to(anchor).parts
 except ValueError:raise ProbeError('helper-trust-failed')
 if '..' in parts:raise ProbeError('helper-trust-failed')
 fd=os.open(str(anchor),os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
 try:
  for part in parts[:-1]:
   info=os.fstat(fd)
   if info.st_uid!=uid or info.st_mode&0o022:raise ProbeError('helper-trust-failed')
   nxt=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);os.close(fd);fd=nxt
  info=os.fstat(fd)
  if info.st_uid!=uid or info.st_mode&0o022:raise ProbeError('helper-trust-failed')
  source=os.open(parts[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
  try:
   info=os.fstat(source)
   if not stat.S_ISREG(info.st_mode) or info.st_nlink!=1 or info.st_uid!=uid or info.st_mode&0o022 or info.st_size!=HELPER_BYTES:raise ProbeError('helper-trust-failed')
   data=b''
   while len(data)<=HELPER_BYTES:
    chunk=os.read(source,HELPER_BYTES+1-len(data))
    if not chunk:break
    data+=chunk
   if len(data)!=HELPER_BYTES or hashlib.sha256(data).hexdigest()!=HELPER_SHA:raise ProbeError('helper-trust-failed')
  finally:os.close(source)
 finally:os.close(fd)
 # Execute only the exact bytes authenticated through the protected root FD.
 spec=importlib.util.spec_from_loader('traffic_trial_authenticated',loader=None)
 helper=importlib.util.module_from_spec(spec);helper.__file__=str(path)
 exec(compile(data,str(path),'exec'),helper.__dict__)
 return helper

def diagnose(helper,clock=time.monotonic):
 keys=['ActiveState','UnitFileState','LoadState','FragmentPath','DropInPaths','NeedDaemonReload','Result','ExecMainStatus','InvocationID']
 commands=[('timer-properties',['/usr/bin/systemctl','show',helper.TIMER]+['--property='+key for key in keys]),('service-properties',['/usr/bin/systemctl','show',helper.SERVICE]+['--property='+key for key in keys]),('global-cursor',['/usr/bin/journalctl','--no-pager','--show-cursor','--lines=0'])]
 started=clock();phases=[]
 for phase,cmd in commands:
  remaining=19-clock()+started
  if remaining<=1:phases.append({'phase':phase,'ok':False,'safeError':'probe-budget'});break
  before=clock();result={'phase':phase}
  try:
   text=helper.run(cmd,timeout=min(5,remaining-1));result.update(ok=True,stdoutBytes=len(text.encode('utf-8')))
   if phase=='global-cursor':result['hasCursor']='-- cursor: ' in text
   else:
    values=dict(line.split('=',1) for line in text.splitlines() if '=' in line)
    result['safeState']={key:value for key,value in values.items() if key in ('ActiveState','UnitFileState','LoadState','Result') and re.match(r'^[a-z-]{0,40}$',value)}
    result['hasInvocationId']=bool(re.match(r'^[a-f0-9]{32}$',values.get('InvocationID','')))
  except helper.TrialError as error:result.update(ok=False,safeError=str(error) if str(error) in ('command-timeout','command-failed','command-output-limit','invalid-command-output') else 'helper-error')
  except Exception:result.update(ok=False,safeError='unexpected-wrapper-error')
  result['seconds']=round(clock()-before,3);phases.append(result)
 return {'readOnlyProbe':True,'helperSha256':HELPER_SHA,'phases':phases,'elapsedSeconds':round(clock()-started,3),'unitStarted':False,'configurationChanged':False}

def main():
 if os.geteuid()!=0 or len(sys.argv)!=1:raise SystemExit('Root read-only probe; no arguments.')
 try:print(json.dumps(diagnose(load_helper()),sort_keys=True));return 0
 except Exception:print(json.dumps({'readOnlyProbe':True,'unitStarted':False,'configurationChanged':False,'safeError':'helper-trust-or-load-failed'}));return 1
if __name__=='__main__':sys.exit(main())
