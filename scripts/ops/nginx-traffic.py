#!/usr/bin/env python3
"""Plan a dedicated primary-HTTPS log; apply/rollback require reviewed root access."""
import argparse
import importlib.util
import json
import os
import pathlib

spec=importlib.util.spec_from_file_location('traffic_nginx_base',pathlib.Path(__file__).with_name('nginx-loading.py'))
base=importlib.util.module_from_spec(spec);spec.loader.exec_module(base)
BEGIN='# BEGIN CIRNO11 TRAFFIC LOG'
END='# END CIRNO11 TRAFFIC LOG'
HTTP_BLOCK=r'''# BEGIN CIRNO11 TRAFFIC LOG
    # Preserve the original request path through SPA internal redirects, without queries.
    map $request_uri $cirno11_path {
        ~^([^?]*) $1;
        default /;
    }
    map $cirno11_path $cirno11_loggable {
        ~^/api/traffic-diagnostics(?:/|$) 0;
        default 1;
    }
    log_format cirno11_traffic escape=json
        '{"at":"$time_iso8601","ip":"$remote_addr","method":"$request_method",'
        '"path":"$cirno11_path","protocol":"$server_protocol","status":$status,'
        '"bytes":$body_bytes_sent,"seconds":$request_time,"ua":"$http_user_agent"}';
    # END CIRNO11 TRAFFIC LOG'''
ACCESS='access_log /var/log/nginx/cirno11-access.log cirno11_traffic if=$cirno11_loggable'

def patch_config(text,hostname='plusplus7.com'):
    # Remove only our own marker before rebuilding deterministically.
    if text.count(BEGIN)!=text.count(END) or text.count(BEGIN)>1:raise ValueError('Invalid traffic marker')
    if BEGIN in text:
        left=text.rfind('\n',0,text.index(BEGIN))
        right=text.index(END)+len(END)
        text=text[:left]+text[right:]
    elif 'cirno11_traffic' in text or 'cirno11_path' in text or 'cirno11_loggable' in text:
        raise ValueError('Conflicting traffic variables')
    server=base.target_server(text,hostname)
    media=[n for n in server.children if base.words(n.header)==['location','/media/']]
    if len(media)!=1 or not any(base.words(d)==['access_log','off'] for _,_,d in media[0].directives):
        raise ValueError('Expected explicit media logging exclusion')
    # An explicit child logger would override our server boundary. Only /media/ off is supported.
    for child in base.descendants(server):
        logs=[base.words(d) for _,_,d in child.directives if base.words(d)[:1]==['access_log']]
        if logs and not (base.words(child.header)==['location','/media/'] and logs==[['access_log','off']]):
            raise ValueError('Unexpected child access log override')
    own=[base.words(d) for _,_,d in server.directives if base.words(d)[:1]==['access_log']]
    if own and own!=[base.words(ACCESS)]:raise ValueError('Existing primary access_log needs explicit review')
    if not own:text=base.rewrite_directives(text,server,lambda w:w[:1]==['access_log'],[ACCESS])
    roots=[n for n in base.parse(text).children if n.header=='http']
    if len(roots)!=1:raise ValueError('Expected one http block')
    http=roots[0]
    return text[:http.brace+1]+'\n    '+HTTP_BLOCK+text[http.brace+1:]

def patch_rotation(text):
    old='/var/log/nginx/*log {';new='/var/log/nginx/access.log /var/log/nginx/error.log {'
    if old in text and text.count(old)==1:return text.replace(old,new,1)
    if new in text and text.count(new)==1:return text
    raise ValueError('Unknown global nginx rotation selector; operator review required')

# The audited transaction helper resolves patch_config through its module globals.
base.patch_config=patch_config
apply_config=base.apply_config
rollback_config=base.rollback_config

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('action',choices=['plan','apply','rollback','rotation-plan'])
    p.add_argument('--source',default='/etc/nginx/nginx.conf');p.add_argument('--candidate')
    p.add_argument('--hostname',default='plusplus7.com');p.add_argument('--backup-dir')
    p.add_argument('--expected-source-sha');p.add_argument('--expected-candidate-sha')
    p.add_argument('--nginx-bin',default='/usr/sbin/nginx');a=p.parse_args()
    source=pathlib.Path(a.source).resolve()
    if a.action in ['plan','rotation-plan']:
        if not a.candidate:p.error('--candidate required')
        target=pathlib.Path(a.candidate).resolve()
        if source==target:p.error('candidate cannot replace source')
        old=source.read_text();new=patch_rotation(old) if a.action=='rotation-plan' else patch_config(old,a.hostname)
        target.write_text(new)
        print(json.dumps({'sourceSha256':base.sha(old),'candidateSha256':base.sha(new)}));return
    if os.geteuid()!=0:p.error('reviewed root operator required')
    if not a.backup_dir:p.error('--backup-dir required')
    if a.action=='apply':
        if not a.expected_source_sha or not a.expected_candidate_sha:p.error('reviewed hashes required')
        result=apply_config(source,a.backup_dir,a.expected_source_sha,a.expected_candidate_sha,nginx=a.nginx_bin,hostname=a.hostname)
    else:result=rollback_config(source,a.backup_dir,nginx=a.nginx_bin)
    print(json.dumps(result))

if __name__=='__main__':main()
