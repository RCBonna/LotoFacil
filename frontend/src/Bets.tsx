import { useEffect, useRef, useState } from 'react';
import { request } from './api';
import type { Connection } from './api';
import { LotterySlip } from './LotterySlip';
interface NextContest {
  contest: number;
  draw_date: string;
  latest_contest: number;
  source: string;
}
interface BetSummary {
  total: number;
  pending: number;
  checked: number;
  hits_11: number;
  hits_12: number;
  hits_13: number;
  hits_14: number;
  hits_15: number;
}
interface Bet {
  id: string;
  contest: number;
  draw_date: string;
  created_at: string;
  numbers: number[];
  hits: number | null;
  matched: number[];
  missed: number[];
  actual_date: string | null;
  checked_at: string | null;
}

const primes = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23]);
const fibonacci = new Set([1, 2, 3, 5, 8, 13, 21]);
const frame = new Set([1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 22, 23, 24, 25]);

const date = (value: string) => value.split('-').reverse().join('/');
const timestamp = (value: string) =>
  new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

const hitArcPalette = [
  'oklch(0.55 0.14 255)', // <= 8: azul frio
  'oklch(0.66 0.14 220)', // 9: ciano frio
  'oklch(0.72 0.15 160)', // 10: verde esmeralda
  'oklch(0.83 0.16 95)', // 11: amarelo (premiada)
  'oklch(0.76 0.17 65)', // 12: âmbar
  'oklch(0.68 0.19 42)', // 13: laranja quente
  'oklch(0.63 0.23 22)', // 14: vermelho-magenta quente
] as const;

