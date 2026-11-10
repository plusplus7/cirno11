#!/usr/bin/env python3
"""Bounded offline owner diagnostics. Python 3.6+, GoAccess exactly 1.12."""
import argparse
import contextlib
import datetime as dt
import fcntl
import gzip
import hashlib
import ipaddress
import importlib.util
import json
import math
import os
from pathlib import Path
import re
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time
import urllib.parse
import uuid

sys.dont_write_bytecode=True
_geo_spec=importlib.util.spec_from_file_location('traffic_geolocation',Path(__file__).with_name('traffic-geolocation.py'))
geo=importlib.util.module_from_spec(_geo_spec);_geo_spec.loader.exec_module(geo)

SHANGHAI = dt.timezone(dt.timedelta(hours=8))
INPUT_LIMIT = 32 * 1024 * 1024
OUTPUT_LIMIT = 5 * 1024 * 1024
WORKSPACE_LIMIT = 32 * 1024 * 1024
FREE_FLOOR = 512 * 1024 * 1024
PINNED_VERSION = '1.12'
LOG_FIELDS = {'at','ip','method','path','protocol','status','bytes','seconds','ua'}
GO_FIELDS = {'general','visitors','requests','static_requests','not_found','hosts','status_codes'}
REASONS = {'disk-space','input-limit','output-limit','workspace-limit','rotation','invalid-input','goaccess','timeout','memory','interrupted','io','unsupported-runtime','overlap'}

class Failure(Exception):
 def __init__(self, reason):
  self.reason = reason if reason in REASONS else 'io'
  super().__init__(self.reason)

def stamp(value):
 return value.astimezone(SHANGHAI).isoformat(timespec='seconds')

def parse_time(value):
 if not isinstance(value,str):raise Failure('invalid-input')
 value = re.sub(r'([+-]\d\d):(\d\d)$',r'\1\2',value.replace('Z','+0000'))
 try:return dt.datetime.strptime(value,'%Y-%m-%dT%H:%M:%S%z')
 except ValueError:raise Failure('invalid-input')

def clean_path(value):
 if not isinstance(value,str) or len(value)>8192:raise Failure('invalid-input')
 for _ in range(16):
  decoded=urllib.parse.unquote(value)
  if decoded==value:break
  value=decoded
 else:raise Failure('invalid-input')
 value=value.split('?',1)[0].split('#',1)[0]
 if not value.startswith('/') or len(value)>2048 or re.search(r'[\x00-\x20\x7f]',value):raise Failure('invalid-input')
 return value

def inventory(base):
 files={};logical_names=set()
 try:
  if not base.is_file():raise Failure('invalid-input')
  for p in sorted(base.parent.glob(base.name+'*')):
   if not re.match(r'^'+re.escape(base.name)+r'(?:[.-][0-9]+(?:\.gz)?|\.gz)?$',p.name):continue
   logical=p.name[:-3] if p.name.endswith('.gz') else p.name
   if logical in logical_names:raise Failure('rotation')
   logical_names.add(logical)
   st=p.lstat()
   if not stat.S_ISREG(st.st_mode) or p.is_symlink():raise Failure('invalid-input')
   identity=(st.st_dev,st.st_ino)
   if identity not in files:files[identity]=(p,st.st_size,st.st_mtime_ns)
  return files
 except OSError:raise Failure('io')

class LimitedReader:
 def __init__(self, stream, size):self.stream,self.remaining=stream,size
 def read(self,size=-1):
  size=self.remaining if size<0 else min(size,self.remaining)
  data=self.stream.read(size);self.remaining-=len(data);return data
 def readable(self):return True


def aggregate_add(groups,key,record,visitor):
 row=groups.setdefault(key,{'requests':0,'bytes':0,'micros':0,'visitors':set()})
 row['requests']+=1;row['bytes']+=record['bytes'];row['micros']+=record['micros'];row['visitors'].add(visitor)

def finish_groups(groups,field):
 return [{field:key,'requests':r['requests'],'bytes':r['bytes'],'visitors':len(r['visitors']),'avgTimeMs':r['micros']/r['requests']/1000} for key,r in groups.items()]

