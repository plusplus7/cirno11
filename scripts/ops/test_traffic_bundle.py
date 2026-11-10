#!/usr/bin/env python3
import gzip
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import struct
import tarfile
import tempfile
import unittest

spec=importlib.util.spec_from_file_location('traffic_bundle',Path(__file__).with_name('traffic-bundle.py'))
bundle=importlib.util.module_from_spec(spec)
try:spec.loader.exec_module(bundle)
except FileNotFoundError:bundle=None

REQUIRED=['traffic-operator.py','nginx-traffic.py','nginx-loading.py','traffic-diagnostics.py','traffic-runtime.py','traffic-diagnostics.service','traffic-diagnostics.timer','traffic-logrotate.conf','THIRD_PARTY_NOTICES.txt','goaccess-BUILD.md']

def elf(machine=62,osabi=0):
 data=bytearray(64);data[:4]=b'\x7fELF';data[4]=2;data[5]=1;data[6]=1;data[7]=osabi
 struct.pack_into('<HHI',data,16,2,machine,1)
 return bytes(data)

class BundleTests(unittest.TestCase):
 def setUp(self):
  self.assertIsNotNone(bundle,'offline builder must exist')
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=Path(self.tmp.name);self.sources=self.root/'source';self.sources.mkdir()
  for name in REQUIRED:(self.sources/name).write_text('# fixture '+name+'\n')
  self.output=self.root/'traffic.tar.gz';self.notice=self.root/'LICENSES';self.notice.write_text('GoAccess MIT; ncurses; musl notices')
 def read(self):
  with tarfile.open(str(self.output),'r:gz') as archive:
   self.assertTrue(all('/' not in m.name and m.isfile() for m in archive.getmembers()))
   return {m.name:archive.extractfile(m).read() for m in archive.getmembers()}
 def test_manifest_and_checksums_are_complete(self):
  result=bundle.build_bundle(self.sources,self.output)
  members=self.read();manifest=json.loads(members['manifest.json'])
  self.assertEqual(manifest['schemaVersion'],1);self.assertFalse(manifest['goaccess']['included'])
  self.assertEqual(set(manifest['files']),set(REQUIRED))
  checks=dict(line.split('  ',1)[::-1] for line in members['SHA256SUMS'].decode().splitlines())
  self.assertEqual(set(checks),set(REQUIRED)|{'manifest.json'})
  for name,digest in manifest['files'].items():self.assertEqual(hashlib.sha256(members[name]).hexdigest(),digest)
  self.assertEqual(result['sha256'],hashlib.sha256(self.output.read_bytes()).hexdigest())
 def test_reproducible_bytes_ignore_source_timestamps(self):
  bundle.build_bundle(self.sources,self.output);first=self.output.read_bytes()
  for p in self.sources.iterdir():os.utime(str(p),(1000000000,1000000000))
  other=self.root/'different-name.tar.gz';bundle.build_bundle(self.sources,other)
  self.assertEqual(first,other.read_bytes())
  with tarfile.open(str(other),'r:gz') as archive:
   for member in archive.getmembers():
    self.assertEqual(member.mtime,0);self.assertEqual((member.uid,member.gid),(0,0))
    self.assertEqual(member.mode,0o755 if member.name.endswith('.py') or member.name=='goaccess' else 0o644)
 def test_existing_output_requires_explicit_replace(self):
  self.output.write_bytes(b'keep')
  with self.assertRaises(ValueError):bundle.build_bundle(self.sources,self.output)
  self.assertEqual(self.output.read_bytes(),b'keep')
  bundle.build_bundle(self.sources,self.output,replace=True);self.assertTrue(self.read())
 def test_binary_requires_matching_sha_and_elf_target(self):
  binary=self.root/'goaccess';binary.write_bytes(elf());digest=hashlib.sha256(binary.read_bytes()).hexdigest()
  with self.assertRaises(ValueError):bundle.build_bundle(self.sources,self.output,goaccess=binary)
  with self.assertRaises(ValueError):bundle.build_bundle(self.sources,self.output,goaccess=binary,goaccess_sha256='0'*64)
  bundle.build_bundle(self.sources,self.output,goaccess=binary,goaccess_sha256=digest,goaccess_notices=self.notice)
  manifest=json.loads(self.read()['manifest.json']);self.assertEqual(manifest['goaccess']['sha256'],digest);self.assertEqual(manifest['goaccess']['versionRequired'],'1.12')
 def test_reject_wrong_architecture_or_non_linux_abi(self):
  binary=self.root/'goaccess'
  for content in [b'MachO',elf(machine=183),elf(osabi=9)]:
   binary.write_bytes(content)
   with self.assertRaises(ValueError):bundle.build_bundle(self.sources,self.output,goaccess=binary,goaccess_sha256=hashlib.sha256(content).hexdigest())
 def test_reject_source_and_binary_symlinks(self):
  source=self.sources/REQUIRED[0];source.unlink();source.symlink_to(self.sources/REQUIRED[1])
  with self.assertRaises(ValueError):bundle.build_bundle(self.sources,self.output)
  source.unlink();source.write_text('fixed')
  binary=self.root/'goaccess';real=self.root/'real';real.write_bytes(elf());binary.symlink_to(real)
  with self.assertRaises(ValueError):bundle.build_bundle(self.sources,self.output,goaccess=binary,goaccess_sha256=hashlib.sha256(real.read_bytes()).hexdigest())
 def test_verify_detects_tamper_and_unknown_files(self):
  bundle.build_bundle(self.sources,self.output);members=self.read();unpacked=self.root/'unpacked';unpacked.mkdir()
  for name,data in members.items():(unpacked/name).write_bytes(data)
  self.assertEqual(bundle.verify_bundle(unpacked)['schemaVersion'],1)
  (unpacked/REQUIRED[0]).write_text('tampered')
  with self.assertRaises(ValueError):bundle.verify_bundle(unpacked)
  (unpacked/REQUIRED[0]).write_bytes(members[REQUIRED[0]]);(unpacked/'unexpected').write_text('foreign')
  with self.assertRaises(ValueError):bundle.verify_bundle(unpacked)
 def test_binary_bundle_includes_redistribution_notices(self):
  binary=self.root/'goaccess';binary.write_bytes(elf());notice=self.root/'LICENSES';notice.write_text('GoAccess MIT; ncurses; musl notices')
  bundle.build_bundle(self.sources,self.output,goaccess=binary,goaccess_sha256=hashlib.sha256(binary.read_bytes()).hexdigest(),goaccess_notices=notice)
  members=self.read();manifest=json.loads(members['manifest.json']);self.assertIn('goaccess-LICENSES.txt',manifest['files']);self.assertEqual(manifest['goaccess']['noticesFilename'],'goaccess-LICENSES.txt')
 def test_missing_source_fails_without_partial_output(self):
  (self.sources/REQUIRED[0]).unlink()
  with self.assertRaises(ValueError):bundle.build_bundle(self.sources,self.output)
  self.assertFalse(self.output.exists())

if __name__=='__main__':unittest.main()
