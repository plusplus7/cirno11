#!/usr/bin/env python3
"""Prepare/apply/rollback the reviewed primary-vhost loading policy (Python >=3.6)."""
import argparse
import hashlib
import json
import os
import pathlib
import re
import shlex
import shutil
import subprocess
import tempfile

BEGIN = '# BEGIN CIRNO11 LOADING POLICY'
END = '# END CIRNO11 LOADING POLICY'
HASHED = r'^/generated/(images/home-entry-[0-9a-f]{10}(-[0-9]+)?\.(avif|webp|jpg)|carriage/photos/[0-9a-f]{64}\.webp|covers/[0-9a-f]{20}-[0-9]+\.(avif|webp|jpg))$'

class Block:
    def __init__(self, start=0, brace=-1, header='', parent=None):
        self.start, self.brace, self.header, self.parent = start, brace, header, parent
        self.end = None
        self.directives, self.children = [], []

def parse(text):
    root = Block(); root.end = len(text)
    stack, start, quote, escaped, comment = [root], None, None, False, False
    for i, c in enumerate(text):
        if comment:
            if c == '\n': comment = False
            continue
        if escaped: escaped = False; continue
        if c == '\\': escaped = True; continue
        if quote:
            if c == quote: quote = None
            continue
        if c == '#': comment = True; continue
        if c in ['"', "'"]:
            if start is None: start = i
            quote = c; continue
        if c.isspace(): continue
        if c == '{':
            if start is None: raise ValueError('Unexpected opening brace')
            node = Block(start, i, text[start:i].strip(), stack[-1]); stack[-1].children.append(node)
            stack.append(node); start = None
        elif c == '}':
            if len(stack) == 1 or start is not None: raise ValueError('Unexpected closing brace')
            stack.pop().end = i + 1
        elif c == ';':
            if start is None: raise ValueError('Empty directive')
            stack[-1].directives.append((start, i + 1, text[start:i].strip())); start = None
        elif start is None: start = i
    if len(stack) != 1 or quote or start is not None: raise ValueError('Incomplete configuration')
    return root

def descendants(root):
    for node in root.children:
        yield node
        for child in descendants(node): yield child

def words(value): return shlex.split(value, comments=True)
def sha(text): return hashlib.sha256(text.encode('utf8')).hexdigest()

def target_server(text, hostname):
    found = []
    for node in descendants(parse(text)):
        if node.header != 'server': continue
        names = [words(d)[1:] for _, _, d in node.directives if words(d)[:1] == ['server_name']]
        listens = [words(d)[1:] for _, _, d in node.directives if words(d)[:1] == ['listen']]
        if any(hostname in n for n in names) and any(n and (n[0] == '443' or n[0].endswith(':443')) and 'ssl' in n for n in listens): found.append(node)
    if len(found) != 1: raise ValueError('Expected exactly one primary HTTPS server')
    return found[0]

def line_range(text, start, end):
    left = text.rfind('\n', 0, start) + 1
    right = text.find('\n', end)
    if right < 0: right = len(text)
    if not text[left:start].strip() and not text[end:right].strip(): return left, min(right + 1, len(text))
    while start > left and text[start-1] in ' \t': start -= 1
    return start, end

def rewrite_directives(text, node, remove, additions):
    ranges = [line_range(text, a, b) for a,b,d in node.directives if remove(words(d))]
    closing = node.end - 1
    indent = re.match(r' *', text[text.rfind('\n', 0, node.start)+1:node.start]).group(0) + '    '
    line_start = text.rfind('\n', 0, closing) + 1
    insertion = closing if text[line_start:closing].strip() else line_start
    patch = '\n' + '\n'.join(indent + d + ';' for d in additions) + '\n'
    edits = [(insertion, insertion, patch)] + [(a,b,'') for a,b in ranges]
    for a,b,value in sorted(edits, reverse=True): text = text[:a] + value + text[b:]
    return text

