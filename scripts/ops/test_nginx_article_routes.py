import http.client
import pathlib
import re
import subprocess
import tempfile
import time
import unittest
import uuid
from urllib.parse import quote


class ArticleRouteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            subprocess.run(
                ['docker', 'image', 'inspect', 'nginx:1.28-alpine'],
                check=True, capture_output=True, timeout=10,
            )
        except (OSError, subprocess.SubprocessError):
            raise unittest.SkipTest('Local Docker image nginx:1.28-alpine is unavailable')

        workspace = tempfile.TemporaryDirectory()
        cls.addClassCleanup(workspace.cleanup)
        root = pathlib.Path(workspace.name)
        cls.marker = root / '.public-route-documents'
        cls.marker.touch()
        files = {
            'index.html': 'Home shell',
            '404.html': 'Not-found document',
            'blog/index.html': 'Article list',
            'blog/202102.DoubleEntryBookkeeping/index.html': 'Pre-rendered article',
            'lab/caeloris/index.html': 'Standalone Lab page',
            'lab/小小冒险/index.html': 'Markdown Lab page',
            'photos/index.html': 'Photo gallery',
            'data/posts/202102.DoubleEntryBookkeeping.json': '{"title":"Article"}',
        }
        for relative, body in files.items():
            target = root / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(body)

        source = pathlib.Path(__file__).resolve().parents[2] / 'docs/nginx.conf.example'
        server = source.read_text().split('server {', 2)[2]
        server = re.sub(r'^  ssl_certificate(?:_key)? .*;\n', '', server, flags=re.MULTILINE)
        server = server.replace('listen 443 ssl http2;', 'listen 8080;')
        server = server.replace('root /srv/cirno11/current;', 'root /candidate;')
        (root / 'nginx.conf').write_text(
            'events {}\nhttp { include /etc/nginx/mime.types; absolute_redirect off; server {' + server + '}\n'
        )

        name = 'cirno11-article-routes-' + uuid.uuid4().hex
        subprocess.run([
            'docker', 'run', '--detach', '--name', name, '-p', '127.0.0.1::8080',
            '--mount', f'type=bind,source={root},target=/candidate,readonly',
            'nginx:1.28-alpine', 'nginx', '-c', '/candidate/nginx.conf', '-g', 'daemon off;',
        ], check=True, capture_output=True, timeout=20)
        cls.addClassCleanup(
            subprocess.run, ['docker', 'rm', '-f', name], capture_output=True, timeout=10,
        )
        output = subprocess.check_output(['docker', 'port', name, '8080/tcp'], text=True, timeout=10)
        cls.port = int(output.strip().rsplit(':', 1)[1])
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            try:
                if cls.get('/')[0] == 200:
                    return
            except OSError:
                pass
            time.sleep(0.1)
        logs = subprocess.check_output(['docker', 'logs', name], stderr=subprocess.STDOUT, text=True, timeout=5)
        raise RuntimeError(logs)

    @classmethod
    def get(cls, target):
        client = http.client.HTTPConnection('127.0.0.1', cls.port, timeout=3)
        try:
            client.request('GET', target)
            response = client.getresponse()
            return response.status, response.read().decode(), dict(response.getheaders())
        finally:
            client.close()

    def test_existing_article_and_archive_keep_their_generated_documents(self):
        route = '/blog/202102.DoubleEntryBookkeeping'
        status, _, headers = self.get(route + '?from=archive')
        self.assertEqual(status, 301)
        self.assertEqual(headers['Location'], route + '/?from=archive')
        self.assertEqual(self.get(route + '/?from=archive')[:2], (200, 'Pre-rendered article'))
        self.assertEqual(self.get('/blog/')[:2], (200, 'Article list'))

    def test_missing_articles_return_the_not_found_document_and_status(self):
        for route in ('/blog/unavailable', '/blog/unavailable/?from=archive', '/blog/subdir/unavailable'):
            with self.subTest(route=route):
                status, body, headers = self.get(route)
                self.assertEqual((status, body), (404, 'Not-found document'))
                self.assertEqual(headers['Cache-Control'], 'no-cache')

    def test_existing_spa_static_and_payload_routes_keep_their_contract(self):
        self.assertEqual(self.get('/plusplus7_admin_portal')[:2], (200, 'Home shell'))
        self.assertEqual(self.get('/plusplus7_admin_portal/')[:2], (200, 'Home shell'))
        self.assertEqual(self.get('/lab/caeloris/')[:2], (200, 'Standalone Lab page'))
        self.assertEqual(self.get('/lab/' + quote('小小冒险') + '/')[:2], (200, 'Markdown Lab page'))
        self.assertEqual(self.get('/photos/?photo=example')[:2], (200, 'Photo gallery'))
        self.assertEqual(self.get('/data/posts/202102.DoubleEntryBookkeeping.json')[0], 200)
        self.assertEqual(self.get('/data/posts/unavailable.json')[0], 404)

    def test_missing_non_article_pages_return_the_not_found_document_and_status(self):
        for route in ('/unavailable', '/lab/unavailable/', '/lab/' + quote('未公开实验')):
            with self.subTest(route=route):
                status, body, headers = self.get(route)
                self.assertEqual((status, body), (404, 'Not-found document'))
                self.assertEqual(headers['Cache-Control'], 'no-cache')
        self.assertEqual(self.get('/.public-route-documents')[0], 404)

    def test_older_release_keeps_the_lab_shell_fallback(self):
        self.marker.unlink()
        self.addCleanup(self.marker.touch)
        route = '/lab/legacy-markdown?from=lab'
        deadline = time.monotonic() + 3
        # Docker Desktop propagates host filesystem changes asynchronously.
        result = self.get(route)
        while result[0] == 404 and time.monotonic() < deadline:
            time.sleep(0.05)
            result = self.get(route)
        self.assertEqual(result[:2], (200, 'Home shell'))
        self.assertEqual(self.get('/blog/unavailable')[:2], (404, 'Not-found document'))
