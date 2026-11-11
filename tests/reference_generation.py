"""Geração: verificação independente de regras, indicadores, reprodução e conflitos via API."""
import json,time,math,itertools,os
from collections import Counter
from urllib.request import Request,urlopen
from urllib.error import HTTPError
BASE=os.environ.get('LOTOFACIL_API_URL','http://127.0.0.1:4780/api')
def api(path,body=None):
 req=Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers={'Content-Type':'application/json','x-lotofacil-client':'local-ui'})
 with urlopen(req,timeout=15) as r:return json.load(r)
def preview(text,seed='referencia-independente'):return api('/generation/preview',{'text':text,'seed':seed})
def run(p):
 assert not p['issues'],p['issues']
 api('/generation',{'id':p['id']})
 for _ in range(350):
  r=api('/generation')
  if r['state']!='running':return r
  time.sleep(.1)
 raise AssertionError('timeout')
def check(r):
 p=r['preview'];seen=set();prime={n for n in range(2,26) if all(n%d for d in range(2,math.isqrt(n)+1))}
 for g in r['games']:
  ns=g['numbers'];s=set(ns);assert len(ns)==15 and len(s)==15 and ns==sorted(ns) and s<=set(range(1,26));assert tuple(ns) not in seen;seen.add(tuple(ns));assert set(p['rules']['fixed'])<=s and not s&set(p['rules']['excluded'])
  longest=max(len(list(v)) for _,v in itertools.groupby(enumerate(ns),lambda pair:pair[1]-pair[0]))
  vals=dict(evens=sum(n%2==0 for n in ns),odds=sum(n%2 for n in ns),primes=len(s&prime),frame=sum(n<=5 or n>=21 or n%5 in (0,1) for n in ns),fibonacci=len(s&{1,2,3,5,8,13,21}),sum=sum(ns),longest_run=longest,consecutive_pairs=sum(b==a+1 for a,b in zip(ns,ns[1:])),repeated=len(s&set(p['reference']['numbers'])))
  vals['core']=15-vals['frame']
  for k in ['hot','neutral','cold']:vals[k]=sum(p['classes'][n-1]==k for n in ns);assert g[k]==vals[k]
  for i in range(5):vals['row'+str(i+1)]=sum((n-1)//5==i for n in ns);vals['column'+str(i+1)]=sum((n-1)%5==i for n in ns)
  for k,b in p['rules']['bounds'].items():assert b['min']<=vals[k]<=b['max'],(k,b,vals[k])
  for k in ['evens','odds','primes','frame','core','fibonacci','sum','longest_run','consecutive_pairs','repeated']:assert g['indicators'][k]==vals[k]
  assert g['indicators']['rows']==[vals['row'+str(i+1)]for i in range(5)]
  assert g['indicators']['columns']==[vals['column'+str(i+1)]for i in range(5)]
 return len(seen)
texts=['Gere 40 jogos com 8 pares, entre 4 e 6 primos, mantendo 01 e 13 e excluindo 25','Gere 40 jogos usando os últimos 30 concursos, com 7 quentes, 5 neutras e 3 frias','Gere 40 jogos; histórico completo; fibonacci entre 3 e 5; soma entre 180 e 220; linha1 entre 2 e 4; coluna2 entre 1 e 4; repetidas entre 7 e 12; sequência entre 2 e 6; consecutivos entre 4 e 10']
for text in texts:
 p=preview(text);r=run(p);assert r['state']=='completed';assert check(r)==40
 again=run(preview(text));assert [g['numbers']for g in r['games']]==[g['numbers']for g in again['games']]
 print('Regras e reprodução OK:',text)
# Independent classification from official stored results, all recent 30 examples via results page.
rows=api('/results?page=0')['rows'];counts=Counter(n for d in rows for n in d['numbers']);rank=sorted(range(1,26),key=lambda n:(-counts[n],n));p=preview(texts[1]);assert p['classes']==['hot' if rank.index(n)<8 else 'neutral' if rank.index(n)<17 else 'cold' for n in range(1,26)]
for text in ['Gere 10 jogos com magia','Gere 10 jogos; fixas 1; excluir 1','Gere 10 jogos com 15 pares','Gere 10 jogos com 8 pares e 8 ímpares','Gere 10001 jogos','Gere -1 jogos','Gere 10 jogos; fibonacci 1000000']:
 p=preview(text);assert p['issues'],text
 try:api('/generation',{'id':p['id']});raise AssertionError('invalid accepted')
 except HTTPError as e:assert e.code==409
p=preview('Gere 10 jogos; fixas 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15');r=run(p);assert r['state']=='partial' and check(r)==1 and r['space']==1
r=run(preview('Gere 10000 jogos'));assert r['state']=='completed' and check(r)==10000
# Race: cancel a deliberately impossible conjunction not rejected by independent single bounds.
p=preview('Gere 10000 jogos; soma 120; primos 8');assert not p['issues'];api('/generation',{'id':p['id']});api('/generation/cancel',{})
for _ in range(100):
 r=api('/generation')
 if r['state']!='running':break
 time.sleep(.1)
assert r['state']=='cancelled';check(r)
print('Independent generation reference OK: constraints, 10000 unique, conflicts, partial, cancellation, frozen classes')
