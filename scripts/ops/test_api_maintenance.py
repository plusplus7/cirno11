"""Exercise real SIGSTOP/CONT against a disposable child, with mocked network/systemd."""
import json
import os
import pathlib
import subprocess
import tempfile
import unittest

HELPER = pathlib.Path(__file__).with_name('api-maintenance.sh').resolve()
NODE = subprocess.check_output(['sh','-c','command -v node'],universal_newlines=True).strip()

class ApiMaintenanceTests(unittest.TestCase):
 def exercise(self, pending=False, public=503, busy=False, existing=False, reopen=200):
  with tempfile.TemporaryDirectory() as folder:
   root=pathlib.Path(folder);(root/'app').mkdir();(root/'releases/.publish').mkdir(parents=True)
   (root/'releases/.publish/state.json').write_text(json.dumps({'job':{'state':'pending' if pending else 'succeeded'}}))
   if existing:(root/'.api-maintenance').write_text('another-operator')
   child=subprocess.Popen(['sleep','60'],cwd=root/'app')
   try:
    script='''set -euo pipefail
loading_root=$1; loading_runtime=$2; loading_id=test
source "$3"
curl() { case "$*" in *127.0.0.1*) return 0;; *) if test -e "$loading_guard_file"; then printf '%s' "$PUBLIC"; else printf '%s' "$REOPEN"; fi;; esac; }
systemctl() { case "$*" in *MainPID*) echo "$CHILD";; *WatchdogUSec*) echo 0;; *RuntimeMaxUSec*) echo infinity;; esac; }
ss() { if test "$BUSY" = yes; then echo occupied; fi; }
sleep() { command sleep 0.01; }
seq() { printf '1\\n2\\n'; }
cleanup() { code=$?; trap - EXIT; loading_resume_frozen; if test "$loading_guard_owned" = 1; then loading_guard_end; fi; exit "$code"; }
trap cleanup EXIT
loading_guard_begin
awk '$1=="State:" {exit $2!="T"}' "/proc/$CHILD/status"
'''
    env=dict(os.environ,CHILD=str(child.pid),PUBLIC=str(public),BUSY='yes' if busy else 'no',REOPEN=str(reopen))
    result=subprocess.run(['bash','-c',script,'test',folder,NODE,str(HELPER)],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,universal_newlines=True)
    state=pathlib.Path('/proc/{}/status'.format(child.pid))
    # macOS test hosts lack /proc; this integration test is Linux-only.
    if existing:self.assertEqual((root/'.api-maintenance').read_text(),'another-operator')
    elif reopen!=200:self.assertTrue((root/'.api-maintenance').exists())
    else:self.assertFalse((root/'.api-maintenance').exists())
    self.assertIsNone(child.poll())
    return result
   finally:
    child.send_signal(18) # SIGCONT, also recover if the test itself fails.
    child.terminate();child.wait(timeout=5)
 @unittest.skipUnless(pathlib.Path('/proc/self/status').exists(),'Linux /proc integration required')
 def test_quiescent_process_stops_and_resumes(self):
  result=self.exercise();self.assertEqual(result.returncode,0,result.stdout+result.stderr)
 @unittest.skipUnless(pathlib.Path('/proc/self/status').exists(),'Linux /proc integration required')
 def test_pending_publish_refuses_and_resumes(self):self.assertNotEqual(self.exercise(pending=True).returncode,0)
 @unittest.skipUnless(pathlib.Path('/proc/self/status').exists(),'Linux /proc integration required')
 def test_existing_sockets_refuse(self):self.assertNotEqual(self.exercise(busy=True).returncode,0)
 @unittest.skipUnless(pathlib.Path('/proc/self/status').exists(),'Linux /proc integration required')
 def test_other_operator_guard_never_removed(self):self.assertNotEqual(self.exercise(existing=True).returncode,0)
 @unittest.skipUnless(pathlib.Path('/proc/self/status').exists(),'Linux /proc integration required')
 def test_public_ingress_failure_refuses(self):self.assertNotEqual(self.exercise(public=200).returncode,0)

 @unittest.skipUnless(pathlib.Path('/proc/self/status').exists(),'Linux /proc integration required')
 def test_failed_reopening_restores_guard(self):self.assertNotEqual(self.exercise(reopen=502).returncode,0)

if __name__=='__main__':unittest.main()
