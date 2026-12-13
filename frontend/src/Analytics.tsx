import { LotterySlip } from './LotterySlip';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, ChartNoAxesCombined, Info, ListFilter, RefreshCw } from 'lucide-react';
import { request } from './api';
import { Repetition } from './Repetition';
import { IndicatorBoard } from './IndicatorBoard';
import type { Analysis, Connection, Metric } from './api';

const labels: Record<string, string> = {
  evens: 'Pares',
  odds: 'Ímpares',
  primes: 'Primos',
  frame: 'Moldura',
  core: 'Miolo',
  fibonacci: 'Fibonacci',
  multiples3: 'Múltiplos de 3',
  sum: 'Soma das Dezenas',
  amplitude: 'Amplitude',
  max_gap: 'Maior Salto',
  longest_run: 'Maior Sequência',
  consecutive_pairs: 'Pares Consecutivos',
  repeated: 'Repetidas do Anterior',
};
const classes = { hot: 'Quente', neutral: 'Neutra', cold: 'Fria' };
const integer = (value: number) => value.toLocaleString('pt-BR');
const decimal = (value: number | null | undefined) =>
  value == null
    ? '—'
    : value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const digits = (value: number) => String(value).padStart(2, '0');
const modes = (metric?: Metric) => (metric?.modes.length ? metric.modes.join(' / ') : '—');

