#!/usr/bin/env python3
"""Independent geolocation root transaction. No downloads, API deploy or timer enable."""
import argparse,contextlib,datetime,fcntl,hashlib,importlib.util,io,json,os,re,select,shutil,stat,struct,subprocess,sys,tarfile,tempfile,time
from pathlib import Path
OPS='/usr/local/libexec/cirno11';GENERATOR=OPS+'/traffic-diagnostics.py';LEGACY_OPERATOR=OPS+'/traffic-operator.py';HELPER=OPS+'/traffic-geo-lookup'
ENV='/etc/cirno11/traffic-diagnostics.env';GEO_ROOT='/usr/local/share/cirno11/traffic-geo';PRIVATE='/var/www/cirno11/owner/traffic'
SERVICE='traffic-diagnostics.service';TIMER='traffic-diagnostics.timer';BUDGET=134217728;FLOOR=512*1024*1024
BASELINE_PATHS=(GENERATOR,ENV,OPS+'/traffic-runtime.py','/etc/systemd/system/'+SERVICE,'/etc/systemd/system/'+TIMER,'/usr/local/bin/goaccess',LEGACY_OPERATOR)
OLD_ENV=b'TRAFFIC_DIAGNOSTICS_ROOT=/var/www/cirno11/owner/traffic\nTRAFFIC_LOG=/var/log/nginx/cirno11-access.log\nGOACCESS_BINARY=/usr/local/bin/goaccess\nTRAFFIC_PANEL_LIMIT=200\nTRAFFIC_RESOURCE_POLICY=memory-swap-combined\n'
GEO_ENV=OLD_ENV+b'TRAFFIC_GEO_ROOT='+GEO_ROOT.encode()+b'\nTRAFFIC_GEO_HELPER='+HELPER.encode()+b'\n'
PAYLOAD={'traffic-geo-operator.py','traffic-diagnostics.py','traffic-geolocation.py','traffic_geo_contract.py','traffic-geo-lookup','dataset-manifest.json','ipv4.xdb','ipv6.xdb','LICENSE.txt','helper-build.json','reader-LICENSE.txt','THIRD_PARTY_NOTICES.txt','SOURCE-HARDENING.patch','NATIVE-BUILD.md'}
SOURCES={GENERATOR:'traffic-diagnostics.py',OPS+'/traffic-geolocation.py':'traffic-geolocation.py',OPS+'/traffic_geo_contract.py':'traffic_geo_contract.py',HELPER:'traffic-geo-lookup',ENV:'environment.candidate'}
DATA_SOURCES={'manifest.json':'dataset-manifest.json','ipv4.xdb':'ipv4.xdb','ipv6.xdb':'ipv6.xdb','LICENSE.txt':'LICENSE.txt','helper-build.json':'helper-build.json'}
LEGACY_CONTROLS=('/root/cirno11-traffic-bootstrap-e112cc9a4035/review/plan.json','/root/cirno11-traffic-bootstrap-e112cc9a4035/review/backup/state.json')
class OperatorError(Exception):pass
class Layout:
 def __init__(self,root=Path('/'),uid=0,admin_uid=1000,admin_gid=1000):
  self.root=Path(root).absolute();self.anchor=self.root if self.root==Path('/') else self.root.parent;self.uid=uid;self.admin_uid=admin_uid;self.admin_gid=admin_gid
 def path(self,name):return self.root/name.lstrip('/')
def sha(data):return hashlib.sha256(data).hexdigest()
def json_bytes(value):return (json.dumps(value,sort_keys=True,indent=2)+'\n').encode('utf-8')
def check(st,owners,directory=False):
 if st.st_uid not in owners or st.st_mode&0o022:raise OperatorError('unsafe-owner-mode')
 if directory:
  if not stat.S_ISDIR(st.st_mode):raise OperatorError('unsafe-directory')
 elif not stat.S_ISREG(st.st_mode) or st.st_nlink!=1:raise OperatorError('unsafe-file')
@contextlib.contextmanager
def directory(path,ctx,private=False):
 path=Path(path).absolute()
 try:parts=path.relative_to(ctx.anchor).parts
 except ValueError:raise OperatorError('outside-root-anchor')
 if '..' in parts:raise OperatorError('unsafe-path')
 owners={ctx.uid,ctx.admin_uid} if private else {ctx.uid};fd=os.open(str(ctx.anchor),os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
 try:
  check(os.fstat(fd),owners,True)
  for part in parts:
   nxt=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);os.close(fd);fd=nxt;check(os.fstat(fd),owners,True)
  yield fd
 except OSError:raise OperatorError('unsafe-directory')
 finally:os.close(fd)
@contextlib.contextmanager
def file_fd(path,ctx,private=False,limit=80*1024*1024):
 with directory(Path(path).parent,ctx,private) as parent:
  fd=os.open(Path(path).name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=parent)
  try:
   st=os.fstat(fd);check(st,{ctx.admin_uid} if private else {ctx.uid})
   if st.st_size>limit:raise OperatorError('file-limit')
   yield fd
  finally:os.close(fd)
def read_file(path,ctx,limit=1024*1024,private=False):
 with file_fd(path,ctx,private,limit) as fd:
  before=os.fstat(fd);data=b''
  while len(data)<=limit:
   chunk=os.read(fd,min(65536,limit+1-len(data)))
   if not chunk:break
   data+=chunk
  after=os.fstat(fd)
  if len(data)>limit or (before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns,before.st_ctime_ns)!=(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns,after.st_ctime_ns):raise OperatorError('file-race')
  return data
def file_hash(path,ctx,missing=False):
 if not Path(path).exists() and not Path(path).is_symlink():
  if missing:return None
  raise OperatorError('file-missing')
 with file_fd(path,ctx) as fd:
  before=os.fstat(fd);digest=hashlib.sha256()
  while True:
   data=os.read(fd,65536)
   if not data:break
   digest.update(data)
  after=os.fstat(fd)
  if (before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns,before.st_ctime_ns)!=(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns,after.st_ctime_ns):raise OperatorError('file-race')
  return digest.hexdigest()
