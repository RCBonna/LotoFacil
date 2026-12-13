import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { request } from './api';
import type { Connection, WindowInfo } from './api';
interface Job {
  state: string;
  processed: number;
  total: number;
  revision: number;
  window: WindowInfo;
  k: number;
  expected: number;
  probability: number;
  groups: number;
  message: string;
}
interface Result {
  job: Job | null;
  rows: {
    numbers: number[];
    count: number;
    percentage: number;
    last_contest?: number | null;
    delay?: number;
    lift?: number;
  }[];
  page: number;
  has_more: boolean;
}
const percent = (n: number) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
export function Combinations({ connection }: { connection: Connection }) {
  const [mode, setMode] = useState('last');
  const [count, setCount] = useState('30');
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState(String(connection.summary?.last_contest ?? 1));
  const [k, setK] = useState(2);
  const [kind, setKind] = useState('ranking');
  const [sort, setSort] = useState<'count' | 'delay'>('count');
  const [numbers, setNumbers] = useState('');
  const [data, setData] = useState<Result | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const running = data?.job?.state === 'running';
  const online = connection.state === 'online';
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const r = await request<Result>(`/combinations?page=${page}`);
        if (!disposed) {
          setData(r);
          setError('');
        }
      } catch (e) {
        if (!disposed) setError(e instanceof Error ? e.message : 'Falha ao consultar cálculo.');
      } finally {
        if (!disposed) timer = setTimeout(() => void poll(), 700);
      }
    }
    if (online) void poll();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [page, online]);
  async function start(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const ns =
        kind === 'specific'
          ? numbers
              .trim()
              .split(/[\s,;]+/)
              .map(Number)
          : undefined;
      await request('/combinations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          window: mode,
          ...(mode === 'last'
            ? { count: Number(count) }
            : mode === 'range'
              ? { from: Number(from), to: Number(to) }
              : {}),
          k,
          numbers: ns,
          sort: kind === 'ranking' ? sort : undefined,
        }),
      });
      setPage(0);
      setData(await request<Result>('/combinations'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao iniciar cálculo.');
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    try {
      await request('/combinations/cancel', { method: 'POST' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao cancelar.');
    }
  }
  return (
    <div>
      <p className="analysis-context">
        Conte quantas vezes um grupo apareceu junto, independentemente das outras dezenas. O ranking
        mostra somente grupos observados; a consulta específica também mostra zero ocorrências.
      </p>
      <form className="analysis-filters" onSubmit={(e) => void start(e)}>
        <label className="filter-field">
          Janela
          <select value={mode} onChange={(e) => setMode(e.target.value)} disabled={running}>
            <option value="last">Mais Recentes</option>
            <option value="all">Histórico Completo</option>
            <option value="range">Intervalo de Concursos</option>
          </select>
        </label>
        {mode === 'last' && (
          <label className="filter-field">
            Quantidade
            <input
              type="number"
              min="1"
              max="1000000"
              required
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          </label>
        )}
        {mode === 'range' && (
          <>
            <label className="filter-field">
              Do Concurso
              <input
                type="number"
                min="1"
                required
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label className="filter-field">
              Até o Concurso
              <input
                type="number"
                min="1"
                max="1000000"
                required
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </>
        )}
        <label className="filter-field">
          Tamanho do Grupo
          <select value={k} onChange={(e) => setK(Number(e.target.value))}>
            {Array.from({ length: 14 }, (_, i) => (
              <option key={i + 2} value={i + 2}>
                {i + 2} dezenas
              </option>
            ))}
          </select>
        </label>
        <label className="filter-field">
          Consulta
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="ranking">Ranking</option>
            <option value="specific">Grupo Específico</option>
          </select>
        </label>
        {kind === 'ranking' && (
          <label className="filter-field">
            Ordenação
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as 'count' | 'delay')}
              disabled={running}
            >
              <option value="count">Mais Frequentes</option>
              <option value="delay">Maior Atraso</option>
            </select>
          </label>
        )}
        {kind === 'specific' && (
          <label className="filter-field combo-numbers">
            Dezenas Separadas por Espaço
            <input
              required
              value={numbers}
              onChange={(e) => setNumbers(e.target.value)}
              placeholder="01 02"
            />
          </label>
        )}
        <button className="button button-primary" disabled={!online || running || busy}>
          {busy ? 'Iniciando…' : 'Calcular Combinações'}
        </button>
        {running && (
          <button type="button" className="button button-secondary" onClick={() => void cancel()}>
            Cancelar Cálculo
          </button>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      {!online && <p role="status">Reconecte o serviço para consultar as combinações.</p>}
      {!data?.job && (
        <p>
          Escolha a janela e o tamanho do grupo para iniciar. Grupos maiores podem exigir mais tempo
          de processamento.
        </p>
      )}
      {data?.job && (
        <>
          <section className="analysis-context" aria-label="Resultado do cálculo">
            <strong>
              {data.job.k} dezenas · {fmt(data.job.total)} concursos · revisão {data.job.revision}
            </strong>
            <span>
              Intervalo efetivo: {data.job.window.first_contest ?? '—'} a{' '}
              {data.job.window.last_contest ?? '—'} · lacunas: {data.job.window.missing}
            </span>
            <p role="status">
              {running
                ? `Processando ${fmt(data.job.processed)} de ${fmt(data.job.total)} concursos…`
                : data.job.message}
            </p>
            {running && (
              <progress
                aria-label="Progresso do cálculo"
                value={data.job.processed}
                max={Math.max(1, data.job.total)}
              />
            )}
            <span>
              Referência uniforme para cada grupo: {fmt(data.job.probability * 100)}% de inclusão
              por sorteio; {fmt(data.job.expected)} ocorrências esperadas nesta amostra. Frequência
              histórica não prevê o próximo resultado.
            </span>
            {connection.summary?.revision !== data.job.revision && (
              <p className="gap-note">
                A base foi atualizada. Calcule novamente para usar a revisão atual.
              </p>
            )}
          </section>
          {data.job.state === 'completed' && (
            <section className="analysis-section">
              <div className="analysis-section-heading">
                <h2>Grupos Encontrados</h2>
                <span>
                  {fmt(data.job.groups)} {data.job.groups === 1 ? 'grupo' : 'grupos'}
                </span>
              </div>
              <div
                className="combo-table"
                role="region"
                tabIndex={0}
                aria-label="Grupos encontrados, tabela com rolagem horizontal"
              >
                <table>
                  <thead>
                    <tr>
                      <th>Grupo</th>
                      <th>Ocorrências</th>
                      <th>Por Concurso</th>
                      <th>Lift (Obs/Esp)</th>
                      <th>Último</th>
                      <th>Atraso</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={r.numbers.join('-')}>
                        <td>{r.numbers.map((n) => String(n).padStart(2, '0')).join(' · ')}</td>
                        <td>{fmt(r.count)}</td>
                        <td>{percent(r.percentage)}%</td>
                        <td>{r.lift != null ? `${percent(r.lift)}×` : '—'}</td>
                        <td>{r.last_contest ?? '—'}</td>
                        <td>{r.delay ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.rows.length === 0 && (
                <p className="combo-empty">Nenhum grupo observado nesta janela.</p>
              )}
              <div className="combo-pagination">
                <button
                  className="button button-secondary"
                  aria-label="Ir para a primeira página"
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
                <span aria-live="polite">
                  Página {page + 1} de {Math.max(1, Math.ceil(data.job.groups / 30))}
                </span>
                <button
                  className="button button-secondary"
                  disabled={!data.has_more}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </button>
                <button
                  className="button button-secondary"
                  aria-label="Ir para a última página"
                  disabled={page >= Math.max(0, Math.ceil(data.job.groups / 30) - 1)}
                  onClick={() => setPage(Math.max(0, Math.ceil(data.job!.groups / 30) - 1))}
                >
                  Fim
                </button>
              </div>
            </section>
          )}
        </>
      )}
      <details className="combo-definitions">
        <summary>Como o Cálculo Funciona</summary>
        <p>
          Cada grupo é contado uma vez por concurso. Empates seguem a ordem crescente das dezenas. O
          ranking é paginado em 30 linhas. Apenas o último cálculo completo fica em memória,
          identificado pela janela, tamanho, grupo e revisão; nada é gravado no SQLite.
        </p>
        <p>
          A probabilidade teórica de inclusão é C(25 − k, 15 − k) / C(25, 15). Ela se refere ao
          grupo estar contido nas 15 dezenas sorteadas, sob sorteio uniforme. Cancelar descarta
          resultados parciais.
        </p>
      </details>
    </div>
  );
}
