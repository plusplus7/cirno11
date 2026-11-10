#!/usr/bin/env python3
"""Build a deterministic, offline geolocation update; no downloads or execution."""
import argparse,datetime,gzip,hashlib,io,json,os,re,stat,struct,tarfile,tempfile
from pathlib import Path
SCRIPTS=('traffic-geo-operator.py','traffic-diagnostics.py','traffic-geolocation.py','traffic_geo_contract.py')
PAYLOAD=SCRIPTS+('traffic-geo-lookup','dataset-manifest.json','ipv4.xdb','ipv6.xdb','LICENSE.txt','helper-build.json','reader-LICENSE.txt','THIRD_PARTY_NOTICES.txt','SOURCE-HARDENING.patch','NATIVE-BUILD.md')
OPS='/usr/local/libexec/cirno11';ENV='/etc/cirno11/traffic-diagnostics.env'
BASELINE_PATHS=(OPS+'/traffic-diagnostics.py',ENV,OPS+'/traffic-runtime.py','/etc/systemd/system/traffic-diagnostics.service','/etc/systemd/system/traffic-diagnostics.timer','/usr/local/bin/goaccess',OPS+'/traffic-operator.py')
OLD_ENV=b'TRAFFIC_DIAGNOSTICS_ROOT=/var/www/cirno11/owner/traffic\nTRAFFIC_LOG=/var/log/nginx/cirno11-access.log\nGOACCESS_BINARY=/usr/local/bin/goaccess\nTRAFFIC_PANEL_LIMIT=200\nTRAFFIC_RESOURCE_POLICY=memory-swap-combined\n'
GEO_ENV=OLD_ENV+b'TRAFFIC_GEO_ROOT=/usr/local/share/cirno11/traffic-geo\nTRAFFIC_GEO_HELPER=/usr/local/libexec/cirno11/traffic-geo-lookup\n'
MAX_DB=64*1024*1024;MAX_HELPER=4*1024*1024;MAX_PAYLOAD=80*1024*1024

def sha(data):return hashlib.sha256(data).hexdigest()
def json_bytes(value):return (json.dumps(value,sort_keys=True,indent=2)+'\n').encode('utf-8')
def regular(path,limit):
 path=Path(path)
 try:fd=os.open(str(path),os.O_RDONLY|getattr(os,'O_NOFOLLOW',0)|getattr(os,'O_NONBLOCK',0))
 except OSError:raise ValueError('input-unreadable')
 try:
  st=os.fstat(fd)
  if not stat.S_ISREG(st.st_mode) or st.st_nlink!=1 or st.st_size>limit:raise ValueError('invalid-input-file')
  with os.fdopen(fd,'rb') as stream:fd=None;data=stream.read(limit+1)
  if len(data)>limit:raise ValueError('input-size')
  return data
 except OSError:raise ValueError('input-unreadable')
 finally:
  if fd is not None:os.close(fd)
def elf(data):
 try:
  if len(data)<64 or data[:7]!=b'\x7fELF\x02\x01\x01' or data[7] not in (0,3):raise ValueError()
  if struct.unpack_from('<HHI',data,16)!=(2,62,1):raise ValueError()
  offset=struct.unpack_from('<Q',data,32)[0];width,count=struct.unpack_from('<HH',data,54)
  if width!=56 or not 0<count<=128 or offset+width*count>len(data):raise ValueError()
  if any(struct.unpack_from('<I',data,offset+i*width)[0] in (2,3) for i in range(count)):raise ValueError()
 except (ValueError,struct.error):raise ValueError('helper-must-be-static-linux-x86_64-ELF')
