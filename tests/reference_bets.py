"""Native isolated integration. Port 4780 must be free. Official next-contest lookup is live.
No user bets or official result data are changed; fixture imports are confined to a temporary DB.
"""
import os, sqlite3, tempfile, subprocess, time, json, io
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from openpyxl import Workbook
ROOT=Path(os.environ.get('LOCALAPPDATA',str(Path.home()/'.local'/'share')))/'LotoFacil'
PORT=os.environ.get('LOTOFACIL_PORT','4780')
BASE=os.environ.get('LOTOFACIL_API_URL',f'http://127.0.0.1:{PORT}/api')
def api(path,body=None,raw=None):
 data=raw if raw is not None else json.dumps(body).encode() if body is not None else None
 req=Request(BASE+path,data=data,headers={'x-lotofacil-client':'local-ui','Content-Type':'application/octet-stream' if raw is not None else 'application/json'})
 with urlopen(req,timeout=120) as response:return json.load(response)
def rejected(path,body,code):
 try:api(path,body)
 except HTTPError as e:assert e.code==code,(e.code,e.read());return
 raise AssertionError('request unexpectedly accepted')
def settled(path):
 for _ in range(300):
  r=api(path)
  if r and r['state'] not in ['running','applying']:return r
  time.sleep(.03)
 raise AssertionError('timeout')
def sheet(contest,numbers):
 w=Workbook();s=w.active;s.append(['Concurso','Data Sorteio']+['Bola'+str(i) for i in range(1,16)])
 s.append([contest,'05/11/2026']+numbers);b=io.BytesIO();w.save(b);return b.getvalue()
