"""Whitelist the optional schema-v1 extension. Python 3.6; no network or lookup."""
import datetime as dt
import re

FIELDS=('countryCode','country','province','city','precision')
def check(value):
 if not value:raise ValueError('Invalid traffic snapshot')
def text(value,maximum=128):
 check(isinstance(value,str) and 0<len(value)<=maximum and not re.search(r'[\x00-\x1f\x7f]',value));return value
def count(value):
 check(type(value) is int and 0<=value<2**53);return value
def instant(value):
 text(value,40)
 check(re.match(r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$',value))
 return dt.datetime.strptime(re.sub(r'([+-]\d\d):(\d\d)$',r'\1\2',value.replace('Z','+0000')), '%Y-%m-%dT%H:%M:%S.%f%z' if '.' in value else '%Y-%m-%dT%H:%M:%S%z')
def location(value):
 check(isinstance(value,dict) and value.get('kind') in ('known','unknown','non-public'))
 result=dict.fromkeys(FIELDS);result['kind']=value['kind']
 if value['kind']!='known':
  check(all(value[k] is None for k in FIELDS));return result
 result.update(countryCode=text(value['countryCode'],2),country=text(value['country']),province=None if value['province'] is None else text(value['province']),city=None if value['city'] is None else text(value['city']),precision=value['precision'])
 check(re.match(r'^[A-Z]{2}$',result['countryCode']) and result['precision'] in ('country','province','city'))
 check((result['city'] is not None) if result['precision']=='city' else result['city'] is None)
 check(result['province'] is not None if result['precision']=='province' else result['precision']!='country' or result['province'] is None)
 return result

def regions(value,limit,located,unknown,total_bytes):
 check(isinstance(value,dict) and type(value['limit']) is int and value['limit']==limit and type(value['reachedLimit']) is bool and isinstance(value['items'],list) and len(value['items'])<=limit)
 seen=set();items=[];requests=0;size=0
 for raw in value['items']:
  loc=location(raw['location']);check(loc['kind']=='known');key=tuple(loc[k] for k in ('countryCode','province','city','precision'));check(key not in seen);seen.add(key)
  row=dict(location=loc,requests=count(raw['requests']),bytes=count(raw['bytes']));check(row['requests']>0)
  requests+=row['requests'];size+=row['bytes'];items.append(row)
 check(requests<=located and size<=total_bytes)
 check(len(items)==limit and requests<located if value['reachedLimit'] else requests==located and (unknown>0 or size==total_bytes))
 return dict(limit=limit,reachedLimit=value['reachedLimit'],items=items)

def validate(value,base):
 try:
  check(isinstance(value,dict) and type(value['schemaVersion']) is int and value['schemaVersion']==1 and value['generationId']==base['generationId'] and value['provider']=='ip2region' and value['availability'] in ('ready','disabled','unavailable'))
  result=dict(schemaVersion=1,generationId=base['generationId'],provider='ip2region',availability=value['availability'],reason=None,**dict.fromkeys(['dataset','locatedRequests','unknownRequests','ips','regions','paths']))
  if value['availability']!='ready':
   check(value['reason']=='not-configured' if value['availability']=='disabled' else value['reason'] in ('missing-database','invalid-database'))
   check(all(value[k] is None for k in ['dataset','locatedRequests','unknownRequests','ips','regions','paths']))
   result['reason']=value['reason'];return result
  check(value['reason'] is None);dataset=value['dataset'];identifier=text(dataset['id'],80);check(re.match(r'^[A-Za-z0-9_-]+$',identifier));result['dataset']={'id':identifier}
  for name in ('ipv4','ipv6'):
   raw=dataset[name];sha=text(raw['sha256'],64);size=count(raw['bytes']);check(re.match(r'^[a-f0-9]{64}$',sha) and size>0 and instant(raw['builtAt'])<=instant(base['generatedAt']))
   result['dataset'][name]=dict(sha256=sha,bytes=size,builtAt=raw['builtAt'])
  check(sum(result['dataset'][k]['bytes'] for k in ('ipv4','ipv6'))<=64*1024*1024)
  located=count(value['locatedRequests']);unknown=count(value['unknownRequests']);check(located+unknown==base['summary']['requests']);result.update(locatedRequests=located,unknownRequests=unknown)
  check(isinstance(value['ips'],list) and len(value['ips'])==len(base['panels']['ips']['items']))
  ips=set(r['ip'] for r in base['panels']['ips']['items']);result['ips']=[]
  for raw in value['ips']:
   check(raw['ip'] in ips);ips.remove(raw['ip']);result['ips'].append(dict(ip=raw['ip'],location=location(raw['location'])))
  result['regions']=regions(value['regions'],base['panels']['paths']['limit'],located,unknown,base['summary']['bytes'])
  paths={r['path']:r for r in base['panels']['paths']['items']};check(isinstance(value['paths'],list) and len(value['paths'])==len(paths));result['paths']=[]
  for raw in value['paths']:
   check(raw['path'] in paths);p=paths.pop(raw['path']);known=count(raw['locatedRequests']);missing=count(raw['unknownRequests']);check(known+missing==p['requests'])
   result['paths'].append(dict(path=p['path'],locatedRequests=known,unknownRequests=missing,regions=regions(raw['regions'],3,known,missing,p['bytes'])))
  ip_counts={r['ip']:r['requests'] for r in base['panels']['ips']['items']}
  totals=[('ips',sum(ip_counts[r['ip']] for r in result['ips'] if r['location']['kind']=='known'),sum(ip_counts[r['ip']] for r in result['ips'] if r['location']['kind']!='known')),('paths',sum(r['locatedRequests'] for r in result['paths']),sum(r['unknownRequests'] for r in result['paths']))]
  for name,known,missing in totals:
   check(known<=located and missing<=unknown)
   if not base['panels'][name]['reachedLimit']:check(known==located and missing==unknown)
  return result
 except (KeyError,TypeError,OverflowError,AttributeError):raise ValueError('Invalid traffic snapshot')