def mkdir(path,ctx,mode=0o700,gid=None):
 path=Path(path).absolute();parts=path.relative_to(ctx.anchor).parts
 if '..' in parts:raise OperatorError('unsafe-path')
 fd=os.open(str(ctx.anchor),os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
 try:
  check(os.fstat(fd),{ctx.uid},True)
  for i,part in enumerate(parts):
   final=i==len(parts)-1
   try:
    os.mkdir(part,0o700 if final else 0o755,dir_fd=fd)
    created=True
   except FileExistsError:created=False
   nxt=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);os.close(fd);fd=nxt;check(os.fstat(fd),{ctx.uid},True)
   if created:
    os.fchown(fd,ctx.uid,ctx.admin_gid if gid is not None and final else os.getegid());os.fchmod(fd,mode if final else 0o755)
  if stat.S_IMODE(os.fstat(fd).st_mode)!=mode or (gid is not None and os.fstat(fd).st_gid!=gid):raise OperatorError('existing-directory-mode')
 finally:os.close(fd)
def write_target(path,data,mode,ctx,uid=None,gid=None):
 path=Path(path)
 with directory(path.parent,ctx):pass
 if path.exists() or path.is_symlink():file_hash(path,ctx)
 fd,tmp=tempfile.mkstemp(prefix='.traffic-geo-',dir=str(path.parent))
 try:
  os.fchown(fd,ctx.uid if uid is None else uid,os.getegid() if gid is None else gid);os.fchmod(fd,mode)
  with os.fdopen(fd,'wb') as stream:stream.write(data);stream.flush();os.fsync(stream.fileno())
  os.replace(tmp,str(path))
  with directory(path.parent,ctx) as parent:os.fsync(parent)
 finally:
  if os.path.exists(tmp):os.unlink(tmp)
def write_json(path,value,ctx):write_target(path,json_bytes(value),0o600,ctx)
def read_json(path,ctx,limit=1024*1024):
 try:value=json.loads(read_file(path,ctx,limit).decode('utf-8'))
 except (ValueError,UnicodeError):raise OperatorError('invalid-json')
 if not isinstance(value,dict):raise OperatorError('invalid-json')
 return value
def manifest_bundle(bundle,ctx):
 bundle=Path(bundle)
 with directory(bundle,ctx):pass
 raw=read_file(bundle/'manifest.json',ctx);manifest=json.loads(raw.decode('utf-8'))
 if manifest.get('schemaVersion')!=1 or manifest.get('kind')!='cirno11-traffic-geo-update-v1' or manifest.get('resourcePolicy')!='memory-swap-combined' or manifest.get('memoryAndSwapLimitBytes')!=BUDGET:raise OperatorError('bundle-policy')
 if set(manifest.get('files',{}))!=PAYLOAD or set(p.name for p in bundle.iterdir())!=PAYLOAD|{'manifest.json','SHA256SUMS'}:raise OperatorError('bundle-members')
 if set(manifest.get('baseline',{}))!=set(BASELINE_PATHS):raise OperatorError('baseline-allowlist')
 for name,row in manifest['files'].items():
  if set(row)!={'sha256','bytes'} or type(row.get('bytes')) is not int or not 0<row['bytes']<=64*1024*1024 or file_hash(bundle/name,ctx)!=row.get('sha256') or (bundle/name).stat().st_size!=row['bytes']:raise OperatorError('bundle-file-hash')
 if sum(r['bytes'] for r in manifest['files'].values())>80*1024*1024:raise OperatorError('bundle-size')
 expected=dict((n,r['sha256']) for n,r in manifest['files'].items());expected['manifest.json']=sha(raw)
 if read_file(bundle/'SHA256SUMS',ctx)!=''.join('{}  {}\n'.format(h,n) for n,h in sorted(expected.items())).encode('ascii'):raise OperatorError('bundle-checksums')
 dataset=read_json(bundle/'dataset-manifest.json',ctx,65536)
 if dataset.get('schemaVersion')!=1 or dataset.get('provider')!='ip2region' or dataset.get('id')!=manifest.get('datasetId') or not re.match(r'^[a-z0-9][a-z0-9-]{3,100}$',str(dataset.get('id'))):raise OperatorError('dataset-manifest')
 paired=0
 for name in ('ipv4','ipv6'):
  row=dataset[name];record=manifest['files'][name+'.xdb'];paired+=record['bytes']
  if row.get('file')!=name+'.xdb' or row.get('sha256')!=record['sha256'] or row.get('bytes')!=record['bytes']:raise OperatorError('dataset-hash')
 pin=dataset.get('helper',{});actual=manifest['files']['traffic-geo-lookup']
 if pin.get('file')!='traffic-geo-lookup-linux-x86_64' or pin.get('sha256')!=actual['sha256'] or pin.get('bytes')!=actual['bytes'] or pin.get('target')!='x86_64-linux-musl' or pin.get('static') is not True:raise OperatorError('helper-provenance')
 if paired>64*1024*1024 or manifest['files']['traffic-geo-lookup']['bytes']>4*1024*1024:raise OperatorError('data-or-helper-limit')
 data=read_file(bundle/'traffic-geo-lookup',ctx,4*1024*1024)
 try:
  if data[:7]!=b'\x7fELF\x02\x01\x01' or data[7] not in (0,3) or struct.unpack_from('<HHI',data,16)!=(2,62,1):raise ValueError()
  offset=struct.unpack_from('<Q',data,32)[0];width,count=struct.unpack_from('<HH',data,54)
  if width!=56 or not 0<count<=128 or offset+width*count>len(data) or any(struct.unpack_from('<I',data,offset+i*width)[0] in (2,3) for i in range(count)):raise ValueError()
 except (ValueError,IndexError,struct.error):raise OperatorError('helper-ELF')
 return manifest,sha(raw)
def authenticate_entry(path,bundle,ctx):
 manifest,_=manifest_bundle(bundle,ctx)
 if file_hash(path,ctx)!=manifest['files']['traffic-geo-operator.py']['sha256']:raise OperatorError('entry-hash')
 return True
def check_baseline(manifest,ctx,updated=False):
 for name,row in manifest['baseline'].items():
  if updated and name in (GENERATOR,ENV):continue
  if file_hash(ctx.path(name),ctx)!=row.get('sha256') or ctx.path(name).stat().st_size!=row.get('bytes'):raise OperatorError('baseline-drift')
def metadata(path):
 st=Path(path).lstat();return {'uid':st.st_uid,'gid':st.st_gid,'mode':stat.S_IMODE(st.st_mode)}