def collect(base,now,max_input=INPUT_LIMIT,after_read=None,canonical=None,workspace=None,collection_started=None):
 base=Path(base);before=inventory(base)
 now=now.astimezone(SHANGHAI).replace(microsecond=0)
 start=(now-dt.timedelta(days=6)).replace(hour=0,minute=0,second=0)
 effective_start=max(start,parse_time(collection_started)) if collection_started else start
 result={'requests':0,'bytes':0,'inputBytes':0,'inputFiles':len(before),'windowStart':stamp(start),'windowEnd':stamp(now),'dataThrough':None,'rejectedRecords':0}
 canonical=canonical or tempfile.TemporaryFile(mode='w+b');result['canonical']=canonical
 paths={};errors={}
 try:
  for identity,(path,size,modified) in before.items():
   with path.open('rb') as raw:
    st=os.fstat(raw.fileno())
    if (st.st_dev,st.st_ino)!=identity or st.st_size<size:raise Failure('rotation')
    limited=LimitedReader(raw,size)
    stream=gzip.GzipFile(fileobj=limited,mode='rb') if path.name.endswith('.gz') else limited
    while True:
     # read at most a bounded line; nginx request lines are much smaller.
     if isinstance(stream,LimitedReader):
      data=raw.readline(min(65537,limited.remaining));limited.remaining-=len(data)
     else:data=stream.readline(65537)
     if not data:break
     result['inputBytes']+=len(data)
     if result['inputBytes']>max_input:raise Failure('input-limit')
     if len(data)>65536 or not data.endswith(b'\n'):raise Failure('invalid-input')
     try:r=json.loads(data.decode('utf-8'))
     except (ValueError,UnicodeError):raise Failure('invalid-input')
     if not isinstance(r,dict) or set(r)!=LOG_FIELDS:raise Failure('invalid-input')
     at=parse_time(r['at'])
     try:
      ip=str(ipaddress.ip_address(r['ip']))
      if '%' in ip:raise ValueError()
      if type(r['status']) is not int or not 100<=r['status']<=599:raise ValueError()
      if type(r['bytes']) is not int or not 0<=r['bytes']<2**53 or result['bytes']+r['bytes']>=2**53:raise ValueError()
      seconds=float(r['seconds'])
      if not math.isfinite(seconds) or seconds<0 or seconds>86400:raise ValueError()
      if not isinstance(r['ua'],str) or not isinstance(r['method'],str) or not re.match(r'^[A-Z_-]{1,32}$',r['method']):raise ValueError()
      if r['protocol'] not in ('HTTP/1.0','HTTP/1.1','HTTP/2.0','HTTP/2','HTTP/3.0','HTTP/3'):raise ValueError()
     except (ValueError,TypeError):raise Failure('invalid-input')
     path_value=clean_path(r['path'])
     if path_value=='/api/traffic-diagnostics' or path_value.startswith('/api/traffic-diagnostics/'):continue
     if not effective_start<=at<=now:continue
     local=at.astimezone(SHANGHAI);date=local.strftime('%d/%b/%Y');clock=local.strftime('%H:%M:%S')
     ua=re.sub(r'[\x00-\x1f\x7f]',lambda m:'\\x%02X'%ord(m.group()),r['ua']) or '-'
     micros=round(seconds*1000000);r['micros']=micros
     # GoAccess's parser decodes percent-encoding once; preserve our validated path.
     encoded=urllib.parse.quote(path_value,safe='/!$&\'()*+,-.:;=@_~')
     row='\t'.join([ip,date,clock,r['method'],encoded,r['protocol'],str(r['status']),str(r['bytes']),str(micros),ua])+'\n'
     encoded_row=row.encode('utf-8')
     if workspace:check_workspace(workspace,len(encoded_row))
     canonical.write(encoded_row);canonical.flush()
     visitor=hashlib.sha256((ip+'\0'+date+'\0'+ua).encode()).digest()
     aggregate_add(paths,path_value,r,visitor)
     if r['status']>=400:aggregate_add(errors,path_value,r,visitor)
     result['requests']+=1;result['bytes']+=r['bytes']
     if result['dataThrough'] is None or at>parse_time(result['dataThrough']):result['dataThrough']=stamp(at)
    if isinstance(stream,gzip.GzipFile):stream.close()
  if after_read:after_read()
  after=inventory(base)
  if set(before)!=set(after):raise Failure('rotation')
  for identity,(path,size,modified) in before.items():
   p2,size2,modified2=after[identity]
   if path!=p2 or size2<size or path!=base and (size2!=size or modified2!=modified):raise Failure('rotation')
  canonical.flush();canonical.seek(0)
  result['paths']=finish_groups(paths,'path');result['errors']=finish_groups(errors,'path')
  return result
 except (OSError,EOFError,ValueError):raise Failure('invalid-input')


