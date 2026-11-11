"""Referência independente de combinações, via API e histórico local, sem gravação."""
import itertools, collections, json, math, os, time
from urllib.request import Request, urlopen
from urllib.error import HTTPError
BASE=os.environ.get('LOTOFACIL_API_URL','http://127.0.0.1:4780/api')
def api(path='', body=None):
    req=Request(BASE+'/combinations'+path,data=json.dumps(body).encode() if body is not None else None,headers={'Content-Type':'application/json','x-lotofacil-client':'local-ui'})
    with urlopen(req,timeout=30) as r:return json.load(r)
def complete(body):
    api(body=body)
    for _ in range(600):
        r=api()
        if r['job']['state']!='running':
            assert r['job']['state']=='completed',r
            return r
        time.sleep(.1)
    raise AssertionError('timeout')
with urlopen(BASE+'/analytics?window=last&count=3') as r: examples=json.load(r)['examples']
for k in range(2,16):
    expected=collections.Counter(c for d in examples for c in itertools.combinations(d['numbers'],k))
    ordered=sorted(expected,key=lambda c:(-expected[c],c))
    result=complete({'window':'last','count':3,'k':k})
    assert result['job']['groups']==len(expected)
    assert math.isclose(result['job']['probability'],math.comb(25-k,15-k)/math.comb(25,15))
    rows=result['rows'];page=0
    while result['has_more']:
        page+=1;result=api('?page='+str(page));rows+=result['rows']
    assert [tuple(r['numbers']) for r in rows]==ordered,k
    assert [r['count'] for r in rows]==[expected[c] for c in ordered],k
    assert api(body={'window':'last','count':3,'k':k})['cached']
    print('k',k,'ok',len(rows),'grupos')
result=complete({'window':'range','from':1,'to':1,'k':15,'numbers':list(range(1,16))})
with urlopen(BASE+'/results?contest=1') as r: first=json.load(r)['rows'][0]['numbers']
assert result['rows'][0]['count']==int(first==list(range(1,16)))
assert complete({'window':'range','from':999999,'to':1000000,'k':2,'numbers':[1,2]})['rows'][0]['count']==0
for body in [{'window':'all','k':1},{'window':'all','k':2,'numbers':[1,1]},{'window':'last','count':0,'k':2}]:
    try:api(body=body);raise AssertionError('accepted invalid')
    except HTTPError as e:assert e.code==400
api(body={'window':'all','k':8});api('/cancel',{})
for _ in range(200):
    result=api()
    if result['job']['state']!='running':break
    time.sleep(.1)
assert result['job']['state']=='cancelled' and not result['rows']
start=time.monotonic();r=complete({'window':'all','k':8});print('Full k8',round(time.monotonic()-start,2),'seconds',r['job']['groups'],'groups')
print('Independent combinations reference OK')
