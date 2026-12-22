import { LotterySlip } from './LotterySlip';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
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
import type { Connection, Job, NextContest, ResultsPage, Draw } from './api';

const busyStates = ['running', 'applying', 'cancelling'];
const hasReviewItems = (current: Job | null) =>
  !!current &&
  current.state === 'review' &&
  ((current.report?.new ?? 0) > 0 ||
    (current.report?.dates_completed ?? 0) > 0 ||
    (current.report?.rejected ?? 0) > 0 ||
    (current.report?.conflicts ?? 0) > 0 ||
    (current.report?.issues.length ?? 0) > 0);
const drawDate = (value?: string | null) =>
  value ? value.split('-').reverse().join('/') : 'Não informada';
const importDate = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
    : 'Nenhuma importação confirmada';
const number = (value: number) => value.toLocaleString('pt-BR');
const money = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const brl = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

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
  const [page, setPage] = useState(0);
  const [selectedDraw, setSelectedDraw] = useState<Draw | null>(null);
  const [fetchingPrizes, setFetchingPrizes] = useState(false);
  const [prizeError, setPrizeError] = useState('');
  const [nextContest, setNextContest] = useState<NextContest | null>(null);
  const [nextLoading, setNextLoading] = useState(false);
  const [nextError, setNextError] = useState(false);
  const [nextEpoch, setNextEpoch] = useState(0);
  const [backingUp, setBackingUp] = useState(false);
  const [backupNotice, setBackupNotice] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const board = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const lastCompleted = useRef('');
  const autoDismissed = useRef('');
  const summary = connection.summary;
  const online = connection.state === 'online';
  const showImportPanel =
    !!job && job.state !== 'cancelled' && (job.state !== 'review' || hasReviewItems(job));
  const busy = starting || (!!job && (busyStates.includes(job.state) || hasReviewItems(job)));
  const lastPage = Math.max(0, Math.ceil((contest ? 1 : (summary?.total ?? 0)) / 30) - 1);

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
    if (!online) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    setNextLoading(true);
    setNextError(false);
    void request<NextContest>('/bets/next', { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) {
          setNextContest(value);
          setNextError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setNextError(true);
      })
      .finally(() => {
        clearTimeout(timer);
        if (!controller.signal.aborted) setNextLoading(false);
      });
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [online, summary?.revision, nextEpoch]);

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
    if (job?.state === 'review' && !hasReviewItems(job) && autoDismissed.current !== job.id) {
      autoDismissed.current = job.id;
      const id = job.id;
      setImportNotice('Base já atualizada — nenhum resultado novo para revisar.');
      setJob(null);
      void request<Job>(`/tasks/${id}/cancel`, {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
      }).catch(() => {});
    }
  }, [job]);

  useEffect(() => {
    if (job?.state === 'completed' && lastCompleted.current !== job.id) {
      lastCompleted.current = job.id;
      setPage(0);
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
    setSelectedDraw(null);
    const params = new URLSearchParams();
    params.set('page', String(page));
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
  }, [online, summary?.revision, page, contest]);

  function selectDraw(draw: Draw) {
    if (loading) return;
    setSelectedDraw(draw);
    setPrizeError('');
    if (window.matchMedia('(max-width: 1100px)').matches) {
      requestAnimationFrame(() => board.current?.scrollIntoView({ block: 'start' }));
    }
  }

  async function loadContestPrizes(contestNumber: number) {
    setFetchingPrizes(true);
    setPrizeError('');
    try {
      const updated = await request<Draw>(`/results/${contestNumber}/prizes`, {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
      });
      if (mounted.current) {
        setSelectedDraw(updated);
        setRows((previous) => ({
          ...previous,
          rows: previous.rows.map((item) => (item.contest === updated.contest ? updated : item)),
        }));
      }
    } catch (cause) {
      if (mounted.current) {
        setPrizeError(
          cause instanceof Error ? cause.message : 'Falha ao buscar a premiação na Caixa.'
        );
      }
    } finally {
      if (mounted.current) setFetchingPrizes(false);
    }
  }

  async function start(path: string, file?: File) {
    setError('');
    setImportNotice('');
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

  async function createBackup() {
    setError('');
    setBackupNotice('');
    setBackingUp(true);
    try {
      const info = await request<{
        filename: string;
        bytes: number;
        total_results: number;
        total_bets: number;
      }>('/backups', {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
      });
      if (mounted.current) {
        setBackupNotice(
          `Backup consistente gravado em backups/${info.filename} (${number(info.total_results)} concursos e ${number(info.total_bets)} apostas).`
        );
      }
    } catch (cause) {
      if (mounted.current)
        setError(cause instanceof Error ? cause.message : 'Falha ao criar backup.');
    } finally {
      if (mounted.current) setBackingUp(false);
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
          <button
            type="button"
            className="button button-secondary"
            disabled={!online || busy || backingUp}
            onClick={() => void createBackup()}
          >
            <Database size={15} />
            {backingUp ? 'Criando Backup…' : 'Criar Backup Agora'}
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
      <p className="last-import">
        Última importação confirmada: <strong>{importDate(summary?.last_import_at)}</strong>
        {summary?.last_import_at && <span> · horário de Brasília</span>}
      </p>
      {backupNotice && (
        <p className="last-import" aria-live="polite">
          <strong>{backupNotice}</strong>
        </p>
      )}
      {importNotice && (
        <p className="last-import" role="status">
          <strong>{importNotice}</strong>
        </p>
      )}
      {!!summary?.dates_missing && (
        <p className="date-note">
          {number(summary.dates_missing)} concursos ainda sem data. Use Atualizar Resultados para
          conferir e preencher as datas a partir do histórico oficial.
        </p>
      )}
      {showImportPanel && job && (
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
                {job.state === 'completed' && !!job.report.bets_checked && (
                  <p role="status">
                    {number(job.report.bets_checked)} apostas conferidas
                    {job.report.bets_winning
                      ? ` · ${number(job.report.bets_winning)} premiada(s) (${((job.report.bets_gain_cents ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})`
                      : ' · nenhuma premiada'}
                    . Consulte os detalhes em Minhas Apostas.
                  </p>
                )}
                {!!job.report.dates_completed && (
                  <p>
                    {number(job.report.dates_completed)} datas de concursos já existentes{' '}
                    {job.state === 'completed' ? 'preenchidas' : 'serão preenchidas'}, sem alterar
                    as dezenas.
                  </p>
                )}
                {job.state === 'review' &&
                  job.report.new > 0 &&
                  job.report.new <= 10 &&
                  !!job.report.preview_draws?.length && (
                    <section className="small-import-preview" aria-labelledby="new-draws-heading">
                      <h3 id="new-draws-heading">Concursos Antes da Inclusão</h3>
                      <div
                        className="results-table-wrap"
                        tabIndex={0}
                        role="region"
                        aria-label="Concursos novos para conferência"
                      >
                        <table className="results-table">
                          <thead>
                            <tr>
                              <th>Concurso</th>
                              <th>Data do Sorteio</th>
                              <th>Dezenas Sorteadas</th>
                            </tr>
                          </thead>
                          <tbody>
                            {job.report.preview_draws.map((draw) => (
                              <tr key={draw.contest}>
                                <th scope="row">{draw.contest}</th>
                                <td>{drawDate(draw.draw_date)}</td>
                                <td>
                                  {draw.numbers.map((n) => String(n).padStart(2, '0')).join(' · ')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {job.report.preview_draws.some((draw) => draw.prize_tiers?.length) && (
                        <div className="import-prizes" aria-label="Premiação oficial dos concursos">
                          {job.report.preview_draws
                            .filter((draw) => draw.prize_tiers?.length)
                            .map((draw) => (
                              <div className="import-prize-card" key={`prizes-${draw.contest}`}>
                                <h4>Premiação · Concurso {draw.contest}</h4>
                                <dl className="import-prize-list">
                                  {draw.prize_tiers!.map((tier) => (
                                    <div key={tier.hits}>
                                      <dt>{tier.hits} acertos</dt>
                                      <dd>
                                        {tier.winners === 0
                                          ? 'Não houve acertador'
                                          : `${number(tier.winners)} ${tier.winners === 1 ? 'aposta ganhadora' : 'apostas ganhadoras'}, ${money(tier.prize_cents)}`}
                                      </dd>
                                    </div>
                                  ))}
                                </dl>
                              </div>
                            ))}
                        </div>
                      )}
                    </section>
                  )}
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
                  Concursos novos e válidos serão incluídos; datas ausentes poderão ser preenchidas.
                  Repetidos e divergências não substituirão dados existentes.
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
                  setPage(0);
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
                        setPage(0);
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
                  <caption className="sr-only">
                    Concurso, data do sorteio e 15 dezenas em ordem crescente
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Concurso</th>
                      <th scope="col">Data do Sorteio</th>
                      {Array.from({ length: 15 }, (_, i) => (
                        <th key={i} scope="col">
                          D{String(i + 1).padStart(2, '0')}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.rows.map((draw) => (
                      <tr
                        key={draw.contest}
                        className={
                          selectedDraw?.contest === draw.contest ? 'selected-draw' : undefined
                        }
                        onClick={() => selectDraw(draw)}
                      >
                        <th scope="row">
                          <button
                            type="button"
                            className="contest-select"
                            aria-label={`Ver concurso ${draw.contest} no volante`}
                            aria-pressed={selectedDraw?.contest === draw.contest}
                            disabled={loading}
                            onClick={(event) => {
                              event.stopPropagation();
                              selectDraw(draw);
                            }}
                          >
                            {draw.contest}
                          </button>
                        </th>
                        <td>{drawDate(draw.draw_date)}</td>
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
                  aria-label="Ir para a primeira página"
                  disabled={loading || page === 0}
                  onClick={() => setPage(0)}
                >
                  <ChevronsLeft size={15} />
                  Início
                </button>
                <button
                  className="button button-secondary"
                  disabled={loading || page === 0}
                  onClick={() => setPage((previous) => previous - 1)}
                >
                  <ChevronLeft size={15} />
                  Mais Recentes
                </button>
                <span aria-live="polite">
                  Página {page + 1} de {lastPage + 1}
                </span>
                <button
                  className="button button-secondary"
                  disabled={loading || page >= lastPage}
                  onClick={() => setPage((previous) => previous + 1)}
                >
                  Mais Antigos
                  <ChevronRight size={15} />
                </button>
                <button
                  className="button button-secondary"
                  aria-label="Ir para a última página"
                  disabled={loading || page >= lastPage}
                  onClick={() => setPage(lastPage)}
                >
                  Fim
                  <ChevronsRight size={15} />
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
                antes de gravar o concurso, a data e as 15 dezenas sorteadas.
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
                : 'Os arquivos originais são preservados. A base local guarda concurso, data do sorteio, 15 dezenas e premiação oficial.'}
            </p>
          </div>
        </section>
        <aside className="board-panel" ref={board} aria-labelledby="board-heading">
          <div className="board-title">
            <Grid2X2 size={17} />
            <h2 id="board-heading">O Volante</h2>
          </div>
          <p>
            {selectedDraw
              ? `Concurso ${selectedDraw.contest} · ${drawDate(selectedDraw.draw_date)}`
              : 'Clique em um concurso para visualizar as 15 dezenas sorteadas.'}
          </p>
          <LotterySlip>
            <div
              className="lottery-board"
              role="img"
              aria-label={
                selectedDraw
                  ? `Volante do concurso ${selectedDraw.contest}, ${drawDate(selectedDraw.draw_date)}. Dezenas sorteadas: ${selectedDraw.numbers.map((n) => String(n).padStart(2, '0')).join(', ')}.`
                  : 'Volante da Lotofácil, de 1 a 25. Nenhum concurso selecionado.'
              }
            >
              {Array.from({ length: 25 }, (_, i) => (
                <span
                  key={i}
                  className={selectedDraw?.numbers.includes(i + 1) ? 'is-drawn' : undefined}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
              ))}
            </div>
          </LotterySlip>
          {!selectedDraw && (
            <span className="board-caption" role="status">
              Nenhum concurso selecionado
            </span>
          )}
          {selectedDraw && (
            <button
              type="button"
              className="button button-secondary clear-board"
              onClick={() => setSelectedDraw(null)}
            >
              Limpar Volante
            </button>
          )}
          {selectedDraw ? (
            <div
              className="board-prizes"
              aria-label={`Premiação do concurso ${selectedDraw.contest}`}
            >
              <h3>Premiação · Concurso {selectedDraw.contest}</h3>
              {selectedDraw.prize_tiers?.length ? (
                <>
                  <dl className="board-prize-list">
                    {selectedDraw.prize_tiers.map((tier) => (
                      <div key={tier.hits}>
                        <div className="board-prize-row">
                          <dt>{tier.hits} acertos</dt>
                          <dd className={tier.winners === 0 ? 'is-muted' : ''}>
                            {tier.winners === 0 ? 'Acumulou' : money(tier.prize_cents)}
                          </dd>
                        </div>
                        <span className="board-prize-winners">
                          {tier.winners === 0
                            ? 'Não houve acertador'
                            : `${number(tier.winners)} ${tier.winners === 1 ? 'aposta ganhadora' : 'apostas ganhadoras'}`}
                        </span>
                      </div>
                    ))}
                  </dl>
                  <small className="board-prize-source">
                    <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                    <span>Salvo no banco local.</span>
                  </small>
                </>
              ) : (
                <>
                  <p>Premiação ainda não gravada no banco local para este concurso.</p>
                  <button
                    type="button"
                    className="button button-primary board-prize-action"
                    disabled={!online || fetchingPrizes}
                    onClick={() => void loadContestPrizes(selectedDraw.contest)}
                  >
                    <ArrowDownToLine size={15} aria-hidden="true" />
                    {fetchingPrizes ? 'Consultando Caixa…' : 'Buscar e Salvar da Caixa'}
                  </button>
                  {prizeError && (
                    <p className="board-prize-error" role="alert">
                      {prizeError}
                    </p>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="board-explanation">
              <h3>Premiação e Volante</h3>
              <p>
                Clique em qualquer concurso da tabela para ver as 15 dezenas marcadas e a premiação
                oficial gravada localmente.
              </p>
            </div>
          )}
          <section className="board-next-prize" aria-label="Estimativa do próximo concurso">
            <h3>
              {nextContest ? `Próximo · Concurso ${nextContest.contest}` : 'Próximo Concurso'}
            </h3>
            {nextLoading && !nextContest ? (
              <p className="board-next-meta">Consultando estimativa…</p>
            ) : nextContest?.estimated_prize_cents ? (
              <>
                <p className="board-next-value">{brl(nextContest.estimated_prize_cents)}</p>
                <p className="board-next-meta">
                  {drawDate(nextContest.draw_date)} · estimativa Caixa
                </p>
              </>
            ) : nextContest ? (
              <p className="board-next-meta">
                {drawDate(nextContest.draw_date)} · valor não informado pela Caixa
              </p>
            ) : (
              <p className="board-next-meta">
                {nextError ? 'Estimativa indisponível no momento.' : 'Aguardando conexão.'}
              </p>
            )}
            {nextError && (
              <button
                type="button"
                className="text-button board-next-retry"
                disabled={nextLoading || !online}
                onClick={() => setNextEpoch((previous) => previous + 1)}
              >
                Tentar novamente
              </button>
            )}
          </section>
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
            <dd>Número + data + 15 dezenas</dd>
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