function HitThermalSignal({ hits }: { hits: number | null }) {
  if (hits === null) {
    return (
      <span
        className="bet-hit-signal is-pending"
        role="img"
        aria-label="Sinal de acertos: aguardando sorteio"
        title="Aguardando sorteio"
      >
        <svg viewBox="0 0 36 32" width="34" height="30" aria-hidden="true">
          <circle cx="5" cy="16" r="2.4" fill="currentColor" opacity="0.3" />
          {[7, 11, 15, 19, 23, 27].map((r) => (
            <path
              key={r}
              d={`M ${(5 + r * 0.766).toFixed(2)} ${(16 - r * 0.643).toFixed(2)} A ${r} ${r} 0 0 1 ${(5 + r * 0.766).toFixed(2)} ${(16 + r * 0.643).toFixed(2)}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              opacity="0.2"
            />
          ))}
        </svg>
      </span>
    );
  }
  if (hits >= 15) {
    return (
      <span
        className="bet-hit-signal is-jackpot"
        role="img"
        aria-label="15 acertos! Prêmio máximo!"
        title="15 acertos — Ganhou!"
      >
        <svg viewBox="0 0 36 32" width="34" height="30" aria-hidden="true">
          <circle className="firework-ring ring-outer" cx="18" cy="16" r="12" />
          <circle className="firework-ring ring-inner" cx="18" cy="16" r="7" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg, idx) => {
            const rad = (deg * Math.PI) / 180;
            const x1 = (18 + Math.cos(rad) * 3.5).toFixed(2);
            const y1 = (16 + Math.sin(rad) * 3.5).toFixed(2);
            const x2 = (18 + Math.cos(rad) * 13.5).toFixed(2);
            const y2 = (16 + Math.sin(rad) * 13.5).toFixed(2);
            const colors = [
              'oklch(0.88 0.18 90)',
              'oklch(0.72 0.24 350)',
              'oklch(0.82 0.17 195)',
              'oklch(0.78 0.20 145)',
            ];
            return (
              <line
                key={deg}
                className="firework-ray"
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={colors[idx % colors.length]}
              />
            );
          })}
          <circle cx="18" cy="16" r="2.8" fill="oklch(0.95 0.12 95)" />
        </svg>
      </span>
    );
  }
  const activeCount = Math.max(0, Math.min(7, hits - 7));
  const isPrize = hits >= 11;
  return (
    <span
      className={`bet-hit-signal ${isPrize ? 'is-prize' : ''}`}
      role="img"
      aria-label={`Termômetro visual: ${hits} acertos${isPrize ? ' (faixa premiada)' : ''}`}
      title={`${hits} acertos${isPrize ? ' · Faixa de premiação (11 a 15)' : ' · Frio a morno (8 a 10)'}`}
    >
      <svg viewBox="0 0 36 32" width="34" height="30" aria-hidden="true">
        <circle
          cx="5"
          cy="16"
          r="2.5"
          fill={activeCount >= 1 ? hitArcPalette[0] : 'currentColor'}
          opacity={activeCount >= 1 ? 1 : 0.22}
        />
        {[7, 11, 15, 19, 23, 27].map((r, idx) => {
          const lit = activeCount >= idx + 2;
          return (
            <path
              key={r}
              d={`M ${(5 + r * 0.766).toFixed(2)} ${(16 - r * 0.643).toFixed(2)} A ${r} ${r} 0 0 1 ${(5 + r * 0.766).toFixed(2)} ${(16 + r * 0.643).toFixed(2)}`}
              fill="none"
              stroke={lit ? hitArcPalette[idx + 1] : 'currentColor'}
              strokeWidth={lit && idx + 2 >= 4 ? '2.4' : '2.1'}
              strokeLinecap="round"
              opacity={lit ? 1 : 0.18}
            />
          );
        })}
      </svg>
    </span>
  );
}

function metrics(numbers: number[]) {
  return [
    ['Pares', numbers.filter((n) => n % 2 === 0).length],
    ['Ímpares', numbers.filter((n) => n % 2 !== 0).length],
    ['Primos', numbers.filter((n) => primes.has(n)).length],
    ['Moldura', numbers.filter((n) => frame.has(n)).length],
    ['Miolo', numbers.filter((n) => !frame.has(n)).length],
    ['Fibonacci', numbers.filter((n) => fibonacci.has(n)).length],
    ['Soma', numbers.reduce((sum, n) => sum + n, 0)],
  ] as const;
}

function ComparisonSlip({
  title,
  numbers,
  matched = [],
  missed = [],
  result = false,
}: {
  title: string;
  numbers: number[];
  matched?: number[];
  missed?: number[];
  result?: boolean;
}) {
  const selected = new Set(numbers);
  const hits = new Set(matched);
  const errors = new Set(missed);
  return (
    <section className="comparison-slip" aria-label={title}>
      <h3>{title}</h3>
      <LotterySlip>
        <div className="lottery-board comparison-board" aria-label={`${title}: dezenas de 1 a 25`}>
          {Array.from({ length: 25 }, (_, index) => {
            const number = index + 1;
            const className = result
              ? selected.has(number)
                ? 'is-drawn'
                : ''
              : hits.has(number)
                ? 'is-hit'
                : errors.has(number)
                  ? 'is-error'
                  : '';
            return (
              <span key={number} className={className}>
                {String(number).padStart(2, '0')}
              </span>
            );
          })}
        </div>
      </LotterySlip>
      <p className="comparison-slip-caption">
        {result
          ? 'As 15 dezenas oficiais estão marcadas.'
          : 'Verde: acertada. Vermelho: não sorteada.'}
      </p>
    </section>
  );
}

function BetComparison({ bet, position }: { bet: Bet; position: number }) {
  const result = [...bet.matched, ...bet.missed].sort((a, b) => a - b);
  const errors = bet.numbers.filter((number) => !bet.matched.includes(number));
  const betMetrics = metrics(bet.numbers);
  const resultMetrics = metrics(result);
  return (
    <article className="bet-comparison-item" aria-labelledby={`comparison-bet-${bet.id}`}>
      <div className="bet-comparison-heading">
        <div>
          <h3 id={`comparison-bet-${bet.id}`}>
            Aposta {String(position).padStart(2, '0')} · {bet.hits} acertos · {bet.missed.length}{' '}
            sorteadas fora da aposta
          </h3>
          <p>Concurso {bet.contest}</p>
        </div>
        <span className="subtle-badge">Sorteio em {date(bet.actual_date ?? bet.draw_date)}</span>
      </div>
      <div className="bet-comparison-boards">
        <ComparisonSlip
          title="Minha Aposta"
          numbers={bet.numbers}
          matched={bet.matched}
          missed={errors}
        />
        <ComparisonSlip
          title={`Resultado Oficial · Concurso ${bet.contest}`}
          numbers={result}
          result
        />
      </div>
      <div className="bet-comparison-summary">
        <div className="comparison-number-groups">
          <div>
            <small>Não sorteadas</small>
            <div className="bet-numbers" aria-label="Dezenas da aposta que não foram sorteadas">
              {errors.map((number) => (
                <span className="is-error" key={number}>
                  {String(number).padStart(2, '0')}
                </span>
              ))}
            </div>
          </div>
          <div>
            <small>Sorteadas fora da aposta</small>
            <div className="bet-numbers" aria-label="Dezenas sorteadas que não foram apostadas">
              {bet.missed.map((number) => (
                <span key={number}>{String(number).padStart(2, '0')}</span>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div
        className="comparison-metrics"
        role="region"
        aria-label={`Indicadores comparativos da aposta ${position}`}
      >
        <table>
          <thead>
            <tr>
              <th>Indicador</th>
              <th>Aposta</th>
              <th>Sorteio</th>
              <th>Diferença</th>
            </tr>
          </thead>
          <tbody>
            {betMetrics.map(([label, value], index) => {
              const drawValue = resultMetrics[index][1];
              const difference = value - drawValue;
              return (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{value}</td>
                  <td>{drawValue}</td>
                  <td>{difference > 0 ? `+${difference}` : difference}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </article>
  );
}
export function RegisterBets({
  games,
  online,
  title = 'Registrar Apostas Realizadas',
  description,
  onSaved,
  onCancel,
}: {
  games: number[][];
  online: boolean;
  title?: string;
  description?: string;
  onSaved?: (result: { added: number; duplicates: number; contest: number }) => void;
  onCancel?: () => void;
}) {
  const [target, setTarget] = useState<NextContest | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const selection = games.map((g) => g.join('-')).join('|');
  useEffect(() => {
    setConfirmed(false);
    setMessage('');
  }, [selection]);
  async function consult() {
    setBusy(true);
    setError('');
    setTarget(null);
    setConfirmed(false);
    setMessage('');
    try {
      setTarget(await request<NextContest>('/bets/next'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao consultar a Caixa.');
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!target || !confirmed || !games.length) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await request<{ added: number; duplicates: number }>('/bets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contest: target.contest,
          draw_date: target.draw_date,
          games,
          confirmed,
        }),
      });
      setMessage(
        `${result.added} apostas registradas; ${result.duplicates} já estavam salvas. Consulte Minhas Apostas.`
      );
      setConfirmed(false);
      onSaved?.({ ...result, contest: target.contest });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao registrar apostas.');
      setTarget(null);
      setConfirmed(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="generation-body bet-registration" aria-labelledby="register-bets-heading">
      <div className="bet-registration-heading">
        <h3 id="register-bets-heading">{title}</h3>
        {onCancel && (
          <button
            type="button"
            className="button button-secondary button-compact"
            disabled={busy}
            onClick={onCancel}
          >
            Cancelar
          </button>
        )}
      </div>
      <p>
        {description ??
          `Selecione na tabela somente os jogos que você apostou. ${games.length.toLocaleString('pt-BR')} selecionados.`}
      </p>
      <button
        className="button button-secondary"
        disabled={!online || busy}
        onClick={() => void consult()}
      >
        {busy ? 'Processando…' : 'Consultar Próximo Concurso na Caixa'}
      </button>
      {target && (
        <>
          <p className="bet-target">
            Próximo concurso: <strong>{target.contest}</strong> · Data prevista do sorteio:{' '}
            <strong>{date(target.draw_date)}</strong>.
          </p>
          <p>
            Informado pela{' '}
            <a href={target.source} target="_blank" rel="noreferrer">
              Caixa
            </a>
            , após o concurso {target.latest_contest}. A data será conferida novamente ao salvar.
          </p>
          <label className="bet-confirmation">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy || !games.length}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            Confirmo que já apostei os jogos selecionados para o concurso {target.contest}.
          </label>
          <button
            className="button button-primary"
            disabled={!online || busy || !confirmed || !games.length}
            onClick={() => void save()}
          >
            Salvar Apostas no SQLite
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {error && (
        <p className="generation-error" role="alert">
          {error}
        </p>
      )}
      <p>
        Registro pessoal neste computador. Esta ação não realiza nem comprova uma aposta na Caixa.
      </p>
    </section>
  );
}
export function Bets({ connection }: { connection: Connection }) {
  const online = connection.state === 'online';
  const [page, setPage] = useState(0);
  const [contest, setContest] = useState('');
  const [filter, setFilter] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [dates, setDates] = useState<string[]>([]);
  const [epoch, setEpoch] = useState(0);
  const [data, setData] = useState<{
    total: number;
    rows: Bet[];
    summary?: BetSummary;
  } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [duplicateNotice, setDuplicateNotice] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const comparisonPanel = useRef<HTMLElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    if (online)
      void request<{ total: number; rows: Bet[]; dates: string[]; summary?: BetSummary }>(
        `/bets?page=${page}${filter ? `&contest=${filter}` : ''}${dateFilter ? `&draw_date=${dateFilter}` : ''}`,
        { signal: controller.signal }
      )
        .then((result) => {
          if (!controller.signal.aborted) {
            setData(result);
            setDates(result.dates);
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setError(e instanceof Error ? e.message : 'Falha ao consultar apostas.');
        });
    return () => controller.abort();
  }, [online, page, filter, dateFilter, epoch, connection.summary?.revision]);
  useEffect(() => {
    setSelected([]);
    setComparisonOpen(false);
    setDuplicating(false);
    setConfirmingDelete(false);
  }, [page, filter, dateFilter]);
  const last = Math.max(0, Math.ceil((data?.total ?? 0) / 30) - 1);
  const selectedBets = data?.rows.filter((bet) => selected.includes(bet.id)) ?? [];
  const uniqueSelectedGames = Array.from(
    new Map(selectedBets.map((bet) => [bet.numbers.join('-'), bet.numbers])).values()
  );
  const selectedContests = Array.from(new Set(selectedBets.map((bet) => bet.contest)));
  const selectedContest = selectedContests.length === 1 ? selectedContests[0] : null;
  const allChecked =
    selectedBets.length > 0 &&
    selectedBets.every((bet) => bet.hits !== null && bet.actual_date !== null);
  const comparableBets = selectedContest !== null && allChecked ? selectedBets : [];
  const summary: BetSummary | null = data
    ? (data.summary ?? {
        total: data.total,
        pending: data.rows.filter((b) => b.hits === null).length,
        checked: data.rows.filter((b) => b.hits !== null).length,
        hits_11: data.rows.filter((b) => b.hits === 11).length,
        hits_12: data.rows.filter((b) => b.hits === 12).length,
        hits_13: data.rows.filter((b) => b.hits === 13).length,
        hits_14: data.rows.filter((b) => b.hits === 14).length,
        hits_15: data.rows.filter((b) => b.hits === 15).length,
      })
    : null;
  useEffect(() => {
    if (!comparisonOpen || !comparableBets.length) return;
    const frame = window.requestAnimationFrame(() => {
      comparisonPanel.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [comparisonOpen, comparableBets.length]);

  function toggleBet(bet: Bet, checked: boolean) {
    setSelected((previous) =>
      checked ? [...previous, bet.id] : previous.filter((id) => id !== bet.id)
    );
    setComparisonOpen(false);
    setDuplicating(false);
    setConfirmingDelete(false);
    setDuplicateNotice('');
  }

  async function removeSelectedBets() {
    if (!selected.length) return;
    setDeleting(true);
    setError('');
    try {
      await request('/bets/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selected }),
        signal: AbortSignal.timeout(10000),
      });
      setSelected([]);
      setComparisonOpen(false);
      setConfirmingDelete(false);
      setEpoch((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao excluir as apostas selecionadas.');
    } finally {
      setDeleting(false);
    }
  }

  async function exportCsv() {
    if (!data || !data.total) return;
    setExporting(true);
    setError('');
    try {
      let rows = data.rows;
      if (data.total > data.rows.length) {
        try {
          const all = await request<{ rows: Bet[] }>(
            `/bets?export=true${filter ? `&contest=${filter}` : ''}${dateFilter ? `&draw_date=${dateFilter}` : ''}`,
            { signal: AbortSignal.timeout(15000) }
          );
          if (all.rows?.length) rows = all.rows;
        } catch {
          rows = data.rows;
        }
      }
      const safe = (v: unknown) =>
        '"' +
        String(v)
          .replace(/^[=+@\-\t\r]/, "'$&")
          .replaceAll('"', '""') +
        '"';
      const header = [
        'Concurso',
        'Data Prevista',
        'Data do Sorteio',
        'Acertos',
        ...Array.from({ length: 15 }, (_, i) => `Dezena ${i + 1}`),
        'Acertadas',
        'Sorteadas Fora da Aposta',
        'Registrada em',
      ];
      const csvRows = rows.map((b) => [
        b.contest,
        date(b.draw_date),
        b.actual_date ? date(b.actual_date) : 'Aguardando Resultado',
        b.hits === null ? 'Aguardando Resultado' : b.hits,
        ...b.numbers.map((n) => String(n).padStart(2, '0')),
        b.matched.map((n) => String(n).padStart(2, '0')).join(' '),
        b.missed.map((n) => String(n).padStart(2, '0')).join(' '),
        timestamp(b.created_at),
      ]);
      const blob = new Blob(
        ['\ufeff' + [header, ...csvRows].map((r) => r.map(safe).join(';')).join('\r\n')],
        { type: 'text/csv;charset=utf-8' }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lotofacil-apostas${filter ? `-concurso-${filter}` : ''}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao exportar apostas.');
    } finally {
      setExporting(false);
    }
  }
  return (
    <div className="bets-page">
      <p className="analysis-context">
        Jogos que você confirmou como apostados, guardados no SQLite. Ao confirmar uma importação de
        resultados, os jogos pendentes desse concurso são conferidos automaticamente.
      </p>
      <form
        className="analysis-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setFilter(contest);
          setDateFilter(dateInput);
          setEpoch((n) => n + 1);
        }}
      >
        <label className="filter-field">
          Concurso da Aposta
          <input
            type="number"
            min="1"
            max="1000000"
            value={contest}
            onChange={(e) => setContest(e.target.value)}
            placeholder="Todos"
          />
        </label>
        <label className="filter-field">
          Data Prevista
          <select
            value={dateInput}
            disabled={!online}
            onChange={(e) => setDateInput(e.target.value)}
          >
            <option value="">Todas as Datas</option>
            {dates.map((value) => (
              <option key={value} value={value}>
                {date(value)}
              </option>
            ))}
          </select>
        </label>
        <button className="button button-secondary" disabled={!online}>
          Buscar Apostas
        </button>
      </form>
      {error && (
        <p role="alert" className="generation-error">
          {error}
        </p>
      )}
      {!online ? (
        <p role="status">Conecte o serviço para consultar as apostas.</p>
      ) : !data && !error ? (
        <p role="status">Consultando apostas…</p>
      ) : null}
      {data && (
        <section className="analysis-section" aria-labelledby="bets-heading">
          <div className="analysis-section-heading">
            <h2 id="bets-heading">Apostas Registradas</h2>
            <div className="bet-section-actions">
              <span>{data.total.toLocaleString('pt-BR')} jogos</span>
              <button
                type="button"
                className="button button-secondary button-compact"
                disabled={!data.total || exporting}
                onClick={() => void exportCsv()}
              >
                {exporting ? 'Exportando…' : 'Exportar CSV'}
              </button>
              <button
                className="button button-primary button-compact"
                disabled={!comparableBets.length}
                onClick={() => {
                  setConfirmingDelete(false);
                  setDuplicating(false);
                  setComparisonOpen(true);
                }}
              >
                Comparar {comparableBets.length || ''} Aposta
                {comparableBets.length === 1 ? '' : 's'}
              </button>
              <button
                type="button"
                className="button button-secondary button-compact"
                aria-expanded={duplicating}
                disabled={!selected.length || deleting}
                onClick={() => {
                  setConfirmingDelete(false);
                  setComparisonOpen(false);
                  setDuplicateNotice('');
                  setDuplicating((open) => !open);
                }}
              >
                Duplicar{selected.length ? ` (${selected.length})` : ''}
              </button>
              {confirmingDelete && selected.length > 0 ? (
                <>
                  <button
                    type="button"
                    className="button button-danger button-compact"
                    disabled={deleting}
                    onClick={() => void removeSelectedBets()}
                  >
                    {deleting ? 'Excluindo…' : `Confirmar Exclusão (${selected.length})`}
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-compact"
                    disabled={deleting}
                    onClick={() => setConfirmingDelete(false)}
                  >
                    Cancelar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="button button-danger-outline button-compact"
                  disabled={!selected.length || deleting}
                  onClick={() => setConfirmingDelete(true)}
                >
                  Excluir{selected.length ? ` (${selected.length})` : ''}
                </button>
              )}
            </div>
          </div>
          {duplicateNotice && (
            <p className="bet-duplicate-notice" role="status">
              {duplicateNotice}
            </p>
          )}
          {duplicating && uniqueSelectedGames.length > 0 && (
            <div className="bet-duplicate-panel">
              <RegisterBets
                key={uniqueSelectedGames.map((g) => g.join('-')).join('|')}
                games={uniqueSelectedGames}
                online={online}
                title="Duplicar Apostas para Novo Concurso"
                description={`${uniqueSelectedGames.length} ${uniqueSelectedGames.length === 1 ? 'jogo selecionado' : 'jogos selecionados'} para registrar novamente.`}
                onCancel={() => setDuplicating(false)}
                onSaved={(result) => {
                  setDuplicating(false);
                  setSelected([]);
                  setEpoch((n) => n + 1);
                  setDuplicateNotice(
                    `${result.added} apostas duplicadas para o concurso ${result.contest} (${result.duplicates} já estavam salvas).`
                  );
                }}
              />
            </div>
          )}
          {!data.total ? (
            <p className="generation-body">
              Nenhuma aposta registrada{filter || dateFilter ? ' para os filtros selecionados' : ''}
              . Gere os jogos, selecione os que apostou e confirme o registro em Gerar Jogos.
            </p>
          ) : (
            <>
              {summary && (
                <dl className="bets-summary-strip" aria-label="Resumo das apostas">
                  <div>
                    <dt>Total</dt>
                    <dd>{summary.total.toLocaleString('pt-BR')}</dd>
                  </div>
                  <div>
                    <dt>Aguardando</dt>
                    <dd>{summary.pending.toLocaleString('pt-BR')}</dd>
                  </div>
                  <div>
                    <dt>Conferidas</dt>
                    <dd>{summary.checked.toLocaleString('pt-BR')}</dd>
                  </div>
                  <div>
                    <dt>11 acertos</dt>
                    <dd>{summary.hits_11.toLocaleString('pt-BR')}</dd>
                  </div>
                  <div>
                    <dt>12 acertos</dt>
                    <dd>{summary.hits_12.toLocaleString('pt-BR')}</dd>
                  </div>
                  <div>
                    <dt>13 acertos</dt>
                    <dd>{summary.hits_13.toLocaleString('pt-BR')}</dd>
                  </div>
                  <div>
                    <dt>14 acertos</dt>
                    <dd>{summary.hits_14.toLocaleString('pt-BR')}</dd>
                  </div>
                  <div>
                    <dt>15 acertos</dt>
                    <dd>{summary.hits_15.toLocaleString('pt-BR')}</dd>
                  </div>
                </dl>
              )}
              <div
                className="combo-table"
                role="region"
                aria-label="Apostas e acertos, tabela com rolagem horizontal"
                tabIndex={0}
              >
                <table className="bets-table">
                  <colgroup>
                    <col className="bets-column-select" />
                    <col className="bets-column-numbers" />
                    <col className="bets-column-contest" />
                    <col className="bets-column-date" />
                    <col className="bets-column-date" />
                    <col className="bets-column-hits" />
                    <col className="bets-column-registered" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col" className="bet-select-column">
                        Selecionar
                      </th>
                      <th>Dezenas Jogadas</th>
                      <th>Concurso</th>
                      <th>Data Prevista</th>
                      <th>Data do Sorteio</th>
                      <th>Acertos</th>
                      <th>Registrada em</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((b) => (
                      <tr key={b.id}>
                        <td className="bet-select-cell">
                          <input
                            type="checkbox"
                            aria-label={`Selecionar aposta do concurso ${b.contest}`}
                            checked={selected.includes(b.id)}
                            disabled={deleting}
                            onChange={(event) => toggleBet(b, event.target.checked)}
                          />
                        </td>
                        <td>
                          <div className="bet-numbers-cell">
                            <div className="bet-numbers-stack">
                              <div className="bet-numbers">
                                {b.numbers.map((n) => (
                                  <span
                                    key={n}
                                    className={b.matched.includes(n) ? 'is-hit' : ''}
                                    aria-label={
                                      b.hits === null
                                        ? undefined
                                        : `${String(n).padStart(2, '0')}: ${b.matched.includes(n) ? 'acertada' : 'não sorteada'}`
                                    }
                                  >
                                    {String(n).padStart(2, '0')}
                                  </span>
                                ))}
                              </div>
                              {b.hits !== null && (
                                <div className="bet-missed">
                                  <small>Sorteadas que faltaram:</small>
                                  {b.missed.length ? (
                                    <div
                                      className="bet-numbers"
                                      aria-label="Dezenas sorteadas que não foram apostadas"
                                    >
                                      {b.missed.map((n) => (
                                        <span key={n}>{String(n).padStart(2, '0')}</span>
                                      ))}
                                    </div>
                                  ) : (
                                    <small>Nenhuma — todas as 15 foram acertadas.</small>
                                  )}
                                </div>
                              )}
                            </div>
                            <HitThermalSignal hits={b.hits} />
                          </div>
                        </td>
                        <td>{b.contest}</td>
                        <td>{date(b.draw_date)}</td>
                        <td>{b.actual_date ? date(b.actual_date) : '—'}</td>
                        <td>{b.hits === null ? 'Aguardando Resultado' : `${b.hits} acertos`}</td>
                        <td>{timestamp(b.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="generation-body">
                Dezenas acertadas têm fundo azul. A linha abaixo mostra as sorteadas que ficaram
                fora do jogo. Datas de registro no horário de Brasília. A conferência conta
                coincidências, sem calcular prêmios.
              </p>
              <div className="bet-comparison-controls">
                <p aria-live="polite">
                  {!selected.length
                    ? 'Selecione apostas na tabela para comparar (mesmo concurso apurado) ou excluir.'
                    : comparableBets.length
                      ? `${selected.length} aposta${selected.length === 1 ? '' : 's'} selecionada${selected.length === 1 ? '' : 's'} do concurso ${selectedContest}.`
                      : `${selected.length} aposta${selected.length === 1 ? '' : 's'} selecionada${selected.length === 1 ? '' : 's'} (para comparar, selecione apenas apostas já conferidas do mesmo concurso).`}
                </p>
              </div>
              {comparisonOpen && comparableBets.length > 0 && (
                <section
                  className="bet-comparison-panel"
                  ref={comparisonPanel}
                  aria-labelledby="comparison-heading"
                >
                  <div className="analysis-section-heading">
                    <div>
                      <h2 id="comparison-heading">Comparação com o Concurso {selectedContest}</h2>
                      <p>Conferência visual e dos indicadores de cada aposta selecionada.</p>
                    </div>
                    <button
                      className="button button-secondary button-compact"
                      onClick={() => setComparisonOpen(false)}
                    >
                      Ocultar Comparação
                    </button>
                  </div>
                  <div className="bet-comparison-body">
                    {comparableBets.map((bet, index) => (
                      <BetComparison key={bet.id} bet={bet} position={index + 1} />
                    ))}
                  </div>
                  <p className="analysis-footnote">
                    Esta comparação confere as dezenas e descreve a composição dos dois jogos. Ela
                    não calcula prêmios nem altera a probabilidade de resultados futuros.
                  </p>
                </section>
              )}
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
            </>
          )}
        </section>
      )}
    </div>
  );
}