def dataset_check(files,manifest):
 if manifest.get('schemaVersion')!=1 or manifest.get('provider')!='ip2region' or not re.match(r'^[a-z0-9][a-z0-9-]{3,100}$',manifest.get('id','')):raise ValueError('dataset-manifest')
 total=0
 for name,version in [('ipv4',4),('ipv6',6)]:
  row=manifest[name];data=files[name+'.xdb'];total+=len(data)
  if row.get('file')!=name+'.xdb' or row.get('bytes')!=len(data) or row.get('sha256')!=sha(data):raise ValueError('dataset-hash-or-length')
  try:
   structure,policy,created,start,end,ip,pointer=struct.unpack('<HHIIIHH',data[:20]);header=row['header']
   if structure!=3 or policy!=1 or ip!=version or pointer!=4 or start<524544 or end<start or end+(14 if version==4 else 38)!=len(data):raise ValueError()
   if any(header[k]!=v for k,v in [('structureVersion',structure),('ipVersion',ip),('runtimePointerBytes',pointer),('createdAtUnix',created)]):raise ValueError()
   if datetime.datetime.fromtimestamp(created,datetime.timezone.utc).isoformat(timespec='seconds').replace('+00:00','Z')!=row['builtAt']:raise ValueError()
  except (KeyError,ValueError,struct.error,OverflowError):raise ValueError('dataset-header')
 if total>MAX_DB:raise ValueError('paired-database-limit')