def after_metadata(name,ctx):return {'uid':ctx.uid,'gid':os.getegid() if name==ENV else ctx.admin_gid,'mode':0o600 if name==ENV else 0o750 if name==HELPER else 0o640}
def current_pointer(ctx):
 path=ctx.path(GEO_ROOT+'/current')
 if not path.exists() and not path.is_symlink():return None
 with directory(path.parent,ctx):pass
 if not path.is_symlink():raise OperatorError('current-not-symlink')
 if path.lstat().st_uid!=ctx.uid or path.lstat().st_nlink!=1:raise OperatorError('current-owner')
 value=os.readlink(str(path))
 if not re.match(r'^versions/[a-z0-9][a-z0-9-]{3,100}$',value):raise OperatorError('current-escape')
 with directory(path.parent/value,ctx):pass
 return value
def version_files(manifest,ctx):return {ctx.path(GEO_ROOT+'/versions/'+manifest['datasetId']+'/'+name):source for name,source in DATA_SOURCES.items()}
def geo_directories(manifest,ctx,missing=False):
 for name in (GEO_ROOT,GEO_ROOT+'/versions',GEO_ROOT+'/versions/'+manifest['datasetId']):
  p=ctx.path(name)
  if missing and not p.exists() and not p.is_symlink():continue
  with directory(p,ctx):pass
  if metadata(p)!={'uid':ctx.uid,'gid':ctx.admin_gid,'mode':0o750}:raise OperatorError('geo-directory-metadata')
def retention(manifest,ctx):
 path=ctx.path(GEO_ROOT+'/versions')
 if not path.exists() and not path.is_symlink():return
 with directory(path,ctx):pass
 entries=list(path.iterdir())
 for p in entries:
  with directory(p,ctx):pass
 if len(entries)+(0 if (path/manifest['datasetId']).exists() else 1)>2:raise OperatorError('version-retention')
def nearest_parent(path,ctx):
 parent=Path(path).parent
 while not parent.exists() and not parent.is_symlink():parent=parent.parent
 with directory(parent,ctx):pass

def disk_budget(manifest,bundle,ctx,free_bytes=None):
 free=shutil.disk_usage(str(ctx.root)).free if free_bytes is None else free_bytes
 version_add=0
 for path,source in version_files(manifest,ctx).items():
  if path.exists() or path.is_symlink():
   if file_hash(path,ctx)!=manifest['files'][source]['sha256']:raise OperatorError('immutable-version-drift')
  else:version_add+=manifest['files'][source]['bytes']
 target_add=sum(manifest['files'][source]['bytes'] if source!='environment.candidate' else len(GEO_ENV) for source in SOURCES.values())
 backup=sum(ctx.path(p).stat().st_size for p in SOURCES if ctx.path(p).exists())
 extra=version_add+target_add+backup+1024*1024
 if free-extra<FLOOR:raise OperatorError('disk-space')
 existing=ctx.path(GEO_ROOT+'/versions');existing_bytes=0
 if existing.exists():
  for version in existing.iterdir():
   with directory(version,ctx):pass
   for p in version.iterdir():file_hash(p,ctx);existing_bytes+=p.stat().st_size
 return {'freeBytes':free,'alreadyPresentBundleBytes':sum(r['bytes'] for r in manifest['files'].values()),'existingVersionBytes':existing_bytes,'candidateVersionAdditionalBytes':version_add,'installedTargetsAdditionalBytes':target_add,'backupAdditionalBytes':backup,'journalAndTemporaryReserveBytes':1024*1024,'additionalPeakBytes':extra,'projectedMinimumFreeBytes':free-extra,'floorBytes':FLOOR,'archiveAndExtractionAlreadyAllocated':True}
def preflight(bundle,ctx,free_bytes=None):
 manifest,h=manifest_bundle(bundle,ctx);check_baseline(manifest,ctx);retention(manifest,ctx);current_pointer(ctx);geo_directories(manifest,ctx,True)
 for name in list(SOURCES)+[GEO_ROOT+'/current']:nearest_parent(ctx.path(name),ctx)
 budget=disk_budget(manifest,bundle,ctx,free_bytes)
 return {'readyForUpdate':True,'bundleManifestSha256':h,'updateToken':manifest['updateToken'],'datasetId':manifest['datasetId'],'resourcePolicy':'memory-swap-combined','memoryAndSwapLimitBytes':BUDGET,'runtimeLimitsValidated':False,'diskBudget':budget,'timerWillRemainDisabled':True,'legacyControlStateWillRemainUnchanged':True}
def prepare_plan(bundle,plan_dir,ctx,free_bytes=None):
 bundle=Path(bundle).absolute();plan_dir=Path(plan_dir).absolute()
 if plan_dir.exists() or plan_dir.is_symlink():raise OperatorError('plan-exists')
 facts=preflight(bundle,ctx,free_bytes);manifest,mhash=manifest_bundle(bundle,ctx)
 if file_hash(ctx.path(ENV),ctx) not in (sha(OLD_ENV),sha(GEO_ENV)):raise OperatorError('unsupported-existing-env')
 targets={}
 for path,source in SOURCES.items():targets[path]={'before':file_hash(ctx.path(path),ctx,True),'after':sha(GEO_ENV) if path==ENV else manifest['files'][source]['sha256'],'source':source,'beforeMetadata':metadata(ctx.path(path)) if ctx.path(path).exists() else None,'installedMetadata':after_metadata(path,ctx)}
 legacy={name:file_hash(ctx.path(name),ctx) for name in LEGACY_CONTROLS if ctx.path(name).exists() or ctx.path(name).is_symlink()}
 pointer=current_pointer(ctx);old_versions={}
 versions=ctx.path(GEO_ROOT+'/versions')
 if versions.exists():
  for folder in versions.iterdir():
   old_versions[folder.name]={p.name:file_hash(p,ctx) for p in folder.iterdir()}
 plan={'schemaVersion':1,'kind':'cirno11-traffic-geo-plan-v1','bundleManifestSha256':mhash,'updateToken':manifest['updateToken'],'resourcePolicy':'memory-swap-combined','memoryAndSwapLimitBytes':BUDGET,'datasetId':manifest['datasetId'],'targets':targets,'pointerBefore':pointer,'pointerAfter':'versions/'+manifest['datasetId'],'legacyControlHashes':legacy,'oldVersions':old_versions,'diskBudget':facts['diskBudget'],'timerWillRemainDisabled':True,'legacyOperatorSupersededFor':[GENERATOR,ENV],'legacyControlStateEdited':False}
 mkdir(plan_dir,ctx,0o700);write_target(plan_dir/'environment.candidate',GEO_ENV,0o600,ctx);write_json(plan_dir/'plan.json',plan,ctx)
 return {'planDirectory':str(plan_dir),'planSha256':sha(read_file(plan_dir/'plan.json',ctx)),'bundleManifestSha256':mhash,'updateToken':manifest['updateToken'],'datasetId':manifest['datasetId'],'resourcePolicy':'memory-swap-combined','memoryAndSwapLimitBytes':BUDGET,'diskBudget':facts['diskBudget'],'timerWillRemainDisabled':True}
