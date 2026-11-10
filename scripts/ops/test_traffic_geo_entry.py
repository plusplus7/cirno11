import hashlib,importlib.util,io,json,os,tempfile,types,unittest
from pathlib import Path
ENTRY=Path(__file__).with_name('traffic-geo-entry.py')
class Console(io.StringIO):
 def isatty(self):return True
 def readline(self,*_):return 'NO\n'
class EntryTests(unittest.TestCase):
 def setUp(self):
  self.assertTrue(ENTRY.exists(),'one-entry wrapper missing');s=importlib.util.spec_from_file_location('root_entry',ENTRY);self.m=importlib.util.module_from_spec(s);s.loader.exec_module(self.m);self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.base=Path(self.tmp.name).resolve();self.root=self.base/'private';self.source=self.base/'source.py';self.source.write_bytes(b'VALUE=7\nif __name__=="__main__":raise RuntimeError("must not execute main")\n');self.expected=hashlib.sha256(self.source.read_bytes()).hexdigest()
 def test_helper_copied_authenticated_private_before_exact_bytes_load(self):
  m=self.m.prepare_operator(self.root,self.source,self.expected,os.getuid(),os.getuid(),self.base)
  self.assertEqual(m.VALUE,7);self.assertEqual(Path(m.__file__).stat().st_mode&0o777,0o600);self.assertEqual(self.root.stat().st_mode&0o777,0o700)
 def test_wrong_sha_never_executes_or_creates_private_helper(self):
  with self.assertRaises(self.m.EntryError):self.m.prepare_operator(self.root,self.source,'0'*64,os.getuid(),os.getuid(),self.base)
  self.assertFalse(self.root.exists())
 def test_source_symlink_and_changed_cached_helper_are_rejected(self):
  link=self.base/'link';link.symlink_to(self.source)
  with self.assertRaises(self.m.EntryError):self.m.prepare_operator(self.root,link,self.expected,os.getuid(),os.getuid(),self.base)
  self.m.prepare_operator(self.root,self.source,self.expected,os.getuid(),os.getuid(),self.base);(self.root/'traffic-geo-operator.py').write_text('raise RuntimeError("bad cache")')
  with self.assertRaises(self.m.EntryError):self.m.prepare_operator(self.root,self.source,self.expected,os.getuid(),os.getuid(),self.base)
 def test_rollback_dispatch_skips_preflight_and_never_starts_or_enables(self):
  calls=[]
  op=types.SimpleNamespace(manifest_bundle=lambda *_:({},'approved'),authenticate_entry=lambda *_:True,rollback=lambda *_:calls.append('rollback') or {'rolledBack':True},__file__=str(self.source))
  result=self.m.dispatch(op,self.base,self.base/'review',object(),io.StringIO(),'rollback','approved');self.assertTrue(result['rolledBack']);self.assertEqual(calls,['rollback'])
 def test_false_verify_json_does_not_pass_even_without_process_error(self):
  op=types.SimpleNamespace(manifest_bundle=lambda *_:({},'approved'),authenticate_entry=lambda *_:True,verify=lambda *_:dict(configured=False,timerVerifiedDisabled=True,serviceVerifiedStopped=True),__file__=str(self.source))
  with self.assertRaises(self.m.EntryError):self.m.dispatch(op,self.base,self.base/'review',object(),io.StringIO(),'verify','approved')
 def test_manifest_anchor_is_checked_before_any_action(self):
  op=types.SimpleNamespace(manifest_bundle=lambda *_:({},'different'),__file__=str(self.source))
  with self.assertRaises(self.m.EntryError):self.m.dispatch(op,self.base,self.base/'review',object(),io.StringIO(),'rollback','approved')
if __name__=='__main__':unittest.main()
