"""Bounded offline extension over the already captured canonical input. Python 3.6."""
import collections
import hashlib
import heapq
import importlib.util
import ipaddress
import json
import os
from pathlib import Path
import re
import select
import sqlite3
import stat
import struct
import subprocess
import sys
import tempfile
import urllib.parse

sys.dont_write_bytecode=True
_spec=importlib.util.spec_from_file_location('traffic_geo_contract',Path(__file__).with_name('traffic_geo_contract.py'))
contract=importlib.util.module_from_spec(_spec);_spec.loader.exec_module(contract)
WORKSPACE=32*1024*1024
RESERVE=5*1024*1024+16384
# ISO 3166-1 alpha-2; a placeholder or an unrecognised provider code is unknown.
COUNTRIES=set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split())

class GeoFailure(Exception):
 def __init__(self,reason='goaccess'):self.reason=reason;super().__init__(reason)
def unknown(kind='unknown'):
 result=dict.fromkeys(contract.FIELDS);result['kind']=kind;return result
def public_ip(value):
 address=ipaddress.ip_address(value)
 if isinstance(address,ipaddress.IPv6Address) and address.ipv4_mapped:address=address.ipv4_mapped
 return str(address) if address.is_global and not (address.is_multicast or address.is_reserved or address.is_unspecified) else None
def normalize_region(raw):
 if not isinstance(raw,str) or len(raw.encode('utf-8'))>4096:raise GeoFailure()
 if not raw:return unknown()
 fields=raw.split('|')
 if len(fields)!=5:raise GeoFailure()
 country,province,city,isp,code=fields
 def clean(v):return None if v in ('','0','-') else contract.text(v)
 try:
  country=clean(country);province=clean(province);city=clean(city)
  if not country or code not in COUNTRIES:return unknown()
  return contract.location(dict(kind='known',countryCode=code,country=country,province=province,city=city,precision='city' if city else 'province' if province else 'country'))
 except ValueError:raise GeoFailure()

def unavailable(base,state,reason):
 return dict(schemaVersion=1,generationId=base['generationId'],provider='ip2region',availability=state,reason=reason,**dict.fromkeys(['dataset','locatedRequests','unknownRequests','ips','regions','paths']))

def read_regular(path,maximum):
 fd=os.open(str(path),os.O_RDONLY|getattr(os,'O_NOFOLLOW',0)|getattr(os,'O_NONBLOCK',0))
 try:
  st=os.fstat(fd)
  if not stat.S_ISREG(st.st_mode) or st.st_size>maximum:raise ValueError()
  with os.fdopen(fd,'rb') as stream:fd=None;return stream.read(maximum+1)
 finally:
  if fd is not None:os.close(fd)

def validate_prefix(prefix,size,version,built_at):
 if len(prefix)!=524544:raise ValueError()
 structure,policy,created,start,end,ip,width_bytes=struct.unpack_from('<HHIIIHH',prefix)
 width=14 if version==4 else 38
 if structure!=3 or ip!=version or width_bytes!=4 or start<524544 or end<start or (end-start)%width or end+width!=size or contract.instant(built_at).timestamp()!=created:raise ValueError()
 for offset in range(256,524544,8):
  a,b=struct.unpack_from('<II',prefix,offset)
  if bool(a)!=bool(b) or a and (a<start or b<a or b>end and not(offset==524536 and b==end+width) or (a-start)%width or (b-start)%width):raise ValueError()

def capture(root,base):
 """Resolve current once. Root deployment owns immutable version paths."""
 version=(Path(root)/'current').resolve(strict=True)
 if not version.is_dir():raise ValueError()
 raw=read_regular(version/'manifest.json',65536);manifest=json.loads(raw.decode('utf-8'))
 if sum(contract.count(manifest[k]['bytes']) for k in ('ipv4','ipv6'))>64*1024*1024:raise ValueError()
 dataset=dict(id=manifest['id']);paths={}
 for name in ('ipv4','ipv6'):
  row=manifest[name]
  if row['file']!=name+'.xdb':raise ValueError()
  path=version/row['file'];fd=os.open(str(path),os.O_RDONLY|getattr(os,'O_NOFOLLOW',0)|getattr(os,'O_NONBLOCK',0))
  try:
   st=os.fstat(fd)
   if not stat.S_ISREG(st.st_mode) or st.st_nlink!=1 or st.st_size!=row['bytes'] or st.st_size>64*1024*1024:raise ValueError()
   digest=hashlib.sha256()
   with os.fdopen(fd,'rb') as stream:
    fd=None
    prefix=stream.read(524544)
    validate_prefix(prefix,st.st_size,4 if name=='ipv4' else 6,row['builtAt'])
    digest.update(prefix)
    start=struct.unpack_from('<I',prefix,8)[0];width=14 if name=='ipv4' else 38
    segment_format='<8xHI' if name=='ipv4' else '<32xHI'
    offset=len(prefix);pending=b''
    while True:
     chunk=stream.read(65536)
     if not chunk:break
     digest.update(chunk)
     if offset+len(chunk)>start:
      pending+=chunk[max(0,start-offset):];complete=len(pending)//width*width
      for length,pointer in struct.iter_unpack(segment_format,pending[:complete]):
       if length>4096 or length and (pointer<524544 or pointer+length>start):raise ValueError()
      pending=pending[complete:]
     offset+=len(chunk)
    if pending or offset!=st.st_size:raise ValueError()
   if digest.hexdigest()!=row['sha256']:raise ValueError()
  finally:
   if fd is not None:os.close(fd)
  dataset[name]={k:row[k] for k in ('sha256','bytes','builtAt')};paths[name]=path
 # Validate provenance before enabling lookup, without making a fabricated ready report.
 probe=dict(dataset=dataset,**{k:0 for k in ('locatedRequests','unknownRequests')})
 empty=dict(base);empty['summary']=dict(requests=0,bytes=0);empty['panels']={'ips':{'items':[],'reachedLimit':False},'paths':{'items':[],'reachedLimit':False,'limit':base['panels']['paths']['limit']}}
 probe.update(schemaVersion=1,generationId=base['generationId'],provider='ip2region',availability='ready',reason=None,ips=[],paths=[],regions=dict(limit=empty['panels']['paths']['limit'],reachedLimit=False,items=[]))
 contract.validate(probe,empty)
 return dataset,paths

