"""Experimento em SQLite temporário: cronologia, acertos, amostragem e reprodução."""
import os,sqlite3,tempfile,subprocess,time,json,math
from pathlib import Path
from collections import Counter
from urllib.request import Request,urlopen
from urllib.error import HTTPError
ROOT=Path(os.environ.get('LOCALAPPDATA',str(Path.home()/'.local'/'share')))/'LotoFacil';PORT=os.environ.get('LOTOFACIL_PORT','4780');BASE=os.environ.get('LOTOFACIL_API_URL',f'http://127.0.0.1:{PORT}/api');MASK=(1<<64)-1

def api(path,body=None):
 req=Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers={'Content-Type':'application/json','x-lotofacil-client':'local-ui'})
 with urlopen(req,timeout=15) as r:return json.load(r)
def prepare(text='Gere 12 jogos; últimos 2 concursos; 8 pares; entre 3 e 6 primos; repetidas entre 7 e 12',first=2,last=4):
 return api('/simulations/preview',dict(text=text,seed='oraculo-simulacao',**{'from':first,'to':last}))
def settled():
 for _ in range(400):
  r=api('/simulations')
  if r and r['state']!='running':return api('/simulations/export')
  time.sleep(.1)
 raise AssertionError('timeout')
def run(p):
 assert not p['issues'],p;api('/simulations',{'id':p['id']});return settled()
def fnv(s):
 h=14695981039346656037
 for b in s.encode():h=((h^b)*1099511628211)&MASK
 return h
def random_games(count,seed):
 state=fnv(seed);seen=set();out=[];space=math.comb(25,15);threshold=((1<<64)-space)%space
 while len(out)<count:
  state=(state+0x9e3779b97f4a7c15)&MASK;z=state;z=((z^(z>>30))*0xbf58476d1ce4e5b9)&MASK;z=((z^(z>>27))*0x94d049bb133111eb)&MASK;v=z^(z>>31)
  if v<threshold:continue
  rank=v%space
  if rank in seen:continue
  seen.add(rank);ns=[];k=15
  for n in range(1,26):
   if not k:break
   c=math.comb(25-n,k-1)
   if rank<c:ns.append(n);k-=1
   else:rank-=c
  out.append(ns)
 return out
def validate(result,history):
 overall={'strategy':Counter(),'baseline':Counter()};total=0
 for row,group in zip(result['rows'],result['games']):
  assert row['contest']==group['contest'];target=row['contest'];prior={c:ns for c,ns in history.items() if c<target}
  assert len(group['strategy'])==len(group['baseline'])==row['count'];total+=row['count']
  if row['training']:
   selected=sorted(prior)[-2:];training=row['training'];assert training['window']['last_contest']==max(selected)<target;assert training['window']['samples']==len(selected);assert training['history_count']==len(prior)
   freq=Counter(n for c in selected for n in prior[c]);ranking=sorted(range(1,26),key=lambda n:(-freq[n],n));classes=['hot' if ranking.index(n)<8 else 'neutral' if ranking.index(n)<17 else 'cold' for n in range(1,26)];assert training['classes']==classes
  for key in ['strategy','baseline']:
   seen=set();bins=Counter()
   for game in group[key]:
    ns=game['numbers'];assert len(ns)==len(set(ns))==15 and ns==sorted(ns);assert tuple(ns) not in seen;seen.add(tuple(ns));hits=len(set(ns)&set(history[target]));assert hits==game['hits'];bins[hits]+=1
    if key=='strategy':
     assert sum(n%2==0 for n in ns)==8
     assert 3<=len(set(ns)&{2,3,5,7,11,13,17,19,23})<=6
     assert 7<=len(set(ns)&set(history[target-1]))<=12
     assert all(len(set(ns)&set(old))<=14 for old in prior.values())
   assert row[key]==[bins[k] for k in range(16)];overall[key]+=bins
  assert [g['numbers'] for g in group['baseline']]==random_games(row['count'],row['baseline_seed'])
 assert result['total_games']==total
 for key in overall:assert result[key]==[overall[key][k] for k in range(16)]

