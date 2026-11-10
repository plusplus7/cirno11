import importlib.util
import pathlib
import tempfile
import unittest
import os
import subprocess
import json
import http.client
import ssl
import time
import shutil

HERE=pathlib.Path(__file__).parent
spec=importlib.util.spec_from_file_location('traffic',HERE/'nginx-traffic.py')
ops=importlib.util.module_from_spec(spec)

class TrafficNginxTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls): spec.loader.exec_module(ops)
 def original(self): return (HERE/'fixtures/nginx.production.sanitized.conf').read_text()
 def test_preserves_other_listeners_and_media_and_global_logging(self):
  old=self.original();new=ops.patch_config(old)
  a=ops.base.target_server(old,'plusplus7.com');b=ops.base.target_server(new,'plusplus7.com')
  self.assertEqual(old[a.end:],new[b.end:])
  self.assertIn('access_log off;',new[b.start:b.end])
  self.assertEqual(new.count('access_log /var/log/nginx/cirno11-access.log cirno11_traffic if=$cirno11_loggable;'),1)
  self.assertIn('access_log  /var/log/nginx/access.log  main;',new)
 def test_idempotent_original_path_no_query_no_forwarding_headers(self):
  new=ops.patch_config(self.original())
  self.assertEqual(ops.patch_config(new),new)
  self.assertIn('map $request_uri $cirno11_path',new)
  self.assertIn('~^([^?]*) $1;',new)
  block=new[new.index(ops.BEGIN):new.index(ops.END)]
  self.assertIn('escape=json',block)
  self.assertIn('$remote_addr',block)
  self.assertNotIn('$http_x_forwarded_for',block)
  self.assertNotIn('$http_referer',block)
  self.assertIn('~^/api/traffic-diagnostics(?:/|$) 0;',block)
  self.assertIn('$request_time',block)
 def test_conflicting_location_logging_fails_closed(self):
  old=self.original().replace('location /static/ {','location /static/ { access_log /another.log;')
  with self.assertRaises(ValueError):ops.patch_config(old)
 def test_missing_media_exclusion_fails_closed(self):
  with self.assertRaises(ValueError):ops.patch_config(self.original().replace('access_log off;',''))
 def test_drift_and_failed_validation_leave_live_bytes(self):
  with tempfile.TemporaryDirectory() as root:
   source=pathlib.Path(root)/'nginx.conf';source.write_text(self.original());backup=pathlib.Path(root)/'backup'
   with self.assertRaises(ValueError):ops.apply_config(source,backup,'wrong','wrong',runner=lambda _:None)
   self.assertFalse(backup.exists())
   def fail(_):raise RuntimeError('validation')
   with self.assertRaises(RuntimeError):ops.apply_config(source,backup,ops.base.sha(self.original()),ops.base.sha(ops.patch_config(self.original())),runner=fail)
   self.assertEqual(source.read_text(),self.original())
 def test_legacy_rotation_only_rewrites_known_global_selector(self):
  old='/var/log/nginx/*log {\n daily\n rotate 10\n}\n'
  new=ops.patch_rotation(old)
  self.assertIn('/var/log/nginx/access.log /var/log/nginx/error.log {',new)
  self.assertEqual(ops.patch_rotation(new),new)
  with self.assertRaises(ValueError):ops.patch_rotation('unknown selector {}')