class Lookup:
 def __init__(self,binary,paths):self.binary=binary;self.paths=paths;self.process=None
 def __enter__(self):
  try:self.process=subprocess.Popen([str(self.binary),'--ipv4',str(self.paths['ipv4']),'--ipv6',str(self.paths['ipv6']),'--cache','vector'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,bufsize=0)
  except OSError:raise GeoFailure()
  return self
 def __call__(self,ip):
  process=self.process
  try:
   process.stdin.write((ip+'\n').encode('ascii'));process.stdin.flush()
   # Unbuffered one-response protocol. No over-read or unbounded readline allocation.
   data=bytearray()
   while len(data)<=8192:
    if not select.select([process.stdout],[],[],2)[0]:raise GeoFailure('timeout')
    chunk=os.read(process.stdout.fileno(),8193-len(data))
    if not chunk:raise GeoFailure()
    data.extend(chunk)
    if b'\n' in chunk:break
   if len(data)>8192 or not data.endswith(b'\n') or data.count(b'\n')!=1:raise GeoFailure()
   row=json.loads(data.decode('utf-8'))
   if set(row)!={'ip','region'} or row['ip']!=ip:raise GeoFailure()
   return normalize_region(row['region'])
  except (OSError,ValueError,UnicodeError,TypeError):raise GeoFailure()
 def __exit__(self,typ,value,tb):
  p=self.process
  try:
   p.stdin.close()
   if typ is None:
    try:
     if p.wait(timeout=2)!=0 or p.stdout.read(1):raise GeoFailure()
    except subprocess.TimeoutExpired:raise GeoFailure('timeout')
  finally:
   if p.poll() is None:p.kill();p.wait()
   p.stdout.close()

def workspace_size(root):
 total=0
 for p in Path(root).iterdir():
  if p.is_symlink() or not p.is_file():raise GeoFailure('workspace-limit')
  total+=p.stat().st_size
 return total

def aggregate(source,base,root,lookup,dataset,cache_limit=4096,region_limit=8192,pair_limit=32768,workspace_limit=WORKSPACE,trace=None):
 root=Path(root);remaining=workspace_limit-workspace_size(root)-RESERVE
 if remaining<4096:raise GeoFailure('workspace-limit')
 fd,name=tempfile.mkstemp(prefix='.traffic-tmp-geo-',dir=str(root));os.fchmod(fd,0o600);os.close(fd)
 db=None
 try:
  db=sqlite3.connect(name,isolation_level=None)
  if trace:db.set_trace_callback(trace)
  db.execute('PRAGMA page_size=4096');db.execute('PRAGMA journal_mode=OFF');db.execute('PRAGMA synchronous=OFF');db.execute('PRAGMA cache_size=-1024');db.execute('PRAGMA temp_store=MEMORY');db.execute('PRAGMA mmap_size=0');db.execute('PRAGMA max_page_count='+str(remaining//4096))
  db.execute('CREATE TABLE regions (key TEXT PRIMARY KEY, location TEXT NOT NULL, requests INTEGER NOT NULL, bytes INTEGER NOT NULL) WITHOUT ROWID')
  db.execute('CREATE TABLE pairs (path TEXT, key TEXT, location TEXT NOT NULL, requests INTEGER NOT NULL, bytes INTEGER NOT NULL, PRIMARY KEY(path,key)) WITHOUT ROWID')
  paths={r['path']:dict(locatedRequests=0,unknownRequests=0,requests=0,bytes=0) for r in base['panels']['paths']['items']}
  displayed={r['ip']:None for r in base['panels']['ips']['items']};cache=collections.OrderedDict();region_count=0;pair_count=0;located=0;missing=0;requests=0;size=0
  source.seek(0)
  while True:
   line=source.readline(131073)
   if not line:break
   if len(line)>131072 or not line.endswith(b'\n'):raise GeoFailure('invalid-input')
   fields=line.decode('utf-8').rstrip('\n').split('\t')
   if len(fields)!=10:raise GeoFailure('invalid-input')
   ip=fields[0];path=urllib.parse.unquote(fields[4]);byte_count=int(fields[7]);target=public_ip(ip)
   if ip in cache:loc=cache.pop(ip)
   else:loc=lookup(target) if target else unknown('non-public')
   cache[ip]=loc
   if len(cache)>cache_limit:cache.popitem(last=False)
   if ip in displayed:displayed[ip]=loc
   requests+=1;size+=byte_count
   if path in paths:
    paths[path]['requests']+=1;paths[path]['bytes']+=byte_count
   if loc['kind']!='known':
    missing+=1
    if path in paths:paths[path]['unknownRequests']+=1
    continue
   located+=1
   key=json.dumps([loc[k] for k in ('countryCode','province','city','precision')],ensure_ascii=False,separators=(',',':'))
   payload=json.dumps(loc,ensure_ascii=False,separators=(',',':'))
   row=db.execute('SELECT requests FROM regions WHERE key=?',(key,)).fetchone()
   if row is None:
    region_count+=1
    if region_count>region_limit:raise GeoFailure('workspace-limit')
    db.execute('INSERT INTO regions VALUES(?,?,1,?)',(key,payload,byte_count))
   else:db.execute('UPDATE regions SET requests=requests+1, bytes=bytes+? WHERE key=?',(byte_count,key))
   if path in paths:
    paths[path]['locatedRequests']+=1
    row=db.execute('SELECT requests FROM pairs WHERE path=? AND key=?',(path,key)).fetchone()
    if row is None:
     pair_count+=1
     if pair_count>pair_limit:raise GeoFailure('workspace-limit')
     db.execute('INSERT INTO pairs VALUES(?,?,?,1,?)',(path,key,payload,byte_count))
    else:db.execute('UPDATE pairs SET requests=requests+1, bytes=bytes+? WHERE path=? AND key=?',(byte_count,path,key))
  if requests!=base['summary']['requests'] or size!=base['summary']['bytes'] or any(v is None for v in displayed.values()):raise GeoFailure()
  def ranking(cursor,limit):
   rows=heapq.nsmallest(limit+1,cursor,key=lambda r:(-r[2],r[0]))
   return dict(limit=limit,reachedLimit=len(rows)>limit,items=[dict(location=json.loads(r[1]),requests=r[2],bytes=r[3]) for r in rows[:limit]])
  path_rows=[]
  for original in base['panels']['paths']['items']:
   path=original['path'];p=paths[path]
   if p['requests']!=original['requests'] or p['bytes']!=original['bytes']:raise GeoFailure()
   path_rows.append(dict(path=path,locatedRequests=p['locatedRequests'],unknownRequests=p['unknownRequests'],regions=ranking(db.execute('SELECT key,location,requests,bytes FROM pairs WHERE path=?',(path,)),3)))
  result=dict(schemaVersion=1,generationId=base['generationId'],provider='ip2region',availability='ready',reason=None,dataset=dataset,locatedRequests=located,unknownRequests=missing,ips=[dict(ip=ip,location=loc) for ip,loc in displayed.items()],paths=path_rows,regions=ranking(db.execute('SELECT key,location,requests,bytes FROM regions'),base['panels']['paths']['limit']))
  if workspace_size(root)+RESERVE>workspace_limit:raise GeoFailure('workspace-limit')
  return contract.validate(result,base)
 except sqlite3.Error as error:
  raise GeoFailure('workspace-limit' if getattr(error,'sqlite_errorcode',None)==getattr(sqlite3,'SQLITE_FULL',13) or 'full' in str(error).lower() else 'io')
 except (ValueError,UnicodeError,KeyError,TypeError):raise GeoFailure()
 finally:
  if db:db.close()
  for suffix in ('','-journal','-wal','-shm'):
   try:os.unlink(name+suffix)
   except FileNotFoundError:pass

def enrich(source,base,workspace,geo_root,binary):
 if not geo_root:return unavailable(base,'disabled','not-configured')
 try:dataset,paths=capture(geo_root,base)
 except FileNotFoundError:return unavailable(base,'unavailable','missing-database')
 except (OSError,ValueError,KeyError,TypeError,OverflowError,RuntimeError,struct.error):return unavailable(base,'unavailable','invalid-database')
 with Lookup(binary,paths) as lookup:return aggregate(source,base,workspace,lookup,dataset)