def check_workspace(root,reserve=0,status_write=False):
 total=0
 for p in Path(root).iterdir():
  if p.is_symlink() or not p.is_file():raise Failure('workspace-limit')
  total+=p.stat().st_size
 if total+reserve>WORKSPACE_LIMIT-(0 if status_write else 16384):raise Failure('workspace-limit')
 return total

@contextlib.contextmanager
def lock(root):
 p=Path(root)/'.lock'
 fd=os.open(str(p),os.O_CREAT|os.O_RDWR|getattr(os,'O_NOFOLLOW',0),0o600)
 try:
  try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
  except BlockingIOError:raise Failure('overlap')
  yield
 finally:os.close(fd)

def atomic_json(path,value,max_bytes=OUTPUT_LIMIT):
 data=json.dumps(value,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
 if len(data)>max_bytes:raise Failure('output-limit')
 check_workspace(path.parent,len(data),status_write=path.name=='status.json')
 fd,name=tempfile.mkstemp(prefix='.traffic-tmp-',dir=str(path.parent))
 try:
  os.fchmod(fd,0o600)
  with os.fdopen(fd,'wb') as out:out.write(data);out.flush();os.fsync(out.fileno())
  os.replace(name,str(path))
  directory=os.open(str(path.parent),os.O_RDONLY)
  try:os.fsync(directory)
  finally:os.close(directory)
 finally:
  if os.path.exists(name):os.unlink(name)

def get_version(binary):
 try:
  out=subprocess.check_output([binary,'--version'],stderr=subprocess.DEVNULL,timeout=5).decode()
 except (OSError,subprocess.SubprocessError,UnicodeError):raise Failure('goaccess')
 if not re.match(r'^GoAccess - 1\.12\.\s',out):raise Failure('goaccess')
 return PINNED_VERSION

def analyze(data,binary,root):
 get_version(binary)
 if not data['requests']:return None
 args=[binary,'-','--no-global-config','--no-progress','--no-parsing-spinner','--no-term-resolver','--no-query-string','--4xx-to-unique-count','--jobs=1','--http-method=no','--http-protocol=no','--max-items=1000000','--log-format=%h\\t%d\\t%t\\t%m\\t%U\\t%H\\t%s\\t%b\\t%D\\t%u','--date-format=%d/%b/%Y','--time-format=%T','--output=json']
 for panel in ['OS','BROWSERS','VISIT_TIMES','REFERRERS','REFERRING_SITES','UTM_CAMPAIGNS']:args.append('--ignore-panel='+panel)
 output=root/'.traffic-tmp-goaccess'
 process=None
 try:
  process=subprocess.Popen(args,cwd=str(root),stdin=data['canonical'],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env=dict(os.environ,LC_ALL='C',TZ='Asia/Shanghai',OMP_NUM_THREADS='1'))
  size=0
  with output.open('wb') as out:
   os.chmod(str(output),0o600)
   while True:
    chunk=process.stdout.read(32768)
    if not chunk:break
    size+=len(chunk)
    if size>OUTPUT_LIMIT:raise Failure('output-limit')
    check_workspace(root,len(chunk));out.write(chunk);out.flush()
  if process.wait()!=0:raise Failure('goaccess')
  with output.open(encoding='utf-8') as f:return json.load(f)
 except (OSError,ValueError):raise Failure('goaccess')
 finally:
  if process and process.poll() is None:process.kill();process.wait()
  if process and process.stdout:process.stdout.close()
  if output.exists():output.unlink()

def integer(value):
 if type(value) is not int or not 0<=value<2**53:raise Failure('goaccess')
 return value

def validate_snapshot(snapshot):
 """Validate the complete publication, including nontruncated panel totals."""
 try:
  if snapshot['schemaVersion']!=1 or snapshot['timezone']!='Asia/Shanghai':raise ValueError()
  if not re.match(r'^[A-Za-z0-9_-]{1,80}$',snapshot['generationId']):raise ValueError()
  start=parse_time(snapshot['windowStart']);end=parse_time(snapshot['windowEnd']);started=parse_time(snapshot['collectionStartedAt']);generated=parse_time(snapshot['generatedAt'])
  expected=(end.astimezone(SHANGHAI)-dt.timedelta(days=6)).replace(hour=0,minute=0,second=0)
  if start!=expected or not start<=end<=generated or started>end:raise ValueError()
  summary=snapshot['summary'];total=integer(summary['requests']);size=integer(summary['bytes']);visitors=integer(summary['visitors']);errors=integer(summary['errorRequests'])
  if visitors>total or errors>total:raise ValueError()
  through=snapshot['dataThrough']
  if (through is None)!=(total==0):raise ValueError()
  if through is not None and not max(start,started)<=parse_time(through)<=end:raise ValueError()
  source=snapshot['source']
  if source['goaccessVersion']!=PINNED_VERSION or source['excludedPaths']!=['/api/traffic-diagnostics'] or source['mediaLogged'] is not False:raise ValueError()
  if integer(source['inputBytes'])>INPUT_LIMIT:raise ValueError()
  integer(source['inputFiles']);integer(source['rejectedRecords'])
  if set(snapshot['panels'])!={'days','ips','paths','statuses','errors'}:raise ValueError()
  for name,key in [('days','date'),('ips','ip'),('paths','path'),('statuses','status'),('errors','path')]:
   panel=snapshot['panels'][name];rows=panel['items'];limit=integer(panel['limit'])
   if not 1<=limit<=(7 if name=='days' else 1000) or type(panel['reachedLimit']) is not bool or not isinstance(rows,list) or len(rows)>limit:raise ValueError()
   keys=set();requests=0;bytes_sum=0
   for row in rows:
    value=row[key]
    if key=='ip':value=str(ipaddress.ip_address(value))
    elif key=='date':
     day=dt.datetime.strptime(value,'%Y-%m-%d').date()
     if not max(start,started).astimezone(SHANGHAI).date()<=day<=end.astimezone(SHANGHAI).date():raise ValueError()
    elif key=='path':
     if clean_path(value)!=value:raise ValueError()
    elif type(value) is not int or not 100<=value<=599:raise ValueError()
    if value in keys:raise ValueError()
    keys.add(value)
    count=integer(row['requests']);byte_count=integer(row['bytes']);avg=row['avgTimeMs']
    if count==0 or count>total or byte_count>size or type(avg) not in (int,float) or not math.isfinite(avg) or avg<0:raise ValueError()
    if name in ('days','ips','paths') and integer(row['visitors'])>min(count,visitors):raise ValueError()
    requests+=count;bytes_sum+=byte_count
   expected_requests=errors if name=='errors' else total
   if requests>expected_requests or bytes_sum>size or not panel['reachedLimit'] and requests!=expected_requests:raise ValueError()
   if name!='errors' and not panel['reachedLimit'] and bytes_sum!=size:raise ValueError()
   if not total and rows:raise ValueError()
  if 'geolocation' in snapshot:snapshot['geolocation']=geo.contract.validate(snapshot['geolocation'],snapshot)
  return snapshot
 except (KeyError,TypeError,ValueError,OverflowError,Failure):raise Failure('goaccess')

def normalize(raw,data,generation,now,collection_started,limit):
 panels={};summary={'requests':0,'visitors':0,'bytes':0,'errorRequests':0}
 def panel(items,key):
  ordered=sorted(items,key=(lambda r:r[key]) if key=='date' else (lambda r:(-r['requests'],str(r[key]))))
  return {'limit':7 if key=='date' else limit,'reachedLimit':len(ordered)>=(7 if key=='date' else limit),'items':ordered[:7 if key=='date' else limit]}
 def metric(row,key):
  return integer(row[key]['count'])
 try:
  if raw is not None:
   if set(raw)!=GO_FIELDS:raise Failure('goaccess')
   general=raw['general']
   if integer(general['failed_requests']) or integer(general['valid_requests'])!=data['requests'] or integer(general['bandwidth'])!=data['bytes']:raise Failure('goaccess')
   summary.update(requests=integer(general['valid_requests']),visitors=integer(general['unique_visitors']),bytes=integer(general['bandwidth']))
   if summary['visitors']>summary['requests']:raise Failure('goaccess')
   for name,source,key in [('ips','hosts','ip'),('days','visitors','date')]:
    items=[]
    for r in raw[source]['data']:
     value=r['data']
     if key=='ip':value=str(ipaddress.ip_address(value))
     else:value=dt.datetime.strptime(value,'%Y%m%d').strftime('%Y-%m-%d')
     avg=integer(r['avgts'])/1000
     items.append({key:value,'requests':metric(r,'hits'),'visitors':metric(r,'visitors'),'bytes':metric(r,'bytes'),'avgTimeMs':avg})
    if sum(r['requests'] for r in items)!=data['requests']:raise Failure('goaccess')
    panels[name]=panel(items,key)
   statuses=[]
   for group in raw['status_codes']['data']:
    for r in group['items']:
     code=int(r['data'][:3])
     if not 100<=code<=599:raise Failure('goaccess')
     statuses.append({'status':code,'requests':metric(r,'hits'),'bytes':metric(r,'bytes'),'avgTimeMs':integer(r['avgts'])/1000})
   if sum(r['requests'] for r in statuses)!=data['requests']:raise Failure('goaccess')
   panels['statuses']=panel(statuses,'status')
  else:
   if data['requests']:raise Failure('goaccess')
   for name,key in [('ips','ip'),('days','date'),('statuses','status')]:panels[name]=panel([],key)
  for name in ('paths','errors'):
   rows=data[name]
   if name=='errors':
    summary['errorRequests']=sum(r['requests'] for r in rows)
    rows=[{k:v for k,v in row.items() if k!='visitors'} for row in rows]
   panels[name]=panel(rows,'path')
  started=parse_time(collection_started)
  if started>parse_time(data['windowEnd']) or data['dataThrough'] and parse_time(data['dataThrough'])<started:raise Failure('invalid-input')
  return validate_snapshot({'schemaVersion':1,'generationId':generation,'generatedAt':stamp(now),'windowStart':data['windowStart'],'windowEnd':data['windowEnd'],'collectionStartedAt':stamp(started),'dataThrough':data['dataThrough'],'timezone':'Asia/Shanghai','source':{'inputBytes':data['inputBytes'],'inputFiles':data['inputFiles'],'goaccessVersion':PINNED_VERSION,'rejectedRecords':data['rejectedRecords'],'excludedPaths':['/api/traffic-diagnostics'],'mediaLogged':False},'summary':summary,'panels':panels})
 except (KeyError,TypeError,ValueError,OverflowError):raise Failure('goaccess')

def status_value(generation,now,outcome,reason):
 return {'schemaVersion':1,'generationId':generation,'attemptedAt':stamp(now),'outcome':outcome,'reason':reason}

def cleanup(root):
 for p in root.glob('.traffic-tmp-*'):
  if p.is_symlink() or not p.is_file():raise Failure('io')
  p.unlink()

def run_locked(root,base,now,generation,binary,collection_started,limit,free_bytes):
 try:
  cleanup(root)
  check_workspace(root)
  # Marker binds abnormal-exit finalization to this systemd invocation.
  atomic_json(root/'attempt.json',{'generationId':generation,'invocationId':os.environ.get('INVOCATION_ID',generation)},16384)
  if (shutil.disk_usage(str(root)).free if free_bytes is None else free_bytes)<FREE_FLOOR:raise Failure('disk-space')
  if not collection_started:
   try:collection_started=(root/'collection-started-at').read_text().strip()
   except OSError:raise Failure('invalid-input')
  parse_time(collection_started)
  canonical_path=root/'.traffic-tmp-input'
  with canonical_path.open('w+b') as canonical:
   os.chmod(str(canonical_path),0o600)
   data=collect(base,now,canonical=canonical,workspace=root,collection_started=collection_started)
   raw=analyze(data,binary,root)
   snapshot=normalize(raw,data,generation,max(now,dt.datetime.now(dt.timezone.utc)),collection_started,limit)
   # Drop GoAccess's full JSON and path visitor structures before offline lookup.
   del raw
   del data['paths'],data['errors']
   snapshot['geolocation']=geo.enrich(canonical,snapshot,root,os.environ.get('TRAFFIC_GEO_ROOT'),os.environ.get('TRAFFIC_GEO_HELPER','/usr/local/libexec/cirno11/traffic-geo-lookup'))
   validate_snapshot(snapshot)
  canonical_path.unlink()
  atomic_json(root/'snapshot.json',snapshot)
  value=status_value(generation,now,'success',None)
  atomic_json(root/'status.json',value,16384)
  return value
 except (Failure,geo.GeoFailure,OSError) as error:
  reason=error.reason if isinstance(error,(Failure,geo.GeoFailure)) else 'io'
  value=status_value(generation,now,'skipped' if reason=='disk-space' else 'failed',reason)
  try:
   cleanup(root)
   atomic_json(root/'status.json',value,16384)
  except (OSError,Failure):pass
  return value

def run(root,base,now=None,binary='/usr/local/bin/goaccess',collection_started=None,limit=200,free_bytes=None):
 root=Path(root);now=now or dt.datetime.now(dt.timezone.utc);generation=uuid.uuid4().hex
 if not 1<=limit<=1000:raise Failure('invalid-input')
 root.mkdir(mode=0o700,parents=True,exist_ok=True)
 if root.is_symlink() or root.stat().st_mode&0o077:raise Failure('io')
 try:
  with lock(root):
   return run_locked(root,base,now,generation,binary,collection_started,limit,free_bytes)
 except Failure as failure:
  if failure.reason!='overlap':raise
  # Never overwrite status or clean temp files owned by the running task.
  return status_value(generation,now,'skipped','overlap')

def failure_status(root,result):
 if result=='success':return
 reason={'timeout':'timeout','oom-kill':'memory','signal':'interrupted','core-dump':'interrupted','unsupported-runtime':'unsupported-runtime'}.get(result,'interrupted')
 root=Path(root)
 if not root.exists():return
 with lock(root):
  try:
   attempt=json.loads((root/'attempt.json').read_text())
   previous=json.loads((root/'status.json').read_text())
   if result=='exit-code' and attempt['invocationId']==os.environ.get('INVOCATION_ID') and previous['generationId']==attempt['generationId'] and previous['outcome']!='success':return
  except (OSError,ValueError,KeyError,TypeError):pass
  cleanup(root)
  atomic_json(root/'status.json',status_value(uuid.uuid4().hex,dt.datetime.now(dt.timezone.utc),'failed',reason),16384)

def main():
 parser=argparse.ArgumentParser();parser.add_argument('action',choices=['run','failure']);args=parser.parse_args()
 root=os.environ.get('TRAFFIC_DIAGNOSTICS_ROOT')
 if not root:return 1
 if args.action=='failure':
  result=os.environ.get('SERVICE_RESULT','interrupted')
  if result!='success':
   runtime=Path(__file__).with_name('traffic-runtime.py')
   try:
    report=json.loads(subprocess.check_output([sys.executable,str(runtime),'report'],stderr=subprocess.DEVNULL,timeout=3))
    if report.get('supported') is False:result='unsupported-runtime'
    elif report.get('memoryOomEvents',0)>0:result='oom-kill'
   except (OSError,ValueError,subprocess.SubprocessError):result='unsupported-runtime'
  failure_status(root,result);return 0
 # Direct invocation must not accidentally bypass the aggregate cgroup limits.
 runtime=Path(__file__).with_name('traffic-runtime.py')
 if subprocess.call([sys.executable,str(runtime),'verify'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)!=0:
  failure_status(root,'unsupported-runtime');return 1
 signal.signal(signal.SIGALRM,lambda *_:(_ for _ in ()).throw(Failure('timeout')));signal.alarm(115)
 result=run(root,os.environ.get('TRAFFIC_LOG','/var/log/nginx/cirno11-access.log'),binary=os.environ.get('GOACCESS_BINARY','/usr/local/bin/goaccess'),limit=int(os.environ.get('TRAFFIC_PANEL_LIMIT','200')))
 # Print safe status only, never raw command errors/log-derived values.
 print(json.dumps(result));return 0 if result['outcome']=='success' else 1

if __name__=='__main__':sys.exit(main())
