"""Real native IPC tests; all xdb fixtures are synthetic, not visitor data."""
import hashlib,ipaddress,json,os,pathlib,select,struct,subprocess,tempfile,unittest
HERE=pathlib.Path(__file__).resolve().parent
ROOT=HERE.parents[2]
PREFIX=256+524288

def fixture(path,version=4,region=b'Testland|Province|City|Test ISP|TL',ip=None):
 ip=ip or ('1.2.3.4' if version==4 else '240e:3b7::1')
 address=ipaddress.ip_address(ip).packed;address=address[::-1] if version==4 else address
 width=14 if version==4 else 38;start=PREFIX+len(region)
 header=struct.pack('<HHIIIHH',3,1,1700000000,start,start,version,4).ljust(256,b'\0')
 vector=bytearray(524288);packed=ipaddress.ip_address(ip).packed;slot=(packed[0]*256+packed[1])*8
 struct.pack_into('<II',vector,slot,start,start)
 path.write_bytes(header+vector+region+address+address+struct.pack('<HI',len(region),PREFIX))
 return path

class NativeTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory();cls.root=pathlib.Path(cls.temp.name)
  source=HERE/'traffic-geo-lookup.c';cls.source=source;cls.binary=pathlib.Path(os.environ.get('TRAFFIC_GEO_TEST_BINARY',str(cls.root/'lookup')))
  if source.exists() and not os.environ.get('TRAFFIC_GEO_TEST_BINARY'):
   subprocess.run(['cc','-std=c99','-D_POSIX_C_SOURCE=200809L','-O2','-I'+str(HERE/'vendor'),str(source),str(HERE/'vendor/xdb_searcher.c'),str(HERE/'vendor/xdb_util.c'),'-o',str(cls.binary)],check=True,capture_output=True)
 @classmethod
 def tearDownClass(cls):cls.temp.cleanup()
 def setUp(self):
  self.assertTrue(self.source.exists(),'bounded native batch lookup must be implemented')
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.dir=pathlib.Path(self.tmp.name)
  self.v4=fixture(self.dir/'v4.xdb');self.v6=fixture(self.dir/'v6.xdb',6)
 def command(self,cache='vector'):return [str(self.binary),'--ipv4',str(self.v4),'--ipv6',str(self.v6),'--cache',cache]
 def invoke(self,data,cache='vector'):return subprocess.run(self.command(cache),input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=5)
 def assert_safe_failure(self,result):
  self.assertGreater(result.returncode,0);self.assertLessEqual(len(result.stderr),64);self.assertRegex(result.stderr.decode('ascii'),r'^traffic-geo: [a-z-]+\n$');self.assertNotIn(str(self.dir).encode(),result.stderr);self.assertNotIn(b'1.2.3.4',result.stderr)
 def test_locked_real_pair_file_vector_agree(self):
  dataset=pathlib.Path(os.environ.get('TRAFFIC_GEO_DATASET_DIR',str(ROOT/'output/traffic-geolocation/dataset')))
  if not (dataset/'ipv4.xdb').exists():self.skipTest('pinned public dataset is local-only; supply TRAFFIC_GEO_DATASET_DIR')
  self.v4=dataset/'ipv4.xdb';self.v6=dataset/'ipv6.xdb'
  inputs=b'1.2.3.4\n240e:3b7:3272:d8d0:db09:c067:8d59:539e\n::1\n'
  values=[]
  for mode in ['file','vector']:
   result=self.invoke(inputs,mode);self.assertEqual(result.returncode,0,result.stderr);values.append([json.loads(x) for x in result.stdout.splitlines()])
  self.assertEqual(values[0],values[1]);self.assertEqual(values[0][0]['region'],'Australia|Queensland|Brisbane|0|AU');self.assertEqual(values[0][1]['region'],'中国|广东省|深圳市|电信|CN');self.assertEqual(values[0][2]['region'],'')
 def test_partial_region_fields_preserved_for_shared_precision_normalizer(self):
  fixture(self.v4,region=b'Testland|0|0|0|TL');result=self.invoke(b'1.2.3.4\n');self.assertEqual(result.returncode,0);self.assertEqual(json.loads(result.stdout)['region'],'Testland|0|0|0|TL')
 def test_last_bucket_exclusive_end_matches_locked_official_layout(self):
  fixture(self.v4,ip='255.255.255.255');data=bytearray(self.v4.read_bytes());struct.pack_into('<I',data,256+65535*8+4,len(data));self.v4.write_bytes(data)
  for mode in ['file','vector']:
   r=self.invoke(b'255.255.255.255\n',mode);self.assertEqual(r.returncode,0,r.stderr);self.assertEqual(json.loads(r.stdout)['region'],'Testland|Province|City|Test ISP|TL')
 def test_file_and_vector_return_exact_ordered_v4_v6_and_unknown(self):
  expected=[{'ip':ip,'region':region} for ip,region in [('1.2.3.4','Testland|Province|City|Test ISP|TL'),('240e:3b7::1','Testland|Province|City|Test ISP|TL'),('127.0.0.1',''),('::1','')]]
  for cache in ['file','vector']:
   result=self.invoke(b'1.2.3.4\n240e:3b7::1\n127.0.0.1\n::1\n',cache)
   self.assertEqual(result.returncode,0,result.stderr);self.assertEqual([json.loads(x) for x in result.stdout.splitlines()],expected);self.assertEqual(result.stderr,b'')
 def test_each_response_flushed_without_closing_input(self):
  p=subprocess.Popen(self.command(),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
  try:
   p.stdin.write(b'1.2.3.4\n');p.stdin.flush();self.assertTrue(select.select([p.stdout],[],[],2)[0]);self.assertEqual(json.loads(p.stdout.readline())['ip'],'1.2.3.4');p.stdin.close();self.assertEqual(p.wait(timeout=3),0)
  finally:
   if p.poll() is None:p.kill();p.wait()
   p.stdout.close();p.stderr.close()
 def test_json_escapes_quotes_backslashes_and_controls(self):
  fixture(self.v4,region=b'Country|P|City"\\\t|ISP|CC');result=self.invoke(b'1.2.3.4\n');self.assertEqual(result.returncode,0);self.assertEqual(json.loads(result.stdout)['region'],'Country|P|City"\\\t|ISP|CC')
 def test_rejects_bad_header_and_truncated_vector(self):
  for data in [b'',b'bad-header',self.v4.read_bytes()[:300]]:
   self.v4.write_bytes(data);r=self.invoke(b'1.2.3.4\n');self.assert_safe_failure(r);self.assertEqual(r.stdout,b'')
 def test_rejects_swapped_ip_version(self):
  fixture(self.v4,6);self.assert_safe_failure(self.invoke(b'1.2.3.4\n'))
 def test_rejects_bad_segment_pointer(self):
  raw=bytearray(self.v4.read_bytes());struct.pack_into('<II',raw,256+(1*256+2)*8,0xfffffff0,0xffffffff);self.v4.write_bytes(raw);self.assert_safe_failure(self.invoke(b'1.2.3.4\n'))
 def test_rejects_region_short_read(self):
  raw=bytearray(self.v4.read_bytes());struct.pack_into('<I',raw,len(raw)-4,len(raw)+1);self.v4.write_bytes(raw);self.assert_safe_failure(self.invoke(b'1.2.3.4\n'))
 def test_rejects_region_over4096(self):
  fixture(self.v4,region=b'x'*4097);self.assert_safe_failure(self.invoke(b'1.2.3.4\n'))
 def test_rejects_escaped_response_over8192(self):
  fixture(self.v4,region=b'\x01'*2000);r=self.invoke(b'1.2.3.4\n');self.assert_safe_failure(r);self.assertEqual(r.stdout,b'')
 def test_rejects_embedded_nul_and_invalid_utf8(self):
  for region in [b'a\0b',b'\xff\xfe']:
   fixture(self.v4,region=region);self.assert_safe_failure(self.invoke(b'1.2.3.4\n'))
 def test_rejects_long_line_invalid_ip_nul_and_missing_newline(self):
  for data in [b'a'*46+b'\n',b'1.2.3.4\0evil\n',b'not-ip\n',b'1.2.3.4',b'\n']:
   r=self.invoke(data);self.assert_safe_failure(r);self.assertEqual(r.stdout,b'')
 def test_broken_stdout_exits_nonzero_without_leaking_errors(self):
  p=subprocess.Popen(self.command(),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE);p.stdout.close()
  try:
   p.stdin.write(b'1.2.3.4\n');p.stdin.close();self.assertNotEqual(p.wait(timeout=3),0);self.assertLessEqual(len(p.stderr.read()),64)
  finally:
   if p.poll() is None:p.kill();p.wait()
   p.stderr.close()
 def test_live_database_truncation_after_valid_response_fails_whole_worker(self):
  p=subprocess.Popen(self.command(),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
  try:
   p.stdin.write(b'1.2.3.4\n');p.stdin.flush();self.assertTrue(select.select([p.stdout],[],[],2)[0]);self.assertEqual(json.loads(p.stdout.readline())['ip'],'1.2.3.4')
   self.v4.write_bytes(b'truncated');p.stdin.close();self.assertGreater(p.wait(timeout=3),0);self.assertRegex(p.stderr.read().decode(),r'^traffic-geo: [a-z-]+\n$')
  finally:
   if p.poll() is None:p.kill();p.wait()
   p.stdout.close();p.stderr.close()
 def test_nonregular_and_symlink_databases_refused(self):
  self.v4.unlink();self.v4.symlink_to(self.v6);self.assert_safe_failure(self.invoke(b'1.2.3.4\n'))
if __name__=='__main__':unittest.main()
