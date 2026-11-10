import copy
import importlib.util
import json
from pathlib import Path
import unittest

ROOT=Path(__file__).resolve().parents[2]
def load(name):
 spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(name+'.py'))
 module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

class ContractTest(unittest.TestCase):
 def setUp(self):
  self.mod=load('traffic_geo_contract')
  self.base=json.loads((ROOT/'tests/fixtures/traffic-geolocation.json').read_text())
 def test_shared_fixture_and_legacy(self):
  self.assertEqual(self.mod.validate(self.base['geolocation'],self.base),self.base['geolocation'])
  for state,reason in [('disabled','not-configured'),('unavailable','missing-database'),('unavailable','invalid-database')]:
   geo=dict(schemaVersion=1,generationId=self.base['generationId'],provider='ip2region',availability=state,reason=reason,**dict.fromkeys(['dataset','locatedRequests','unknownRequests','ips','regions','paths']))
   self.assertEqual(self.mod.validate(geo,self.base),geo)
 def test_invalid_contract(self):
  mutations=[lambda g:g.update(schemaVersion=True),lambda g:g.update(generationId='other'),lambda g:g.update(unknownRequests=-1),lambda g:g.update(locatedRequests=3),lambda g:g['dataset']['ipv4'].update(sha256='bad'),lambda g:g['dataset']['ipv6'].update(bytes=64*1024*1024),lambda g:g['dataset']['ipv4'].update(builtAt='2099-01-01T00:00:00Z'),lambda g:g['ips'].pop(),lambda g:g['ips'][0].update(ip='1.1.1.1'),lambda g:g['ips'][1].update(ip=g['ips'][0]['ip']),lambda g:g['ips'][0]['location'].update(precision='house'),lambda g:g['ips'][1]['location'].update(city='fake'),lambda g:g['ips'][0]['location'].update(city='x'*129),lambda g:g['regions']['items'].append(copy.deepcopy(g['regions']['items'][0])),lambda g:g['regions']['items'][0].update(requests=3),lambda g:g['paths'][0].update(path='/wrong'),lambda g:g['paths'][0]['regions'].update(limit=4),lambda g:g['paths'][0]['regions']['items'][0].update(requests=1),lambda g:g['paths'][0].update(unknownRequests=1)]
  for mutate in mutations:
   geo=copy.deepcopy(self.base['geolocation']);mutate(geo)
   with self.subTest(geo=geo),self.assertRaises(ValueError):self.mod.validate(geo,self.base)
 def test_cross_panel_conservation(self):
  for panel in ('ips','paths'):
   geo=copy.deepcopy(self.base['geolocation'])
   if panel=='ips':geo['ips'][0]['location']=geo['ips'][1]['location']
   else:geo['paths'][0].update(locatedRequests=0,unknownRequests=2,regions=dict(limit=3,reachedLimit=False,items=[]))
   with self.assertRaises(ValueError):self.mod.validate(geo,self.base)
 def test_whitelist(self):
  geo=copy.deepcopy(self.base['geolocation']);geo['dataset']['secret']='bad';geo['regions']['items'][0]['coordinates']=[1,2]
  self.assertEqual(self.mod.validate(geo,self.base),self.base['geolocation'])


import io
import os
import tempfile
from unittest import mock

