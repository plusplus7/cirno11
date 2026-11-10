#!/usr/bin/env python3
import datetime as dt
import gzip
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('traffic', Path(__file__).with_name('traffic-diagnostics.py'))
traffic = importlib.util.module_from_spec(spec)
try:
 spec.loader.exec_module(traffic)
except FileNotFoundError:
 traffic = None

NOW = dt.datetime(2026,11,8,12,tzinfo=dt.timezone.utc)
def line(at='2026-11-08T12:00:00+08:00',ip='203.0.113.1',path='/blog',status=200,size=100,seconds='0.012',ua='Test "Browser"'):
 return json.dumps(dict(at=at,ip=ip,method='GET',path=path,protocol='HTTP/1.1',status=status,bytes=size,seconds=seconds,ua=ua)).encode()+b'\n'

class TrafficTests(unittest.TestCase):
 def setUp(self):
  self.assertIsNotNone(traffic,'generator must exist')
  self.tmp=tempfile.TemporaryDirectory();self.base=Path(self.tmp.name);self.logs=self.base/'logs';self.logs.mkdir();self.root=self.base/'private';self.root.mkdir(mode=0o700)
 def tearDown(self):
  if hasattr(self,'tmp'):self.tmp.cleanup()
 def put(self,data,name='cirno11-access.log'):
  p=self.logs/name
  if name.endswith('.gz'):
   with gzip.open(str(p),'wb') as f:f.write(data)
  else:p.write_bytes(data)
  return p
 def collect(self,**kw):
  canonical=tempfile.TemporaryFile(mode='w+b');self.addCleanup(canonical.close)
  return traffic.collect(self.logs/'cirno11-access.log',NOW,canonical=canonical,**kw)
 def test_shanghai_window_gzip_ipv6_and_legitimate_identical_records(self):
  self.put(line()*2)
  self.put(line('2026-11-01T16:00:00+00:00','2001:db8::1')+line('2026-11-01T15:59:59+00:00'), 'cirno11-access.log-20261102.gz')
  data=self.collect()
  self.assertEqual(data['requests'],3);self.assertEqual(data['windowStart'],'2026-11-02T00:00:00+08:00');self.assertEqual(data['inputFiles'],2)
 def test_hardlinked_identity_is_read_once(self):
  p=self.put(line());os.link(str(p),str(self.logs/'cirno11-access.log-20261108'))
  self.assertEqual(self.collect()['requests'],1)
 def test_query_and_control_characters_do_not_reach_canonical_input(self):
  self.put(line(path='/a?sig=SECRET',ua='bad\t\n"ua'))
  data=self.collect();self.assertNotIn('SECRET',data['canonical'].read().decode());self.assertEqual(data['paths'][0]['path'],'/a')
 def test_invalid_record_fails_instead_of_publishing_partial(self):
  self.put(line()+b'{broken}\n')
  with self.assertRaisesRegex(traffic.Failure,'invalid-input'):self.collect()
 def test_exclude_only_diagnostics_and_descendants(self):
  self.put(line(path='/api/traffic-diagnostics')+line(path='/api/traffic-diagnostics/a')+line(path='/api/traffic-diagnostics-other'))
  self.assertEqual(self.collect()['requests'],1)
 def test_input_limit_counts_all_decompressed_bytes(self):
  self.put(b'');self.put(line('2020-01-01T00:00:00+00:00')*3,'cirno11-access.log-20261108.gz')
  with self.assertRaisesRegex(traffic.Failure,'input-limit'):self.collect(max_input=50)
 def test_rotation_change_fails_and_retains_old_snapshot(self):
  self.put(line());old=self.root/'snapshot.json';old.write_text('old')
  def rotate():os.rename(str(self.logs/'cirno11-access.log'),str(self.logs/'cirno11-access.log.1'));self.put(line())
  with self.assertRaisesRegex(traffic.Failure,'rotation'):self.collect(after_read=rotate)
  self.assertEqual(old.read_text(),'old')
 def test_truncated_and_corrupt_gzip_fail(self):
  self.put(b'');p=self.put(line(),'cirno11-access.log-20261108.gz');p.write_bytes(p.read_bytes()[:-6])
  with self.assertRaisesRegex(traffic.Failure,'invalid-input'):self.collect()
 def test_low_disk_and_workspace_preserve_old(self):
  self.put(line());(self.root/'snapshot.json').write_text('old')
  result=traffic.run(self.root,self.logs/'cirno11-access.log',now=NOW,free_bytes=1)
  self.assertEqual(result['reason'],'disk-space');self.assertEqual((self.root/'snapshot.json').read_text(),'old')
  self.assertEqual(json.loads((self.root/'status.json').read_text())['outcome'],'skipped')
 def test_atomic_failure_preserves_old_and_uses_private_permissions(self):
  p=self.root/'snapshot.json';p.write_text('old')
  with self.assertRaisesRegex(traffic.Failure,'output-limit'):traffic.atomic_json(p,{'data':'x'*100},max_bytes=20)
  self.assertEqual(p.read_text(),'old');traffic.atomic_json(p,{'ok':True});self.assertEqual(p.stat().st_mode & 0o777,0o600)
 def test_lock_nonblocking_and_released_on_failure(self):
  with traffic.lock(self.root):
   with self.assertRaisesRegex(traffic.Failure,'overlap'):
    with traffic.lock(self.root):pass
  with traffic.lock(self.root):pass
 def test_unknown_goaccess_schema_fails_closed(self):
  with self.assertRaisesRegex(traffic.Failure,'goaccess'):traffic.normalize({'new_unknown':{}}, {}, 'id', NOW, '2026-11-08T00:00:00+08:00',200)
 def test_nested_encoded_query_is_removed(self):
  self.put(line(path='/private%253Fsig%253DSECRET'))
  data=self.collect();self.assertEqual(data['paths'][0]['path'],'/private');self.assertNotIn('SECRET',data['canonical'].read().decode())
 def test_workspace_limit_is_reported_without_destroying_previous(self):
  self.put(line());(self.root/'snapshot.json').write_text('old')
  with (self.root/'foreign-file').open('wb') as f:f.truncate(traffic.WORKSPACE_LIMIT+1)
  result=traffic.run(self.root,self.logs/'cirno11-access.log',now=NOW,free_bytes=2**30)
  self.assertEqual(result['reason'],'workspace-limit');self.assertEqual((self.root/'snapshot.json').read_text(),'old')
 def test_scheduler_finalizer_preserves_detailed_failure_and_marks_kill(self):
  self.put(line());previous=os.environ.get('INVOCATION_ID');os.environ['INVOCATION_ID']='test-invocation'
  try:
   result=traffic.run(self.root,self.logs/'cirno11-access.log',now=NOW,free_bytes=1)
   traffic.failure_status(self.root,'exit-code');self.assertEqual(json.loads((self.root/'status.json').read_text()),result)
   traffic.failure_status(self.root,'timeout');self.assertEqual(json.loads((self.root/'status.json').read_text())['reason'],'timeout')
  finally:
   if previous is None:os.environ.pop('INVOCATION_ID',None)
   else:os.environ['INVOCATION_ID']=previous
 def test_scheduler_finalizer_does_not_confuse_generic_resources_with_oom(self):
  for result,reason in [('resources','interrupted'),('oom-kill','memory'),('timeout','timeout')]:
   with self.subTest(result=result):
    traffic.failure_status(self.root,result)
    status=json.loads((self.root/'status.json').read_text())
    self.assertEqual(status['outcome'],'failed');self.assertEqual(status['reason'],reason)
 def test_overlapping_runner_does_not_clean_other_work_or_status(self):
  self.put(line());temp=self.root/'.traffic-tmp-input';temp.write_text('in progress')
  with traffic.lock(self.root):
   result=traffic.run(self.root,self.logs/'cirno11-access.log',now=NOW)
   self.assertEqual(result['reason'],'overlap');self.assertEqual(temp.read_text(),'in progress');self.assertFalse((self.root/'status.json').exists())
 def test_write_failure_retains_snapshot(self):
  from unittest.mock import patch
  p=self.root/'snapshot.json';p.write_text('old')
  with patch.object(traffic.os,'replace',side_effect=OSError('synthetic disk failure')):
   with self.assertRaises(OSError):traffic.atomic_json(p,{'ok':True})
  self.assertEqual(p.read_text(),'old');self.assertFalse(list(self.root.glob('.traffic-tmp-*')))
 def test_pinned_version_is_accepted(self):
  binary=os.environ.get('GOACCESS_TEST_BINARY')
  if not binary:self.skipTest('real binary required')
  self.assertEqual(traffic.get_version(binary),'1.12')
 def test_unsafe_response_byte_integer_is_rejected(self):
  self.put(line(size=2**53))
  with self.assertRaisesRegex(traffic.Failure,'invalid-input'):self.collect()
 def test_records_before_collection_marker_are_not_counted(self):
  self.put(line(at='2026-11-08T10:00:00+08:00')+line(at='2026-11-08T12:00:00+08:00'))
  data=self.collect(collection_started='2026-11-08T11:00:00+08:00')
  self.assertEqual(data['requests'],1);self.assertEqual(data['dataThrough'],'2026-11-08T12:00:00+08:00')
 def test_unpinned_version_is_rejected(self):
  binary=self.base/'unsupported-goaccess';binary.write_text('#!/bin/sh\necho "GoAccess - 1.11."\n');binary.chmod(0o700)
  with self.assertRaisesRegex(traffic.Failure,'goaccess'):traffic.get_version(str(binary))
 def test_plain_and_gzip_of_same_rotated_name_fail_closed(self):
  self.put(b'');self.put(line(),'cirno11-access.log-20261108');self.put(line(),'cirno11-access.log-20261108.gz')
  with self.assertRaisesRegex(traffic.Failure,'rotation'):self.collect()
 def raw_fixture(self):
  row=lambda value:dict(data=value,hits={'count':1},visitors={'count':1},bytes={'count':100},avgts=12000)
  return dict(general=dict(valid_requests=1,failed_requests=0,unique_visitors=1,bandwidth=100),visitors={'data':[row('20261108')]},hosts={'data':[row('203.0.113.1')]},status_codes={'data':[dict(items=[row('200 - OK')])]},requests={},static_requests={},not_found={})
 def test_inconsistent_goaccess_bytes_cannot_replace_snapshot(self):
  from unittest.mock import patch
  self.put(line());(self.root/'snapshot.json').write_text('old')
  raw=self.raw_fixture();raw['hosts']['data'][0]['bytes']['count']=99
  with patch.object(traffic,'analyze',return_value=raw):
   result=traffic.run(self.root,self.logs/'cirno11-access.log',now=NOW,collection_started='2026-11-08T00:00:00+08:00',free_bytes=2**30)
  self.assertEqual(result['reason'],'goaccess');self.assertEqual((self.root/'snapshot.json').read_text(),'old')
 def test_invalid_goaccess_visitors_and_day_are_rejected(self):
  self.put(line());data=self.collect()
  for field,value in [('visitors',2),('date','20261101')]:
   raw=self.raw_fixture()
   if field=='visitors':raw['hosts']['data'][0]['visitors']['count']=value
   else:raw['visitors']['data'][0]['data']=value
   with self.assertRaisesRegex(traffic.Failure,'goaccess'):traffic.normalize(raw,data,'test',NOW,'2026-11-08T00:00:00+08:00',200)
 def test_full_snapshot_duplicate_keys_and_totals_are_rejected(self):
  self.put(line());data=self.collect();snapshot=traffic.normalize(self.raw_fixture(),data,'test',NOW,'2026-11-08T00:00:00+08:00',200)
  snapshot['panels']['paths']['items'].append(dict(snapshot['panels']['paths']['items'][0]))
  with self.assertRaisesRegex(traffic.Failure,'goaccess'):traffic.validate_snapshot(snapshot)
 def test_zero_request_rows_are_rejected(self):
  self.put(line());data=self.collect();snapshot=traffic.normalize(self.raw_fixture(),data,'test',NOW,'2026-11-08T00:00:00+08:00',200)
  snapshot['panels']['ips']['items'][0].update(requests=0,visitors=0,bytes=0);snapshot['panels']['ips']['reachedLimit']=True
  with self.assertRaisesRegex(traffic.Failure,'goaccess'):traffic.validate_snapshot(snapshot)
 def test_geography_reuses_captured_gzip_window_marker_and_filtered_input(self):
  from unittest.mock import patch
  self.put(line(at='2026-11-08T01:00:00+08:00')+line(path='/api/traffic-diagnostics'))
  self.put(line(path='/blog?secret=removed'),'cirno11-access.log-20261108.gz')
  dataset=json.loads((Path(__file__).resolve().parents[2]/'tests/fixtures/traffic-geolocation.json').read_text())['geolocation']['dataset']
  def enrich(source,snapshot,root,*_):
   rows=source.read();self.assertEqual(rows.count(b'\n'),1);self.assertNotIn(b'secret',rows)
   return traffic.geo.aggregate(source,snapshot,root,lambda ip:traffic.geo.unknown(),dataset)
  with patch.object(traffic,'analyze',return_value=self.raw_fixture()),patch.object(traffic.geo,'enrich',side_effect=enrich):
   result=traffic.run(self.root,self.logs/'cirno11-access.log',now=NOW,collection_started='2026-11-08T11:00:00+08:00',free_bytes=2**30)
  self.assertEqual(result['outcome'],'success',result);snapshot=json.loads((self.root/'snapshot.json').read_text())
  self.assertEqual(snapshot['source']['inputFiles'],2);self.assertEqual(snapshot['summary']['requests'],1);self.assertEqual(snapshot['geolocation']['unknownRequests'],1)
 def test_geography_failure_preserves_snapshot_and_releases_lock(self):
  from unittest.mock import patch
  self.put(line());(self.root/'snapshot.json').write_text('old')
  with patch.object(traffic,'analyze',return_value=self.raw_fixture()),patch.object(traffic.geo,'enrich',side_effect=traffic.geo.GeoFailure('workspace-limit')):
   result=traffic.run(self.root,self.logs/'cirno11-access.log',now=NOW,collection_started='2026-11-08T00:00:00+08:00',free_bytes=2**30)
  self.assertEqual(result['reason'],'workspace-limit');self.assertEqual((self.root/'snapshot.json').read_text(),'old')
  self.assertFalse(list(self.root.glob('.traffic-tmp-*')))
  with traffic.lock(self.root):pass
 def test_geography_disabled_publishes_same_generation_without_false_zeroes(self):
  from unittest.mock import patch
  self.put(line())
  with patch.object(traffic,'analyze',return_value=self.raw_fixture()):
   result=traffic.run(self.root,self.logs/'cirno11-access.log',now=NOW,collection_started='2026-11-08T00:00:00+08:00',free_bytes=2**30)
  self.assertEqual(result['outcome'],'success');snapshot=json.loads((self.root/'snapshot.json').read_text())
  self.assertEqual(snapshot['geolocation']['availability'],'disabled');self.assertEqual(snapshot['generationId'],snapshot['geolocation']['generationId']);self.assertIsNone(snapshot['geolocation']['unknownRequests'])
  snapshot['geolocation']['generationId']='other'
  with self.assertRaises(traffic.Failure):traffic.validate_snapshot(snapshot)
 def test_real_goaccess_mapping(self):
  binary=os.environ.get('GOACCESS_TEST_BINARY')
  if not binary:self.skipTest('set GOACCESS_TEST_BINARY for real pinned 1.12 mapping')
  self.put(line()*2+line(ip='2001:db8::1',path='/missing',status=404,size=20,seconds='0.005')+line(path='/failed',status=500,size=30,seconds='0.100'))
  result=traffic.run(self.root,self.logs/'cirno11-access.log',now=NOW,binary=binary,collection_started='2026-11-08T00:00:00+08:00',free_bytes=2**30)
  self.assertEqual(result['outcome'],'success',result)
  snap=json.loads((self.root/'snapshot.json').read_text())
  self.assertEqual(snap['summary'],dict(requests=4,visitors=2,bytes=250,errorRequests=2))
  self.assertEqual(snap['panels']['ips']['items'][0]['ip'],'203.0.113.1');self.assertAlmostEqual(snap['panels']['ips']['items'][0]['avgTimeMs'],41.333,places=3)
  self.assertEqual(snap['source']['goaccessVersion'],'1.12');self.assertEqual(snap['source']['rejectedRecords'],0)
  self.assertEqual({x['status'] for x in snap['panels']['statuses']['items']},{200,404,500})
  self.assertEqual({x['path'] for x in snap['panels']['errors']['items']},{'/missing','/failed'})
  self.assertEqual(snap['panels']['paths']['items'][0]['requests'],2)
 def test_successful_empty_has_null_data_through(self):
  binary=os.environ.get('GOACCESS_TEST_BINARY')
  if not binary:self.skipTest('real binary required')
  self.put(b'')
  result=traffic.run(self.root,self.logs/'cirno11-access.log',now=NOW,binary=binary,collection_started='2026-11-08T00:00:00+08:00',free_bytes=2**30)
  self.assertEqual(result['outcome'],'success',result);snap=json.loads((self.root/'snapshot.json').read_text());self.assertEqual(snap['summary']['requests'],0);self.assertIsNone(snap['dataThrough'])

if __name__=='__main__':unittest.main()