@unittest.skipUnless(os.environ.get('TRAFFIC_NGINX_INTEGRATION')=='1','requires isolated Linux root with nginx/logrotate/acl')
class RealNginxTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  if os.environ.get('TRAFFIC_NGINX_DEDICATED_CONTAINER')!='1' or not pathlib.Path('/.dockerenv').is_file():raise unittest.SkipTest('requires a dedicated disposable nonprivileged container')
 def test_request_boundary_escape_original_path_ipv6_and_rotation_acl(self):
  spec.loader.exec_module(ops)
  with tempfile.TemporaryDirectory() as tmp:
   root=pathlib.Path(tmp);root.chmod(0o755)
   (root/'index.html').write_text('test');(root/'index.html').chmod(0o644)
   subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-keyout',str(root/'key.pem'),'-out',str(root/'cert.pem'),'-subj','/CN=plusplus7.com','-days','1'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
   config=f"""user nginx;
worker_processes 1;
pid {root}/nginx.pid;
error_log {root}/error.log;
events {{ worker_connections 64; }}
http {{
 access_log {root}/global.log combined;
 server {{ listen 127.0.0.1:8080; return 301 https://$host$request_uri; }}
 server {{ listen 127.0.0.1:8081; return 200 'other'; }}
 server {{
  listen 127.0.0.1:443 ssl;
  listen [::1]:443 ssl;
  server_name plusplus7.com;
  ssl_certificate {root}/cert.pem;
  ssl_certificate_key {root}/key.pem;
  root {root};
  location /media/ {{ access_log off; return 200 'media'; }}
  location / {{ try_files $uri /index.html; }}
 }}
}}
"""
   installed=pathlib.Path('/usr/local/libexec/cirno11');installed.mkdir(parents=True,exist_ok=True);installed.chmod(0o755)
   shutil.copyfile(HERE/'traffic-operator.py',installed/'traffic-operator.py');(installed/'traffic-operator.py').chmod(0o755)
   if not pathlib.Path('/usr/bin/python3').exists():pathlib.Path('/usr/bin/python3').symlink_to(shutil.which('python3'))
   logfile=pathlib.Path('/var/log/nginx/cirno11-access.log');logfile.parent.mkdir(parents=True,exist_ok=True)
   subprocess.run(['chown','nginx:root',str(logfile.parent)],check=True);logfile.parent.chmod(0o770)
   if logfile.exists() or logfile.is_symlink():logfile.unlink()
   helper_spec=importlib.util.spec_from_file_location('operator_acl',installed/'traffic-operator.py');helper=importlib.util.module_from_spec(helper_spec);helper_spec.loader.exec_module(helper)
   directory=os.open(str(logfile.parent),os.O_RDONLY|os.O_DIRECTORY);old_umask=os.umask(0o077)
   try:
    users=helper.identities();fd=helper.open_log(directory,logfile.name,users['nginx'].pw_uid,users['nginxGroup'].gr_gid,create=True)
    self.assertEqual(os.fstat(fd).st_mode&0o777,0o640);os.close(fd)
   finally:os.umask(old_umask);os.close(directory)
   helper.manage_log_acls(helper.Layout(),users,helper.command)
   changed=ops.patch_config(config)
   (root/'nginx.conf').write_text(changed)
   subprocess.run(['nginx','-t','-c',str(root/'nginx.conf')],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
   subprocess.run(['nginx','-c',str(root/'nginx.conf')],check=True)
   def request(host,path,port=443):
    conn=http.client.HTTPSConnection(host,port,context=ssl._create_unverified_context()) if port==443 else http.client.HTTPConnection(host,port)
    conn.request('GET',path,headers={'Host':'plusplus7.com','X-Forwarded-For':'203.0.113.99','User-Agent':'quote" backslash\\ <script>'})
    result=conn.getresponse();result.read();conn.close();return result.status
   try:
    self.assertEqual(request('127.0.0.1','/article/path?sig=SECRET'),200)
    self.assertEqual(request('::1','/ipv6?secret=SECRET'),200)
    request('127.0.0.1','/media/photo');request('127.0.0.1','/api/traffic-diagnostics?x=SECRET');request('127.0.0.1','/api/traffic-diagnostics/child')
    request('127.0.0.1','/redirect',8080);request('127.0.0.1','/other',8081)
    rows=[json.loads(line) for line in logfile.read_text().splitlines()]
    self.assertEqual([r['path'] for r in rows],['/article/path','/ipv6'])
    self.assertEqual([r['ip'] for r in rows],['127.0.0.1','::1'])
    self.assertEqual(rows[0]['ua'],'quote" backslash\\ <script>')
    self.assertNotIn('SECRET',logfile.read_text())
    self.assertEqual(len((root/'global.log').read_text().splitlines()),2)
    subprocess.run(['chown','nginx:nginx',str(logfile)],check=True)
    os.chmod(str(logfile),0o640)
    rotation=(HERE/'traffic-logrotate.conf').read_text().replace('/var/log/nginx/cirno11-access.log',str(logfile)).replace('/run/nginx.pid',str(root/'nginx.pid'))
    (root/'rotate.conf').write_text(rotation)
    subprocess.run(['logrotate','--force','--state',str(root/'rotate.state'),str(root/'rotate.conf')],check=True)
    request('127.0.0.1','/after-rotation');time.sleep(0.1)
    result=subprocess.run(['runuser','-u','admin','--','cat',str(logfile)],check=True,stdout=subprocess.PIPE)
    self.assertEqual(json.loads(result.stdout)['path'],'/after-rotation')
    archives=list(logfile.parent.glob('cirno11-access.log-*.gz'))
    self.assertTrue(archives)
    subprocess.run(['runuser','-u','admin','--','cat',str(archives[0])],check=True,stdout=subprocess.DEVNULL)
    self.assertEqual(os.stat(str(logfile)).st_mode & 7,0)
    outside=root/'outside-secret';outside.write_text('private');outside.chmod(0o600)
    trap=logfile.parent/'cirno11-access.log-20990101.gz';trap.symlink_to(outside)
    denied_helper=subprocess.run(['/usr/bin/python3',str(installed/'traffic-operator.py'),'log-acl'],stdout=subprocess.PIPE)
    self.assertNotEqual(denied_helper.returncode,0);self.assertEqual(outside.stat().st_mode&0o777,0o600)
    self.assertNotEqual(subprocess.run(['runuser','-u','admin','--','test','-r',str(outside)]).returncode,0);trap.unlink()
    masked=root/'masked-acl';masked.write_text('fixture');masked.chmod(0o640)
    subprocess.run(['setfacl','-m','u:2000:rw-,m::r--',str(masked)],check=True)
    fd=os.open(str(masked),os.O_RDONLY)
    try:
     helper.set_admin_acl(fd,users['admin'].pw_uid,'r--',helper.command)
     acl=subprocess.check_output(['getfacl','--numeric',str(masked)],stderr=subprocess.DEVNULL).decode()
     self.assertIn('mask::r--',acl);self.assertIn('user:2000:rw-',acl);self.assertIn('#effective:r--',acl)
     with self.assertRaisesRegex(helper.OperatorError,'acl-mask-insufficient'):helper.set_admin_acl(fd,users['admin'].pw_uid,'r-x',helper.command)
     self.assertEqual(acl,subprocess.check_output(['getfacl','--numeric',str(masked)],stderr=subprocess.DEVNULL).decode())
    finally:os.close(fd)

   finally:
    subprocess.run(['nginx','-c',str(root/'nginx.conf'),'-s','quit'],check=True)

if __name__=='__main__':unittest.main()
