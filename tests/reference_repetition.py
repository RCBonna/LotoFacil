"""Referência independente de interseções entre concursos consecutivos."""
import json,math,os
from collections import Counter
from urllib.request import urlopen
BASE=os.environ.get('LOTOFACIL_API_URL','http://127.0.0.1:4780/api')
def api(path):
 with urlopen(BASE+path,timeout=15) as r:return json.load(r)
summary=api('/status')['summary'];history={d['contest']:set(d['numbers']) for page in range(math.ceil(summary['total']/30)) for d in api('/results?page='+str(page))['rows']}
actual=api('/analytics?window=all')['selected']['metrics'];metric=next(m for m in actual if m['key']=='repeated');values=[len(ns&history[c-1]) for c,ns in history.items() if c-1 in history];bins=Counter(values)
assert metric['samples']==len(values)
assert {b['value']:b['count'] for b in metric['distribution']}==dict(bins)
assert math.isclose(sum(values)/len(values),metric['mean'])
probabilities=[math.comb(15,k)*math.comb(10,15-k)/math.comb(25,15) for k in range(5,16)]
assert math.isclose(sum(probabilities),1)
assert math.isclose(sum(k*p for k,p in zip(range(5,16),probabilities)),9)
print(json.dumps({'pairs':len(values),'nine':bins[9],'observed_nine_percent':bins[9]*100/len(values),'theoretical_nine_percent':probabilities[4]*100,'consecutive_reference':'ok'}))
