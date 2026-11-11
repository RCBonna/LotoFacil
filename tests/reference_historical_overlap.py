"""Confere coincidência contra todo o histórico local, independentemente da janela."""
import json,time,math,os
from urllib.request import Request,urlopen
BASE=os.environ.get('LOTOFACIL_API_URL','http://127.0.0.1:4780/api')
def api(path,body=None):
 req=Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers={'Content-Type':'application/json','x-lotofacil-client':'local-ui'})
 with urlopen(req,timeout=15) as r:return json.load(r)
def preview(text):return api('/generation/preview',{'text':text,'seed':'historico-oraculo'})
def generate(p):
 assert not p['issues'],p['issues'];api('/generation',{'id':p['id']})
 for _ in range(400):
  r=api('/generation')
  if r['state']!='running':return r
  time.sleep(.1)
 raise AssertionError('timeout')
summary=api('/status')['summary'];history=[set(d['numbers']) for page in range(math.ceil(summary['total']/30)) for d in api('/results?page='+str(page))['rows']]
first=api('/results?contest=1')['rows'][0]['numbers'];base='Gere 1 jogos; últimos 1 concursos; fixas '+' '.join(map(str,first))
p=preview(base);assert p['rules']['max_historical_overlap']==14;assert p['history_window']['samples']==len(history);assert p['window']['samples']==1
r=generate(p);assert r['state']=='partial' and not r['games'],'old draw accepted'
# Generate a few fresh games and calculate every intersection independently.
r=generate(preview('Gere 40 jogos; 8 pares; 7 ímpares; entre 4 e 6 primos; no máximo 13 dezenas em comum com qualquer concurso do histórico'))
assert r['state']=='completed' and len(r['games'])==40
for g in r['games']:
 maximum=max(len(set(g['numbers'])&d) for d in history)
 assert maximum<=13 and maximum==g['historical_overlap']
# Fix a single candidate so each of the five ceilings can be checked without an expensive search.
candidate=r['games'][0]['numbers'];maximum=max(len(set(candidate)&d) for d in history)
for limit in range(10,15):
 p=preview('Gere 1 jogos; últimos 1 concursos; fixas '+' '.join(map(str,candidate))+f'; no máximo {limit} dezenas em comum com qualquer concurso do histórico')
 assert p['rules']['max_historical_overlap']==limit
 r=generate(p);assert len(r['games'])==int(maximum<=limit),(limit,maximum,r)
 if r['games']:assert r['games'][0]['historical_overlap']==maximum
for limit in [9,15]:assert preview(f'Gere 1 jogos; no máximo {limit} dezenas em comum com qualquer concurso do histórico')['issues']
assert preview('Gere 1 jogos; no máximo 13 dezenas em comum com qualquer concurso do histórico; no máximo 12 dezenas em comum com qualquer concurso do histórico')['issues']
p=preview('Gere 2 jogos; sem repetir jogos anteriores');assert not p['issues'] and p['rules']['max_historical_overlap']==14
print('Historical overlap reference OK: default15 blocked outside selected window; ceilings10..14; actual max; conflicts; full snapshot',len(history))