class AggregationTest(unittest.TestCase):
 def setUp(self):
  self.mod=load('traffic-geolocation');self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name)
  self.base=json.loads((ROOT/'tests/fixtures/traffic-geolocation.json').read_text());self.base.pop('geolocation')
  self.dataset=json.loads((ROOT/'tests/fixtures/traffic-geolocation.json').read_text())['geolocation']['dataset']
 def tearDown(self):self.temp.cleanup()
 def source(self,rows):
  return io.BytesIO((''.join(ip+'\t08/Nov/2026\t19:59:00\tGET\t'+path+'\tHTTP/2\t200\t'+str(size)+'\t1000\t-\n' for ip,path,size in rows)).encode())
 def test_full_joint_counts_do_not_infer_from_top_ips(self):
  # Displayed IP excludes the addresses responsible for the most requests to /blog/example.
  rows=[('8.8.8.8','/blog/example',1024),('1.1.1.1','/blog/example',2048),('9.9.9.9','/missing',1024)]
  self.base['panels']['ips']['items']=self.base['panels']['ips']['items'][:1];self.base['panels']['ips']['reachedLimit']=True
  lookup=mock.Mock(side_effect=lambda ip:self.mod.normalize_region('美国|California|Mountain View|0|US') if ip!='9.9.9.9' else self.mod.unknown())
  result=self.mod.aggregate(self.source(rows),self.base,self.root,lookup,self.dataset)
  self.assertEqual(result['locatedRequests'],2);self.assertEqual(result['unknownRequests'],1)
  self.assertEqual(result['paths'][0]['regions']['items'][0]['requests'],2)
  self.assertEqual(len(result['ips']),1);self.assertFalse(list(self.root.iterdir()))
 def test_private_partial_precision_and_placeholder_normalization(self):
  for raw,precision in [('中国|北京|北京市|0|CN','city'),('美国|California|0|0|US','province'),('美国|0|0|0|US','country')]:
   self.assertEqual(self.mod.normalize_region(raw)['precision'],precision)
  for raw in ['', '0|0|0|0|0', '美国|0|0|0|XX']:
   self.assertEqual(self.mod.normalize_region(raw)['kind'],'unknown')
  for ip in ['10.0.0.1','127.0.0.1','192.0.2.1','::1','ff02::1','::ffff:10.0.0.1']:
   self.assertIsNone(self.mod.public_ip(ip))
  self.assertEqual(self.mod.public_ip('::ffff:8.8.8.8'),'8.8.8.8')
 def test_workspace_key_caps_cleanup_and_mismatch_fail(self):
  rows=[('8.8.8.8','/blog/example',1024),('1.1.1.1','/blog/example',2048),('9.9.9.9','/missing',1024)]
  lookup=lambda ip:self.mod.normalize_region('美国|'+ip+'|0|0|US')
  for kwargs in [dict(region_limit=1),dict(pair_limit=1),dict(workspace_limit=5*1024*1024)]:
   with self.subTest(kwargs=kwargs),self.assertRaises(self.mod.GeoFailure) as fail:
    self.mod.aggregate(self.source(rows),self.base,self.root,lookup,self.dataset,**kwargs)
   self.assertEqual(fail.exception.reason,'workspace-limit');self.assertFalse(list(self.root.iterdir()))
  with self.assertRaises(self.mod.GeoFailure):self.mod.aggregate(self.source(rows[:1]),self.base,self.root,lookup,self.dataset)
 def test_lru_bounded_and_sql_never_sorts_or_spills(self):
  rows=[('8.8.8.8','/blog/example',1024),('8.8.8.8','/blog/example',2048),('9.9.9.9','/missing',1024)]
  self.base['panels']['ips']['items'][1]['ip']='9.9.9.9'
  lookup=mock.Mock(return_value=self.mod.normalize_region('美国|0|0|0|US'));trace=[]
  self.mod.aggregate(self.source(rows),self.base,self.root,lookup,self.dataset,cache_limit=1,trace=trace.append)
  self.assertEqual(lookup.call_count,2)
  sql=' '.join(trace).upper()
  self.assertNotIn('ORDER BY',sql);self.assertNotIn('GROUP BY',sql);self.assertNotIn('CREATE TEMP',sql)
  self.assertIn('JOURNAL_MODE=OFF',sql);self.assertIn('CACHE_SIZE=-1024',sql);self.assertIn('SYNCHRONOUS=OFF',sql)
 def test_top_three_uses_full_denominator_and_deterministic_region_keys(self):
  values=[('1.1.1.1','A')]*3+[('8.8.8.8','B')]*2+[('9.9.9.9','C'),('4.2.2.2','D'),('208.67.222.222',None)]
  self.base['summary'].update(requests=8,bytes=8);self.base['panels']['ips']['items']=[];self.base['panels']['ips']['reachedLimit']=True
  self.base['panels']['paths']['items']=[dict(path='/all',requests=8,bytes=8)]
  mapping=dict(values)
  lookup=lambda ip:self.mod.normalize_region('美国|'+mapping[ip]+'|Same|0|US') if mapping[ip] else self.mod.unknown()
  result=self.mod.aggregate(self.source([(ip,'/all',1) for ip,_ in values]),self.base,self.root,lookup,self.dataset)
  top=result['paths'][0]
  self.assertTrue(top['regions']['reachedLimit']);self.assertEqual([r['requests'] for r in top['regions']['items']],[3,2,1])
  self.assertEqual([r['location']['province'] for r in top['regions']['items']],['A','B','C']);self.assertEqual(top['unknownRequests'],1)
  self.assertEqual(sum(r['requests'] for r in top['regions']['items'])/self.base['summary']['requests'],0.75)
  self.assertEqual(len(result['regions']['items']),4)
 def test_lru_eviction_and_sqlite_page_limit_fail_closed(self):
  self.base['panels']['ips']['items']=[];self.base['panels']['ips']['reachedLimit']=True
  lookup=mock.Mock(return_value=self.mod.normalize_region('美国|0|0|0|US'))
  rows=[('8.8.8.8','/blog/example',1024),('1.1.1.1','/blog/example',2048),('8.8.8.8','/missing',1024)]
  self.mod.aggregate(self.source(rows),self.base,self.root,lookup,self.dataset,cache_limit=1)
  self.assertEqual(lookup.call_count,3)
  rows=[('8.8.'+str(i//256)+'.'+str(i%256),'/all',1) for i in range(300)]
  self.base['summary'].update(requests=300,bytes=300);self.base['panels']['paths']['items']=[dict(path='/all',requests=300,bytes=300)]
  with self.assertRaises(self.mod.GeoFailure) as fail:
   self.mod.aggregate(self.source(rows),self.base,self.root,lambda ip:self.mod.normalize_region('美国|'+'p'*100+'|'+ip+'|0|US'),self.dataset,workspace_limit=self.mod.RESERVE+32768)
  self.assertEqual(fail.exception.reason,'workspace-limit');self.assertFalse(list(self.root.iterdir()))
 def test_disabled_is_not_unknown(self):
  result=self.mod.enrich(self.source([]),self.base,self.root,None,None)
  self.assertEqual(result['availability'],'disabled');self.assertIsNone(result['unknownRequests'])
  result=self.mod.enrich(self.source([]),self.base,self.root,self.root/'missing',None)
  self.assertEqual(result['reason'],'missing-database');self.assertIsNone(result['regions'])

class ProtocolTest(unittest.TestCase):
 def setUp(self):
  self.mod=load('traffic-geolocation');self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
 def tearDown(self):self.tmp.cleanup()
 def worker(self,body):
  p=self.root/'worker';p.write_text('#!'+os.sys.executable+'\nimport sys,json\n'+body);p.chmod(0o700);return p
 def test_one_batch_worker_and_protocol_failure_are_safe(self):
  worker=self.worker('for line in sys.stdin:\n print(json.dumps({"ip":line.strip(),"region":"美国|0|0|0|US"}),flush=True)\n')
  paths=dict(ipv4=self.root/'v4',ipv6=self.root/'v6')
  with self.mod.Lookup(worker,paths) as lookup:
   self.assertEqual(lookup('8.8.8.8')['precision'],'country');self.assertEqual(lookup('1.1.1.1')['countryCode'],'US')
  for body in ['for line in sys.stdin:\n print("x"*9000,flush=True)\n','for line in sys.stdin:\n print(json.dumps({"ip":"wrong","region":""}),flush=True)\n','sys.stderr.write("private-ip-secret");sys.exit(1)\n','for line in sys.stdin:\n print(json.dumps({"ip":line.strip(),"region":"malformed"}),flush=True)\n']:
   with self.subTest(body=body),self.assertRaises(self.mod.GeoFailure) as fail:
    with self.mod.Lookup(self.worker(body),paths) as lookup:lookup('8.8.8.8')
   self.assertNotIn('secret',str(fail.exception))
 def test_cyclic_current_is_startup_unavailable(self):
  (self.root/'current').symlink_to('current')
  base=json.loads((ROOT/'tests/fixtures/traffic-geolocation.json').read_text())
  result=self.mod.enrich(io.BytesIO(b''),base,self.root,self.root,None)
  self.assertEqual(result['availability'],'unavailable');self.assertEqual(result['reason'],'invalid-database')
 def test_capture_pins_manifest_and_hashes(self):
  import hashlib
  base=json.loads((ROOT/'tests/fixtures/traffic-geolocation.json').read_text())
  version=self.root/'versions'/'fixture';version.mkdir(parents=True);(self.root/'current').symlink_to(version)
  manifest={'id':'fixture'}
  for name in ('ipv4','ipv6'):
   import struct
   width=14 if name=='ipv4' else 38;ip_version=4 if name=='ipv4' else 6
   payload=struct.pack('<HHIIIHH',3,1,1793318400,524544,524544,ip_version,4).ljust(524544,b'\0')+b'\0'*width
   (version/(name+'.xdb')).write_bytes(payload)
   manifest[name]=dict(file=name+'.xdb',bytes=len(payload),sha256=hashlib.sha256(payload).hexdigest(),builtAt='2026-10-30T00:00:00Z')
  (version/'manifest.json').write_text(json.dumps(manifest))
  dataset,paths=self.mod.capture(self.root,base)
  self.assertEqual(paths['ipv4'],(version/'ipv4.xdb').resolve());self.assertNotIn('file',dataset['ipv4'])
  raw=bytearray((version/'ipv4.xdb').read_bytes());struct.pack_into('<HI',raw,len(raw)-6,1,0xffffffff)
  (version/'ipv4.xdb').write_bytes(raw);manifest['ipv4']['sha256']=hashlib.sha256(raw).hexdigest();(version/'manifest.json').write_text(json.dumps(manifest))
  result=self.mod.enrich(io.BytesIO(b''),base,self.root,self.root,None)
  self.assertEqual(result['reason'],'invalid-database')
  for name in ('ipv4','ipv6'):
   (version/(name+'.xdb')).write_bytes(b'corrupt')
   manifest[name].update(bytes=7,sha256=hashlib.sha256(b'corrupt').hexdigest())
  (version/'manifest.json').write_text(json.dumps(manifest))
  result=self.mod.enrich(io.BytesIO(b''),base,self.root,self.root,None)
  self.assertEqual(result['availability'],'unavailable');self.assertEqual(result['reason'],'invalid-database')

if __name__=='__main__':unittest.main()