def load_plan(bundle,plan_dir,ctx,expected=None,check_sources=True):
 plan_dir=Path(plan_dir);raw=read_file(plan_dir/'plan.json',ctx)
 if expected is not None and sha(raw)!=expected:raise OperatorError('plan-hash')
 plan=json.loads(raw.decode('utf-8'));manifest,mhash=manifest_bundle(bundle,ctx)
 if plan.get('kind')!='cirno11-traffic-geo-plan-v1' or plan.get('resourcePolicy')!='memory-swap-combined' or plan.get('memoryAndSwapLimitBytes')!=BUDGET or plan.get('bundleManifestSha256')!=mhash or plan.get('datasetId')!=manifest['datasetId'] or plan.get('updateToken')!=manifest['updateToken']:raise OperatorError('plan-bundle-policy')
 if set(plan.get('targets',{}))!=set(SOURCES) or plan.get('pointerAfter')!='versions/'+manifest['datasetId']:raise OperatorError('target-allowlist')
 for path,source in SOURCES.items():
  record=plan['targets'][path];after=sha(GEO_ENV) if path==ENV else manifest['files'][source]['sha256']
  if record.get('installedMetadata')!=after_metadata(path,ctx):raise OperatorError('plan-installed-metadata')
  if record.get('source')!=source or record.get('after')!=after:raise OperatorError('target-source')
  if check_sources and file_hash(ctx.path(path),ctx,True)!=record.get('before'):raise OperatorError('source-drift')
  if check_sources and (metadata(ctx.path(path)) if ctx.path(path).exists() else None)!=record.get('beforeMetadata'):raise OperatorError('source-metadata-drift')
 if read_file(plan_dir/'environment.candidate',ctx)!=GEO_ENV:raise OperatorError('environment-candidate-drift')
 for name,h in plan.get('legacyControlHashes',{}).items():
  if name not in LEGACY_CONTROLS or file_hash(ctx.path(name),ctx)!=h:raise OperatorError('legacy-control-drift')
 for version,entries in plan.get('oldVersions',{}).items():
  if not re.match(r'^[a-z0-9][a-z0-9-]{3,100}$',version):raise OperatorError('version-escape')
  for name,h in entries.items():
   if '/' in name or name in ('.','..') or file_hash(ctx.path(GEO_ROOT+'/versions/'+version+'/'+name),ctx)!=h:raise OperatorError('old-version-drift')
 if check_sources and current_pointer(ctx)!=plan.get('pointerBefore'):raise OperatorError('pointer-drift')
 check_baseline(manifest,ctx,updated=not check_sources)
 return plan,manifest

def command(cmd,timeout=30,pass_fds=()):
 process=subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,pass_fds=pass_fds,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LC_ALL':'C','HOME':'/root'});deadline=time.monotonic()+timeout;chunks=[];size=0
 try:
  while True:
   remaining=deadline-time.monotonic()
   if remaining<=0 or not select.select([process.stdout],[],[],remaining)[0]:raise OperatorError('command-timeout')
   chunk=os.read(process.stdout.fileno(),65536)
   if not chunk:break
   size+=len(chunk)
   if size>2*1024*1024:raise OperatorError('command-output-limit')
   chunks.append(chunk)
  if process.wait(timeout=max(.01,deadline-time.monotonic())):raise OperatorError('command-failed')
  return b''.join(chunks).decode('utf-8')
 finally:
  if process.poll() is None:
   process.kill()
   try:process.wait(timeout=1)
   except subprocess.TimeoutExpired:pass
  process.stdout.close()
def properties(runner,unit):
 keys=['LoadState','ActiveState','UnitFileState','FragmentPath','DropInPaths','NeedDaemonReload','Result','ExecMainStatus','InvocationID']
 text=runner(['/usr/bin/systemctl','show',unit]+['--property='+k for k in keys],timeout=5)
 return dict(line.split('=',1) for line in text.splitlines() if '=' in line)
def unit_identity(runner):
 timer=properties(runner,TIMER);service=properties(runner,SERVICE)
 for unit,value in [(TIMER,timer),(SERVICE,service)]:
  if value.get('LoadState')!='loaded' or value.get('FragmentPath')!='/etc/systemd/system/'+unit or value.get('DropInPaths') or value.get('NeedDaemonReload')!='no':raise OperatorError('service-configuration-drift')
 return timer,service
def stopped(runner):
 timer,service=unit_identity(runner)
 if timer.get('ActiveState')!='inactive' or timer.get('UnitFileState')!='disabled' or service.get('ActiveState') not in ('inactive','failed'):raise OperatorError('service-or-timer-not-stopped')
 if service.get('LoadState')!='loaded' or service.get('FragmentPath')!='/etc/systemd/system/'+SERVICE or service.get('DropInPaths') or service.get('NeedDaemonReload')!='no':raise OperatorError('service-configuration-drift')
 return service
def stop(runner):
 unit_identity(runner)
 runner(['/usr/bin/systemctl','disable','--now',TIMER],timeout=30);runner(['/usr/bin/systemctl','stop',SERVICE],timeout=30);return stopped(runner)
@contextlib.contextmanager
def transaction_lock(ctx):
 path=ctx.path('/run/cirno11-traffic-operator.lock');mkdir(path.parent,ctx,0o755)
 with directory(path.parent,ctx) as parent:
  fd=os.open(path.name,os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW|os.O_NONBLOCK,0o600,dir_fd=parent)
  try:
   check(os.fstat(fd),{ctx.uid});os.fchmod(fd,0o600)
   try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
   except BlockingIOError:raise OperatorError('operator-busy')
   yield
  finally:os.close(fd)
