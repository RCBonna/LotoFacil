import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { request } from './api';
import type { Connection, WindowInfo } from './api';
interface Rules {
  quantity: number;
  fixed: number[];
  excluded: number[];
  max_historical_overlap: number;
  bounds: Record<string, { min: number; max: number }>;
}
interface Review {
  id: string;
  text: string;
  mode?: string;
  seed: string;
  from: number;
  to: number;
  revision: number;
  rules: Rules;
  training: { window: string | null; count: number | null; from: number | null; to: number | null };
  targets: number;
  missing_targets: number;
  issues: string[];
  algorithm: string;
  baseline_algorithm: string;
}
interface SavedSimulation {
  id: string;
  name: string;
  created_at: string;
  mode: string;
  from_contest: number;
  to_contest: number;
  revision: number;
  text: string;
  total_games: number;
  compared: number;
  strategy: number[];
  baseline: number[];
  expected: number[];
  paid_cents: number;
  strategy_gain_cents: number;
  baseline_gain_cents: number;
}
interface Target {
  contest: number;
  draw_date: string | null;
  numbers: number[];
  state: string;
  message: string;
  count: number;
  strategy: number[];
  baseline: number[];
  strategy_seed: string;
  baseline_seed: string;
  training: {
    window: WindowInfo;
    classes: string[];
    reference: { contest: number } | null;
    history_count: number;
    checked: number;
    space: number;
  } | null;
}
interface Run {
  id: string;
  state: string;
  review: Review;
  processed: number;
  total: number;
  compared: number;
  skipped: number;
  total_games: number;
  strategy: number[];
  baseline: number[];
  expected?: number[];
  paid_cents?: number;
  strategy_gain_cents?: number;
  baseline_gain_cents?: number;
  expected_gain_cents?: number;
  rows: Target[];
  message: string;
}
const money = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const integer = (n: number) => n.toLocaleString('pt-BR');
const decimal = (n: number) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const best = (bins: number[]) => {
  for (let k = 15; k >= 0; k--) if (bins[k]) return k;
  return '—';
};
const mean = (bins: number[], n: number) =>
  n ? decimal(bins.reduce((a, v, k) => a + v * k, 0) / n) : '—';
const names: Record<string, string> = {
  evens: 'Pares',
  odds: 'Ímpares',
  primes: 'Primos',
  frame: 'Moldura',
  core: 'Miolo',
  fibonacci: 'Fibonacci',
  sum: 'Soma',
  longest_run: 'Maior Sequência',
  consecutive_pairs: 'Pares Consecutivos',
  repeated: 'Repetidas',
  hot: 'Quentes',
  neutral: 'Neutras',
  cold: 'Frias',
};
const name = (key: string) =>
  names[key] ?? key.replace('row', 'Linha ').replace('column', 'Coluna ');