def patch_config(text, hostname='plusplus7.com'):
    original_target = target_server(text, hostname)
    original_prefix, original_suffix = text[:original_target.start], text[original_target.end:]
    work = text[original_target.start:original_target.end]
    # The managed generated/data locations are replaced as a unit on repeat runs.
    if BEGIN in work:
        left = work.rfind('\n', 0, work.index(BEGIN)) + 1
        right = work.index(END) + len(END)
        while right < len(work) and work[right] in ' \t': right += 1
        if right < len(work) and work[right] == '\n': right += 1
        work = work[:left] + work[right:]
    server = parse(work).children[0]
    headers = [d for _,_,d in server.directives if words(d)[:1] == ['add_header'] and words(d)[1:2] not in [['Cache-Control'],['Expires']]]
    listen_values = []
    for _,_,d in server.directives:
        w = words(d)
        if w[:1] == ['listen'] and (w[1] == '443' or w[1].endswith(':443')):
            listen_values.append(' '.join([x for x in w if x != 'http2'] + ['http2']))
    work = rewrite_directives(work, server, lambda w: w[:1] == ['gzip_vary'] or w[:1] == ['listen'] and (w[1] == '443' or w[1].endswith(':443')), listen_values + ['gzip_vary on'])
    policies = {
      '/api/': ['open_file_cache off', 'expires off', 'proxy_cache off', 'proxy_no_cache 1', 'proxy_cache_bypass 1', 'proxy_hide_header Cache-Control', 'proxy_hide_header Expires', 'add_header Cache-Control "private, no-store" always'],
      '/media/': ['expires off', 'add_header Cache-Control "public, max-age=3600, must-revalidate"'],
      '/static/': ['expires 1y', 'add_header Cache-Control "public, immutable"'],
      '/': ['expires off', 'add_header Cache-Control "no-cache" always'],
    }
    for location, additions in policies.items():
        server = parse(work).children[0]
        nodes = [n for n in server.children if words(n.header)[:1] == ['location'] and words(n.header)[-1:] == [location] and len(words(n.header)) in [2,3]]
        if len(nodes) != 1: raise ValueError('Expected exactly one location ' + location)
        node = nodes[0]
        if location == '/api/':
            guard = 'if (-f /var/www/cirno11/.api-maintenance)'
            for child in reversed(node.children):
                if child.header == guard:
                    a,b = line_range(work,child.start,child.end)
                    work = work[:a] + work[b:]
            server = parse(work).children[0]
            node = next(n for n in server.children if words(n.header)[-1:] == ['/api/'])
        existing_names = {words(d)[1] for _,_,d in node.directives if words(d)[:1] == ['add_header']}
        own_headers = {tuple(words(d)) for d in headers}
        existing_headers = {tuple(words(d)) for _,_,d in node.directives if words(d)[:1] == ['add_header']}
        local_headers = [d for d in headers if words(d)[1] not in existing_names or tuple(words(d)) in existing_headers]
        def remove(w):
            return tuple(w) in own_headers or w[:1] == ['expires'] or w[:2] == ['add_header','Cache-Control'] or location == '/api/' and (w[:1] in [['proxy_cache'],['proxy_no_cache'],['proxy_cache_bypass'],['open_file_cache']] or w[:1] == ['proxy_hide_header'] and w[1:] in [['Cache-Control'],['Expires']])
        work = rewrite_directives(work,node,remove,additions + local_headers)
        if location == '/api/':
            node = next(n for n in parse(work).children[0].children if words(n.header)[-1:] == ['/api/'])
            work = work[:node.brace+1] + '\n        if (-f /var/www/cirno11/.api-maintenance) { return 503; }\n' + work[node.brace+1:]
    indent = '    '
    def block(header, directives): return indent + header + ' {\n' + '\n'.join(indent*2+d+';' for d in directives) + '\n' + indent + '}'
    generated = [BEGIN,
      block('location ~* "' + HASHED + '"', ['try_files $uri =404','expires 1y','add_header Cache-Control "public, immutable"'] + headers),
      block('location /generated/', ['try_files $uri =404','expires off','add_header Cache-Control "no-cache" always'] + headers),
      block('location /data/', ['try_files $uri =404','expires off','add_header Cache-Control "no-cache" always'] + headers), END]
    work = work[:-1].rstrip() + '\n\n' + '\n'.join(generated) + '\n}'
    # Canonicalize only empty lines in the selected server for deterministic repeat plans.
    work = re.sub(r'\n[ \t]*\n+', '\n', work)
    return original_prefix + work + original_suffix