with tempfile.TemporaryDirectory(prefix='bet-integration-',dir=ROOT) as td:
 db=Path(td)/'lotofacil.db';c=sqlite3.connect(db)
 # Version 2 fixture: verify non-destructive migration to schema 3.
 c.executescript(Path('backend/src/schema.sql').read_text(encoding='utf-8'))
 c.execute('DROP TABLE bets');c.execute('PRAGMA user_version=2')
 fixtures={1:list(range(1,16)),2:list(range(6,21)),3:list(range(11,26))}
 for contest,numbers in fixtures.items():
  c.execute('INSERT INTO results(contest,'+','.join('n%02d'%i for i in range(1,16))+') VALUES('+','.join('?'*16)+')',[contest]+numbers)
 c.commit();c.close()
 env=os.environ.copy();env['LOTOFACIL_DATA_DIR']=td;env['LOTOFACIL_PORT']=PORT
 exe=ROOT/('build/target/release/lotofacil-server.exe' if os.name=='nt' else 'build/target/release/lotofacil-server')
 flags=getattr(subprocess,'CREATE_NO_WINDOW',0)
 with open(Path(td)/'server.log','w') as log:
  process=subprocess.Popen([str(exe)],env=env,stdout=log,stderr=log,creationflags=flags)
  try:
   for _ in range(200):
    try:api('/health');break
    except Exception:time.sleep(.05)
   c=sqlite3.connect(db);assert c.execute('PRAGMA user_version').fetchone()[0]==3
   assert c.execute('SELECT COUNT(*) FROM results').fetchone()[0]==3;c.close()
   for reference in [None,1]:
    p=api('/generation/preview',{'text':'Gere 10 jogos; concursos 1 a 2','seed':'nine-test','nine_repeated':True,'reference_contest':reference})
    ref=reference or 3;assert p['reference']['contest']==ref and not p['issues'],p
    api('/generation',{'id':p['id']});r=settled('/generation');assert len(r['games'])==10,r
    for g in r['games']:
     assert len(set(g['numbers'])&set(fixtures[ref]))==9
     assert g['indicators']['repeated']==9
   for count in [8,9,10]:
    for mode in ['variable','fixed']:
     for reference in [None,1]:
      body={'text':'Gere 12 jogos; concursos 1 a 2; fixas 01; excluir 25','seed':'subsets-test','reference_count':count,'repeat_mode':mode,'reference_contest':reference}
      p=api('/generation/preview',body);assert not p['issues'],p
      ref=reference or 3;assert p['reference']['contest']==ref
      selected=p['reference_selection'];assert selected['count']==count and selected['mode']==mode
      if mode=='fixed':
       chosen=selected['fixed'];assert len(chosen)==count and set(chosen)<=set(fixtures[ref]) and 25 not in chosen
       if ref==1:assert 1 in chosen
       again=api('/generation/preview',body);assert again['reference_selection']==selected
       p=again
      api('/generation',{'id':p['id']});r=settled('/generation');assert len(r['games'])==12,r
      subsets=[]
      for g in r['games']:
       assert 1 in g['numbers'] and 25 not in g['numbers']
       inside=tuple(sorted(set(g['numbers'])&set(fixtures[ref])));subsets.append(inside)
       assert len(inside)==count and len(set(g['numbers'])-set(fixtures[ref]))==15-count
       if mode=='fixed':assert list(inside)==selected['fixed']
      if mode=='variable':assert len(set(subsets))>1
      else:
       api('/generation',{'id':p['id']});replay=settled('/generation');assert replay['games']==r['games']
   rejected('/generation/preview',{'text':'Gere 1 jogo','reference_count':7},400)
   p=api('/generation/preview',{'text':'Gere 1 jogo; fixas 01 02 03 04 05 06 07 08 09','reference_count':8,'repeat_mode':'fixed','reference_contest':1});assert p['issues']
   p=api('/generation/preview',{'text':'Gere 1 jogo; excluir 01 02 03 04 05 06','reference_count':10,'repeat_mode':'fixed','reference_contest':1});assert p['issues']
   p=api('/generation/preview',{'text':'Gere 1 jogo; fixas 16 17 18 19 20 21 22 23','reference_count':8,'repeat_mode':'fixed','reference_contest':1});assert p['issues']
   p=api('/generation/preview',{'text':'Gere 1000 jogos','seed':'limited-space','reference_count':8,'repeat_mode':'fixed','reference_contest':1});assert not p['issues'],p
   api('/generation',{'id':p['id']});r=settled('/generation');assert 0<len(r['games'])<=120 and r['state']=='partial',r
   print('OK: 8/9/10, fixed/variable, latest/chosen; exact outside counts, fixed/excluded compatibility, seed replay, variable subsets, invalid count/conflicts and limited fixed universe.')
   p=api('/generation/preview',{'text':'Gere 1 jogo','nine_repeated':True,'reference_contest':99});assert p['issues']
   p=api('/generation/preview',{'text':'Gere 1 jogo; 8 repetidas','nine_repeated':True});assert any('conflita' in x for x in p['issues'])
   target=api('/bets/next');assert target['contest']>target['latest_contest'] and target['draw_date']
   games=[list(range(1,16)),list(range(11,26))]
   body={'contest':target['contest'],'draw_date':target['draw_date'],'games':games,'confirmed':True}
   rejected('/bets',{**body,'confirmed':False},400)
   rejected('/bets',{**body,'games':[[1]*15]},400)
   rejected('/bets',{**body,'draw_date':'2000-01-01'},409)
   saved=api('/bets',body);assert saved['added']==2 and saved['duplicates']==0,saved
   saved=api('/bets',body);assert saved['added']==0 and saved['duplicates']==2,saved
   bets=api('/bets');assert bets['total']==2 and all(b['hits'] is None for b in bets['rows'])
   assert bets['dates']==[target['draw_date']]
   assert api('/bets?draw_date='+target['draw_date'])['total']==2
   assert api('/bets?draw_date=2000-01-01')['total']==0
   assert api('/bets?draw_date='+target['draw_date']+'&contest=1')['total']==0
   rejected('/bets?draw_date=2026-02-30',None,400)
   target_contest=target['contest'];result=list(range(1,16))
   j=api('/imports/file',raw=sheet(target_contest,result));j=settled('/tasks/'+j['id']);assert j['state']=='review',j
   # Discarded preview must not settle pending bets.
   assert all(b['hits'] is None for b in api('/bets')['rows'])
   api('/tasks/'+j['id']+'/cancel',{})
   # Fail after scoring but before commit: results and scores must both roll back.
   c=sqlite3.connect(db);c.execute("CREATE TRIGGER fixture_fail BEFORE INSERT ON imports BEGIN SELECT RAISE(ABORT,'fixture rollback'); END");c.commit();c.close()
   j=api('/imports/file',raw=sheet(target_contest,result));j=settled('/tasks/'+j['id'])
   api('/tasks/'+j['id']+'/confirm',{});j=settled('/tasks/'+j['id']);assert j['state']=='failed',j
   assert api('/results?contest='+str(target_contest))['rows']==[]
   assert all(b['hits'] is None for b in api('/bets')['rows'])
   c=sqlite3.connect(db);c.execute('DROP TRIGGER fixture_fail');c.commit();c.close()
   j=api('/imports/file',raw=sheet(target_contest,result));j=settled('/tasks/'+j['id'])
   api('/tasks/'+j['id']+'/confirm',{});j=settled('/tasks/'+j['id']);assert j['state']=='completed' and j['report']['bets_checked']==2,j
   for b in api('/bets')['rows']:
    matched=sorted(set(b['numbers'])&set(result));assert b['hits']==len(matched) and b['matched']==matched and b['missed']==sorted(set(result)-set(b['numbers'])) and b['checked_at'],b
   assert sorted(b['hits'] for b in api('/bets')['rows'])==[5,15]
   # Duplicated import never checks the same bets twice.
   j=api('/imports/file',raw=sheet(target_contest,result));j=settled('/tasks/'+j['id']);api('/tasks/'+j['id']+'/confirm',{});j=settled('/tasks/'+j['id']);assert j['report']['bets_checked']==0
   assert api('/bets?contest=1')['total']==0
   rejected('/bets',body,409)
   c=sqlite3.connect(db);assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok';c.close()
   print('OK: schema2->3 preserved results; exact9 latest/chosen, absent/conflicting references; live official next; save, duplicate, invalid and stale target rejection; preview/cancel unchanged; atomic rollback and import scoring 5/15; idempotency and filters.')
   # Restart with persisted state.
   process.terminate();process.wait(timeout=10)
   process=subprocess.Popen([str(exe)],env=env,stdout=log,stderr=log,creationflags=flags)
   for _ in range(200):
    try:
     bets=api('/bets');break
    except Exception:time.sleep(.05)
   assert bets['total']==2 and sorted(b['hits'] for b in bets['rows'])==[5,15]
   print('OK: bets and scoring persist after restart.')
  finally:
   process.terminate();process.wait(timeout=10)
