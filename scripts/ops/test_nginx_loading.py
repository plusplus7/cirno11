import importlib.util
import pathlib
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('nginx_loading', pathlib.Path(__file__).with_name('nginx-loading.py'))
ops = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ops)

FIXTURE = '''user nginx;
events { worker_connections 1024; }
http {
 gzip on;
 gzip_types text/css application/javascript;
 ssl_certificate /example/fullchain.pem;
 ssl_certificate_key /example/privkey.pem;
 server { listen 80; server_name _; return 301 https://$host$request_uri; }
 server {
  listen 443 ssl;
  server_name plusplus7.com;
  client_max_body_size 100m;
  add_header Strict-Transport-Security "max-age=86400" always;
  root /var/www/cirno11/current;
  location /api/ {
   proxy_pass http://127.0.0.1:4000/api/;
   proxy_set_header Host $host;
  }
  location /media/ { alias /var/www/cirno11/media/; access_log off; try_files $uri =404; }
  location /static/ { try_files $uri =404; expires 1y; add_header Cache-Control "public, immutable"; add_header Strict-Transport-Security "max-age=86400" always; }
  location / { try_files $uri $uri/ /index.html; }
 }
 # This unrelated site, comments and quoted braces must remain byte-for-byte unchanged.
 server { listen 443 ssl; server_name kyrin.plusplus7.com; location / { return 200 "{unrelated}"; } }
 server { listen 42376 ssl; server_name plusplus7.com; location / { proxy_pass http://127.0.0.1:41376; } }
}
'''

class LoadingConfigTests(unittest.TestCase):
 def test_patches_only_primary_tls_site(self):
  new = ops.patch_config(FIXTURE)
  before, after = FIXTURE.split(' server {\n', 1)
  suffix = FIXTURE[FIXTURE.index(' # This unrelated'):]
  self.assertTrue(new.startswith(before))
  self.assertTrue(new.endswith(suffix))
  self.assertIn('listen 443 ssl http2;', new)
  self.assertIn('listen 42376 ssl;', new)
  self.assertIn('client_max_body_size 100m;', new)
  self.assertIn('proxy_pass http://127.0.0.1:4000/api/;', new)
  self.assertIn('alias /var/www/cirno11/media/;', new)
  self.assertIn('gzip on;', new)
  self.assertIn('gzip_vary on;', new)
 def test_actual_sanitized_production_layout(self):
  original=(pathlib.Path(__file__).parent/'fixtures/nginx.production.sanitized.conf').read_text()
  target=ops.target_server(original,'plusplus7.com');changed=ops.patch_config(original)
  candidate=ops.target_server(changed,'plusplus7.com')
  self.assertEqual(original[:target.start],changed[:candidate.start])
  self.assertEqual(original[target.end:],changed[candidate.end:])
  self.assertEqual(ops.patch_config(changed),changed)
  self.assertIn('listen 443 ssl http2;',changed)
  self.assertIn('listen              42376 ssl;',changed)
 def test_private_and_mutable_policies(self):
  new = ops.patch_config(FIXTURE)
  self.assertIn('private, no-store', new)
  self.assertIn('proxy_hide_header Cache-Control;', new)
  self.assertIn('proxy_cache off;', new)
  self.assertIn('public, max-age=3600, must-revalidate', new)
  self.assertIn('Cache-Control "no-cache" always;', new)
  self.assertIn('location /data/', new)
  self.assertIn('location /generated/', new)
  self.assertIn('location ~*', new)
 def test_api_maintenance_guard_is_private_and_idempotent(self):
  new=ops.patch_config(FIXTURE)
  self.assertIn("if (-f /var/www/cirno11/.api-maintenance) { return 503; }",new)
  self.assertIn("open_file_cache off;",new)
  self.assertEqual(new.count("if (-f /var/www/cirno11/.api-maintenance)"),1)
  self.assertEqual(ops.patch_config(new),new)
 def test_idempotent(self):
  new=ops.patch_config(FIXTURE)
  self.assertEqual(ops.patch_config(new), new)
 def test_rejects_missing_or_ambiguous_site(self):
  with self.assertRaises(ValueError): ops.patch_config(FIXTURE.replace('server_name plusplus7.com;', 'server_name other.test;', 1))
  duplicated=FIXTURE.replace(' # This unrelated',FIXTURE[FIXTURE.index(' server {\n'):FIXTURE.index(' # This unrelated')]+' # This unrelated')
  with self.assertRaises(ValueError): ops.patch_config(duplicated)
 def test_requires_complete_original_locations(self):
  with self.assertRaises(ValueError): ops.patch_config(FIXTURE.replace('location /media/','location /different/'))
 def test_validation_failure_never_replaces_live_config(self):
  with tempfile.TemporaryDirectory() as root:
   source=pathlib.Path(root)/'nginx.conf'; source.write_text(FIXTURE)
   def fail(_): raise RuntimeError('syntax failed')
   with self.assertRaises(RuntimeError):ops.apply_config(source,pathlib.Path(root)/'backup',ops.sha(FIXTURE),ops.sha(ops.patch_config(FIXTURE)),runner=fail)
   self.assertEqual(source.read_text(),FIXTURE)
 def test_reload_failure_restores_previous_config(self):
  with tempfile.TemporaryDirectory() as root:
   source=pathlib.Path(root)/'nginx.conf';source.write_text(FIXTURE);calls=[]
   def runner(cmd):
    calls.append(cmd)
    if len(calls)==2:raise RuntimeError('reload failed')
   with self.assertRaises(RuntimeError):ops.apply_config(source,pathlib.Path(root)/'backup',ops.sha(FIXTURE),ops.sha(ops.patch_config(FIXTURE)),runner=runner)
   self.assertEqual(source.read_text(),FIXTURE)
   self.assertEqual(len(calls),4)
 def test_apply_and_rollback_preserve_verified_files(self):
  with tempfile.TemporaryDirectory() as root:
   source=pathlib.Path(root)/'nginx.conf';source.write_text(FIXTURE);backup=pathlib.Path(root)/'backup';calls=[]
   ops.apply_config(source,backup,ops.sha(FIXTURE),ops.sha(ops.patch_config(FIXTURE)),runner=lambda cmd:calls.append(cmd))
   self.assertEqual(source.read_text(),ops.patch_config(FIXTURE))
   ops.rollback_config(source,backup,runner=lambda cmd:calls.append(cmd))
   self.assertEqual(source.read_text(),FIXTURE)
   self.assertEqual(len(calls),4)
 def test_drift_rejected_before_any_mutation(self):
  with tempfile.TemporaryDirectory() as root:
   source=pathlib.Path(root)/'nginx.conf';source.write_text(FIXTURE)
   with self.assertRaises(ValueError):ops.apply_config(source,pathlib.Path(root)/'backup','wrong','wrong',runner=lambda _:None)
   self.assertFalse((pathlib.Path(root)/'backup').exists())

if __name__=='__main__':unittest.main()
