"""Conferencia independente, somente leitura: Python padrao + SQLite + API local.
Execute com o servico iniciado e sem importacoes em andamento.
"""
import argparse
from collections import Counter
import itertools
import json
import math
import os
from pathlib import Path
import sqlite3
from urllib.request import urlopen


def close(actual, expected):
    assert actual is not None and math.isclose(actual, expected, abs_tol=1e-8), (actual, expected)


def feature(contest, numbers, history):
    pairs = list(enumerate(numbers))
    runs = [len(list(group)) for _, group in itertools.groupby(pairs, lambda pair: pair[1] - pair[0])]
    primes = {n for n in range(2, 26) if all(n % divisor for divisor in range(2, math.isqrt(n) + 1))}
    fibonacci = set()
    a, b = 1, 1
    while a <= 25:
        fibonacci.add(a)
        a, b = b, a + b
    frame = sum(r in (0, 4) or c in (0, 4) for r, c in (divmod(n - 1, 5) for n in numbers))
    evens = sum(n % 2 == 0 for n in numbers)
    return dict(contest=contest, numbers=numbers, evens=evens, odds=15-evens,
                primes=len(set(numbers) & primes), frame=frame, core=15-frame,
                fibonacci=len(set(numbers) & fibonacci), sum=sum(numbers), longest_run=max(runs),
                consecutive_pairs=sum(b-a == 1 for a, b in zip(numbers, numbers[1:])),
                repeated=len(set(numbers) & set(history[contest-1])) if contest-1 in history else None,
                rows=[sum((n-1)//5 == r for n in numbers) for r in range(5)],
                columns=[sum((n-1) % 5 == c for n in numbers) for c in range(5)])


def check_metric(metric, values):
    values = [value for value in values if value is not None]
    assert metric['samples'] == len(values)
    if not values:
        assert metric['mean'] is None and not metric['distribution'] and not metric['modes']
        return
    close(metric['mean'], sum(values)/len(values))
    assert (metric['min'], metric['max']) == (min(values), max(values))
    bins = Counter(values)
    assert metric['modes'] == sorted(value for value, count in bins.items() if count == max(bins.values()))
    assert len(metric['distribution']) == len(bins)
    for bucket in metric['distribution']:
        assert bucket['count'] == bins[bucket['value']]
        close(bucket['percentage'], bins[bucket['value']] * 100 / len(values))


def check_aggregate(actual, items):
    assert actual['samples'] == len(items)
    for metric in actual['metrics']:
        check_metric(metric, [item[metric['key']] for item in items])
    for axis in ('rows', 'columns'):
        for index, metric in enumerate(actual[axis]):
            check_metric(metric, [item[axis][index] for item in items])


def main():
    default_root = Path(os.environ.get('LOCALAPPDATA', str(Path.home() / '.local' / 'share'))) / 'LotoFacil'
    parser = argparse.ArgumentParser()
    parser.add_argument('--database', type=Path, default=Path(os.environ.get('LOTOFACIL_DATA_DIR', str(default_root))) / 'lotofacil.db')
    parser.add_argument('--url', default=os.environ.get('LOTOFACIL_BASE_URL', 'http://127.0.0.1:4780'))
    args = parser.parse_args()
    connection = sqlite3.connect(args.database.resolve().as_uri()+'?mode=ro', uri=True)
    connection.execute('BEGIN')
    revision = connection.execute('SELECT revision FROM metadata WHERE id=1').fetchone()[0]
    records = connection.execute('SELECT contest,' + ','.join('n%02d'%i for i in range(1,16)) + ' FROM results ORDER BY contest').fetchall()
    history = {row[0]: list(row[1:]) for row in records}
    items = [feature(contest, numbers, history) for contest, numbers in history.items()]
    cases = [('window=last&count=30', items[-30:]), ('window=all', items),
             ('window=last&count=1', items[-1:]), ('window=range&from=1&to=1', [i for i in items if i['contest'] == 1]),
             ('window=range&from=3800&to=3813', [i for i in items if 3800 <= i['contest'] <= 3813]),
             ('window=range&from=999999&to=1000000', []), ('window=last&count=1000000', items)]
    total_checks = 0
    baseline = Counter(n for item in items for n in item['numbers'])
    for query, selected in cases:
        with urlopen(args.url+'/api/analytics?'+query, timeout=10) as response:
            actual = json.load(response)
        assert actual['data_revision'] == revision
        assert actual['window']['samples'] == len(selected)
        check_aggregate(actual['selected'], selected)
        check_aggregate(actual['historical'], items)
        counts = Counter(n for item in selected for n in item['numbers'])
        ranking = sorted(range(1, 26), key=lambda number: (-counts[number], number))
        for freq in actual['frequencies']:
            n = freq['number']
            assert freq['count'] == counts[n] and freq['historical_count'] == baseline[n]
            pct = counts[n]*100/len(selected) if selected else 0
            general = baseline[n]*100/len(items) if items else 0
            close(freq['percentage'], pct); close(freq['historical_percentage'], general); close(freq['delta_pp'], pct-general)
            seen = [item['contest'] for item in selected if n in item['numbers']]
            last = max(seen) if seen else None
            assert freq['last_seen'] == last
            available = {item['contest'] for item in selected}
            exact = selected[-1]['contest']-last if last is not None and all(contest in available for contest in range(last, selected[-1]['contest']+1)) else None
            assert freq['delay'] == exact
            assert freq['observed_delay'] == sum(last is None or item['contest'] > last for item in selected)
            rank = ranking.index(n)
            assert freq['category'] == (('hot' if rank < 8 else 'neutral' if rank < 17 else 'cold') if selected else None)
        assert actual['examples'] == list(reversed(selected))[:10]
        total_checks += 1
    connection.close()
    print(json.dumps({'windows_checked': total_checks, 'stored_contests': len(items), 'data_revision': revision, 'independent_reference': 'ok'}))


if __name__ == '__main__':
    main()
