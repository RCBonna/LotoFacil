import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronLeft,
  ChevronRight,
  Database,
  ExternalLink,
  Grid2X2,
  Info,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { request } from './api';
import type { Connection, Job, ResultsPage } from './api';

const busyStates = ['running', 'applying', 'cancelling'];
const number = (value: number) => value.toLocaleString('pt-BR');

export function Results({
  connection,
  onRefresh,
}: {
  connection: Connection;
  onRefresh: () => Promise<void>;
}) {
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState('');
  const [rows, setRows] = useState<ResultsPage>({ rows: [], next_before: null });
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [pollEpoch, setPollEpoch] = useState(0);
  const [search, setSearch] = useState('');
  const [contest, setContest] = useState<number | undefined>();
  const [cursors, setCursors] = useState<(number | undefined)[]>([undefined]);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const lastCompleted = useRef('');
  const summary = connection.summary;
  const online = connection.state === 'online';
  const busy = starting || (!!job && (busyStates.includes(job.state) || job.state === 'review'));
  const before = cursors[cursors.length - 1];

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!online) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    void request<Job | null>('/tasks/current', { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setJob(value);
      })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [online]);

  useEffect(() => {
    if (!job || !busyStates.includes(job.state)) return;
    const controller = new AbortController();
    let timer = 0;
    let disposed = false;
    async function poll() {
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        const updated = await request<Job>(`/tasks/${job!.id}`, { signal: controller.signal });
        if (!controller.signal.aborted) setJob(updated);
        if (busyStates.includes(updated.state) && !controller.signal.aborted)
          timer = window.setTimeout(poll, 700);
      } catch (cause) {
        if (!disposed && !controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Falha ao acompanhar a tarefa.');
        if (!disposed && controller.signal.aborted)
          setError(
            'O acompanhamento foi interrompido. Use Retomar Acompanhamento; a tarefa pode continuar no serviço.'
          );
      } finally {
        clearTimeout(timeout);
      }
    }
    timer = window.setTimeout(poll, 200);
    return () => {
      disposed = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [job?.id, job?.state, pollEpoch]);

  useEffect(() => {
    if (job?.state === 'completed' && lastCompleted.current !== job.id) {
      lastCompleted.current = job.id;
      setCursors([undefined]);
      setContest(undefined);
      setSearch('');
      void onRefresh();
    }
  }, [job, onRefresh]);

  useEffect(() => {
    if (!online) return;
    const controller = new AbortController();
    let disposed = false;
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    setLoading(true);
    const params = new URLSearchParams();
    if (before) params.set('before', String(before));
    if (contest) params.set('contest', String(contest));
    void request<ResultsPage>(`/results?${params}`, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) {
          setRows(value);
          setError('');
        }
      })
      .catch((cause) => {
        if (!disposed)
          setError(
            controller.signal.aborted
              ? 'A consulta demorou demais. Verifique a conexão e tente novamente.'
              : cause instanceof Error
                ? cause.message
                : 'Falha ao consultar resultados.'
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
  }, [online, summary?.revision, before, contest]);

  async function start(path: string, file?: File) {
    setError('');
    setStarting(true);
    try {
      if (file && (!file.name.toLowerCase().endsWith('.xlsx') || file.size > 10 * 1024 * 1024))
        throw new Error('Selecione um arquivo XLSX de até 10 MB.');
      const result = await request<Job>(path, {
        method: 'POST',
        body: file,
        headers: file ? { 'Content-Type': 'application/octet-stream' } : undefined,
        signal: AbortSignal.timeout(20000),
      });
      if (mounted.current) setJob(result);
    } catch (cause) {
      if (mounted.current)
        setError(cause instanceof Error ? cause.message : 'Não foi possível iniciar a operação.');
    } finally {
      if (mounted.current) setStarting(false);
    }
  }

  async function action(kind: 'confirm' | 'cancel') {
    if (!job) return;
    setError('');
    setStarting(true);
    try {
      setJob(
        await request<Job>(`/tasks/${job.id}/${kind}`, {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
        })
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha na operação.');
    } finally {
      setStarting(false);
    }
  }

  return (
    <>
      <div className="results-actions">
        <div className="action-group">
          <button
            className="button button-primary"
            disabled={!online || busy}
            onClick={() => void start(summary?.total ? '/imports/update' : '/imports/official')}
          >
            <RefreshCw size={15} />
            {summary?.total ? 'Atualizar Resultados' : 'Buscar na Caixa'}
          </button>
          <button
            className="button button-secondary"
            disabled={!online || busy}
            onClick={() => input.current?.click()}
          >
            <ArrowUpFromLine size={15} />
            Importar Planilha
          </button>
          <input
            ref={input}
            type="file"
            accept=".xlsx"
            className="file-input"
            aria-label="Selecionar planilha XLSX"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void start('/imports/file', file);
              event.target.value = '';
            }}
          />
        </div>
        {!!summary?.total && (
          <button
            className="text-button"
            disabled={!online || busy}
            onClick={() => void start('/imports/official')}
          >
            Buscar Histórico na Caixa
          </button>
        )}
      </div>
      {error && (
        <div className="operation-error" role="alert">
          <Info size={18} />
          <span>{error}</span>
          <button className="icon-button" aria-label="Fechar mensagem" onClick={() => setError('')}>
            <X size={16} />
          </button>
          <button
            className="text-button"
            onClick={() =>
              void request<Job | null>('/tasks/current')
                .then((value) => {
                  setJob(value);
                  setPollEpoch((previous) => previous + 1);
                  setError('');
                })
                .catch(() => setError('Serviço indisponível. Tente verificar a conexão.'))
            }
          >
            Retomar Acompanhamento
          </button>
        </div>
      )}
      {job && (
        <section className="import-review" aria-labelledby="import-heading">
          <div className="panel-heading">
            <div>
              <h2 id="import-heading">
                {job.state === 'review'
                  ? 'Revisar Importação'
                  : job.state === 'completed'
                    ? 'Importação Concluída'
                    : 'Acompanhamento da Importação'}
              </h2>
              <span>{job.source}</span>
            </div>
            <span className="subtle-badge">
              {job.state === 'review'
                ? 'Aguardando confirmação'
                : busyStates.includes(job.state)
                  ? 'Em andamento'
                  : job.state === 'completed'
                    ? 'Concluída'
                    : job.state === 'cancelled'
                      ? 'Cancelada'
                      : 'Não concluída'}
            </span>
          </div>
          <div className="import-content">
            <p aria-live="polite">{job.message}</p>
            {job.total > 0 && (
              <div className="task-progress">
                <progress max={job.total} value={job.done} aria-label="Concursos consultados" />
                <span>
                  {job.done} de {job.total}
                </span>
              </div>
            )}
            {job.report && (
              <>
                <dl className="import-summary">
                  <div>
                    <dt>Novos</dt>
                    <dd>{number(job.report.new)}</dd>
                  </div>
                  <div>
                    <dt>Repetidos</dt>
                    <dd>{number(job.report.unchanged)}</dd>
                  </div>
                  <div>
                    <dt>Inválidos</dt>
                    <dd>{number(job.report.rejected)}</dd>
                  </div>
                  <div>
                    <dt>Divergências</dt>
                    <dd>{number(job.report.conflicts)}</dd>
                  </div>
                  {job.state === 'completed' && (
                    <div>
                      <dt>Incluídos</dt>
                      <dd>{number(job.report.added)}</dd>
                    </div>
                  )}
                </dl>
                {job.report.issues.length > 0 && (
                  <details className="import-issues">
                    <summary>
                      Ver ocorrências ({job.report.issues.length}
                      {job.report.issues_truncated ? ' primeiras' : ''})
                    </summary>
                    <ul>
                      {job.report.issues.map((issue, index) => (
                        <li key={index}>
                          {issue.row ? `Linha ${issue.row}. ` : ''}
                          {issue.contest ? `Concurso ${issue.contest}: ` : ''}
                          {issue.message}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
            {job.state === 'review' && (
              <>
                <p className="review-explanation">
                  Somente concursos novos e válidos serão incluídos. Repetidos e divergências não
                  substituirão dados existentes.
                </p>
                <div className="action-group">
                  <button
                    className="button button-primary"
                    disabled={starting}
                    onClick={() => void action('confirm')}
                  >
                    <Database size={15} />
                    {job.report?.new ? 'Confirmar Importação' : 'Concluir Revisão'}
                  </button>
                  <button
                    className="button button-secondary"
                    disabled={starting}
                    onClick={() => void action('cancel')}
                  >
                    Descartar
                  </button>
                </div>
              </>
            )}
            {job.state === 'running' && (
              <button
                className="button button-secondary"
                disabled={starting}
                onClick={() => void action('cancel')}
              >
                Cancelar Leitura
              </button>
            )}
          </div>
        </section>
      )}
      <div className="results-layout">
        <section className="results-panel" aria-labelledby="history-heading">
          <div className="panel-heading">
            <div>
              <h2 id="history-heading">Histórico de Concursos</h2>
              <span>
                {summary?.total
                  ? `${number(summary.total)} concursos no SQLite · revisão ${summary.revision}`
                  : 'Resultados oficiais, organizados por concurso'}
              </span>
            </div>
            <span className="subtle-badge">
              {summary?.total ? `Até ${summary.last_contest}` : 'Sem dados'}
            </span>
          </div>
          {summary?.total ? (
            <>
              <form
                className="results-filter"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (
                    search &&
                    (!/^\d+$/.test(search) || Number(search) < 1 || Number(search) > 1000000)
                  ) {
                    setError('Informe um número de concurso válido.');
                    return;
                  }
                  setContest(search ? Number(search) : undefined);
                  setCursors([undefined]);
                }}
              >
                <label htmlFor="contest-filter">Buscar Concurso</label>
                <div className="action-group">
                  <input
                    id="contest-filter"
                    inputMode="numeric"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Ex.: 3813"
                  />
                  <button className="button button-secondary" type="submit" disabled={loading}>
                    <Search size={14} />
                    Buscar
                  </button>
                  {contest && (
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => {
                        setContest(undefined);
                        setSearch('');
                        setCursors([undefined]);
                      }}
                    >
                      Limpar
                    </button>
                  )}
                </div>
              </form>
              <div
                className="results-table-wrap"
                tabIndex={0}
                aria-label="Tabela de resultados, role horizontalmente para ver todas as dezenas"
              >
                <table className="results-table">
                  <caption className="sr-only">Concurso e 15 dezenas em ordem crescente</caption>
                  <thead>
                    <tr>
                      <th scope="col">Concurso</th>
                      {Array.from({ length: 15 }, (_, i) => (
                        <th key={i} scope="col">
                          D{String(i + 1).padStart(2, '0')}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.rows.map((draw) => (
                      <tr key={draw.contest}>
                        <th scope="row">{draw.contest}</th>
                        {draw.numbers.map((n, i) => (
                          <td key={i}>{String(n).padStart(2, '0')}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {loading && (
                <p className="table-feedback" aria-live="polite">
                  Consultando resultados…
                </p>
              )}
              {!loading && rows.rows.length === 0 && (
                <p className="table-feedback">Nenhum concurso encontrado para esta consulta.</p>
              )}
              <div className="pagination">
                <button
                  className="button button-secondary"
                  disabled={loading || cursors.length === 1}
                  onClick={() => setCursors((previous) => previous.slice(0, -1))}
                >
                  <ChevronLeft size={15} />
                  Mais Recentes
                </button>
                <span>Até 30 por página</span>
                <button
                  className="button button-secondary"
                  disabled={loading || !rows.next_before}
                  onClick={() =>
                    setCursors((previous) => [...previous, rows.next_before ?? undefined])
                  }
                >
                  Mais Antigos
                  <ChevronRight size={15} />
                </button>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <div className="empty-symbol" aria-hidden="true">
                <Database size={30} strokeWidth={1.3} />
                <span>
                  <ArrowDownToLine size={15} />
                </span>
              </div>
              <h3>Seu Histórico Começa Aqui</h3>
              <p>
                Busque o histórico oficial na Caixa ou importe uma planilha XLSX. Revise os dados
                antes de gravar o concurso e as 15 dezenas sorteadas.
              </p>
              <a
                className="text-button"
                href="https://loterias.caixa.gov.br/Paginas/Lotofacil.aspx"
                target="_blank"
                rel="noopener noreferrer"
              >
                Consultar a Fonte Oficial
                <ExternalLink size={14} />
              </a>
            </div>
          )}
          <div className="next-step">
            <Info size={17} />
            <p>
              {summary?.missing
                ? `${number(summary.missing)} concursos ausentes até o último registro local. Use Atualizar Resultados para preencher as lacunas.`
                : 'Os arquivos originais são preservados. Nenhuma data, premiação ou informação extra é guardada na tabela de resultados.'}
            </p>
          </div>
        </section>
        <aside className="board-panel" aria-labelledby="board-heading">
          <div className="board-title">
            <Grid2X2 size={17} />
            <h2 id="board-heading">O Volante</h2>
          </div>
          <p>25 dezenas. Cada jogo simples reúne 15 delas.</p>
          <div
            className="lottery-board"
            role="img"
            aria-label="Referência estática do volante da Lotofácil: números de 1 a 25, em cinco linhas e cinco colunas. Nenhuma dezena selecionada."
          >
            {Array.from({ length: 25 }, (_, i) => (
              <span key={i}>{String(i + 1).padStart(2, '0')}</span>
            ))}
          </div>
          <span className="board-caption">Referência visual · sem seleção</span>
          <div className="board-explanation">
            <h3>Dados Antes dos Indicadores</h3>
            <p>
              O histórico validado será a base das análises, combinações e simulações nas próximas
              etapas.
            </p>
          </div>
        </aside>
      </div>
      <section className="data-section" aria-labelledby="data-heading">
        <h2 id="data-heading">Sobre os Dados</h2>
        <dl className="data-summary">
          <div>
            <dt>Fonte</dt>
            <dd>Caixa ou XLSX selecionado</dd>
          </div>
          <div>
            <dt>Dados de cada concurso</dt>
            <dd>Número + 15 dezenas</dd>
          </div>
          <div>
            <dt>Armazenamento</dt>
            <dd>SQLite local · fora do OneDrive</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
