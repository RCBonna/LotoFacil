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
  sum: 'Soma das Dezenas',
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

  function showComposition(key: string, distribution = false) {
    if (distribution) setMetricKey(key);
    else setCompositionKey(key);
    if (window.matchMedia('(max-width: 1200px)').matches)
      requestAnimationFrame(() =>
        document
          .getElementById(distribution ? 'distribution-composition' : 'metrics-composition')
          ?.scrollIntoView({ block: 'nearest' })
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
                      <th scope="col">Δ p.p.</th>
                      <th scope="col">Atraso</th>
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
                        <td>
                          {f.delta_pp > 0 ? '+' : ''}
                          {decimal(f.delta_pp)}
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
                ao histórico.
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
                            {labels[metric.key]}
                          </button>
                        </th>
                        <td>{decimal(metric.mean)}</td>
                        <td>
                          {decimal(
                            analysis.historical.metrics.find((m) => m.key === metric.key)?.mean
                          )}
                        </td>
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
                    onChange={(event) => showComposition(event.target.value, true)}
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

          <section className="analysis-section spaced-section" aria-labelledby="positions-heading">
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
                    <th scope="col">Mais Comum</th>
                  </tr>
                </thead>
                <tbody>
                  {(['rows', 'columns'] as const).flatMap((axis) =>
                    analysis.selected[axis].map((metric, index) => (
                      <tr key={metric.key}>
                        <th scope="row" className="text-cell">
                          {axis === 'rows' ? 'Linha' : 'Coluna'} {index + 1}
                        </th>
                        <td>{decimal(metric.mean)}</td>
                        <td>{decimal(analysis.historical[axis][index].mean)}</td>
                        <td>{modes(metric)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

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