def read_state(plan_dir,ctx):return read_json(Path(plan_dir)/'backup/state.json',ctx)
def state_plan(plan_dir,plan,state,ctx):
 if state.get('planSha256')!=sha(read_file(Path(plan_dir)/'plan.json',ctx)) or state.get('bundleManifestSha256')!=plan['bundleManifestSha256'] or set(state.get('targets',{}))!=set(plan['targets']):raise OperatorError('state-plan-drift')
 catalog=read_json(Path(plan_dir)/'backup/catalog.json',ctx)
 if sha(read_file(Path(plan_dir)/'backup/catalog.json',ctx))!=state.get('catalogSha256') or catalog.get('targets')!=state['targets']:raise OperatorError('state-catalog-drift')
 for name,entry in state['targets'].items():
  if entry['before'] is not None and {k:entry.get(k) for k in ('uid','gid','mode')}!=plan['targets'][name].get('beforeMetadata'):raise OperatorError('state-metadata-drift')
  if entry.get('before')!=plan['targets'][name]['before'] or entry.get('after')!=plan['targets'][name]['after'] or not re.match(r'^[0-9]+$',entry.get('backup','')):raise OperatorError('state-target-drift')
def backup_files(plan_dir,plan,ctx,runner):
 backup=Path(plan_dir)/'backup'
 if backup.exists() or backup.is_symlink():raise OperatorError('backup-exists')
 mkdir(backup,ctx,0o700);state={'phase':'prepared','planSha256':sha(read_file(Path(plan_dir)/'plan.json',ctx)),'bundleManifestSha256':plan['bundleManifestSha256'],'targets':{}}
 for i,(name,record) in enumerate(sorted(plan['targets'].items())):
  p=ctx.path(name);entry={'before':record['before'],'after':record['after'],'backup':str(i)}
  if record['before'] is not None:
   if metadata(p)!=record['beforeMetadata']:raise OperatorError('backup-metadata-drift')
   st=p.lstat();entry.update(mode=stat.S_IMODE(st.st_mode),uid=st.st_uid,gid=st.st_gid);data=read_file(p,ctx,32*1024*1024)
   if sha(data)!=record['before']:raise OperatorError('backup-source-drift')
   write_target(backup/str(i),data,0o600,ctx)
   with file_fd(p,ctx) as fd:entry['acl']=runner(['/usr/bin/getfacl','--absolute-names','--numeric','/proc/self/fd/'+str(fd)],timeout=5,pass_fds=(fd,))
  state['targets'][name]=entry
 write_json(backup/'catalog.json',{'targets':state['targets']},ctx);state['catalogSha256']=sha(read_file(backup/'catalog.json',ctx))
 write_json(backup/'state.json',state,ctx);return state
def pointer_set(value,ctx):
 path=ctx.path(GEO_ROOT+'/current')
 if value is None:
  if path.is_symlink():path.unlink()
  elif path.exists():raise OperatorError('current-not-symlink')
 else:
  if not re.match(r'^versions/[a-z0-9][a-z0-9-]{3,100}$',value):raise OperatorError('current-escape')
  with directory(path.parent/value,ctx):pass
  temp=path.parent/'.current-traffic-geo'
  if temp.exists() or temp.is_symlink():raise OperatorError('pending-pointer-exists')
  os.symlink(value,str(temp));created=temp.lstat()
  try:os.replace(str(temp),str(path))
  finally:
   if temp.is_symlink():
    remains=temp.lstat()
    if (remains.st_dev,remains.st_ino)==(created.st_dev,created.st_ino):temp.unlink()
 with directory(path.parent,ctx) as fd:os.fsync(fd)
def validate_installed(plan,manifest,ctx,allow_before=False):
 geo_directories(manifest,ctx,allow_before)
 for name,record in plan['targets'].items():
  allowed=(record['before'],record['after']) if allow_before else (record['after'],)
  actual=file_hash(ctx.path(name),ctx,True)
  if actual not in allowed:raise OperatorError('installed-source-drift')
  if actual is not None:
   allowed_metadata=[record['installedMetadata']] if not allow_before else ([record['installedMetadata']] if record['beforeMetadata'] is None else [record['installedMetadata'],record['beforeMetadata']])
   if metadata(ctx.path(name)) not in allowed_metadata:raise OperatorError('installed-metadata-drift')
 pointer=current_pointer(ctx)
 if pointer not in ((plan['pointerBefore'],plan['pointerAfter']) if allow_before else (plan['pointerAfter'],)):raise OperatorError('installed-pointer-drift')
 for p,source in version_files(manifest,ctx).items():
  if p.exists() or p.is_symlink():
   if file_hash(p,ctx)!=manifest['files'][source]['sha256']:raise OperatorError('immutable-version-drift')
   if metadata(p)!={'uid':ctx.uid,'gid':ctx.admin_gid,'mode':0o640}:raise OperatorError('version-metadata-drift')
  elif not allow_before:raise OperatorError('installed-version-missing')
def restore(plan_dir,plan,state,ctx,runner):
 for name,entry in state['targets'].items():
  path=ctx.path(name)
  if entry['before'] is None:
   if path.exists() or path.is_symlink():file_hash(path,ctx);path.unlink()
  else:
   data=read_file(Path(plan_dir)/'backup'/entry['backup'],ctx,32*1024*1024)
   if sha(data)!=entry['before']:raise OperatorError('backup-corrupt')
   write_target(path,data,entry['mode'],ctx,entry['uid'],entry['gid'])
   if entry.get('acl'):
    temp=Path(plan_dir)/'backup/restore.acl';write_target(temp,entry['acl'].encode('utf-8'),0o600,ctx)
    try:
     with file_fd(path,ctx) as fd:runner(['/usr/bin/setfacl','-n','--set-file='+str(temp),'/proc/self/fd/'+str(fd)],timeout=5,pass_fds=(fd,))
    finally:temp.unlink()
 pointer=ctx.path(GEO_ROOT+'/current')
 if pointer.parent.exists():pointer_set(plan['pointerBefore'],ctx)
 for name,record in plan['targets'].items():
  if file_hash(ctx.path(name),ctx,True)!=record['before'] or (metadata(ctx.path(name)) if ctx.path(name).exists() else None)!=record['beforeMetadata']:raise OperatorError('restore-verification-failed')
 if current_pointer(ctx)!=plan['pointerBefore']:raise OperatorError('restore-pointer-failed')