def build_bundle(source_dir,dataset_dir,helper,license_file,baseline,output,build_record=None):
 source_dir=Path(source_dir);dataset_dir=Path(dataset_dir);output=Path(output)
 if output.exists() or output.is_symlink():raise ValueError('output-exists')
 if set(baseline)!=set(BASELINE_PATHS):raise ValueError('baseline-allowlist')
 for path,row in baseline.items():
  if set(row)!={'sha256','bytes'} or not re.match(r'^[a-f0-9]{64}$',str(row.get('sha256'))) or type(row.get('bytes')) is not int or not 0<row['bytes']<=32*1024*1024:raise ValueError('baseline-record')
 if baseline[ENV] not in ({'sha256':sha(OLD_ENV),'bytes':len(OLD_ENV)},{'sha256':sha(GEO_ENV),'bytes':len(GEO_ENV)}):raise ValueError('baseline-environment')
 files={name:regular(source_dir/name,1024*1024) for name in SCRIPTS}
 files.update({name+'.xdb':regular(dataset_dir/(name+'.xdb'),MAX_DB) for name in ('ipv4','ipv6')});files['dataset-manifest.json']=regular(dataset_dir/'manifest.json',65536);files['traffic-geo-lookup']=regular(helper,MAX_HELPER);files['LICENSE.txt']=regular(license_file,262144)
 dataset=json.loads(files['dataset-manifest.json'].decode('utf-8'));dataset_check(files,dataset);elf(files['traffic-geo-lookup'])
 pin=dataset.get('helper',{})
 if pin.get('file')!='traffic-geo-lookup-linux-x86_64' or pin.get('sha256')!=sha(files['traffic-geo-lookup']) or pin.get('bytes')!=len(files['traffic-geo-lookup']) or pin.get('target')!='x86_64-linux-musl' or pin.get('static') is not True:raise ValueError('helper-provenance')
 files['reader-LICENSE.txt']=regular(source_dir/'geoip/vendor/LICENSE.md',262144);files['THIRD_PARTY_NOTICES.txt']=regular(source_dir/'geoip/THIRD_PARTY_NOTICES.txt',262144);files['SOURCE-HARDENING.patch']=regular(source_dir/'geoip/vendor/HARDENING.patch',262144);files['NATIVE-BUILD.md']=regular(source_dir/'geoip/README.md',262144)
 license_rows=[r for r in dataset.get('sources',[]) if r.get('file')=='scripts/ops/geoip/vendor/LICENSE.md']
 if len(license_rows)!=1 or license_rows[0].get('sha256')!=sha(files['reader-LICENSE.txt']):raise ValueError('reader-license-provenance')
 if b'musl COPYRIGHT' not in files['THIRD_PARTY_NOTICES.txt'] or b'Zig' not in files['THIRD_PARTY_NOTICES.txt']:raise ValueError('runtime-notices-required')
 if files['reader-LICENSE.txt'] not in files['LICENSE.txt'] or files['THIRD_PARTY_NOTICES.txt'] not in files['LICENSE.txt']:raise ValueError('complete-license-and-notices-required')
 record=json.loads(regular(build_record,1024*1024).decode('utf-8')) if build_record else {'target':'linux-x86_64','sha256':sha(files['traffic-geo-lookup']),'datasetManifestSha256':sha(files['dataset-manifest.json'])}
 if record.get('sha256')!=sha(files['traffic-geo-lookup']) or record.get('datasetManifestSha256')!=sha(files['dataset-manifest.json']) or record.get('target')!='linux-x86_64':raise ValueError('helper-build-record')
 files['helper-build.json']=json_bytes(record)
 if sum(len(b) for b in files.values())>MAX_PAYLOAD:raise ValueError('payload-limit')
 manifest={'schemaVersion':1,'kind':'cirno11-traffic-geo-update-v1','updateToken':'geo-v1-'+sha(files['dataset-manifest.json'])[:16]+'-'+sha(files['traffic-diagnostics.py'])[:12],'datasetId':dataset['id'],'resourcePolicy':'memory-swap-combined','memoryAndSwapLimitBytes':134217728,'baseline':baseline,'files':{n:{'sha256':sha(b),'bytes':len(b)} for n,b in sorted(files.items())}}
 files['manifest.json']=json_bytes(manifest);files['SHA256SUMS']=''.join('{}  {}\n'.format(sha(b),n) for n,b in sorted(files.items())).encode('ascii')
 output.parent.mkdir(parents=True,exist_ok=True);fd,tmp=tempfile.mkstemp(prefix='.geo-bundle-',dir=str(output.parent))
 try:
  with os.fdopen(fd,'wb') as raw:
   with gzip.GzipFile(filename='',fileobj=raw,mode='wb',mtime=0) as compressed:
    with tarfile.open(fileobj=compressed,mode='w',format=tarfile.USTAR_FORMAT) as archive:
     for name,data in sorted(files.items()):
      item=tarfile.TarInfo(name);item.size=len(data);item.uid=item.gid=item.mtime=0;item.uname=item.gname='root';item.mode=0o750 if name=='traffic-geo-lookup' else 0o640;archive.addfile(item,io.BytesIO(data))
   raw.flush();os.fsync(raw.fileno())
  data=regular(tmp,MAX_PAYLOAD);os.link(tmp,str(output))
  return {'archive':str(output.absolute()),'archiveSha256':sha(data),'archiveBytes':len(data),'manifestSha256':sha(files['manifest.json']),'operatorSha256':sha(files['traffic-geo-operator.py']),'expandedBytes':sum(len(b) for b in files.values()),'databaseBytes':sum(len(files[n+'.xdb']) for n in ('ipv4','ipv6')),'updateToken':manifest['updateToken'],'datasetId':dataset['id'],'cryptographicSignature':False,'authentication':'independent SHA256 anchors'}
 finally:
  if os.path.exists(tmp):os.unlink(tmp)
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--source-dir',default=str(Path(__file__).parent));p.add_argument('--dataset-dir',required=True);p.add_argument('--helper',required=True);p.add_argument('--license',required=True);p.add_argument('--baseline',required=True);p.add_argument('--output',required=True);p.add_argument('--build-record');a=p.parse_args()
 try:result=build_bundle(a.source_dir,a.dataset_dir,a.helper,a.license,json.loads(regular(a.baseline,65536)),a.output,a.build_record)
 except (OSError,ValueError,KeyError,TypeError):p.exit(1,'geo bundle validation failed\n')
 print(json.dumps(result,sort_keys=True))
if __name__=='__main__':main()
