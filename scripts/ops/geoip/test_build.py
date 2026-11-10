"""Pinned dataset/build boundary tests; no network or production effects."""
import copy,hashlib,importlib.util,json,pathlib,struct,tempfile,unittest
from test_native import fixture
HERE=pathlib.Path(__file__).resolve().parent
ROOT=HERE.parents[2]
path=HERE.parent/'build-traffic-geo.py'
if path.exists():
 spec=importlib.util.spec_from_file_location('geo_build',path);build=importlib.util.module_from_spec(spec);spec.loader.exec_module(build)
else:build=None
class BuildTests(unittest.TestCase):
 def setUp(self):
  self.assertIsNotNone(build,'pinned offline build boundary must exist')
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.dir=pathlib.Path(self.tmp.name);self.manifest={'id':'fixture','ipv4':{},'ipv6':{}}
  for key,version in [('ipv4',4),('ipv6',6)]:
   p=fixture(self.dir/(key+'.xdb'),version);d=p.read_bytes();self.manifest[key]={'file':p.name,'bytes':len(d),'sha256':hashlib.sha256(d).hexdigest(),'builtAt':'2023-11-14T22:13:20Z','header':{'structureVersion':3,'ipVersion':version,'runtimePointerBytes':4,'createdAtUnix':1700000000}}
 def test_valid_pair_metadata(self):self.assertEqual(build.verify_dataset(self.dir,self.manifest)['id'],'fixture')
 def test_same_length_tamper_is_rejected(self):
  p=self.dir/'ipv4.xdb';d=p.read_bytes();p.write_bytes(d[:-1]+bytes([d[-1]^1]));self.assertRaises(build.BuildError,build.verify_dataset,self.dir,self.manifest)
 def test_header_version_timestamp_and_file_length_rejected(self):
  for field,value in [('ipVersion',6),('runtimePointerBytes',8),('createdAtUnix',0)]:
   m=copy.deepcopy(self.manifest);m['ipv4']['header'][field]=value;self.assertRaises(build.BuildError,build.verify_dataset,self.dir,m)
  m=copy.deepcopy(self.manifest);m['ipv4']['bytes']+=1;self.assertRaises(build.BuildError,build.verify_dataset,self.dir,m)
 def test_pair_bound_and_path_traversal_symlink_rejected(self):
  m=copy.deepcopy(self.manifest);m['ipv4']['bytes']=64*1024*1024;self.assertRaises(build.BuildError,build.verify_dataset,self.dir,m)
  m=copy.deepcopy(self.manifest);m['ipv4']['file']='../ipv4.xdb';self.assertRaises(build.BuildError,build.verify_dataset,self.dir,m)
  p=self.dir/'ipv4.xdb';p.unlink();p.symlink_to(self.dir/'ipv6.xdb');self.assertRaises(build.BuildError,build.verify_dataset,self.dir,self.manifest)
 def test_elf_header_and_dynamic_or_wrong_target_rejected(self):
  elf=bytearray(120);elf[:6]=b'\x7fELF\x02\x01';struct.pack_into('<HHI',elf,16,2,62,1);struct.pack_into('<Q',elf,32,64);struct.pack_into('<HH',elf,54,56,1)
  self.assertTrue(build.verify_elf(bytes(elf))['static'])
  struct.pack_into('<I',elf,64,3);self.assertRaises(build.BuildError,build.verify_elf,bytes(elf))
  struct.pack_into('<I',elf,64,0);struct.pack_into('<H',elf,18,183);self.assertRaises(build.BuildError,build.verify_elf,bytes(elf))
 def test_native_builder_artifact_can_execute_real_batch_lookup(self):
  import shutil,subprocess
  from unittest import mock
  from types import SimpleNamespace
  source=self.dir/'scripts/ops/geoip';source.parent.mkdir(parents=True);shutil.copytree(HERE,source,ignore=shutil.ignore_patterns('__pycache__'))
  manifest=copy.deepcopy(self.manifest);manifest['sources']=[];(self.dir/'config').mkdir();(self.dir/'config/traffic-geo-dataset.json').write_text(json.dumps(manifest))
  args=SimpleNamespace(dataset_dir=self.dir,output_dir=self.dir/'build',target='native',cc='cc',zig=None)
  with mock.patch.object(build,'ROOT',self.dir):artifact=build.build(args)
  result=subprocess.run([artifact['binary'],'--ipv4',str(self.dir/'ipv4.xdb'),'--ipv6',str(self.dir/'ipv6.xdb')],input=b'1.2.3.4\n',stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=5)
  self.assertEqual(result.returncode,0,result.stderr);self.assertEqual(json.loads(result.stdout)['region'],'Testland|Province|City|Test ISP|TL')
 def test_linux_wrong_compiler_output_cannot_publish_approved_manifest(self):
  from unittest import mock
  from types import SimpleNamespace
  approved=bytearray(120);approved[:6]=b'\x7fELF\x02\x01';struct.pack_into('<HHI',approved,16,2,62,1);struct.pack_into('<Q',approved,32,64);struct.pack_into('<HH',approved,54,56,1)
  manifest=copy.deepcopy(self.manifest);manifest['sources']=[];manifest['helper']={'file':'traffic-geo-lookup-linux-x86_64','bytes':len(approved),'sha256':hashlib.sha256(approved).hexdigest(),'target':'x86_64-linux-musl','static':True}
  (self.dir/'config').mkdir();(self.dir/'config/traffic-geo-dataset.json').write_text(json.dumps(manifest))
  output=self.dir/'build'
  args=SimpleNamespace(dataset_dir=self.dir,output_dir=output,target='linux-x86_64',zig='/not-executed/zig',cc='unused')
  variants=[({},bytes(approved)+b'x'),({},bytes(approved[:-1])+b'x'),({'file':'wrong'},bytes(approved)),({'target':'wrong'},bytes(approved)),({'static':False},bytes(approved)),({'bytes':True},bytes(approved))]
  for changes,compiled in variants:
   record=copy.deepcopy(manifest);record['helper'].update(changes);(self.dir/'config/traffic-geo-dataset.json').write_text(json.dumps(record))
   def wrong_compiler(command,**kwargs):pathlib.Path(command[command.index('-o')+1]).write_bytes(compiled)
   with self.subTest(changes=changes,length=len(compiled)),mock.patch.object(build,'ROOT',self.dir),mock.patch.object(build.subprocess,'run',side_effect=wrong_compiler):
    with self.assertRaisesRegex(build.BuildError,'helper-integrity'):build.build(args)
   self.assertFalse((output/'traffic-geo-lookup-linux-x86_64.json').exists());self.assertFalse((self.dir/'manifest.json').exists())
 def test_repository_source_manifest_matches_exact_vendored_and_adapter_bytes(self):
  m=json.loads((ROOT/'config/traffic-geo-dataset.json').read_text());build.verify_sources(ROOT,m)
  m['sources'][0]['sha256']='0'*64;self.assertRaises(build.BuildError,build.verify_sources,ROOT,m)
if __name__=='__main__':unittest.main()