def apply_plan(bundle,plan_dir,expected,ctx,runner=command,free_bytes=None):
 with transaction_lock(ctx):
  plan,manifest=load_plan(bundle,plan_dir,ctx,expected,check_sources=False)
  state_path=Path(plan_dir)/'backup/state.json'
  if state_path.exists() or state_path.is_symlink():
   state=read_state(plan_dir,ctx);state_plan(plan_dir,plan,state,ctx)
   if state.get('phase')=='applied':validate_installed(plan,manifest,ctx);stopped(runner);return {'applied':True,'alreadyApplied':True,'timerEnabled':False}
   raise OperatorError('transaction-exists-use-rollback')
  plan,manifest=load_plan(bundle,plan_dir,ctx,expected);retention(manifest,ctx);disk_budget(manifest,bundle,ctx,free_bytes)
  # Journal all original bytes and ACLs before touching the timer or targets.
  state=backup_files(plan_dir,plan,ctx,runner)
  try:
   stop(runner);state['phase']='applying';write_json(state_path,state,ctx)
   mkdir(ctx.path(GEO_ROOT),ctx,0o750,ctx.admin_gid);mkdir(ctx.path(GEO_ROOT+'/versions'),ctx,0o750,ctx.admin_gid);mkdir(ctx.path(GEO_ROOT+'/versions/'+manifest['datasetId']),ctx,0o750,ctx.admin_gid)
   for path,source in version_files(manifest,ctx).items():
    if path.exists():
     if file_hash(path,ctx)!=manifest['files'][source]['sha256']:raise OperatorError('immutable-version-drift')
    else:write_target(path,read_file(Path(bundle)/source,ctx,64*1024*1024),0o640,ctx,gid=ctx.admin_gid)
   for name,record in plan['targets'].items():
    parent=ctx.path(name).parent
    if not parent.exists():mkdir(parent,ctx,0o700 if name==ENV else 0o755)
    data=GEO_ENV if name==ENV else read_file(Path(bundle)/record['source'],ctx,4*1024*1024)
    write_target(ctx.path(name),data,0o600 if name==ENV else 0o750 if name==HELPER else 0o640,ctx,gid=os.getegid() if name==ENV else ctx.admin_gid)
   pointer_set(plan['pointerAfter'],ctx);validate_installed(plan,manifest,ctx);stopped(runner)
   state['phase']='applied';write_json(state_path,state,ctx)
   return {'applied':True,'timerEnabled':False,'serviceStarted':False,'datasetId':manifest['datasetId'],'runtimeLimitsValidated':False,'legacyOperatorSuperseded':True,'logsMarkerSnapshotsPreserved':True}
  except Exception:
   state['phase']='recovery-required';write_json(state_path,state,ctx)
   try:
    validate_installed(plan,manifest,ctx,True);stop(runner);restore(plan_dir,plan,state,ctx,runner);stopped(runner)
   except Exception:
    state['recoveryError']='manual-recovery-required';write_json(state_path,state,ctx);raise OperatorError('apply-failed-recovery-required')
   state['phase']='rolled-back-after-failure';write_json(state_path,state,ctx);raise OperatorError('apply-failed-restored')
def rollback(bundle,plan_dir,ctx,runner=command):
 with transaction_lock(ctx):
  plan,manifest=load_plan(bundle,plan_dir,ctx,check_sources=False);state=read_state(plan_dir,ctx);state_plan(plan_dir,plan,state,ctx)
  if state.get('phase') not in ('prepared','applying','applied','recovery-required','rolled-back','rolled-back-after-failure'):raise OperatorError('rollback-state')
  validate_installed(plan,manifest,ctx,True)
  if state['phase']=='rolled-back' and all(file_hash(ctx.path(n),ctx,True)==r['before'] for n,r in plan['targets'].items()) and current_pointer(ctx)==plan['pointerBefore']:stopped(runner);return {'rolledBack':True,'alreadyRolledBack':True,'timerEnabled':False}
  stop(runner);state['phase']='recovery-required';write_json(Path(plan_dir)/'backup/state.json',state,ctx);restore(plan_dir,plan,state,ctx,runner);stopped(runner)
  state['phase']='rolled-back';write_json(Path(plan_dir)/'backup/state.json',state,ctx)
  return {'rolledBack':True,'timerEnabled':False,'logsMarkerSnapshotsPreserved':True,'legacyControlStateUnchanged':True,'retainedVersionDirectories':True}
def verify(bundle,plan_dir,ctx,runner=command):
 plan,manifest=load_plan(bundle,plan_dir,ctx,check_sources=False);state=read_state(plan_dir,ctx);state_plan(plan_dir,plan,state,ctx)
 if state.get('phase')!='applied':raise OperatorError('not-applied')
 validate_installed(plan,manifest,ctx);stopped(runner)
 return {'configured':True,'datasetId':manifest['datasetId'],'resourcePolicy':'memory-swap-combined','memoryAndSwapLimitBytes':BUDGET,'runtimeLimitsValidated':False,'timerVerifiedDisabled':True,'serviceVerifiedStopped':True,'legacyControlStateUnchanged':True}

def private_json(ctx,name,limit):
 value=json.loads(read_file(ctx.path(PRIVATE+'/'+name),ctx,limit,True).decode('utf-8'))
 if not isinstance(value,dict):raise OperatorError('private-shape')
 return value
def count(value):
 if type(value) is not int or not 0<=value<2**53:raise OperatorError('invalid-count')
 return value
def trial_metrics(journal,invocation):
 records=[]
 for line in journal.splitlines():
  try:
   row=json.loads(line)
   if row.get('_SYSTEMD_UNIT')==SERVICE and row.get('_SYSTEMD_INVOCATION_ID')==invocation:
    value=json.loads(row.get('MESSAGE',''))
    if isinstance(value,dict) and 'supported' in value and 'memoryLimitBytes' in value:records.append(value)
  except (ValueError,TypeError):pass
 if len(records)!=1:raise OperatorError('metrics-ambiguous-or-missing')
 value=records[0];quota=value.get('cpuQuotaFraction');limit=count(value.get('memoryLimitBytes'));combined=count(value.get('memoryAndSwapLimitBytes'));peak=count(value.get('peakMemoryAndSwapBytes'))
 if value.get('supported') is not True or value.get('resourcePolicy')!='memory-swap-combined' or not 0<limit<=combined<=BUDGET or peak>BUDGET or type(quota) not in (int,float) or not 0<quota<=.25:raise OperatorError('limits-not-validated')
 if value.get('cgroupVersion') not in (1,2) or (value['cgroupVersion']==2 and value.get('swapAllowedBytes')!=0):raise OperatorError('limits-not-validated')
 return {'runtimeLimitsValidated':True,'memoryAndSwapLimitBytes':combined,'peakMemoryBytes':count(value.get('peakMemoryBytes')),'peakMemoryAndSwapBytes':peak,'cpuQuotaFraction':quota,'memoryOomEventsCumulative':count(value.get('memoryOomEvents'))}