def command_runner(command):
    result = subprocess.run(command,stdout=subprocess.PIPE,stderr=subprocess.PIPE,universal_newlines=True)
    if result.returncode: raise RuntimeError('Command failed: ' + ' '.join(command) + '\n' + result.stdout + result.stderr)

def write_temp(source, text):
    info = source.stat()
    fd, filename = tempfile.mkstemp(prefix='.cirno11-loading-',suffix='.conf',dir=str(source.parent))
    with os.fdopen(fd,'w') as f: f.write(text);f.flush();os.fsync(f.fileno())
    os.chmod(filename,info.st_mode & 0o777)
    os.chown(filename,info.st_uid,info.st_gid)
    return pathlib.Path(filename)

def apply_config(source, backup, expected_source, expected_candidate, runner=command_runner, nginx='/usr/sbin/nginx', hostname='plusplus7.com'):
    source, backup = pathlib.Path(source).resolve(), pathlib.Path(backup).resolve()
    old = source.read_text(); new = patch_config(old,hostname)
    if sha(old) != expected_source or sha(new) != expected_candidate: raise ValueError('Configuration drift: review a fresh plan before applying')
    backup.mkdir(mode=0o700,parents=True,exist_ok=False)
    shutil.copy2(str(source),str(backup/'nginx.conf'))
    (backup/'state.json').write_text(json.dumps({'source':str(source),'before':sha(old),'candidate':sha(new),'hostname':hostname},sort_keys=True)+'\n')
    temp = write_temp(source,new)
    try:
        runner([nginx,'-t','-c',str(temp)])
        os.replace(str(temp),str(source))
        try: runner([nginx,'-s','reload'])
        except Exception:
            restored = write_temp(source,old);os.replace(str(restored),str(source))
            runner([nginx,'-t','-c',str(source)]);runner([nginx,'-s','reload'])
            raise
    finally:
        if temp.exists(): temp.unlink()
    return {'applied':True,'source':str(source),'backup':str(backup),'sha256':sha(new)}

def rollback_config(source, backup, runner=command_runner, nginx='/usr/sbin/nginx'):
    source, backup = pathlib.Path(source).resolve(), pathlib.Path(backup).resolve()
    state = json.loads((backup/'state.json').read_text()); old = (backup/'nginx.conf').read_text()
    if str(source) != state['source'] or sha(old) != state['before'] or sha(source.read_text()) != state['candidate']: raise ValueError('Configuration drift: rollback needs operator review')
    temp = write_temp(source,old)
    try:
        runner([nginx,'-t','-c',str(temp)]);os.replace(str(temp),str(source));runner([nginx,'-s','reload'])
    finally:
        if temp.exists():temp.unlink()
    return {'rolledBack':True,'source':str(source),'sha256':sha(old)}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['plan','apply','rollback'])
    parser.add_argument('--source',default='/etc/nginx/nginx.conf')
    parser.add_argument('--hostname',default='plusplus7.com')
    parser.add_argument('--candidate')
    parser.add_argument('--backup-dir')
    parser.add_argument('--expected-source-sha')
    parser.add_argument('--expected-candidate-sha')
    parser.add_argument('--nginx-bin',default='/usr/sbin/nginx')
    args=parser.parse_args();source=pathlib.Path(args.source).resolve()
    if args.action=='plan':
        if not args.candidate:parser.error('--candidate is required for plan')
        old=source.read_text();new=patch_config(old,args.hostname);candidate=pathlib.Path(args.candidate).resolve()
        if candidate==source:parser.error('plan must not overwrite live source')
        candidate.parent.mkdir(parents=True,exist_ok=True);candidate.write_text(new)
        print(json.dumps({'source':str(source),'candidate':str(candidate),'sourceSha256':sha(old),'candidateSha256':sha(new)}));return
    if os.geteuid()!=0:parser.error('apply/rollback require a reviewed root/sudo-capable operator')
    if not args.backup_dir:parser.error('--backup-dir is required')
    if args.action=='apply':
        if not args.expected_source_sha or not args.expected_candidate_sha:parser.error('reviewed source/candidate hashes are required')
        result=apply_config(source,args.backup_dir,args.expected_source_sha,args.expected_candidate_sha,nginx=args.nginx_bin,hostname=args.hostname)
    else:result=rollback_config(source,args.backup_dir,nginx=args.nginx_bin)
    print(json.dumps(result))

if __name__=='__main__':main()
