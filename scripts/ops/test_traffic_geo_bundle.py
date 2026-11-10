import hashlib,importlib.util,io,json,os,tarfile,unittest
from pathlib import Path
import test_traffic_geo_operator as fixture
class BundleTests(unittest.TestCase):
 def setUp(self):
  self.env=fixture.OperatorTests('test_plan_binds_new_manifest_policy_and_actual_old_sources_without_writes');self.env.setUp();self.addCleanup(self.env.doCleanups);self.builder=fixture.builder
 def test_flat_complete_archive_manifest_and_deterministic_metadata(self):
  e=self.env
  with tarfile.open(str(e.archive),'r:gz') as t:
   entries=t.getmembers();self.assertTrue(all(m.isfile() and '/' not in m.name for m in entries));files={m.name:t.extractfile(m).read() for m in entries}
   self.assertEqual(set(files),set(self.builder.PAYLOAD)|{'manifest.json','SHA256SUMS'});m=json.loads(files['manifest.json']);self.assertEqual(m['kind'],'cirno11-traffic-geo-update-v1');self.assertNotEqual(m['updateToken'],'e112cc9a4035')
   for name,row in m['files'].items():self.assertEqual(hashlib.sha256(files[name]).hexdigest(),row['sha256'])
   self.assertTrue(all(x.uid==0 and x.gid==0 and x.mtime==0 for x in entries))
  other=e.base/'other.tar.gz';self.builder.build_bundle(e.source,e.dataset,e.helper,e.license,e.baseline,other);self.assertEqual(e.archive.read_bytes(),other.read_bytes())
 def test_existing_archive_never_overwritten(self):
  e=self.env;before=e.archive.read_bytes()
  with self.assertRaises(ValueError):self.builder.build_bundle(e.source,e.dataset,e.helper,e.license,e.baseline,e.archive)
  self.assertEqual(e.archive.read_bytes(),before)
 def test_database_checksum_and_pair_size_are_checked(self):
  e=self.env;(e.dataset/'ipv4.xdb').write_bytes(b'corrupt')
  with self.assertRaises(ValueError):self.builder.build_bundle(e.source,e.dataset,e.helper,e.license,e.baseline,e.base/'bad.tar.gz')
  self.assertFalse((e.base/'bad.tar.gz').exists())
 def test_binary_target_and_symlink_inputs_are_rejected(self):
  e=self.env;binary=bytearray(e.helper.read_bytes());binary[18:20]=(183).to_bytes(2,'little');e.helper.write_bytes(binary)
  with self.assertRaises(ValueError):self.builder.build_bundle(e.source,e.dataset,e.helper,e.license,e.baseline,e.base/'bad.tar.gz')
  e.helper.unlink();e.helper.symlink_to(e.license)
  with self.assertRaises(ValueError):self.builder.build_bundle(e.source,e.dataset,e.helper,e.license,e.baseline,e.base/'bad.tar.gz')
 def test_baseline_allowlist_and_environment_are_explicit(self):
  e=self.env;bad=dict(e.baseline);bad['/etc/shadow']={'sha256':'0'*64,'bytes':100}
  with self.assertRaises(ValueError):self.builder.build_bundle(e.source,e.dataset,e.helper,e.license,bad,e.base/'bad.tar.gz')
  bad=dict(e.baseline);bad[fixture.op.ENV]={'sha256':'0'*64,'bytes':100}
  with self.assertRaises(ValueError):self.builder.build_bundle(e.source,e.dataset,e.helper,e.license,bad,e.base/'bad.tar.gz')
 def test_different_valid_static_helper_cannot_replace_dataset_pin(self):
  e=self.env;b=bytearray(e.helper.read_bytes());b[-1]=7;e.helper.write_bytes(b)
  with self.assertRaisesRegex(ValueError,'helper-provenance'):self.builder.build_bundle(e.source,e.dataset,e.helper,e.license,e.baseline,e.base/'wrong-helper.tar.gz')
 def test_full_notice_and_license_are_both_in_delivery(self):
  with tarfile.open(str(self.env.archive),'r:gz') as t:
   files={m.name:t.extractfile(m).read() for m in t.getmembers()}
  self.assertIn(self.env.license.read_bytes(),files['LICENSE.txt']);self.assertIn(b'musl COPYRIGHT',files['LICENSE.txt']);self.assertIn(b'Zig',files['LICENSE.txt']);self.assertIn('THIRD_PARTY_NOTICES.txt',files);self.assertIn('reader-LICENSE.txt',files)
if __name__=='__main__':unittest.main()