def trial(bundle,plan_dir,ctx,runner=command,clock=time.monotonic,sleep=time.sleep):
 with transaction_lock(ctx):
  verify(bundle,plan_dir,ctx,runner);plan,manifest=load_plan(bundle,plan_dir,ctx,check_sources=False);before=stopped(runner)
  marker=read_file(ctx.path(PRIVATE+'/collection-started-at'),ctx,128,True)
  cursor_text=runner(['/usr/bin/journalctl','--no-pager','--show-cursor','--lines=0'],timeout=5);match=re.search(r'^-- cursor: ([^\s]{1,2048})$',cursor_text,re.MULTILINE)
  if not match:raise OperatorError('journal-cursor-missing')
  cursor=match.group(1);started=clock();deadline=started+130;invocation=None;state={};start_requested=False
  try:
   start_requested=True;runner(['/usr/bin/systemctl','start','--no-block',SERVICE],timeout=5)
   while clock()<deadline:
    state=properties(runner,SERVICE);shown=state.get('InvocationID','')
    if re.match(r'^[a-f0-9]{32}$',shown) and shown!='0'*32 and shown!=before.get('InvocationID'):
     if invocation is not None and invocation!=shown:raise OperatorError('invocation-changed')
     invocation=shown
    if state.get('ActiveState') in ('inactive','failed'):
     journal=runner(['/usr/bin/journalctl','--unit='+SERVICE,'--after-cursor='+cursor,'--no-pager','--output=json'],timeout=min(5,max(.01,deadline-clock())))
     ids=set()
     for line in journal.splitlines():
      try:
       row=json.loads(line);identifier=row.get('_SYSTEMD_INVOCATION_ID','')
       if row.get('_SYSTEMD_UNIT')==SERVICE and re.match(r'^[a-f0-9]{32}$',identifier) and identifier!='0'*32 and identifier!=before.get('InvocationID'):ids.add(identifier)
      except (ValueError,TypeError):pass
     if len(ids)>1:raise OperatorError('invocation-ambiguous')
     if ids:
      found=next(iter(ids))
      if invocation is not None and invocation!=found:raise OperatorError('invocation-mismatch')
      invocation=found;fresh=properties(runner,SERVICE)
      if fresh.get('ActiveState') in ('inactive','failed'):
       if fresh.get('InvocationID') not in ('','0'*32,invocation):raise OperatorError('invocation-changed')
       state=fresh;break
    sleep(min(.5,max(0,deadline-clock())))
   else:raise OperatorError('trial-wait-deadline')
   elapsed=clock()-started
   if elapsed>120:raise OperatorError('trial-time-budget')
   metrics=trial_metrics(journal,invocation);attempt=private_json(ctx,'attempt.json',16384);status=private_json(ctx,'status.json',16384);snapshot=private_json(ctx,'snapshot.json',5*1024*1024);generation=attempt.get('generationId');geo=snapshot.get('geolocation',{})
   if state.get('Result')!='success' or state.get('ExecMainStatus')!='0' or status.get('outcome')!='success' or status.get('reason') is not None:raise OperatorError('trial-unit-failed')
   if not isinstance(generation,str) or not re.match(r'^[a-f0-9]{32}$',generation) or attempt.get('invocationId')!=invocation or any(v.get('generationId')!=generation for v in (status,snapshot,geo)):raise OperatorError('trial-generation-mismatch')
   if geo.get('availability')!='ready' or geo.get('dataset',{}).get('id')!=manifest['datasetId'] or count(geo.get('locatedRequests'))+count(geo.get('unknownRequests'))!=count(snapshot.get('summary',{}).get('requests')):raise OperatorError('geolocation-not-validated')
   for name in ('ipv4','ipv6'):
    if geo.get('dataset',{}).get(name,{}).get('sha256')!=manifest['files'][name+'.xdb']['sha256']:raise OperatorError('trial-dataset-mismatch')
   # Validate the entire optional extension using authenticated root-owned code.
   source=read_file(Path(bundle)/'traffic_geo_contract.py',ctx);module={'__name__':'geo_trial_contract'};exec(compile(source,'traffic_geo_contract.py','exec'),module);module['validate'](geo,snapshot)
   if count(snapshot.get('source',{}).get('inputBytes'))>32*1024*1024:raise OperatorError('trial-input-limit')
   with directory(ctx.path(PRIVATE),ctx,True):pass
   workspace=0
   for p in ctx.path(PRIVATE).iterdir():
    with file_fd(p,ctx,True,32*1024*1024) as fd:workspace+=os.fstat(fd).st_size
   if workspace>32*1024*1024 or shutil.disk_usage(str(ctx.path(PRIVATE))).free<FLOOR:raise OperatorError('trial-workspace-or-disk')
   with file_fd(ctx.path(PRIVATE+'/.lock'),ctx,True,16384) as fd:
    try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError:raise OperatorError('trial-lock-not-released')
   if read_file(ctx.path(PRIVATE+'/collection-started-at'),ctx,128,True)!=marker:raise OperatorError('collection-marker-changed')
   stopped(runner)
   report=dict(metrics,trialSucceeded=True,datasetId=manifest['datasetId'],elapsedSeconds=round(elapsed,3),workspaceBytes=workspace,generationId=generation,timerVerifiedDisabled=True,unitStartedOnce=True,knownLimitations=['cumulative-kernel-counters-not-attributed-to-this-run','no-fault-injection-performed'])
   write_json(Path(plan_dir)/'trial-report.json',report,ctx);return report
  except Exception:
   # Do not leave our observed invocation running beyond the bounded wait.
   if start_requested and invocation:
    now=properties(runner,SERVICE)
    if now.get('InvocationID')==invocation and now.get('ActiveState') not in ('inactive','failed'):runner(['/usr/bin/systemctl','stop','--no-block',SERVICE],timeout=3)
   raise

