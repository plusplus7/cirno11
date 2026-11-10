#!/usr/bin/env python3
"""Local-only pinned native/static helper build; no shell, installs or VPS actions."""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import stat
import struct
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[2]
PAIR_LIMIT=64*1024*1024
BINARY_LIMIT=4*1024*1024
class BuildError(Exception):pass

def fingerprint(path,limit):
 fd=os.open(str(path),os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
 try:
  before=os.fstat(fd)
  if not stat.S_ISREG(before.st_mode) or before.st_nlink!=1 or before.st_size>limit:raise BuildError('unsafe-file')
  digest=hashlib.sha256();size=0;header=b''
  while True:
   chunk=os.read(fd,65536)
   if not chunk:break
   size+=len(chunk)
   if size>limit:raise BuildError('file-limit')
   if len(header)<256:header=(header+chunk)[:256]
   digest.update(chunk)
  after=os.fstat(fd)
  if (before.st_size,before.st_mtime_ns,before.st_ctime_ns)!=(after.st_size,after.st_mtime_ns,after.st_ctime_ns) or size!=before.st_size:raise BuildError('file-changed')
  return size,digest.hexdigest(),header
 finally:os.close(fd)

def verify_dataset(directory,manifest):
 try:
  entries=[manifest[k] for k in ('ipv4','ipv6')]
  if any(type(x['bytes']) is not int or x['bytes']<=524544 for x in entries) or sum(x['bytes'] for x in entries)>PAIR_LIMIT:raise BuildError('dataset-size')
  for entry,version in zip(entries,(4,6)):
   if entry['file']!=('ipv4.xdb' if version==4 else 'ipv6.xdb'):raise BuildError('dataset-name')
   size,digest,raw=fingerprint(Path(directory)/entry['file'],PAIR_LIMIT)
   if size!=entry['bytes'] or digest!=entry['sha256'] or len(raw)!=256:raise BuildError('dataset-integrity')
   structure,policy,created,start,end,ip,ptr=struct.unpack('<HHIIIHH',raw[:20]);header=entry['header']
   if structure!=3 or ip!=version or ptr!=4 or start<524544 or end<start or end+(14 if version==4 else 38)!=size:raise BuildError('dataset-header')
   if any(header[k]!=v for k,v in [('structureVersion',structure),('ipVersion',ip),('runtimePointerBytes',ptr),('createdAtUnix',created)]):raise BuildError('dataset-header')
   built=datetime.datetime.fromtimestamp(created,datetime.timezone.utc).isoformat().replace('+00:00','Z')
   if built!=entry['builtAt']:raise BuildError('dataset-build-time')
  return manifest
 except (KeyError,ValueError,TypeError,OSError,struct.error):raise BuildError('dataset-invalid')

def verify_sources(root,manifest):
 for entry in manifest['sources']:
  path=Path(entry['file'])
  if path.is_absolute() or '..' in path.parts:raise BuildError('source-name')
  if fingerprint(Path(root)/path,1024*1024)[1]!=entry['sha256']:raise BuildError('source-integrity')

def verify_elf(data):
 if len(data)<64 or data[:6]!=b'\x7fELF\x02\x01':raise BuildError('elf-format')
 kind,machine=struct.unpack_from('<HH',data,16)
 if kind!=2 or machine!=62:raise BuildError('elf-target')
 offset=struct.unpack_from('<Q',data,32)[0];width,count=struct.unpack_from('<HH',data,54)
 if width!=56 or not 0<count<=128 or offset+width*count>len(data):raise BuildError('elf-headers')
 if any(struct.unpack_from('<I',data,offset+i*width)[0] in (2,3) for i in range(count)):raise BuildError('elf-dynamic')
 return {'format':'ELF64-little-endian','machine':62,'type':'ET_EXEC','static':True,'interpreter':False,'dynamicSegment':False}

def build(args):
 manifest_path=ROOT/'config/traffic-geo-dataset.json';manifest=json.loads(manifest_path.read_text())
 verify_sources(ROOT,manifest);verify_dataset(args.dataset_dir,manifest)
 output=Path(args.output_dir).resolve();output.mkdir(parents=True,exist_ok=True)
 name='traffic-geo-lookup-linux-x86_64' if args.target=='linux-x86_64' else 'traffic-geo-lookup-native'
 binary=output/name
 source=ROOT/'scripts/ops/geoip'
 compiler=[str(Path(args.zig).resolve()),'cc','-target','x86_64-linux-musl'] if args.target=='linux-x86_64' else [args.cc]
 if args.target=='linux-x86_64' and not args.zig:raise BuildError('zig-required')
 command=compiler+['-std=c99','-D_POSIX_C_SOURCE=200809L','-O2','-fno-ident','-ffile-prefix-map='+str(ROOT)+'=.','-I'+str(source/'vendor')]
 if args.target=='linux-x86_64':command+=['-static','-fno-pie','-no-pie','-Wl,--strip-all','-Wl,--build-id=none']
 command +=[str(source/'traffic-geo-lookup.c'),str(source/'vendor/xdb_searcher.c'),str(source/'vendor/xdb_util.c'),'-o',str(binary)]
 subprocess.run(command,check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=180)
 size,digest,_=fingerprint(binary,BINARY_LIMIT)
 data=binary.read_bytes();inspection=verify_elf(data) if args.target=='linux-x86_64' else {'format':'native','platform':sys.platform}
 if args.target=='linux-x86_64':
  expected=manifest.get('helper')
  if not isinstance(expected,dict) or expected.get('file')!=name or type(expected.get('bytes')) is not int or expected['bytes']!=size or expected.get('sha256')!=digest or expected.get('target')!='x86_64-linux-musl' or expected.get('static') is not True:raise BuildError('helper-integrity')
 verify_sources(ROOT,manifest);verify_dataset(args.dataset_dir,manifest)
 (Path(args.dataset_dir)/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
 value={'datasetId':manifest['id'],'datasetManifestSha256':hashlib.sha256(manifest_path.read_bytes()).hexdigest(),'target':args.target,'binary':str(binary),'bytes':size,'sha256':digest,'inspection':inspection,'compilerCommand':command,'builderSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}
 (output/(name+'.json')).write_text(json.dumps(value,indent=2)+'\n');return value

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--dataset-dir',required=True);p.add_argument('--output-dir',default=str(ROOT/'output/traffic-geolocation/build'));p.add_argument('--target',choices=['native','linux-x86_64'],default='native');p.add_argument('--cc',default='cc');p.add_argument('--zig');args=p.parse_args()
 try:print(json.dumps(build(args),sort_keys=True));return 0
 except (BuildError,OSError,ValueError,TypeError,subprocess.SubprocessError):print(json.dumps({'built':False,'reason':'geo-build-failed'}));return 1
if __name__=='__main__':sys.exit(main())