export function Analytics({
  connection,
  onResults,
}: {
  connection: Connection;
  onResults: () => void;
}) {
  const [period, setPeriod] = useState('last30');
  const [count, setCount] = useState('30');
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState(String(connection.summary?.last_contest ?? 1));
  const [query, setQuery] = useState('window=last&count=30');
  const [refresh, setRefresh] = useState(0);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedNumber, setSelectedNumber] = useState(1);
  const [sort, setSort] = useState('number');
  const [metricKey, setMetricKey] = useState('evens');
  const [compositionKey, setCompositionKey] = useState('evens');
  const [positionKey, setPositionKey] = useState('rows-0');
  const [cyclePage, setCyclePage] = useState(0);
  const [cycleCopyNotice, setCycleCopyNotice] = useState('');
  const online = connection.state === 'online';

  useEffect(() => {
    if (!online) return;
    const controller = new AbortController();
    let disposed = false;
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    setLoading(true);
    setError('');
    void request<Analysis>(`/analytics?${query}`, { signal: controller.signal })
      .then((value) => {
        if (!disposed) setAnalysis(value);
      })
      .catch((cause) => {
        if (!disposed)
          setError(
            controller.signal.aborted
              ? 'O cálculo demorou demais. Tente novamente.'
              : cause instanceof Error
                ? cause.message
                : 'Não foi possível calcular os indicadores.'
          );
      })
      .finally(() => {
        clearTimeout(timeout);
        if (!disposed) setLoading(false);
      });
    return () => {
      disposed = true;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [online, connection.summary?.revision, query, refresh]);

  function showComposition(
    key: string,
    target: 'metrics' | 'distribution' | 'position' = 'metrics'
  ) {
    if (target === 'distribution') setMetricKey(key);
    else if (target === 'position') setPositionKey(key);
    else setCompositionKey(key);
    const id =
      target === 'distribution'
        ? 'distribution-composition'
        : target === 'position'
          ? 'positions-composition'
          : 'metrics-composition';
    if (window.matchMedia('(max-width: 1200px)').matches)
      requestAnimationFrame(() =>
        document.getElementById(id)?.scrollIntoView({ block: 'nearest' })
      );
  }

  function apply(event: FormEvent) {
    event.preventDefault();
    const positive = (value: string) =>
      /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 1000000;
    if (
      (period === 'custom' && !positive(count)) ||
      (period === 'range' && (!positive(from) || !positive(to) || Number(from) > Number(to)))
    ) {
      setError('Informe uma quantidade positiva ou um intervalo de concursos válido.');
      return;
    }
    setError('');
    setQuery(
      period === 'all'
        ? 'window=all'
        : period === 'range'
          ? `window=range&from=${from}&to=${to}`
          : `window=last&count=${period === 'last30' ? '30' : count}`
    );
    setRefresh((value) => value + 1);
  }

  const positionLabel = (() => {
    const [axis, idx] = positionKey.split('-');
    const n = Number(idx);
    if (axis === 'columns') return `Coluna ${n + 1}`;
    if (axis === 'quad') return `Quadrante ${n + 1}`;
    if (axis === 'diag') return n === 0 ? 'Diagonal Principal' : 'Diagonal Secundária';
    if (axis === 'end') return `Final ${n}`;
    return `Linha ${n + 1}`;
  })();

  const selectedMetric = analysis?.selected.metrics.find((m) => m.key === metricKey);
  const historicalMetric = analysis?.historical.metrics.find((m) => m.key === metricKey);
  const metricValues = [
    ...new Set([
      ...(selectedMetric?.distribution.map((b) => b.value) ?? []),
      ...(historicalMetric?.distribution.map((b) => b.value) ?? []),
    ]),
  ].sort((a, b) => a - b);
  const selectedFrequency = analysis?.frequencies.find((f) => f.number === selectedNumber);
  const ranked = [...(analysis?.frequencies ?? [])].sort((a, b) =>
    sort === 'frequency' ? b.count - a.count || a.number - b.number : a.number - b.number
  );
  const extreme = (kind: 'max' | 'min') => {
    if (!analysis?.window.samples) return '—';
    const value = Math[kind](...analysis.frequencies.map((f) => f.count));
    return `${analysis.frequencies
      .filter((f) => f.count === value)
      .map((f) => digits(f.number))
      .join(', ')} · ${integer(value)} ocorrências`;
  };
  const fib = analysis?.selected.metrics.find((m) => m.key === 'fibonacci');

  return (
    <section className="analytics" aria-label="Análises estatísticas">
      <form className="analysis-filters" onSubmit={apply}>
        <div className="filter-field">
          <label htmlFor="analysis-window">Janela de Análise</label>
          <select
            id="analysis-window"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          >
            <option value="last30">Últimos 30 Concursos</option>
            <option value="all">Histórico Completo</option>
            <option value="custom">Quantidade Personalizada</option>
            <option value="range">Intervalo de Concursos</option>
          </select>
        </div>
        {period === 'custom' && (
          <div className="filter-field">
            <label htmlFor="analysis-count">Quantidade</label>
            <input
              id="analysis-count"
              inputMode="numeric"
              value={count}
              onChange={(event) => setCount(event.target.value)}
            />
          </div>
        )}
        {period === 'range' && (
          <>
            <div className="filter-field">
              <label htmlFor="analysis-from">Do Concurso</label>
              <input
                id="analysis-from"
                inputMode="numeric"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </div>
            <div className="filter-field">
              <label htmlFor="analysis-to">Até o Concurso</label>
              <input
                id="analysis-to"
                inputMode="numeric"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
          </>
        )}
        <button className="button button-primary" disabled={!online || loading}>
          <ListFilter size={15} />
          Aplicar Filtros
        </button>
      </form>
      {error && (
        <div className="operation-error" role="alert">
          <Info size={17} />
          <span>{error}</span>
          <button className="text-button" onClick={() => setRefresh((value) => value + 1)}>
            <RefreshCw size={14} />
            Tentar Novamente
          </button>
        </div>
      )}
      {loading && (
        <div className="analysis-skeleton" aria-label="Calculando indicadores" aria-busy="true">
          <p>Calculando a janela selecionada…</p>
          {[1, 2, 3, 4].map((n) => (
            <div className="skeleton-line" key={n} />
          ))}
        </div>
      )}
      {!loading && analysis && analysis.window.samples === 0 && (
        <div className="analysis-empty">
          <ChartNoAxesCombined size={28} />
          <h2>Nenhum Concurso Nesta Janela</h2>
          <p>Importe resultados ou ajuste o intervalo para calcular os indicadores.</p>
          <button className="button button-secondary" onClick={onResults}>
            Ir para Resultados
            <ArrowRight size={15} />
          </button>
        </div>
      )}
      {!loading && analysis && analysis.window.samples > 0 && (
        <>
          <div className="analysis-context">
            <p>
              <strong>{integer(analysis.window.samples)} concursos disponíveis</strong> · do{' '}
              {analysis.window.first_contest} ao {analysis.window.last_contest} · revisão dos dados{' '}
              {analysis.data_revision}
            </p>
            <span>
              Comparação: histórico com {integer(analysis.historical_window.samples)} concursos, na
              mesma revisão.
            </span>
            {analysis.window.missing > 0 && (
              <p className="gap-note">
                Há {analysis.window.missing} lacunas na janela. Atrasos e repetições sem dados
                suficientes ficam não aferidos.
              </p>
            )}
            {analysis.window.requested_count != null &&
              analysis.window.samples < analysis.window.requested_count && (
                <p>
                  Quantidade solicitada: {analysis.window.requested_count}. A base contém somente os{' '}
                  {analysis.window.samples} concursos apresentados.
                </p>
              )}
          </div>
          <Repetition analysis={analysis} />
          <div className="analysis-extremes">
            <p>
              <strong>Mais Frequentes</strong>
              <span>{extreme('max')}</span>
            </p>
            <p>
              <strong>Menos Frequentes</strong>
              <span>{extreme('min')}</span>
            </p>
          </div>
          <div className="analysis-grid">
            <section className="analysis-section" aria-labelledby="frequency-heading">
              <div className="analysis-section-heading">
                <div>
                  <h2 id="frequency-heading">Frequência das Dezenas</h2>
                  <p>Percentual de concursos em que cada dezena apareceu.</p>
                </div>
                <label className="sort-field">
                  Ordenar por
                  <select value={sort} onChange={(event) => setSort(event.target.value)}>
                    <option value="number">Dezena</option>
                    <option value="frequency">Frequência</option>
                  </select>
                </label>
              </div>
              <div
                className="analysis-table-wrap"
                tabIndex={0}
                aria-label="Comparativo de frequência por dezena"
              >
                <table className="analysis-table">
                  <caption className="sr-only">
                    Frequência da janela e do histórico completo, diferenças em pontos percentuais e
                    atraso.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Dezena</th>
                      <th scope="col">Vezes</th>
                      <th scope="col">Janela %</th>
                      <th scope="col">Geral %</th>
                      <th scope="col">Teórico %</th>
                      <th scope="col">Δ p.p.</th>
                      <th scope="col">z-score</th>
                      <th scope="col">Atraso</th>
                      <th scope="col">Atr. Méd.</th>
                      <th scope="col">Atr. Máx.</th>
                      <th scope="col" className="text-cell">
                        Classe
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.map((f) => (
                      <tr
                        key={f.number}
                        className={selectedNumber === f.number ? 'selected-frequency' : ''}
                      >
                        <th scope="row">
                          <button
                            className="number-button"
                            aria-label={`Detalhar dezena ${digits(f.number)}`}
                            aria-pressed={selectedNumber === f.number}
                            onClick={() => setSelectedNumber(f.number)}
                          >
                            {digits(f.number)}
                          </button>
                        </th>
                        <td>{integer(f.count)}</td>
                        <td>{decimal(f.percentage)}</td>
                        <td>{decimal(f.historical_percentage)}</td>
                        <td>60,00</td>
                        <td>
                          {f.delta_pp > 0 ? '+' : ''}
                          {decimal(f.delta_pp)}
                        </td>
                        <td title="Desvio padronizado frente ao esperado uniforme de 60,00% na janela selecionada. Valores entre -2 e +2 são ruído amostral comum.">
                          {(f.z_score ?? 0) > 0 ? '+' : ''}
                          {decimal(f.z_score ?? 0)}
                        </td>
                        <td
                          title={
                            f.delay === null
                              ? 'Atraso exato não aferido: ausência na janela ou lacunas depois da última ocorrência.'
                              : 'Concursos desde a última ocorrência, até o final da janela.'
                          }
                        >
                          {f.delay === null ? '—' : f.delay}
                        </td>
                        <td>{decimal(f.avg_delay ?? 0)}</td>
                        <td
                          title={
                            f.max_delay_contest
                              ? `Maior atraso histórico observado no concurso ${f.max_delay_contest}`
                              : undefined
                          }
                        >
                          {f.max_delay ?? '—'}
                        </td>
                        <td className="text-cell">
                          <span className={`category-tag ${f.category}`}>
                            {f.category ? classes[f.category] : '—'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="analysis-footnote">
                Atraso “—”: não aferido nesta janela. Δ p.p.: diferença em pontos percentuais frente
                ao histórico. z-score: desvios-padrão em relação ao esperado uniforme de 60,00% (|z|
                &lt; 2 indica variação esperada pelo acaso).
              </p>
            </section>
            <aside className="frequency-aside" aria-labelledby="heatmap-heading">
              <h2 id="heatmap-heading">Mapa de Frequências</h2>
              <p>Selecione uma dezena para conferir seus dados.</p>
              <LotterySlip className="frequency-slip">
                <div className="frequency-map" aria-label="Dezenas classificadas por frequência">
                  {analysis.frequencies.map((f) => (
                    <button
                      key={f.number}
                      className={`heat-cell ${f.category} ${selectedNumber === f.number ? 'is-selected' : ''}`}
                      aria-pressed={selectedNumber === f.number}
                      aria-label={`Dezena ${digits(f.number)}, ${f.category ? classes[f.category] : ''}, ${f.count} ocorrências`}
                      onClick={() => setSelectedNumber(f.number)}
                    >
                      <span>{digits(f.number)}</span>
                      <small>{f.category ? classes[f.category][0] : ''}</small>
                    </button>
                  ))}
                </div>
              </LotterySlip>
              <div className="map-legend">
                <span>Q · Quente</span>
                <span>N · Neutra</span>
                <span>F · Fria</span>
              </div>
              {selectedFrequency && (
                <div className="number-detail">
                  <h3>Dezena {digits(selectedFrequency.number)}</h3>
                  <dl>
                    <div>
                      <dt>Ocorrências</dt>
                      <dd>
                        {selectedFrequency.count} / {analysis.window.samples}
                      </dd>
                    </div>
                    <div>
                      <dt>Última na janela</dt>
                      <dd>{selectedFrequency.last_seen ?? 'Não apareceu'}</dd>
                    </div>
                    <div>
                      <dt>Atraso exato</dt>
                      <dd>{selectedFrequency.delay ?? 'Não aferido'}</dd>
                    </div>
                    {selectedFrequency.delay === null && (
                      <div>
                        <dt>Observações sem sair</dt>
                        <dd>{selectedFrequency.observed_delay}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}
              <p className="classification-note">
                Ranking da janela: 8 quentes, 9 neutras e 8 frias. Empates são resolvidos pela
                dezena crescente. A classe não indica vantagem no próximo sorteio.
              </p>
            </aside>
          </div>

          <div className="analysis-grid spaced-section indicator-layout">
            <section className="analysis-section" aria-labelledby="metrics-heading">
              <div className="analysis-section-heading">
                <div>
                  <h2 id="metrics-heading">Indicadores por Concurso</h2>
                  <p>Comparação entre a janela selecionada e o histórico completo.</p>
                </div>
              </div>
              <div
                className="analysis-table-wrap"
                tabIndex={0}
                aria-label="Comparativo de indicadores"
              >
                <table className="analysis-table">
                  <thead>
                    <tr>
                      <th scope="col" className="text-cell">
                        Indicador
                      </th>
                      <th scope="col">Média da Janela</th>
                      <th scope="col">Média Geral</th>
                      <th scope="col">Teórico</th>
                      <th scope="col">Mín.–Máx.</th>
                      <th scope="col">Mais Comum</th>
                      <th scope="col">Amostra Válida</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.selected.metrics.map((metric) => (
                      <tr
                        key={metric.key}
                        className={compositionKey === metric.key ? 'selected-frequency' : undefined}
                        onClick={() => showComposition(metric.key)}
                      >
                        <th scope="row" className="text-cell">
                          <button
                            type="button"
                            className="metric-select"
                            aria-pressed={compositionKey === metric.key}
                            aria-controls="metrics-composition"
                            onClick={(event) => {
                              event.stopPropagation();
                              showComposition(metric.key);
                            }}
                          >
                            {labels[metric.key] ?? metric.key}
                          </button>
                        </th>
                        <td>{decimal(metric.mean)}</td>
                        <td>
                          {decimal(
                            analysis.historical.metrics.find((m) => m.key === metric.key)?.mean
                          )}
                        </td>
                        <td>{decimal(metric.theoretical_mean)}</td>
                        <td>
                          {metric.min ?? '—'}–{metric.max ?? '—'}
                        </td>
                        <td>{modes(metric)}</td>
                        <td>{integer(metric.samples)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="analysis-footnote">
                Repetição usa somente o concurso imediatamente anterior, mesmo se ele estiver fora
                da janela. Sem esse registro, o indicador fica sem amostra. Empates em “Mais Comum”
                são exibidos juntos.
              </p>
            </section>
            <IndicatorBoard
              id="metrics-composition"
              title="Volante dos Indicadores"
              metricKey={compositionKey}
              label={labels[compositionKey]}
            />
          </div>

          <div className="analysis-grid spaced-section indicator-layout">
            <section className="analysis-section" aria-labelledby="distribution-heading">
              <div className="analysis-section-heading">
                <div>
                  <h2 id="distribution-heading">Distribuição dos Indicadores</h2>
                  <p>Quantas vezes cada quantidade ocorreu, com comparação percentual.</p>
                </div>
                <label className="sort-field">
                  Indicador
                  <select
                    value={metricKey}
                    onChange={(event) => showComposition(event.target.value, 'distribution')}
                  >
                    {Object.entries(labels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div
                className="analysis-table-wrap"
                tabIndex={0}
                aria-label="Distribuição do indicador selecionado"
              >
                <table className="analysis-table distribution-table">
                  <thead>
                    <tr>
                      <th scope="col">Quantidade</th>
                      <th scope="col">Concursos</th>
                      <th scope="col">Janela %</th>
                      <th scope="col">Geral %</th>
                      <th scope="col">Teórico %</th>
                      <th scope="col">z-score</th>
                      <th scope="col" className="text-cell">
                        Janela Selecionada
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {metricValues.map((value) => {
                      const current = selectedMetric?.distribution.find((b) => b.value === value);
                      const historic = historicalMetric?.distribution.find(
                        (b) => b.value === value
                      );
                      const theo =
                        current?.theoretical_percentage ?? historic?.theoretical_percentage ?? null;
                      return (
                        <tr key={value}>
                          <th scope="row">{value}</th>
                          <td>{current?.count ?? 0}</td>
                          <td>
                            {selectedMetric?.samples ? decimal(current?.percentage ?? 0) : '—'}
                          </td>
                          <td>
                            {historicalMetric?.samples ? decimal(historic?.percentage ?? 0) : '—'}
                          </td>
                          <td>{theo != null ? decimal(theo) : '—'}</td>
                          <td>
                            {current?.z_score != null
                              ? `${current.z_score > 0 ? '+' : ''}${decimal(current.z_score)}`
                              : '—'}
                          </td>
                          <td className="text-cell">
                            <div className="distribution-track" aria-hidden="true">
                              <span style={{ width: `${current?.percentage ?? 0}%` }} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="analysis-footnote">
                Cada percentual usa a amostra válida do próprio indicador. Pares e ímpares, moldura
                e miolo são complementares.
              </p>
            </section>
            <IndicatorBoard
              id="distribution-composition"
              title="Volante da Distribuição"
              metricKey={metricKey}
              label={labels[metricKey]}
            />
          </div>

          <div className="analysis-grid spaced-section indicator-layout">
            <section className="analysis-section" aria-labelledby="positions-heading">
              <div className="analysis-section-heading">
                <div>
                  <h2 id="positions-heading">Distribuição no Volante</h2>
                  <p>Média de dezenas por linha e coluna do volante 5 × 5.</p>
                </div>
              </div>
              <div
                className="analysis-table-wrap"
                tabIndex={0}
                aria-label="Médias por linha e coluna"
              >
                <table className="analysis-table">
                  <thead>
                    <tr>
                      <th scope="col" className="text-cell">
                        Posição
                      </th>
                      <th scope="col">Média da Janela</th>
                      <th scope="col">Média Geral</th>
                      <th scope="col">Teórico</th>
                      <th scope="col">Mais Comum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(['rows', 'columns'] as const).flatMap((axis) =>
                      analysis.selected[axis].map((metric, index) => {
                        const key = `${axis}-${index}`;
                        const posName = `${axis === 'rows' ? 'Linha' : 'Coluna'} ${index + 1}`;
                        return (
                          <tr
                            key={metric.key}
                            className={positionKey === key ? 'selected-frequency' : undefined}
                            onClick={() => showComposition(key, 'position')}
                          >
                            <th scope="row" className="text-cell">
                              <button
                                type="button"
                                className="metric-select"
                                aria-pressed={positionKey === key}
                                aria-controls="positions-composition"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  showComposition(key, 'position');
                                }}
                              >
                                {posName}
                              </button>
                            </th>
                            <td>{decimal(metric.mean)}</td>
                            <td>{decimal(analysis.historical[axis][index].mean)}</td>
                            <td>{decimal(metric.theoretical_mean)}</td>
                            <td>{modes(metric)}</td>
                          </tr>
                        );
                      })
                    )}
                    {(analysis.selected.quadrants ?? []).map((metric, index) => {
                      const key = `quad-${index}`;
                      const posName = `Quadrante ${index + 1}`;
                      return (
                        <tr
                          key={metric.key}
                          className={positionKey === key ? 'selected-frequency' : undefined}
                          onClick={() => showComposition(key, 'position')}
                        >
                          <th scope="row" className="text-cell">
                            <button
                              type="button"
                              className="metric-select"
                              aria-pressed={positionKey === key}
                              aria-controls="positions-composition"
                              onClick={(event) => {
                                event.stopPropagation();
                                showComposition(key, 'position');
                              }}
                            >
                              {posName}
                            </button>
                          </th>
                          <td>{decimal(metric.mean)}</td>
                          <td>{decimal(analysis.historical.quadrants?.[index]?.mean)}</td>
                          <td>{decimal(metric.theoretical_mean)}</td>
                          <td>{modes(metric)}</td>
                        </tr>
                      );
                    })}
                    {(analysis.selected.diagonals ?? []).map((metric, index) => {
                      const key = `diag-${index}`;
                      const posName = index === 0 ? 'Diagonal Principal' : 'Diagonal Secundária';
                      return (
                        <tr
                          key={metric.key}
                          className={positionKey === key ? 'selected-frequency' : undefined}
                          onClick={() => showComposition(key, 'position')}
                        >
                          <th scope="row" className="text-cell">
                            <button
                              type="button"
                              className="metric-select"
                              aria-pressed={positionKey === key}
                              aria-controls="positions-composition"
                              onClick={(event) => {
                                event.stopPropagation();
                                showComposition(key, 'position');
                              }}
                            >
                              {posName}
                            </button>
                          </th>
                          <td>{decimal(metric.mean)}</td>
                          <td>{decimal(analysis.historical.diagonals?.[index]?.mean)}</td>
                          <td>{decimal(metric.theoretical_mean)}</td>
                          <td>{modes(metric)}</td>
                        </tr>
                      );
                    })}
                    {(analysis.selected.endings ?? []).map((metric, index) => {
                      const key = `end-${index}`;
                      const posName = `Final ${index}`;
                      return (
                        <tr
                          key={metric.key}
                          className={positionKey === key ? 'selected-frequency' : undefined}
                          onClick={() => showComposition(key, 'position')}
                        >
                          <th scope="row" className="text-cell">
                            <button
                              type="button"
                              className="metric-select"
                              aria-pressed={positionKey === key}
                              aria-controls="positions-composition"
                              onClick={(event) => {
                                event.stopPropagation();
                                showComposition(key, 'position');
                              }}
                            >
                              {posName}
                            </button>
                          </th>
                          <td>{decimal(metric.mean)}</td>
                          <td>{decimal(analysis.historical.endings?.[index]?.mean)}</td>
                          <td>{decimal(metric.theoretical_mean)}</td>
                          <td>{modes(metric)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {analysis.selected.line_extremes && (
                <p className="analysis-footnote">
                  Extremos na janela: linha zerada em{' '}
                  {integer(analysis.selected.line_extremes.zero_rows)} concursos (
                  {decimal(analysis.selected.line_extremes.zero_rows_pct)}%), linha cheia (5) em{' '}
                  {integer(analysis.selected.line_extremes.full_rows)} (
                  {decimal(analysis.selected.line_extremes.full_rows_pct)}%), coluna zerada em{' '}
                  {integer(analysis.selected.line_extremes.zero_columns)} (
                  {decimal(analysis.selected.line_extremes.zero_columns_pct)}%) e coluna cheia em{' '}
                  {integer(analysis.selected.line_extremes.full_columns)} (
                  {decimal(analysis.selected.line_extremes.full_columns_pct)}%).
                </p>
              )}
            </section>
            <IndicatorBoard
              id="positions-composition"
              title="Volante da Posição"
              metricKey={positionKey}
              label={positionLabel}
              note="Dezenas que pertencem à posição selecionada no volante completo. Esta composição não representa a média, a moda ou um jogo sorteado."
            />
          </div>

          <section className="analysis-section spaced-section" aria-labelledby="examples-heading">
            <div className="analysis-section-heading">
              <div>
                <h2 id="examples-heading">Conferência por Concurso</h2>
                <p>Até 10 concursos mais recentes da janela, para validar os cálculos.</p>
              </div>
            </div>
            <div
              className="analysis-table-wrap"
              tabIndex={0}
              aria-label="Indicadores calculados por concurso"
            >
              <table className="analysis-table">
                <thead>
                  <tr>
                    {[
                      'Concurso',
                      'Pares',
                      'Ímpares',
                      'Primos',
                      'Moldura',
                      'Miolo',
                      'Fibonacci',
                      'Soma',
                      'Maior Seq.',
                      'Repetidas',
                    ].map((label) => (
                      <th key={label} scope="col">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {analysis.examples.map((item) => (
                    <tr key={item.contest}>
                      <th scope="row" title={item.numbers.map(digits).join(' · ')}>
                        {item.contest}
                      </th>
                      {[
                        item.evens,
                        item.odds,
                        item.primes,
                        item.frame,
                        item.core,
                        item.fibonacci,
                        item.sum,
                        item.longest_run,
                        item.repeated,
                      ].map((value, index) => (
                        <td key={index}>{value ?? '—'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {analysis.cycles && analysis.cycles.current && (
            <section className="analysis-section spaced-section" aria-labelledby="cycles-heading">
              <div className="analysis-section-heading">
                <div>
                  <h2 id="cycles-heading">Ciclo das Dezenas</h2>
                  <p>
                    Fechamento acumulado das 25 dezenas desde o concurso{' '}
                    {analysis.historical_window.first_contest ?? 1} até{' '}
                    {analysis.historical_window.last_contest ?? '—'} · revisão{' '}
                    {analysis.data_revision}.
                  </p>
                </div>
                <span className="subtle-badge">
                  Ciclo {integer(analysis.cycles.current.cycle)} ·{' '}
                  {analysis.cycles.current.closed
                    ? 'Fechado (25/25)'
                    : `${25 - analysis.cycles.current.missing.length}/25 sorteadas`}
                </span>
              </div>
              <div className="cycles-layout">
                <div className="cycles-current-card">
                  <dl
                    className="bets-summary-strip cycles-strip"
                    aria-label="Resumo do ciclo atual"
                  >
                    <div>
                      <dt>Início</dt>
                      <dd>Concurso {integer(analysis.cycles.current.start_contest)}</dd>
                    </div>
                    <div>
                      <dt>Último analisado</dt>
                      <dd>Concurso {integer(analysis.cycles.current.last_contest)}</dd>
                    </div>
                    <div>
                      <dt>Concursos no ciclo</dt>
                      <dd>{integer(analysis.cycles.current.draws_elapsed)}</dd>
                    </div>
                    <div>
                      <dt>Faltam</dt>
                      <dd>{integer(analysis.cycles.current.missing.length)}</dd>
                    </div>
                  </dl>
                  {analysis.cycles.current.closed ? (
                    <p className="cycles-status-note" role="status">
                      Ciclo {integer(analysis.cycles.current.cycle)} concluído no concurso{' '}
                      <strong>{integer(analysis.cycles.current.last_contest)}</strong> (todas as 25
                      dezenas saíram). O próximo concurso inicia o ciclo{' '}
                      {integer(analysis.cycles.current.cycle + 1)} zerado (0/25).
                    </p>
                  ) : (
                    <div className="cycles-missing-box">
                      <div className="cycles-missing-heading">
                        <h3>
                          Dezenas que faltam para fechar o ciclo (
                          {analysis.cycles.current.missing.length})
                        </h3>
                        <button
                          type="button"
                          className="button button-secondary button-compact"
                          onClick={() => {
                            const text = analysis.cycles!.current!.missing.map(digits).join(' ');
                            void navigator.clipboard
                              ?.writeText(text)
                              .then(() => setCycleCopyNotice('Dezenas faltantes copiadas.'))
                              .catch(() => setCycleCopyNotice(`Faltantes: ${text}`));
                          }}
                        >
                          Copiar Faltantes
                        </button>
                      </div>
                      <div className="cycles-missing-list" aria-label="Dezenas faltantes no ciclo">
                        {analysis.cycles.current.missing.map((n) => (
                          <span key={n}>{digits(n)}</span>
                        ))}
                      </div>
                      {cycleCopyNotice && (
                        <p className="cycles-copy-notice" role="status">
                          {cycleCopyNotice}
                        </p>
                      )}
                    </div>
                  )}
                  <dl
                    className="bets-summary-strip cycles-strip"
                    aria-label="Estatísticas históricas dos ciclos fechados"
                  >
                    <div>
                      <dt>Ciclos fechados</dt>
                      <dd>{integer(analysis.cycles.total_closed)}</dd>
                    </div>
                    <div>
                      <dt>Duração média</dt>
                      <dd>{decimal(analysis.cycles.mean_duration)} concursos</dd>
                    </div>
                    <div>
                      <dt>Mínimo</dt>
                      <dd>
                        {analysis.cycles.min_duration != null
                          ? `${integer(analysis.cycles.min_duration)} concursos`
                          : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt>Máximo</dt>
                      <dd>
                        {analysis.cycles.max_duration != null
                          ? `${integer(analysis.cycles.max_duration)} concursos`
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                </div>
                <div className="cycles-board-panel">
                  <h3>Volante do Ciclo Atual</h3>
                  <LotterySlip>
                    <div
                      className="lottery-board cycle-board"
                      aria-label="Volante do ciclo atual: dezenas de 1 a 25"
                    >
                      {Array.from({ length: 25 }, (_, idx) => {
                        const num = idx + 1;
                        const seen = analysis.cycles!.current!.drawn.find((d) => d.number === num);
                        return (
                          <span
                            key={num}
                            className={seen ? 'is-drawn' : 'is-cycle-missing'}
                            title={
                              seen
                                ? `Dezena ${digits(num)}: saiu no concurso ${seen.first_contest}`
                                : `Dezena ${digits(num)}: ainda não saiu neste ciclo`
                            }
                            aria-label={
                              seen
                                ? `Dezena ${digits(num)}, já sorteada no concurso ${seen.first_contest}`
                                : `Dezena ${digits(num)}, falta sair no ciclo`
                            }
                          >
                            {digits(num)}
                          </span>
                        );
                      })}
                    </div>
                  </LotterySlip>
                  <p className="comparison-slip-caption">
                    Roxo: já saiu no ciclo · Âmbar: falta sair para completar as 25.
                  </p>
                </div>
              </div>
              {analysis.cycles.total_closed > 0 && (
                <div className="cycles-tables-grid">
                  <div>
                    <h3 className="cycles-subheading">Distribuição por Duração</h3>
                    <div
                      className="analysis-table-wrap"
                      tabIndex={0}
                      aria-label="Distribuição de duração dos ciclos fechados"
                    >
                      <table className="analysis-table">
                        <thead>
                          <tr>
                            <th scope="col">Concursos</th>
                            <th scope="col">Ciclos</th>
                            <th scope="col">%</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analysis.cycles.distribution.map((bucket) => (
                            <tr key={bucket.value}>
                              <td>{integer(bucket.value)}</td>
                              <td>{integer(bucket.count)}</td>
                              <td>{decimal(bucket.percentage)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div>
                    <h3 className="cycles-subheading">Últimos Ciclos Fechados</h3>
                    <div
                      className="analysis-table-wrap"
                      tabIndex={0}
                      aria-label="Histórico de ciclos fechados"
                    >
                      <table className="analysis-table">
                        <thead>
                          <tr>
                            <th scope="col">Ciclo</th>
                            <th scope="col">Início</th>
                            <th scope="col">Fechamento</th>
                            <th scope="col">Duração</th>
                            <th scope="col" className="text-cell">
                              Dezenas de Fechamento
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {analysis.cycles.closed_cycles
                            .slice(cyclePage * 10, cyclePage * 10 + 10)
                            .map((item) => (
                              <tr key={item.cycle}>
                                <td>{integer(item.cycle)}</td>
                                <td>{integer(item.start_contest)}</td>
                                <td>{integer(item.end_contest)}</td>
                                <td>{integer(item.duration)}</td>
                                <td className="text-cell">
                                  {item.closing_numbers.map(digits).join(' ')}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                    {analysis.cycles.closed_cycles.length > 10 && (
                      <div className="combo-pagination cycles-pagination">
                        <button
                          type="button"
                          className="button button-secondary button-compact"
                          disabled={cyclePage === 0}
                          onClick={() => setCyclePage((p) => Math.max(0, p - 1))}
                        >
                          Anterior
                        </button>
                        <span>
                          Página {cyclePage + 1} de{' '}
                          {Math.ceil(analysis.cycles.closed_cycles.length / 10)}
                        </span>
                        <button
                          type="button"
                          className="button button-secondary button-compact"
                          disabled={(cyclePage + 1) * 10 >= analysis.cycles.closed_cycles.length}
                          onClick={() => setCyclePage((p) => p + 1)}
                        >
                          Próxima
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <p className="analysis-footnote">
                O ciclo acompanha a cobertura histórica das 25 dezenas a partir do concurso 1. Como
                cada sorteio é independente, dezenas faltantes no ciclo não possuem maior
                probabilidade teórica de sorteio.
              </p>
            </section>
          )}

          <section className="analysis-conclusion" aria-labelledby="conclusion-heading">
            <h2 id="conclusion-heading">Resumo Descritivo</h2>
            <p>
              Fibonacci apareceu em média em <strong>{decimal(fib?.mean)} dezenas</strong> por
              concurso. As quantidades mais comuns foram {modes(fib)}. A análise usa somente as
              dezenas 01, 02, 03, 05, 08, 13 e 21.
            </p>
            <p>
              Esses indicadores descrevem o histórico e ajudam a construir critérios para testes.
              Frequência, atraso e classificação não modificam a probabilidade teórica de uma
              combinação específica em um sorteio uniforme.
            </p>
          </section>
        </>
      )}
      <details className="analysis-definitions">
        <summary>Como os Indicadores são Calculados</summary>
        <dl>
          <dt>Frequência e Atraso</dt>
          <dd>
            Frequência = concursos com a dezena ÷ concursos da janela. Atraso conta concursos desde
            a última ocorrência até o final da janela; só é exato se não houver lacunas nesse
            trecho. Ausência em toda a janela não fornece um atraso exato.
          </dd>
          <dt>Primos e Fibonacci</dt>
          <dd>
            Primos: 02, 03, 05, 07, 11, 13, 17, 19 e 23. Fibonacci: 01, 02, 03, 05, 08, 13 e 21, com
            o 1 contado uma única vez.
          </dd>
          <dt>Moldura e Miolo</dt>
          <dd>
            Moldura são as 16 posições da borda do volante 5 × 5. Miolo são as nove posições
            internas.
          </dd>
          <dt>Sequências e Repetidas</dt>
          <dd>
            Maior sequência é o maior trecho de dezenas consecutivas. Pares consecutivos conta
            vizinhos com diferença 1; 01, 02, 03 tem dois pares e sequência de três. Repetidas são
            dezenas em comum com o concurso imediatamente anterior.
          </dd>
          <dt>Classes e Comparações</dt>
          <dd>
            Ranking de frequência decrescente, com desempate por dezena crescente: 8 quentes, 9
            neutras e 8 frias. A comparação geral usa todos os resultados da mesma revisão,
            incluindo a própria janela; é descritiva, não um teste preditivo.
          </dd>
          <dt>Ciclo das Dezenas</dt>
          <dd>
            A partir do concurso 1, acumula todas as dezenas sorteadas até que as 25 apareçam ao
            menos uma vez. Ao fechar as 25 dezenas, o concurso seguinte inicia um novo ciclo zerado.
            É uma medida descritiva do histórico, sem efeito sobre a probabilidade de sorteios
            futuros.
          </dd>
          <dt>Janelas</dt>
          <dd>
            Últimos N considera os N concursos disponíveis mais recentes. Intervalo seleciona
            números de concursos, não datas. Lacunas são informadas e não são preenchidas
            artificialmente.
          </dd>
        </dl>
      </details>
    </section>
  );
}