def unpack_bundle(archive_path,expected_archive,expected_manifest,bundle,ctx,free_bytes=None):
 """Authenticate in memory and budget every future copy before allocating disk."""
 archive_path=Path(archive_path);bundle=Path(bundle).absolute()
 private=archive_path.lstat().st_uid!=ctx.uid
 data=read_file(archive_path,ctx,80*1024*1024,private)
 if not re.match(r'^[a-f0-9]{64}$',expected_archive) or sha(data)!=expected_archive:raise OperatorError('archive-hash')
 content={};total=0
 try:
  with tarfile.open(fileobj=io.BytesIO(data),mode='r:gz') as archive:
   for item in archive:
    if item.name not in PAYLOAD|{'manifest.json','SHA256SUMS'} or item.name in content or not item.isfile() or item.uid!=0 or item.gid!=0 or item.mode!=(0o750 if item.name=='traffic-geo-lookup' else 0o640):raise OperatorError('archive-members')
    total+=item.size
    if item.size<0 or item.size>64*1024*1024 or total>80*1024*1024:raise OperatorError('archive-size')
    stream=archive.extractfile(item);payload=stream.read(item.size+1)
    if len(payload)!=item.size:raise OperatorError('archive-truncated')
    content[item.name]=payload
 except (tarfile.TarError,EOFError):raise OperatorError('archive-invalid')
 if set(content)!=PAYLOAD|{'manifest.json','SHA256SUMS'} or sha(content['manifest.json'])!=expected_manifest:raise OperatorError('archive-manifest')
 manifest=json.loads(content['manifest.json'].decode('utf-8'))
 if manifest.get('kind')!='cirno11-traffic-geo-update-v1' or set(manifest.get('files',{}))!=PAYLOAD:raise OperatorError('archive-manifest')
 for name,row in manifest['files'].items():
  if row.get('sha256')!=sha(content[name]) or row.get('bytes')!=len(content[name]):raise OperatorError('archive-payload-hash')
 if not re.match(r'^[a-z0-9][a-z0-9-]{3,100}$',str(manifest.get('datasetId'))):raise OperatorError('archive-dataset')
 if bundle.exists() or bundle.is_symlink():
  installed,h=manifest_bundle(bundle,ctx)
  if h!=expected_manifest:raise OperatorError('existing-bundle-drift')
  return {'bundleManifestSha256':h,'alreadyExtracted':True}
 check_baseline(manifest,ctx);retention(manifest,ctx);geo_directories(manifest,ctx,True)
 free=shutil.disk_usage(str(ctx.root)).free if free_bytes is None else free_bytes
 archive_copy=bundle.parent/'geo-package.tar.gz'
 copy_needed=0 if archive_copy.exists() or archive_copy.is_symlink() else len(data)
 if copy_needed==0 and file_hash(archive_copy,ctx)!=expected_archive:raise OperatorError('existing-archive-drift')
 extracted=0 if bundle.exists() or bundle.is_symlink() else total
 future=disk_budget(manifest,None,ctx,free)['additionalPeakBytes']
 if free-copy_needed-extracted-future<FLOOR:raise OperatorError('disk-space-before-copy')
 # Existing copies are never overwritten. Root/admin source data is never executed.
 if bundle.exists() or bundle.is_symlink():
  installed,h=manifest_bundle(bundle,ctx)
  if h!=expected_manifest:raise OperatorError('existing-bundle-drift')
  return {'bundleManifestSha256':h,'alreadyExtracted':True,'precopyProjectedFreeBytes':free-copy_needed-future}
 mkdir(bundle.parent,ctx,0o700)
 if copy_needed:write_target(archive_copy,data,0o600,ctx)
 pending=bundle.parent/(bundle.name+'.pending')
 mkdir(pending,ctx,0o700)
 if not set(p.name for p in pending.iterdir()).issubset(set(content)):raise OperatorError('pending-extra-file')
 for name,payload in content.items():
  path=pending/name
  if path.exists() or path.is_symlink():
   if read_file(path,ctx,64*1024*1024)!=payload:raise OperatorError('pending-payload-drift')
  else:write_target(path,payload,0o750 if name=='traffic-geo-lookup' else 0o640,ctx)
 installed,h=manifest_bundle(pending,ctx)
 if h!=expected_manifest:raise OperatorError('extracted-manifest-drift')
 os.rename(str(pending),str(bundle))
 with directory(bundle.parent,ctx) as fd:os.fsync(fd)
 return {'bundleManifestSha256':h,'alreadyExtracted':False,'precopyProjectedFreeBytes':free-copy_needed-extracted-future,'archiveBytes':len(data),'expandedBytes':total,'futureInstallPeakBytes':future}

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('action',choices=['unpack','preflight','plan','apply','verify','trial','rollback']);p.add_argument('--bundle',required=True);p.add_argument('--manifest-sha256',required=True);p.add_argument('--plan-dir');p.add_argument('--plan-sha256');p.add_argument('--archive');p.add_argument('--archive-sha256');a=p.parse_args()
 if os.geteuid()!=0:p.error('root required; authenticate a private root copy before execution')
 import pwd,grp
 ctx=Layout(admin_uid=pwd.getpwnam('admin').pw_uid,admin_gid=grp.getgrnam('admin').gr_gid)
 try:
  file_hash(Path(__file__).absolute(),ctx)
  if a.action=='unpack':
   if not a.archive or not a.archive_sha256:p.error('--archive and --archive-sha256 required')
   value=unpack_bundle(a.archive,a.archive_sha256,a.manifest_sha256,a.bundle,ctx);authenticate_entry(Path(__file__).absolute(),a.bundle,ctx);print(json.dumps(value,sort_keys=True));return 0
  manifest,mhash=manifest_bundle(Path(a.bundle),ctx)
  if mhash!=a.manifest_sha256:raise OperatorError('manifest-authentication')
  authenticate_entry(Path(__file__).absolute(),a.bundle,ctx)
  if a.action=='preflight':value=preflight(a.bundle,ctx)
  elif a.action=='plan':
   if not a.plan_dir:p.error('--plan-dir required')
   value=prepare_plan(a.bundle,a.plan_dir,ctx)
  else:
   if not a.plan_dir:p.error('--plan-dir required')
   if a.action=='apply':
    if not a.plan_sha256:p.error('--plan-sha256 required after reviewing plan')
    value=apply_plan(a.bundle,a.plan_dir,a.plan_sha256,ctx)
   elif a.action=='verify':value=verify(a.bundle,a.plan_dir,ctx)
   elif a.action=='trial':value=trial(a.bundle,a.plan_dir,ctx)
   else:value=rollback(a.bundle,a.plan_dir,ctx)
  print(json.dumps(value,sort_keys=True));return 0
 except (OperatorError,OSError,ValueError,KeyError,TypeError,subprocess.SubprocessError) as error:
  print(json.dumps({'ok':False,'reason':str(error) if isinstance(error,OperatorError) else 'geo-operation-failed','timerEnableAttempted':False}));return 1
if __name__=='__main__':sys.exit(main())