const date = (value: string | null) => value?.split('-').reverse().join('/') ?? 'Não informada';
const example = 'Gere 10 jogos; últimos 30 concursos; 8 pares; entre 4 e 6 primos';
function save(content: string, type: string, filename: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Simulations({ connection }: { connection: Connection }) {
  const latest = connection.summary?.last_contest ?? 1;
  const [text, setText] = useState(example);
  const [mode, setMode] = useState<'fixed' | 'adaptive'>('fixed');
  const [from, setFrom] = useState(String(Math.max(2, latest - 9)));
  const [to, setTo] = useState(String(latest));
  const [seed, setSeed] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [savedSims, setSavedSims] = useState<SavedSimulation[]>([]);
  const [saveName, setSaveName] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [epoch, setEpoch] = useState(0);
  const [page, setPage] = useState(0);
  const online = connection.state === 'online';
  const running = run?.state === 'running';
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const value = await request<Run | null>('/simulations');
        if (!disposed) {
          setRun(value);
          if (value?.state === 'running') timer = setTimeout(() => void poll(), 600);
        }
      } catch (e) {
        if (!disposed) {
          setError(e instanceof Error ? e.message : 'Falha ao acompanhar simulação.');
          timer = setTimeout(() => void poll(), 1500);
        }
      }
    }
    if (online) {
      void poll();
      void request<SavedSimulation[]>('/simulations/saved')
        .then((rows) => {
          if (!disposed) setSavedSims(rows);
        })
        .catch(() => {});
    }
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [online, epoch]);
  // A mount may precede the connection response; initialize targets once actual storage is known.
  useEffect(() => {
    if (latest > 1) {
      setFrom(String(Math.max(2, latest - 9)));
      setTo(String(latest));
      setReview(null);
    }
  }, [latest]);
  function edit() {
    setReview(null);
    setError('');
  }
  async function prepare(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setReview(null);
    try {
      setReview(
        await request<Review>('/simulations/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, seed, from: Number(from), to: Number(to), mode }),
        })
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao revisar simulação.');
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    if (!review) return;
    setBusy(true);
    setError('');
    try {
      await request('/simulations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: review.id }),
      });
      setRun(null);
      setPage(0);
      setEpoch((e) => e + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao iniciar.');
    } finally {
      setBusy(false);
    }
  }
  async function saveSimulation() {
    if (!saveName.trim()) return;
    setBusy(true);
    setError('');
    setSaveNotice('');
    try {
      await request('/simulations/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: saveName.trim() }),
      });
      setSaveName('');
      setSaveNotice('Simulação salva para comparação A/B.');
      setSavedSims(await request<SavedSimulation[]>('/simulations/saved'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao salvar simulação.');
    } finally {
      setBusy(false);
    }
  }
  async function deleteSavedSimulation(id: string) {
    try {
      await request(`/simulations/saved/${id}/delete`, { method: 'POST' });
      setSavedSims(await request<SavedSimulation[]>('/simulations/saved'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao excluir simulação.');
    }
  }
  async function cancel() {
    try {
      await request('/simulations/cancel', { method: 'POST' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao cancelar.');
    }
  }
  async function json() {
    if (!run) return;
    setBusy(true);
    try {
      const value = await request('/simulations/export');
      save(
        JSON.stringify(value, null, 2),
        'application/json',
        `lotofacil-simulacao-${run.id}.json`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao exportar.');
    } finally {
      setBusy(false);
    }
  }
  function csv() {
    if (!run) return;
    const quote = (v: unknown) =>
      '"' +
      String(v)
        .replace(/^[=+@\-\t\r]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const fields = [
      'Concurso',
      'Data',
      'Estado',
      'Jogos por Grupo',
      'Melhor Estratégia',
      'Melhor Aleatório',
      ...Array.from({ length: 16 }, (_, k) => `Estratégia ${k} Acertos`),
      ...Array.from({ length: 16 }, (_, k) => `Aleatório ${k} Acertos`),
      'Treino Primeiro',
      'Treino Último',
      'Amostra Treino',
      'Histórico Anterior',
      'Candidatos',
      'Motivo',
      'Semente Estratégia',
      'Semente Aleatória',
      'Revisão',
      'Regras',
      'Algoritmo',
      'Algoritmo Aleatório',
    ];
    const rows = run.rows.map((r) => [
      r.contest,
      date(r.draw_date),
      r.state,
      r.count,
      best(r.strategy),
      best(r.baseline),
      ...r.strategy,
      ...r.baseline,
      r.training?.window.first_contest ?? '',
      r.training?.window.last_contest ?? '',
      r.training?.window.samples ?? 0,
      r.training?.history_count ?? 0,
      r.training?.checked ?? 0,
      r.message,
      r.strategy_seed,
      r.baseline_seed,
      run.review.revision,
      JSON.stringify(run.review.rules),
      run.review.algorithm,
      run.review.baseline_algorithm,
    ]);
    save(
      '\ufeff' + [fields, ...rows].map((r) => r.map(quote).join(';')).join('\r\n'),
      'text/csv;charset=utf-8',
      `lotofacil-simulacao-resumo-${run.id}.csv`
    );
  }
  const last = Math.max(0, Math.ceil((run?.rows.length ?? 0) / 30) - 1);
  const distribution = (keys: number[]) => (
    <div
      className="combo-table"
      role="region"
      tabIndex={0}
      aria-label="Distribuição de acertos da simulação"
    >
      <table>
        <thead>
          <tr>
            <th>Acertos</th>
            <th>Estratégia</th>
            <th>Estratégia (%)</th>
            <th>Aleatório</th>
            <th>Aleatório (%)</th>
            <th>Esperado (Hipergeom.)</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              <td>{integer(run?.strategy[k] ?? 0)}</td>
              <td>{run?.total_games ? decimal((run.strategy[k] * 100) / run.total_games) : '—'}</td>
              <td>{integer(run?.baseline[k] ?? 0)}</td>
              <td>{run?.total_games ? decimal((run.baseline[k] * 100) / run.total_games) : '—'}</td>
              <td>{run?.expected ? decimal(run.expected[k] ?? 0) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <div className="generation simulation">
      <p className="analysis-context">
        Compare suas regras com jogos aleatórios. Para cada alvo, somente concursos anteriores
        alimentam a estratégia; o resultado do alvo é usado depois, para conferir os acertos.
      </p>
      <form className="generation-form" onSubmit={(e) => void prepare(e)}>
        <label className="filter-field" htmlFor="simulation-text">
          Regras da Estratégia
          <textarea
            id="simulation-text"
            rows={3}
            required
            maxLength={4000}
            value={text}
            disabled={busy || running}
            onChange={(e) => {
              setText(e.target.value);
              edit();
            }}
          />
        </label>
        <div className="analysis-filters simulation-fields">
          <label className="filter-field">
            Modo da Simulação
            <select
              value={mode}
              disabled={busy || running}
              onChange={(e) => {
                setMode(e.target.value as 'fixed' | 'adaptive');
                edit();
              }}
            >
              <option value="fixed">Regras Fixas (texto)</option>
              <option value="adaptive">Walk-Forward Adaptativo (Análise × Estatísticas)</option>
            </select>
          </label>
          <label className="filter-field">
            Primeiro Concurso Alvo
            <input
              type="number"
              min={1}
              max={1000000}
              required
              value={from}
              disabled={busy || running}
              onChange={(e) => {
                setFrom(e.target.value);
                edit();
              }}
            />
          </label>
          <label className="filter-field">
            Último Concurso Alvo
            <input
              type="number"
              min={1}
              max={1000000}
              required
              value={to}
              disabled={busy || running}
              onChange={(e) => {
                setTo(e.target.value);
                edit();
              }}
            />
          </label>
          <label className="filter-field">
            Semente do Experimento
            <input
              maxLength={100}
              value={seed}
              disabled={busy || running}
              onChange={(e) => {
                setSeed(e.target.value);
                edit();
              }}
              placeholder="Gerada automaticamente"
            />
          </label>
          <button className="button button-primary" disabled={!online || busy || running}>
            {busy ? 'Processando…' : 'Revisar Simulação'}
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="generation-error">
          {error}
        </p>
      )}
      {!online && <p role="status">Conecte o serviço para revisar ou executar.</p>}
      {review && (
        <section className="analysis-section" aria-labelledby="simulation-review-heading">
          <div className="analysis-section-heading">
            <h2 id="simulation-review-heading">Confira o Experimento</h2>
          </div>
          <div className="generation-body">
            <p>
              Alvos: {review.from} a {review.to} · {review.targets} concursos disponíveis ·{' '}
              {review.missing_targets} ausentes · revisão {review.revision}
            </p>
            <p>
              Até {integer(review.rules.quantity)} jogos por concurso; o aleatório recebe exatamente
              a quantidade válida da estratégia em cada alvo.
            </p>
            <p>
              Treinamento:{' '}
              {review.training.window === 'all'
                ? 'todo o histórico anterior'
                : review.training.window === 'range'
                  ? `intervalo fixo ${review.training.from} a ${review.training.to}`
                  : `últimos ${review.training.count ?? 30} concursos anteriores disponíveis`}
              .
            </p>
            <p>
              Fixas: {review.rules.fixed.join(' ') || 'Nenhuma'} · Excluídas:{' '}
              {review.rules.excluded.join(' ') || 'Nenhuma'} · coincidência histórica máxima:{' '}
              {review.rules.max_historical_overlap}, sempre contra o passado.
            </p>
            <dl className="generation-rules">
              {Object.entries(review.rules.bounds).map(([key, b]) => (
                <div key={key}>
                  <dt>{name(key)}</dt>
                  <dd>{b.min === b.max ? b.min : `${b.min} a ${b.max}`}</dd>
                </div>
              ))}
            </dl>
            <p>
              Semente: <code>{review.seed}</code>
            </p>
            <p>
              Limites: 250 alvos, 1.000 jogos por alvo, 100.000 candidatos por alvo e 45 segundos
              totais. Modo:{' '}
              <strong>
                {review.mode === 'adaptive'
                  ? 'Walk-Forward Adaptativo (recalcula faixas em ..alvo)'
                  : 'Regras Fixas'}
              </strong>
              . Alvos sem treino/repetição aferível são ignorados e identificados.
            </p>
            {review.issues.length > 0 && (
              <div role="alert">
                <ul>
                  {review.issues.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
            <button
              className="button button-primary"
              disabled={
                busy ||
                running ||
                !online ||
                !!review.issues.length ||
                review.revision !== connection.summary?.revision
              }
              onClick={() => void start()}
            >
              Confirmar e Simular
            </button>
            {review.revision !== connection.summary?.revision && (
              <p>Dados atualizados: revise novamente.</p>
            )}
          </div>
        </section>
      )}
      {run && (
        <section
          className="analysis-section simulation-output"
          aria-labelledby="simulation-results-heading"
        >
          <div className="analysis-section-heading">
            <div>
              <h2 id="simulation-results-heading">Resultado da Simulação</h2>
              <p role="status">{run.message}</p>
            </div>
            <div className="generation-actions">
              {running ? (
                <button className="button button-secondary" onClick={() => void cancel()}>
                  Cancelar Simulação
                </button>
              ) : (
                <>
                  <button
                    className="button button-secondary"
                    disabled={busy || !run.rows.length}
                    onClick={csv}
                  >
                    Resumo CSV
                  </button>
                  <button
                    className="button button-primary"
                    disabled={busy || !run.rows.length}
                    onClick={() => void json()}
                  >
                    Experimento JSON
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="generation-body">
            <p>
              {run.processed} de {run.total} alvos processados · {run.compared} comparados ·{' '}
              {run.skipped} ignorados · {run.review.missing_targets} ausentes no intervalo.
            </p>
            <p>
              <strong>{integer(run.total_games)} jogos em cada grupo</strong> · média de acertos:
              estratégia {mean(run.strategy, run.total_games)} / aleatório{' '}
              {mean(run.baseline, run.total_games)}.
            </p>
            {(run.paid_cents ?? 0) > 0 && (
              <p>
                <strong>ROI retrospectivo (15 dezenas):</strong> custo {money(run.paid_cents ?? 0)}{' '}
                · retorno estratégia {money(run.strategy_gain_cents ?? 0)} (
                {decimal(((run.strategy_gain_cents ?? 0) * 100) / (run.paid_cents || 1))}%) ·
                retorno aleatório {money(run.baseline_gain_cents ?? 0)} (
                {decimal(((run.baseline_gain_cents ?? 0) * 100) / (run.paid_cents || 1))}%) ·
                esperado teórico {money(run.expected_gain_cents ?? 0)}.
              </p>
            )}
            {!running && run.rows.length > 0 && (
              <div className="analysis-filters">
                <label className="filter-field">
                  Salvar para Comparação A/B
                  <input
                    maxLength={80}
                    value={saveName}
                    onChange={(e) => setSaveName(e.target.value)}
                    placeholder="Ex.: Pares 7-8 + MCH 13"
                  />
                </label>
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={busy || !saveName.trim()}
                  onClick={() => void saveSimulation()}
                >
                  Salvar Simulação
                </button>
                {saveNotice && <span role="status">{saveNotice}</span>}
              </div>
            )}
            <p>
              Revisão {run.review.revision} · {run.review.algorithm} · semente{' '}
              <code>{run.review.seed}</code>
            </p>
            <details>
              <summary>Configuração desta Execução</summary>
              <p>{run.review.text}</p>
              <p>
                Alvos {run.review.from} a {run.review.to}. Aleatório sem filtros, amostrado sem
                reposição no universo de 15 entre 25; algoritmo {run.review.baseline_algorithm}.
              </p>
            </details>
            {running && (
              <progress
                aria-label="Concursos simulados"
                value={run.processed}
                max={Math.max(1, run.total)}
              />
            )}
          </div>
          <h3 className="simulation-subheading">Acertos de 11 a 15</h3>
          {distribution([11, 12, 13, 14, 15])}
          <details className="simulation-more">
            <summary>Ver Distribuição Completa de Acertos</summary>
            {distribution(Array.from({ length: 16 }, (_, i) => i))}
          </details>
          <h3 className="simulation-subheading">Conferência por Concurso</h3>
          <div
            className="combo-table"
            role="region"
            tabIndex={0}
            aria-label="Resultados por concurso simulado"
          >
            <table>
              <thead>
                <tr>
                  <th>Concurso</th>
                  <th>Data</th>
                  <th>Último Treino</th>
                  <th>Jogos por Grupo</th>
                  <th>Melhor Estratégia</th>
                  <th>Melhor Aleatório</th>
                  <th>Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {run.rows.slice(page * 30, (page + 1) * 30).map((r) => (
                  <tr key={r.contest}>
                    <th scope="row">{r.contest}</th>
                    <td>{date(r.draw_date)}</td>
                    <td>{r.training?.window.last_contest ?? '—'}</td>
                    <td>{r.count}</td>
                    <td>{best(r.strategy)}</td>
                    <td>{best(r.baseline)}</td>
                    <td>
                      <details className="simulation-detail">
                        <summary>Conferir Alvo {r.contest}</summary>
                        <p>{r.message}</p>
                        <p>
                          Treino: {r.training?.window.first_contest ?? '—'} a{' '}
                          {r.training?.window.last_contest ?? '—'},{' '}
                          {r.training?.window.samples ?? 0} concursos,{' '}
                          {r.training?.window.missing ?? 0} lacunas. Histórico anterior:{' '}
                          {r.training?.history_count ?? 0} concursos. Referência de repetição:{' '}
                          {r.training?.reference?.contest ?? 'ausente'}.
                        </p>
                        <p>
                          Candidatos: {r.training?.checked ?? 0}. Semente estratégia:{' '}
                          <code>{r.strategy_seed}</code>. Semente aleatório:{' '}
                          <code>{r.baseline_seed}</code>.
                        </p>
                        {[
                          ['hot', 'Quentes'],
                          ['neutral', 'Neutras'],
                          ['cold', 'Frias'],
                        ].map(([key, label]) => (
                          <p key={key}>
                            {label}:{' '}
                            {r.training?.classes
                              .flatMap((c, i) =>
                                c === key ? [String(i + 1).padStart(2, '0')] : []
                              )
                              .join(' ') ?? '—'}
                          </p>
                        ))}
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="combo-pagination">
            <button
              className="button button-secondary"
              disabled={page === 0}
              onClick={() => setPage(0)}
            >
              Início
            </button>
            <button
              className="button button-secondary"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </button>
            <span>
              Página {page + 1} de {last + 1}
            </span>
            <button
              className="button button-secondary"
              disabled={page >= last}
              onClick={() => setPage((p) => p + 1)}
            >
              Próxima
            </button>
            <button
              className="button button-secondary"
              disabled={page >= last}
              onClick={() => setPage(last)}
            >
              Fim
            </button>
          </div>
        </section>
      )}
      <details className="combo-definitions">
        <summary>Como Interpretar e Reproduzir</summary>
        <p>
          As regras são congeladas antes da execução. A cada alvo, as classes usam somente a janela
          do passado; o teto histórico usa todos os concursos anteriores. Repetidas compara com
          alvo−1, inclusive fora da janela; se esse registro faltar e houver filtro de repetidas, o
          alvo é ignorado. Datas não alteram a ordenação por concurso.
        </p>
        <p>
          A referência usa a mesma quantidade por alvo, sem filtros nem bloqueio de sorteios
          antigos. Cada grupo tem jogos únicos dentro do alvo; jogos podem reaparecer em alvos
          diferentes. Resultados parciais usam os jogos encontrados e igual quantidade de
          aleatórios. Se cancelar ou atingir 30 segundos, o alvo em andamento é descartado; ficam
          somente pares de grupos completos.
        </p>
        <p>
          O JSON registra configuração, classes, treino, sementes, jogos e acertos; o CSV resume
          cada alvo. Guarde o JSON antes de nova execução/reinício, pois resultados ficam na
          memória. Mesmos dados, regras, algoritmos e semente repetem o experimento; um corte por
          tempo pode mudar o último alvo concluído.
        </p>
        <p>
          Uma realização da referência aleatória pode oscilar. Este teste não demonstra vantagem
          futura, não calcula significância estatística ou premiação e não otimiza automaticamente
          filtros. Escolher regras depois de ver os resultados pode favorecer conclusões enganosas.
        </p>
      </details>
      {savedSims.length > 0 && (
        <section className="analysis-section spaced-section" aria-labelledby="saved-sims-heading">
          <div className="analysis-section-heading">
            <div>
              <h2 id="saved-sims-heading">Simulações Salvas (Comparação A/B)</h2>
              <p>Experimentos gravados no SQLite para comparar estratégias lado a lado.</p>
            </div>
          </div>
          <div className="combo-table" role="region" tabIndex={0} aria-label="Simulações salvas">
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Modo</th>
                  <th>Alvos</th>
                  <th>Jogos</th>
                  <th>11+ Estrat.</th>
                  <th>11+ Aleat.</th>
                  <th>11+ Esper.</th>
                  <th>ROI Estrat.</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {savedSims.map((s) => {
                  const s11 = s.strategy.slice(11).reduce((a, b) => a + b, 0);
                  const b11 = s.baseline.slice(11).reduce((a, b) => a + b, 0);
                  const e11 = s.expected.slice(11).reduce((a, b) => a + b, 0);
                  const roi = s.paid_cents > 0 ? (s.strategy_gain_cents * 100) / s.paid_cents : 0;
                  return (
                    <tr key={s.id}>
                      <th scope="row">{s.name}</th>
                      <td>{s.mode === 'adaptive' ? 'Adaptativo' : 'Fixo'}</td>
                      <td>
                        {s.from_contest}–{s.to_contest}
                      </td>
                      <td>{integer(s.total_games)}</td>
                      <td>{integer(s11)}</td>
                      <td>{integer(b11)}</td>
                      <td>{decimal(e11)}</td>
                      <td>{decimal(roi)}%</td>
                      <td>
                        <button
                          type="button"
                          className="button button-secondary"
                          onClick={() => void deleteSavedSimulation(s.id)}
                        >
                          Excluir
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
