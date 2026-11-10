"""Opt-in isolated native Linux nginx test. No privileged containers, host changes
or production access. Run: GUESTBOOK_DOCKER_TESTS=1 python3 -m unittest discover
-s scripts/ops -p test_guestbook_nginx.py
"""
import http.client
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import unittest
import uuid

OPS = Path(__file__).resolve().parent


def docker(*args):
    return subprocess.check_output(['docker'] + list(args), stderr=subprocess.STDOUT, universal_newlines=True).strip()


@unittest.skipUnless(os.environ.get('GUESTBOOK_DOCKER_TESTS') == '1', 'explicit isolated Docker opt-in required')
class NginxIngressTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        root = Path(cls.tmp.name)
        cls.names = ['guestbook-test-' + uuid.uuid4().hex[:12] for _ in range(2)]
        (root / 'upstream.py').write_text('''from http.server import BaseHTTPRequestHandler,HTTPServer
import json
class H(BaseHTTPRequestHandler):
 def do_GET(self):
  self.send_response(200); self.end_headers(); self.wfile.write(json.dumps({'path':self.path,'headers':dict(self.headers)}).encode())
 def log_message(self,*args): pass
HTTPServer(('127.0.0.1',4001),H).serve_forever()
''')
        config = '''events {}\nhttp {\ninclude /candidate/http.conf;
server { listen 8080; server_name main.test; include /candidate/server.conf;
location /api/ { return 200 "owner-unchanged"; }
location / { return 200 "article-readable"; }
}
server { listen 8080; server_name other.test; location / { return 200 "other-vhost-unchanged"; } }
}\n'''
        (root / 'nginx.conf').write_text(config)
        (root / 'http.conf').write_text((OPS / 'guestbook-nginx-http.conf').read_text())
        (root / 'server.conf').write_text((OPS / 'guestbook-nginx-server.conf').read_text())
        cls.root = root
        try:
            docker('run', '-d', '--name', cls.names[0], '-p', '127.0.0.1::8080', '--mount', 'type=bind,src={0},dst=/candidate,readonly'.format(root), 'python:3.11-slim', 'python', '/candidate/upstream.py')
            docker('run', '-d', '--name', cls.names[1], '--network', 'container:' + cls.names[0], '--mount', 'type=bind,src={0},dst=/candidate,readonly'.format(root), 'nginx:1.28-alpine', 'nginx', '-c', '/candidate/nginx.conf', '-g', 'daemon off;')
            cls.port = int(docker('port', cls.names[0], '8080/tcp').rsplit(':', 1)[1])
            for _ in range(50):
                try:
                    if cls.request('/api/guestbook/threads')[0] == 200:
                        break
                except OSError:
                    pass
                time.sleep(.1)
            else:
                raise RuntimeError('isolated nginx did not start')
        except Exception:
            cls.tearDownClass()
            raise

    @classmethod
    def tearDownClass(cls):
        for name in reversed(cls.names):
            subprocess.run(['docker', 'rm', '-f', name], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        cls.tmp.cleanup()

    @classmethod
    def request(cls, path, method='GET', body=None, headers=None, host='main.test'):
        conn = http.client.HTTPConnection('127.0.0.1', cls.port, timeout=5)
        conn.request(method, path, body, dict({'Host': host}, **(headers or {})))
        response = conn.getresponse()
        result = response.status, dict(response.getheaders()), response.read().decode()
        conn.close()
        return result

    def test_body_above_16KiB_rejected_at_nginx(self):
        self.assertEqual(self.request('/api/guestbook/threads', 'POST', 'a' * 16385)[0], 413)

    def test_forged_forwarding_and_owner_credentials_are_removed(self):
        status, headers, body = self.request('/api/guestbook/threads', headers={'X-Forwarded-For': '203.0.113.99', 'X-Real-IP': '203.0.113.99', 'Forwarded': 'for=203.0.113.99', 'Authorization': 'Bearer cannot-forward', 'Cookie': 'owner=cannot-forward'})
        self.assertEqual(status, 200)
        seen = {key.lower(): value for key, value in json.loads(body)['headers'].items()}
        self.assertNotEqual(seen['x-forwarded-for'], '203.0.113.99')
        self.assertEqual(seen['x-forwarded-for'], seen['x-real-ip'])
        for name in ['forwarded', 'authorization', 'cookie']:
            self.assertNotIn(name, seen)
        self.assertIn('no-store', headers['Cache-Control'])

    def test_private_namespace_never_reaches_upstream(self):
        for path in ['/internal/guestbook', '/internal/guestbook/settings', '/internal%2fguestbook/settings', '/api/guestbook/../../internal/guestbook/settings']:
            with self.subTest(path=path):
                self.assertEqual(self.request(path)[0], 404)

    def test_other_vhost_owner_api_and_article_unchanged(self):
        self.assertEqual(self.request('/api/session')[2], 'owner-unchanged')
        self.assertEqual(self.request('/blog/article')[2], 'article-readable')
        self.assertEqual(self.request('/api/guestbook/threads', host='other.test')[2], 'other-vhost-unchanged')

    def test_z_ingress_throttle_has_retry_guidance(self):
        responses = [self.request('/api/guestbook/threads') for _ in range(15)]
        limited = [response for response in responses if response[0] == 429]
        self.assertTrue(limited)
        self.assertEqual(limited[0][1].get('Retry-After'), '60')
        self.assertIn('no-store', limited[0][1].get('Cache-Control', ''))
        self.assertEqual(self.request('/blog/article')[0], 200)

    def test_listener_not_published_and_binds_loopback(self):
        ports = json.loads(docker('inspect', self.names[0]))[0]['NetworkSettings']['Ports']
        self.assertNotIn('4001/tcp', ports)
        # In the same network namespace, container-IP access to 4001 must fail.
        output = docker('exec', self.names[0], 'python', '-c', "import socket; s=socket.socket(); s.settimeout(2); ip=socket.gethostbyname(socket.gethostname()); print(s.connect_ex((ip,4001)))")
        self.assertNotEqual(output, '0')


if __name__ == '__main__':
    unittest.main()
