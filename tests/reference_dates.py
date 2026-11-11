"""Integração de datas em banco isolado; requer porta 4780 livre e openpyxl."""
import os,sqlite3,tempfile,subprocess,time,json,io,datetime
from pathlib import Path
from urllib.request import Request,urlopen
from openpyxl import Workbook
ROOT=Path(os.environ.get('LOCALAPPDATA',str(Path.home()/'.local'/'share')))/'LotoFacil'
PORT=os.environ.get('LOTOFACIL_PORT','4780')
BASE=os.environ.get('LOTOFACIL_API_URL',f'http://127.0.0.1:{PORT}/api')
def api(path,body=None,raw=None):
 data=raw if raw is not None else json.dumps(body).encode() if body is not None else None
 req=Request(BASE+path,data=data,headers={'x-lotofacil-client':'local-ui','Content-Type':'application/octet-stream' if raw is not None else 'application/json'})
 with urlopen(req,timeout=15) as r:return json.load(r)
def settled(id):
 for _ in range(200):
  j=api('/tasks/'+id)
  if j['state'] not in ['running','applying']:return j
  time.sleep(.05)
 raise AssertionError('timeout')
def sheet(records):
 w=Workbook();s=w.active;s.append(['Concurso','Data Sorteio']+['Bola'+str(i) for i in range(1,16)])
 for contest,date,numbers in records:s.append([contest,date]+numbers)
 buf=io.BytesIO();w.save(buf);return buf.getvalue()
def preview(records):
 j=api('/imports/file',raw=sheet(records));j=settled(j['id']);assert j['state']=='review',j;return j
with tempfile.TemporaryDirectory(prefix='date-integration-',dir=ROOT) as td:
 db=Path(td)/'lotofacil.db';c=sqlite3.connect(db)
 c.executescript('CREATE TABLE results(contest INTEGER PRIMARY KEY,'+','.join('n%02d INTEGER NOT NULL'%i for i in range(1,16))+'); CREATE TABLE metadata(id INTEGER PRIMARY KEY,revision INTEGER);INSERT INTO metadata VALUES(1,7);CREATE TABLE imports(id TEXT PRIMARY KEY,source TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT (strftime(\'%Y-%m-%dT%H:%M:%SZ\',\'now\')),report TEXT NOT NULL);PRAGMA user_version=1;')
 for n in [1,3]:c.execute('INSERT INTO results VALUES('+','.join('?'*16)+')',[n]+list(range(1,16)))
 c.commit();c.close()
 exe=ROOT/('build/target/release/lotofacil-server.exe' if os.name=='nt' else 'build/target/release/lotofacil-server');env=os.environ.copy();env['LOTOFACIL_DATA_DIR']=td;env['LOTOFACIL_PORT']=PORT
 flags=getattr(subprocess,'CREATE_NO_WINDOW',0)
 with open(Path(td)/'server.log','w') as log:
  process=subprocess.Popen([str(exe)],env=env,stdout=log,stderr=log,creationflags=flags)
  try:
   for _ in range(200):
    try:api('/health');break
    except Exception:time.sleep(.05)
   c=sqlite3.connect(db);assert c.execute('PRAGMA user_version').fetchone()[0]==3;assert c.execute('SELECT COUNT(*) FROM results').fetchone()[0]==2;c.close()
   assert api('/status')['summary']['dates_missing']==2
   original=list(range(1,16));records=[(1,'29/02/2024',original),(2,datetime.date(2024,3,1),original),(3,'2024-03-02',original)]
   j=preview(records);r=j['report'];assert r['new']==1 and r['dates_completed']==2 and r['preview_draws'][0]['draw_date']=='2024-03-01',r
   assert api('/status')['summary']['total']==2 and api('/status')['summary']['last_import_at'] is None
   api('/tasks/'+j['id']+'/confirm',{});j=settled(j['id']);assert j['state']=='completed';summary=api('/status')['summary'];assert summary['total']==3 and summary['dates_missing']==0 and summary['revision']==8 and summary['last_import_at']
   assert api('/results?contest=1')['rows'][0]['draw_date']=='2024-02-29'
   j=preview(records);assert j['report']['unchanged']==3 and j['report']['dates_completed']==0;api('/tasks/'+j['id']+'/cancel',{})
   j=preview([(1,'01/03/2024',original)]);assert j['report']['conflicts']==1;api('/tasks/'+j['id']+'/confirm',{});settled(j['id']);assert api('/results?contest=1')['rows'][0]['draw_date']=='2024-02-29'
   j=preview([(4,'29/02/2023',original)]);assert j['report']['rejected']==1;api('/tasks/'+j['id']+'/cancel',{})
   j=preview([(i,'03/03/2024',original) for i in range(4,15)]);assert j['report']['new']==11 and not j['report']['preview_draws'];api('/tasks/'+j['id']+'/cancel',{})
   j=preview([(i,'03/03/2024',original) for i in range(4,14)]);assert len(j['report']['preview_draws'])==10;api('/tasks/'+j['id']+'/cancel',{})
   assert api('/status')['summary']['total']==3
   print('Date integration OK: migration1->3, leap date, Excel date, preview10/11, confirmation, backfill, timestamp, conflicts, cancellation, idempotency')
  finally:process.terminate();process.wait(timeout=10)