with tempfile.TemporaryDirectory(prefix='simulation-integration-',dir=ROOT) as td:
 db=Path(td)/'lotofacil.db';c=sqlite3.connect(db);c.executescript((Path(__file__).resolve().parents[1]/'backend/src/schema.sql').read_text(encoding='utf-8-sig'));c.execute('PRAGMA user_version=2')
 original={1:list(range(1,16)),2:list(range(6,21)),3:list(range(11,26)),4:list(range(1,6))+list(range(11,21)),5:list(range(1,11))+list(range(21,26)),6:list(range(2,17))};history=dict(original)
 cols='contest,'+','.join('n%02d'%i for i in range(1,16))+',draw_date'
 for n,ns in history.items():c.execute('INSERT INTO results ('+cols+') VALUES('+','.join('?'*17)+')',[n]+ns+['2026-10-28'])
 c.execute('UPDATE metadata SET revision=7');c.commit();c.close()
 env=os.environ.copy();env['LOTOFACIL_DATA_DIR']=td;env['LOTOFACIL_PORT']=PORT
 exe=ROOT/('build/target/release/lotofacil-server.exe' if os.name=='nt' else 'build/target/release/lotofacil-server')
 flags=getattr(subprocess,'CREATE_NO_WINDOW',0)
 with open(Path(td)/'server.log','w') as log:
  process=subprocess.Popen([str(exe)],env=env,stdout=log,stderr=log,creationflags=flags)
  try:
   for _ in range(200):
    try:api('/health');break
    except Exception:time.sleep(.05)
   p=prepare();r=run(p);assert r['state']=='completed';validate(r,history)
   again=run(prepare());assert r['games']==again['games'] and r['strategy']==again['strategy'] and r['baseline']==again['baseline'];print('Scores, frozen classes, equal groups, independent baseline and replay OK')
   # Change the evaluated draw AND a future draw. Generation for every target remains unchanged.
   history[4]=list(range(6,21));history[6]=list(range(1,11))+list(range(21,26));c=sqlite3.connect(db)
   for n in [4,6]:c.execute('UPDATE results SET '+','.join('n%02d=?'%i for i in range(1,16))+' WHERE contest=?',history[n]+[n])
   c.execute('UPDATE metadata SET revision=revision+1');c.commit();c.close();changed=run(prepare());validate(changed,history)
   for a,b in zip(r['games'],changed['games']):
    for key in ['strategy','baseline']:assert [g['numbers'] for g in a[key]]==[g['numbers'] for g in b[key]],'future leakage'
   print('No lookahead: target/future mutations do not change generated games OK')
   # Fixing the target's numbers must be allowed if they never appeared in the past.
   fixed=' '.join(map(str,history[2]));hit=run(prepare('Gere 1 jogos; últimos 2 concursos; fixas '+fixed,2,2));assert hit['strategy'][15]==1 and hit['total_games']==1
   partial=run(prepare('Gere 10 jogos; últimos 2 concursos; fixas '+fixed,2,2));assert partial['state']=='partial' and partial['rows'][0]['count']==1 and sum(partial['baseline'])==1
   print('15 hits possible, no target included in historical veto, partial groups fairly paired OK')
   c=sqlite3.connect(db);c.execute('DELETE FROM results WHERE contest=3');c.execute('UPDATE metadata SET revision=revision+1');c.commit();c.close();history.pop(3)
   gaps=run(prepare(last=5));assert gaps['review']['missing_targets']==1 and gaps['skipped']==1 and next(t for t in gaps['rows'] if t['contest']==4)['state']=='skipped';validate(gaps,history)
   stale=prepare();c=sqlite3.connect(db);c.execute('UPDATE metadata SET revision=revision+1');c.commit();c.close()
   try:api('/simulations',{'id':stale['id']});raise AssertionError('stale accepted')
   except HTTPError as e:assert e.code==409
   assert prepare('Gere 1 jogos; concursos 1 a 4',2,4)['issues'];assert prepare('Gere 1001 jogos')['issues'];assert prepare('Gere 1 jogos com magia')['issues']
   p=prepare('Gere 1000 jogos; soma 120; primos 8',2,6);api('/simulations',{'id':p['id']});api('/simulations/cancel',{});cancelled=settled();assert cancelled['state']=='cancelled';assert sum(cancelled['strategy'])==sum(cancelled['baseline'])==cancelled['total_games']
   assert api('/status')['summary']['total']==len(history)
   print('Simulation integration OK: gaps, missing predecessor, stale review, invalid rules, cancellation and metadata; isolated DB only')
  finally:process.terminate();process.wait(timeout=10)
