import { useEffect, useRef, useState } from 'react';
import { CheckSquare, Sparkles, X } from 'lucide-react';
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
  paid_cents?: number;
  gain_cents?: number;
  prize_pending_count?: number;
}
interface TierBreakdown {
  tier: number;
  count: number;
  unit_cents: number;
  subtotal_cents: number;
  pending: boolean;
}
interface Bet {
  id: string;
  contest: number;
  draw_date: string;
  created_at: string;
  numbers: number[];
  price_cents?: number;
  prize_cents?: number | null;
  gain_cents?: number;
  prize_pending?: boolean;
  prize_breakdown?: TierBreakdown[];
  hits: number | null;
  matched: number[];
  missed: number[];
  actual_date: string | null;
  checked_at: string | null;
  origin_type?: string | null;
  strategy_name?: string | null;
  rules_summary?: string | null;
}
interface BetProfileResponse {
  checked_15: number;
  number_counts_all: number[];
  hits_vs_expected: Array<{
    hits: number;
    observed: number;
    expected: number;
    obs_pct: number;
    exp_pct: number;
  }>;
  by_contest: Array<{
    contest: number;
    draw_date: string;
    count: number;
    checked: number;
    winning: number;
    paid_cents: number;
    gain_cents: number;
    net_cents: number;
    cumulative_net_cents: number;
  }>;
  by_strategy: Array<{
    strategy_name: string;
    count: number;
    checked: number;
    winning: number;
    paid_cents: number;
    gain_cents: number;
    net_cents: number;
  }>;
  pending_diagnostics: Array<{
    contest: number;
    count: number;
    covered_numbers: number;
    number_counts: number[];
    avg_overlap: number;
    max_overlap: number;
    high_overlap_pairs: number;
    total_pairs: number;
  }>;
  missing_prize_contests: number[];
}
interface CheckHistoryResult {
  numbers: number[];
  total_draws: number;
  best_hits: number;
  best_contests: number[];
  hits_11: number;
  hits_12: number;
  hits_13: number;
  hits_14: number;
  hits_15: number;
  total_winning: number;
}
interface BetPriceItem {
  numbers_count: number;
  price_cents: number;
  effective_from?: string;
}
interface BetPricesResponse {
  today: string;
  current: BetPriceItem[];
  schedules: Array<{ effective_from: string; prices: BetPriceItem[] }>;
}
interface BetHistoryEntry {
  id: string;
  contest: number;
  draw_date: string;
  actual_date: string | null;
  hits: number | null;
  price_cents: number;
  gain_cents: number;
  selected: boolean;
}
interface BetHistoryGroup {
  key: string;
  numbers: number[];
  times_played: number;
  checked_count: number;
  pending_count: number;
  best_hits: number | null;
  winning_count: number;
  paid_cents: number;
  gain_cents: number;
  entries: BetHistoryEntry[];
}
interface BetHistoryResponse {
  unique_sets: number;
  repeated_sets: number;
  total_entries: number;
  groups: BetHistoryGroup[];
}

const primes = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23]);
const fibonacci = new Set([1, 2, 3, 5, 8, 13, 21]);
const frame = new Set([1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 22, 23, 24, 25]);
const BET_COUNTS = [15, 16, 17, 18, 19, 20] as const;
const PRICE_MULTIPLIERS: Record<number, number> = {
  15: 1,
  16: 16,
  17: 136,
  18: 816,
  19: 3876,
  20: 15504,
};
const DEFAULT_PRICES_CENTS: Record<number, number> = {
  15: 350,
  16: 5600,
  17: 47600,
  18: 285600,
  19: 1356600,
  20: 5426400,
};

const amountFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatBrl = (cents: number) => amountFormatter.format(cents / 100);
const centsToInput = (cents: number) => amountFormatter.format(cents / 100);
const parseBrlInputToCents = (value: string): number | null => {
  const cleaned = value.trim().replace(/\s+/g, '');
  if (!cleaned) return null;
  const normalized = cleaned.includes(',')
    ? cleaned.replaceAll('.', '').replace(',', '.')
    : cleaned;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 100);
};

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
  allowHistorical = false,
  originType,
  strategyName,
  rulesSummary,
  onSaved,
  onCancel,
}: {
  games: number[][];
  online: boolean;
  title?: string;
  description?: string;
  allowHistorical?: boolean;
  originType?: string;
  strategyName?: string;
  rulesSummary?: string;
  onSaved?: (result: {
    added: number;
    duplicates: number;
    contest: number;
    settled?: number;
    teimosinha_count?: number;
  }) => void;
  onCancel?: () => void;
}) {
  const [mode, setMode] = useState<'next' | 'historical'>('next');
  const [teimosinha, setTeimosinha] = useState(1);
  const [target, setTarget] = useState<NextContest | null>(null);
  const [historicalContestInput, setHistoricalContestInput] = useState('');
  const [historicalTarget, setHistoricalTarget] = useState<{
    contest: number;
    known: boolean;
    draw_date: string | null;
  } | null>(null);
  const [manualDate, setManualDate] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const selection = games.map((g) => g.join('-')).join('|');
  useEffect(() => {
    setConfirmed(false);
    setMessage('');
  }, [selection]);
  const effectiveHistoricalDate = historicalTarget?.draw_date ?? manualDate;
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
  async function lookupHistorical(event: React.FormEvent) {
    event.preventDefault();
    const contestNumber = Number.parseInt(historicalContestInput.trim(), 10);
    if (!Number.isInteger(contestNumber) || contestNumber < 1 || contestNumber > 1_000_000) {
      setError('Informe um número de concurso válido (ex.: 3834).');
      return;
    }
    setBusy(true);
    setError('');
    setHistoricalTarget(null);
    setManualDate('');
    setConfirmed(false);
    setMessage('');
    try {
      const info = await request<{
        contest: number;
        known: boolean;
        draw_date: string | null;
      }>(`/bets/contest/${contestNumber}`);
      setHistoricalTarget(info);
      setManualDate(info.draw_date ?? '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao consultar o concurso na base local.');
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!confirmed || !games.length) return;
    if (mode === 'next' && !target) return;
    if (mode === 'historical' && (!historicalTarget || !effectiveHistoricalDate)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const contest = mode === 'historical' ? historicalTarget!.contest : target!.contest;
      const draw_date = mode === 'historical' ? effectiveHistoricalDate : target!.draw_date;
      const result = await request<{ added: number; duplicates: number; settled?: number }>(
        '/bets',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contest,
            draw_date,
            games,
            confirmed,
            ...(mode === 'historical' ? { historical: true } : { teimosinha_count: teimosinha }),
            ...(originType ? { origin_type: originType } : {}),
            ...(strategyName ? { strategy_name: strategyName } : {}),
            ...(rulesSummary ? { rules_summary: rulesSummary } : {}),
          }),
        }
      );
      setMessage(
        `${result.added} apostas registradas; ${result.duplicates} já estavam salvas. Consulte Minhas Apostas.`
      );
      setConfirmed(false);
      onSaved?.({ ...result, contest });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao registrar apostas.');
      if (mode === 'next') setTarget(null);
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
      {allowHistorical && (
        <div className="bet-mode-switch" role="group" aria-label="Destino do registro">
          <button
            type="button"
            className={`bet-mode-button${mode === 'next' ? ' is-active' : ''}`}
            aria-pressed={mode === 'next'}
            disabled={busy}
            onClick={() => {
              setMode('next');
              setConfirmed(false);
              setError('');
              setMessage('');
            }}
          >
            Próximo concurso
          </button>
          <button
            type="button"
            className={`bet-mode-button${mode === 'historical' ? ' is-active' : ''}`}
            aria-pressed={mode === 'historical'}
            disabled={busy}
            onClick={() => {
              setMode('historical');
              setConfirmed(false);
              setError('');
              setMessage('');
            }}
          >
            Concurso anterior
          </button>
        </div>
      )}
      {mode === 'next' ? (
        <>
          <button
            type="button"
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
                , após o concurso {target.latest_contest}. A data será conferida novamente ao
                salvar.
              </p>
              <label className="filter-field bet-teimosinha-field">
                Teimosinha (concursos consecutivos)
                <select
                  value={teimosinha}
                  disabled={busy}
                  onChange={(e) => {
                    setTeimosinha(Number(e.target.value));
                    setConfirmed(false);
                  }}
                >
                  {[1, 2, 3, 6, 9, 12, 18, 24].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? '1 concurso (somente o próximo)' : `${n} concursos consecutivos`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="bet-confirmation">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy || !games.length}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                Confirmo que já apostei os jogos selecionados para o concurso {target.contest}
                {teimosinha > 1
                  ? ` até ${target.contest + teimosinha - 1} (${teimosinha} concursos)`
                  : ''}
                .
              </label>
              <button
                type="button"
                className="button button-primary"
                disabled={!online || busy || !confirmed || !games.length}
                onClick={() => void save()}
              >
                Salvar Apostas
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <form className="bet-historical-form" onSubmit={(e) => void lookupHistorical(e)}>
            <label className="filter-field">
              Número do Concurso
              <input
                type="number"
                min="1"
                max="1000000"
                value={historicalContestInput}
                disabled={!online || busy}
                onChange={(e) => {
                  setHistoricalContestInput(e.target.value);
                  setHistoricalTarget(null);
                  setConfirmed(false);
                }}
                placeholder="Ex.: 3834"
              />
            </label>
            <button
              type="submit"
              className="button button-secondary"
              disabled={!online || busy || !historicalContestInput.trim()}
            >
              {busy ? 'Buscando…' : 'Buscar Concurso'}
            </button>
          </form>
          {historicalTarget && (
            <>
              {historicalTarget.known && historicalTarget.draw_date ? (
                <>
                  <p className="bet-target">
                    Concurso anterior: <strong>{historicalTarget.contest}</strong> · Data oficial do
                    sorteio: <strong>{date(historicalTarget.draw_date)}</strong>.
                  </p>
                  <p>
                    Concurso encontrado na base local. Ao salvar, as apostas serão conferidas
                    automaticamente com o resultado oficial.
                  </p>
                </>
              ) : (
                <>
                  <p className="bet-target">
                    Concurso anterior: <strong>{historicalTarget.contest}</strong> ainda não consta
                    nos resultados importados.
                  </p>
                  <label className="filter-field bet-historical-date">
                    Data do sorteio
                    <input
                      type="date"
                      value={manualDate}
                      disabled={busy}
                      onChange={(e) => setManualDate(e.target.value)}
                    />
                  </label>
                  <p>
                    As apostas ficarão aguardando resultado e serão conferidas automaticamente assim
                    que o concurso for importado.
                  </p>
                </>
              )}
              <label className="bet-confirmation">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy || !games.length || !effectiveHistoricalDate}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                Confirmo que apostei os jogos selecionados no concurso anterior{' '}
                {historicalTarget.contest} (registro retroativo).
              </label>
              <button
                type="button"
                className="button button-primary"
                disabled={
                  !online || busy || !confirmed || !games.length || !effectiveHistoricalDate
                }
                onClick={() => void save()}
              >
                Salvar Apostas
              </button>
            </>
          )}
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

function BetPricesPanel({
  pricesData,
  online,
  notice,
  onClose,
  onSaved,
}: {
  pricesData: BetPricesResponse | null;
  online: boolean;
  notice: string;
  onClose: () => void;
  onSaved: (updated: BetPricesResponse, effectiveFrom: string) => void;
}) {
  const initialMap: Record<number, string> = {};
  for (const count of BET_COUNTS) {
    const found = pricesData?.current.find((item) => item.numbers_count === count);
    initialMap[count] = centsToInput(found?.price_cents ?? DEFAULT_PRICES_CENTS[count]);
  }
  const [effectiveFrom, setEffectiveFrom] = useState(
    pricesData?.today ?? new Date().toISOString().slice(0, 10)
  );
  const [inputs, setInputs] = useState<Record<number, string>>(initialMap);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function updatePriceInput(count: number, value: string) {
    setInputs((previous) => {
      const next = { ...previous, [count]: value };
      if (count === 15) {
        const baseCents = parseBrlInputToCents(value);
        if (baseCents !== null) {
          for (const extra of BET_COUNTS) {
            if (extra !== 15) {
              next[extra] = centsToInput(baseCents * PRICE_MULTIPLIERS[extra]);
            }
          }
        }
      }
      return next;
    });
  }

  async function saveSchedule(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (!effectiveFrom) {
      setError('Informe a data de início da vigência.');
      return;
    }
    const entries: BetPriceItem[] = [];
    for (const count of BET_COUNTS) {
      const cents = parseBrlInputToCents(inputs[count] ?? '');
      if (cents === null) {
        setError(`Informe um valor válido em reais para ${count} dezenas.`);
        return;
      }
      entries.push({ numbers_count: count, price_cents: cents });
    }
    setSaving(true);
    try {
      const updated = await request<BetPricesResponse>('/bets/prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ effective_from: effectiveFrom, prices: entries }),
      });
      onSaved(updated, effectiveFrom);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao salvar a tabela de preços.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bet-create-panel bet-prices-panel" aria-labelledby="bet-prices-heading">
      <div className="bet-create-heading">
        <div>
          <h3 id="bet-prices-heading">Tabela de Preços e Vigência</h3>
          <p>
            Os novos valores valem somente para apostas registradas a partir da data informada;
            jogos anteriores mantêm o preço da época.
          </p>
        </div>
        <button type="button" className="button button-secondary button-compact" onClick={onClose}>
          Fechar
        </button>
      </div>
      {pricesData && (
        <dl className="bets-summary-strip bet-prices-current" aria-label="Valores vigentes hoje">
          {pricesData.current.map((item) => (
            <div key={item.numbers_count}>
              <dt>{item.numbers_count} dezenas</dt>
              <dd>{formatBrl(item.price_cents)}</dd>
            </div>
          ))}
        </dl>
      )}
      <form className="bet-prices-form" onSubmit={(e) => void saveSchedule(e)}>
        <div className="bet-prices-grid">
          <label className="field">
            <span>Válido a partir de</span>
            <input
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              required
            />
          </label>
          {BET_COUNTS.map((count) => (
            <label className="field" key={count}>
              <span>{count} dezenas</span>
              <input
                type="text"
                inputMode="decimal"
                className="bet-price-input"
                value={inputs[count] ?? ''}
                onChange={(e) => updatePriceInput(count, e.target.value)}
                onBlur={() => {
                  const parsed = parseBrlInputToCents(inputs[count] ?? '');
                  if (parsed !== null) {
                    setInputs((previous) => ({ ...previous, [count]: centsToInput(parsed) }));
                  }
                }}
                aria-label={`Valor para ${count} dezenas em reais`}
              />
            </label>
          ))}
        </div>
        <div className="bet-create-actions">
          <button
            type="submit"
            className="button button-primary button-compact"
            disabled={!online || saving}
          >
            {saving ? 'Salvando…' : 'Salvar Nova Vigência'}
          </button>
        </div>
        {error && (
          <p role="alert" className="generation-error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="bet-duplicate-notice">
            {notice}
          </p>
        )}
      </form>
      {pricesData && pricesData.schedules.length > 0 && (
        <div className="bet-create-queue" aria-label="Vigências cadastradas">
          <strong>Vigências cadastradas:</strong>
          <ul>
            {pricesData.schedules.map((schedule) => (
              <li key={schedule.effective_from}>
                <span>
                  Desde {date(schedule.effective_from)}:{' '}
                  {schedule.prices
                    .map((item) => `${item.numbers_count} dez = ${formatBrl(item.price_cents)}`)
                    .join(' · ')}
                </span>
                {pricesData.schedules.length > 1 && (
                  <button
                    type="button"
                    className="button button-secondary button-compact"
                    disabled={!online || saving}
                    onClick={async () => {
                      setSaving(true);
                      setError('');
                      try {
                        const updated = await request<BetPricesResponse>('/bets/prices/delete', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ effective_from: schedule.effective_from }),
                        });
                        onSaved(updated, schedule.effective_from);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Falha ao remover vigência.');
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    Remover
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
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
  const [hitsInput, setHitsInput] = useState('');
  const [hitsFilter, setHitsFilter] = useState('');
  const [strategyInput, setStrategyInput] = useState('');
  const [strategyFilter, setStrategyFilter] = useState('');
  const [dates, setDates] = useState<string[]>([]);
  const [strategies, setStrategies] = useState<string[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileData, setProfileData] = useState<BetProfileResponse | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [refreshingPrizes, setRefreshingPrizes] = useState(false);
  const [draftOrigin, setDraftOrigin] = useState<'manual' | 'palpite_ia'>('manual');
  const [checkHistoryResult, setCheckHistoryResult] = useState<CheckHistoryResult | null>(null);
  const [checkingHistory, setCheckingHistory] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const [data, setData] = useState<{
    total: number;
    rows: Bet[];
    summary?: BetSummary;
  } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [pricingNotice, setPricingNotice] = useState('');
  const [pricesData, setPricesData] = useState<BetPricesResponse | null>(null);
  const [draftNumbers, setDraftNumbers] = useState<number[]>([]);
  const [draftGames, setDraftGames] = useState<number[][]>([]);
  const [palpiteBusy, setPalpiteBusy] = useState(false);
  const [palpiteNote, setPalpiteNote] = useState('');
  const [palpiteError, setPalpiteError] = useState('');
  const [duplicating, setDuplicating] = useState(false);
  const [duplicateOverrideGames, setDuplicateOverrideGames] = useState<number[][] | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyData, setHistoryData] = useState<BetHistoryResponse | null>(null);
  const [historyOnlyRepeated, setHistoryOnlyRepeated] = useState(false);
  const [historyMarkedKeys, setHistoryMarkedKeys] = useState<string[]>([]);
  const historyDialogRef = useRef<HTMLDialogElement>(null);
  const duplicatePanelRef = useRef<HTMLDivElement>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [editingPrizeId, setEditingPrizeId] = useState<string | null>(null);
  const [prizeInput, setPrizeInput] = useState('');
  const [savingPrize, setSavingPrize] = useState(false);
  const comparisonPanel = useRef<HTMLElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    if (online)
      void request<{
        total: number;
        rows: Bet[];
        dates: string[];
        strategies?: string[];
        summary?: BetSummary;
      }>(
        `/bets?page=${page}${filter ? `&contest=${filter}` : ''}${dateFilter ? `&draw_date=${dateFilter}` : ''}${hitsFilter ? `&hits=${encodeURIComponent(hitsFilter)}` : ''}${strategyFilter ? `&strategy=${encodeURIComponent(strategyFilter)}` : ''}`,
        { signal: controller.signal }
      )
        .then((result) => {
          if (!controller.signal.aborted) {
            setData(result);
            setDates(result.dates);
            setStrategies(result.strategies ?? []);
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setError(e instanceof Error ? e.message : 'Falha ao consultar apostas.');
        });
    return () => controller.abort();
  }, [
    online,
    page,
    filter,
    dateFilter,
    hitsFilter,
    strategyFilter,
    epoch,
    connection.summary?.revision,
  ]);
  useEffect(() => {
    const controller = new AbortController();
    if (online)
      void request<BetPricesResponse>('/bets/prices', { signal: controller.signal })
        .then((result) => {
          if (!controller.signal.aborted && Array.isArray(result.current)) {
            setPricesData(result);
          }
        })
        .catch(() => {
          // Mantém valores padrão em memória caso o serviço esteja offline
        });
    return () => controller.abort();
  }, [online]);
  useEffect(() => {
    setSelected([]);
    setComparisonOpen(false);
    setDuplicating(false);
    setDuplicateOverrideGames(null);
    setConfirmingDelete(false);
  }, [page, filter, dateFilter, hitsFilter]);
  useEffect(() => {
    const dialog = historyDialogRef.current;
    if (!dialog) return;
    if (historyOpen && !dialog.open) {
      dialog.showModal();
    } else if (!historyOpen && dialog.open) {
      dialog.close();
    }
  }, [historyOpen]);
  const last = Math.max(0, Math.ceil((data?.total ?? 0) / 30) - 1);
  const selectedBets = data?.rows.filter((bet) => selected.includes(bet.id)) ?? [];
  const uniqueSelectedGames = Array.from(
    new Map(selectedBets.map((bet) => [bet.numbers.join('-'), bet.numbers])).values()
  );
  const gamesToDuplicate = duplicateOverrideGames ?? uniqueSelectedGames;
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

  const priceForCount = (count: number) =>
    pricesData?.current.find((item) => item.numbers_count === count)?.price_cents ??
    DEFAULT_PRICES_CENTS[count] ??
    DEFAULT_PRICES_CENTS[15];

  function toggleBet(bet: Bet, checked: boolean) {
    setSelected((previous) =>
      checked ? [...previous, bet.id] : previous.filter((id) => id !== bet.id)
    );
    setComparisonOpen(false);
    setCreating(false);
    setPricingOpen(false);
    setDuplicating(false);
    setConfirmingDelete(false);
    setDuplicateNotice('');
  }

  function toggleDraftNumber(number: number) {
    setDraftNumbers((previous) => {
      if (previous.includes(number)) {
        return previous.filter((item) => item !== number);
      }
      if (previous.length >= 20) {
        return previous;
      }
      return [...previous, number].sort((a, b) => a - b);
    });
  }

  function addDraftGame() {
    if (draftNumbers.length < 15 || draftNumbers.length > 20) return;
    const key = draftNumbers.join('-');
    setDraftGames((previous) =>
      previous.some((game) => game.join('-') === key) ? previous : [...previous, draftNumbers]
    );
    setDraftNumbers([]);
    setPalpiteNote('');
    setPalpiteError('');
  }

  async function generatePalpiteIa() {
    setPalpiteBusy(true);
    setPalpiteError('');
    setCheckHistoryResult(null);
    try {
      const exclude_games = [...draftGames, ...(draftNumbers.length === 15 ? [draftNumbers] : [])];
      const result = await request<{ numbers: number[]; summary: string }>('/generation/palpite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exclude_games }),
        signal: AbortSignal.timeout(10000),
      });
      setDraftNumbers([...result.numbers].sort((a, b) => a - b));
      setDraftOrigin('palpite_ia');
      setPalpiteNote(result.summary);
    } catch (e) {
      setPalpiteError(e instanceof Error ? e.message : 'Falha ao gerar o Palpite IA.');
    } finally {
      setPalpiteBusy(false);
    }
  }

  async function testDraftInHistory() {
    if (draftNumbers.length < 15 || draftNumbers.length > 20) return;
    setCheckingHistory(true);
    setPalpiteError('');
    try {
      const res = await request<CheckHistoryResult>('/bets/check-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numbers: draftNumbers }),
      });
      setCheckHistoryResult(res);
    } catch (e) {
      setPalpiteError(e instanceof Error ? e.message : 'Falha ao conferir no histórico.');
    } finally {
      setCheckingHistory(false);
    }
  }

  async function toggleProfile() {
    const nextOpen = !profileOpen;
    setProfileOpen(nextOpen);
    if (!nextOpen || !online) return;
    setProfileLoading(true);
    try {
      setProfileData(await request<BetProfileResponse>('/bets/profile'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao carregar perfil da carteira.');
    } finally {
      setProfileLoading(false);
    }
  }

  async function repeatLastContest() {
    if (!online) return;
    setError('');
    try {
      const res = await request<{ contest: number | null; games: number[][] }>(
        '/bets/last-contest-games'
      );
      if (!res.games.length) {
        setDuplicateNotice('Nenhuma aposta anterior encontrada para repetir.');
        return;
      }
      setCreating(false);
      setPricingOpen(false);
      setComparisonOpen(false);
      setConfirmingDelete(false);
      setDuplicateOverrideGames(res.games);
      setDuplicating(true);
      setDuplicateNotice(
        `Carregados ${res.games.length} jogo(s) do concurso ${res.contest} para repetição.`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao buscar jogos do último concurso.');
    }
  }

  async function refreshMissingPrizes() {
    if (!online) return;
    setRefreshingPrizes(true);
    setError('');
    try {
      const res = await request<{ updated: number; remaining: number }>('/bets/refresh-prizes', {
        method: 'POST',
      });
      setDuplicateNotice(
        `${res.updated} concurso(s) atualizado(s) com rateio oficial da Caixa.${res.remaining ? ` Restam ${res.remaining}.` : ''}`
      );
      setEpoch((n) => n + 1);
      if (profileOpen) {
        setProfileData(await request<BetProfileResponse>('/bets/profile'));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao atualizar rateios na Caixa.');
    } finally {
      setRefreshingPrizes(false);
    }
  }

  async function fetchContestPrize(contestNum: number) {
    if (!online) return;
    setError('');
    try {
      await request(`/results/${contestNum}/prizes`, { method: 'POST' });
      setDuplicateNotice(`Rateio oficial do concurso ${contestNum} salvo no banco local.`);
      setEpoch((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao buscar rateio na Caixa.');
    }
  }

  function removeDraftGame(index: number) {
    setDraftGames((previous) => previous.filter((_, itemIndex) => itemIndex !== index));
  }

  const gamesToCreate = Array.from(
    new Map(
      [
        ...draftGames,
        ...(draftNumbers.length >= 15 && draftNumbers.length <= 20 ? [draftNumbers] : []),
      ].map((game) => [game.join('-'), game])
    ).values()
  );

  async function openNumbersHistory() {
    if (!selected.length) return;
    setConfirmingDelete(false);
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError('');
    setHistoryData(null);
    setHistoryOnlyRepeated(false);
    setHistoryMarkedKeys([]);
    try {
      const response = await request<BetHistoryResponse>('/bets/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selected }),
        signal: AbortSignal.timeout(10000),
      });
      setHistoryData(response);
    } catch (e) {
      setHistoryError(
        e instanceof Error ? e.message : 'Falha ao consultar o histórico das dezenas.'
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  const visibleHistoryGroups =
    historyData?.groups.filter((g) => !historyOnlyRepeated || g.times_played >= 2) ?? [];
  const markedHistoryGames =
    historyData?.groups.filter((g) => historyMarkedKeys.includes(g.key)).map((g) => g.numbers) ??
    [];

  function repeatFromHistory() {
    if (!markedHistoryGames.length) return;
    setHistoryOpen(false);
    setComparisonOpen(false);
    setCreating(false);
    setPricingOpen(false);
    setConfirmingDelete(false);
    setDuplicateNotice('');
    setDuplicateOverrideGames(markedHistoryGames);
    setDuplicating(true);
    window.requestAnimationFrame(() => {
      duplicatePanelRef.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      });
    });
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

  async function saveBetPrize(betId: string) {
    const trimmed = prizeInput.trim();
    const cents = trimmed ? parseBrlInputToCents(trimmed) : null;
    if (trimmed && cents === null) {
      setError('Informe um valor de ganho válido (ex.: 1.896,35).');
      return;
    }
    setSavingPrize(true);
    setError('');
    try {
      await request(`/bets/${encodeURIComponent(betId)}/prize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prize_cents: cents }),
      });
      setEditingPrizeId(null);
      setPrizeInput('');
      setEpoch((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao salvar o ganho da aposta.');
    } finally {
      setSavingPrize(false);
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
            `/bets?export=true${filter ? `&contest=${filter}` : ''}${dateFilter ? `&draw_date=${dateFilter}` : ''}${hitsFilter ? `&hits=${encodeURIComponent(hitsFilter)}` : ''}`,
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
      const maxNumbers = Math.max(15, ...rows.map((b) => b.numbers.length));
      const header = [
        'Concurso',
        'Data Prevista',
        'Data do Sorteio',
        'Acertos',
        'Valor Pago',
        'Valor Ganho',
        ...Array.from({ length: maxNumbers }, (_, i) => `Dezena ${i + 1}`),
        'Acertadas',
        'Sorteadas Fora da Aposta',
        'Registrada em',
      ];
      const csvRows = rows.map((b) => [
        b.contest,
        date(b.draw_date),
        b.actual_date ? date(b.actual_date) : 'Aguardando Resultado',
        b.hits === null ? 'Aguardando Resultado' : b.hits,
        formatBrl(b.price_cents ?? priceForCount(b.numbers.length)),
        formatBrl(b.gain_cents ?? 0),
        ...Array.from({ length: maxNumbers }, (_, i) =>
          b.numbers[i] !== undefined ? String(b.numbers[i]).padStart(2, '0') : ''
        ),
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
          setHitsFilter(hitsInput);
          setStrategyFilter(strategyInput);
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
        <label className="filter-field">
          Acertos
          <select
            value={hitsInput}
            disabled={!online}
            onChange={(e) => setHitsInput(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="winning">Premiadas (11 a 15)</option>
            <option value="pending">Aguardando Resultado</option>
            {[15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5].map((value) => (
              <option key={value} value={String(value)}>
                {value} acertos
              </option>
            ))}
          </select>
        </label>
        <label className="filter-field">
          Estratégia
          <select
            value={strategyInput}
            disabled={!online}
            onChange={(e) => setStrategyInput(e.target.value)}
          >
            <option value="">Todas</option>
            {strategies.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <button className="button button-primary" disabled={!online}>
          Buscar Apostas
        </button>
        <button
          type="button"
          className="button button-secondary"
          disabled={
            !online ||
            (!contest &&
              !dateInput &&
              !hitsInput &&
              !strategyInput &&
              !filter &&
              !dateFilter &&
              !hitsFilter &&
              !strategyFilter &&
              !selected.length)
          }
          onClick={() => {
            setContest('');
            setDateInput('');
            setHitsInput('');
            setStrategyInput('');
            setFilter('');
            setDateFilter('');
            setHitsFilter('');
            setStrategyFilter('');
            setPage(0);
            setSelected([]);
            setComparisonOpen(false);
            setDuplicating(false);
            setConfirmingDelete(false);
            setDuplicateNotice('');
            setEpoch((n) => n + 1);
          }}
        >
          Limpar Seleção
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
                aria-expanded={creating}
                disabled={deleting}
                onClick={() => {
                  setConfirmingDelete(false);
                  setComparisonOpen(false);
                  setPricingOpen(false);
                  setDuplicating(false);
                  setDuplicateNotice('');
                  setCreating((open) => !open);
                }}
              >
                Criar Jogo
              </button>
              <button
                type="button"
                className="button button-secondary button-compact"
                aria-expanded={pricingOpen}
                disabled={deleting}
                onClick={() => {
                  setConfirmingDelete(false);
                  setComparisonOpen(false);
                  setCreating(false);
                  setDuplicating(false);
                  setDuplicateNotice('');
                  setPricingNotice('');
                  setPricingOpen((open) => !open);
                }}
              >
                Tabela de Preços
              </button>
              <button
                type="button"
                className="button button-secondary button-compact"
                aria-expanded={profileOpen}
                disabled={!online || deleting}
                onClick={() => void toggleProfile()}
              >
                Perfil da Carteira
              </button>
              <button
                type="button"
                className="button button-secondary button-compact"
                disabled={!online || deleting || !data.total}
                onClick={() => void repeatLastContest()}
              >
                Repetir Último Concurso
              </button>
              <button
                type="button"
                className="button button-secondary button-compact"
                disabled={!online || refreshingPrizes || !data.total}
                onClick={() => void refreshMissingPrizes()}
              >
                {refreshingPrizes ? 'Atualizando Rateios…' : 'Atualizar Rateios'}
              </button>
              <button
                type="button"
                className="button button-secondary button-compact"
                disabled={!data.total || exporting}
                onClick={() => void exportCsv()}
              >
                {exporting ? 'Exportando…' : 'Exportar CSV'}
              </button>
              <button
                type="button"
                className="button button-secondary button-compact"
                disabled={!comparableBets.length}
                onClick={() => {
                  setConfirmingDelete(false);
                  setCreating(false);
                  setPricingOpen(false);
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
                disabled={!selected.length || deleting}
                onClick={() => void openNumbersHistory()}
              >
                Histórico das Dezenas{selected.length ? ` (${selected.length})` : ''}
              </button>
              <button
                type="button"
                className="button button-secondary button-compact"
                aria-expanded={duplicating}
                disabled={!selected.length || deleting}
                onClick={() => {
                  setConfirmingDelete(false);
                  setComparisonOpen(false);
                  setCreating(false);
                  setPricingOpen(false);
                  setDuplicateNotice('');
                  setDuplicateOverrideGames(null);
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
          {profileOpen && (
            <section
              className="bet-create-panel bet-profile-panel"
              aria-labelledby="bet-profile-heading"
            >
              <div className="bet-create-heading">
                <div>
                  <h3 id="bet-profile-heading">Perfil e Diagnóstico da Carteira</h3>
                  <p>
                    Comparação das apostas conferidas com o esperado hipergeométrico, evolução
                    financeira por concurso e sobreposição dos jogos pendentes.
                  </p>
                </div>
                <button
                  type="button"
                  className="button button-secondary button-compact"
                  onClick={() => setProfileOpen(false)}
                >
                  Fechar
                </button>
              </div>
              {profileLoading ? (
                <p role="status">Calculando diagnóstico da carteira…</p>
              ) : profileData ? (
                <div className="bet-profile-grid">
                  {profileData.pending_diagnostics.length > 0 && (
                    <div className="bet-profile-block">
                      <h4>Diagnóstico Pré-Aposta (Concursos Pendentes)</h4>
                      {profileData.pending_diagnostics.map((d) => (
                        <p key={d.contest} className="bet-profile-note">
                          <strong>Concurso {d.contest}</strong> ({d.count} jogos): cobertura{' '}
                          <strong>{d.covered_numbers}/25</strong> dezenas · sobreposição média{' '}
                          <strong>{d.avg_overlap.toFixed(2)}</strong> · máxima{' '}
                          <strong>{d.max_overlap}</strong>
                          {d.high_overlap_pairs > 0 && (
                            <span className="gap-note">
                              {' '}
                              · Atenção: {d.high_overlap_pairs} par(es) com ≥ 13 dezenas iguais no
                              mesmo concurso.
                            </span>
                          )}
                        </p>
                      ))}
                    </div>
                  )}
                  {profileData.checked_15 > 0 && (
                    <div className="bet-profile-block">
                      <h4>
                        Real vs. Esperado Hipergeométrico ({profileData.checked_15} jogos de 15
                        dez.)
                      </h4>
                      <div className="combo-table" tabIndex={0}>
                        <table>
                          <thead>
                            <tr>
                              <th>Acertos</th>
                              <th>Observado</th>
                              <th>Obs. %</th>
                              <th>Esperado</th>
                              <th>Esp. %</th>
                            </tr>
                          </thead>
                          <tbody>
                            {profileData.hits_vs_expected.map((row) => (
                              <tr key={row.hits}>
                                <th scope="row">{row.hits}</th>
                                <td>{row.observed}</td>
                                <td>{row.obs_pct.toFixed(2).replace('.', ',')}%</td>
                                <td>{row.expected.toFixed(2).replace('.', ',')}</td>
                                <td>{row.exp_pct.toFixed(2).replace('.', ',')}%</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                  {profileData.by_strategy.length > 0 && (
                    <div className="bet-profile-block">
                      <h4>Desempenho por Estratégia</h4>
                      <div className="combo-table" tabIndex={0}>
                        <table>
                          <thead>
                            <tr>
                              <th>Estratégia</th>
                              <th>Jogos</th>
                              <th>Conferidos</th>
                              <th>Premiados</th>
                              <th>Pago</th>
                              <th>Ganho</th>
                              <th>Saldo</th>
                            </tr>
                          </thead>
                          <tbody>
                            {profileData.by_strategy.map((s) => (
                              <tr key={s.strategy_name}>
                                <th scope="row">{s.strategy_name}</th>
                                <td>{s.count}</td>
                                <td>{s.checked}</td>
                                <td>{s.winning}</td>
                                <td>{formatBrl(s.paid_cents)}</td>
                                <td>{formatBrl(s.gain_cents)}</td>
                                <td>{formatBrl(s.net_cents)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                  {profileData.by_contest.length > 0 && (
                    <div className="bet-profile-block">
                      <h4>Evolução Financeira por Concurso</h4>
                      <div className="combo-table" tabIndex={0}>
                        <table>
                          <thead>
                            <tr>
                              <th>Concurso</th>
                              <th>Data</th>
                              <th>Jogos</th>
                              <th>Premiadas</th>
                              <th>Pago</th>
                              <th>Ganho</th>
                              <th>Saldo</th>
                              <th>Acumulado</th>
                            </tr>
                          </thead>
                          <tbody>
                            {profileData.by_contest.slice(0, 30).map((c) => (
                              <tr key={c.contest}>
                                <th scope="row">{c.contest}</th>
                                <td>{date(c.draw_date)}</td>
                                <td>{c.count}</td>
                                <td>{c.winning}</td>
                                <td>{formatBrl(c.paid_cents)}</td>
                                <td>{formatBrl(c.gain_cents)}</td>
                                <td>{formatBrl(c.net_cents)}</td>
                                <td>{formatBrl(c.cumulative_net_cents)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </section>
          )}
          {creating && (
            <section className="bet-create-panel" aria-labelledby="create-bet-heading">
              <div className="bet-create-heading">
                <div>
                  <h3 id="create-bet-heading">Criar Jogo Manualmente</h3>
                  <p>
                    Marque de 15 a 20 dezenas no volante Caixa ou no espelho 5×5 antes de registrar.
                  </p>
                </div>
                <button
                  type="button"
                  className="button button-secondary button-compact"
                  onClick={() => setCreating(false)}
                >
                  Fechar
                </button>
              </div>
              <div className="bet-create-boards">
                <div className="bet-create-interactive">
                  <div
                    className="caixa-ticket-slip"
                    aria-label="Volante interativo no formato do app Caixa"
                  >
                    <div className="caixa-ticket-brand">
                      <strong>lotofácil</strong>
                      <span>Jogo {String(draftGames.length + 1).padStart(2, '0')}</span>
                    </div>
                    <div className="caixa-ticket-controls">
                      <strong>{draftNumbers.length} números</strong>
                      <span>
                        {draftNumbers.length >= 15
                          ? formatBrl(priceForCount(draftNumbers.length))
                          : 'Marque 15 a 20'}
                      </span>
                    </div>
                    <p>Selecione os números:</p>
                    <div className="caixa-ticket-grid">
                      {Array.from({ length: 25 }, (_, index) => {
                        const number = index + 1;
                        const label = String(number).padStart(2, '0');
                        const isPicked = draftNumbers.includes(number);
                        return (
                          <button
                            type="button"
                            key={number}
                            className={isPicked ? 'is-picked' : ''}
                            aria-pressed={isPicked}
                            aria-label={`Dezena ${label}`}
                            disabled={!isPicked && draftNumbers.length >= 20}
                            onClick={() => toggleDraftNumber(number)}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="bet-create-actions">
                    <button
                      type="button"
                      className="button button-primary button-compact"
                      disabled={!online || palpiteBusy}
                      onClick={() => void generatePalpiteIa()}
                    >
                      <Sparkles size={15} aria-hidden="true" />
                      {palpiteBusy ? 'Gerando Palpite…' : 'Palpite IA'}
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-compact"
                      disabled={
                        draftNumbers.length < 15 ||
                        draftNumbers.length > 20 ||
                        checkingHistory ||
                        !online
                      }
                      onClick={() => void testDraftInHistory()}
                    >
                      {checkingHistory ? 'Conferindo…' : 'Testar no Histórico'}
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-compact"
                      disabled={draftNumbers.length === 0 || palpiteBusy}
                      onClick={() => {
                        setDraftNumbers([]);
                        setDraftOrigin('manual');
                        setPalpiteNote('');
                        setPalpiteError('');
                        setCheckHistoryResult(null);
                      }}
                    >
                      Limpar
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-compact"
                      disabled={draftNumbers.length < 15 || draftNumbers.length > 20 || palpiteBusy}
                      onClick={addDraftGame}
                    >
                      + Adicionar Outro Jogo
                    </button>
                  </div>
                  {palpiteError && (
                    <p className="bet-palpite-error" role="alert">
                      {palpiteError}
                    </p>
                  )}
                  {palpiteNote && (
                    <p className="bet-palpite-note" role="status">
                      {palpiteNote}
                    </p>
                  )}
                  {checkHistoryResult && (
                    <p className="bet-palpite-note" role="status">
                      <strong>
                        Conferência histórica (
                        {checkHistoryResult.total_draws.toLocaleString('pt-BR')} concursos):
                      </strong>{' '}
                      melhor marca <strong>{checkHistoryResult.best_hits} acertos</strong>
                      {checkHistoryResult.best_contests.length > 0
                        ? ` (concurso ${checkHistoryResult.best_contests.slice(0, 3).join(', ')})`
                        : ''}
                      {' · '}11: {checkHistoryResult.hits_11} · 12: {checkHistoryResult.hits_12} ·
                      13: {checkHistoryResult.hits_13} · 14: {checkHistoryResult.hits_14} · 15:{' '}
                      {checkHistoryResult.hits_15}. Análise descritiva do passado.
                    </p>
                  )}
                </div>
                <section className="comparison-slip" aria-label="Espelho do volante">
                  <h3>Espelho do Volante · Conferência</h3>
                  <LotterySlip>
                    <div
                      className="lottery-board comparison-board"
                      aria-label="Espelho do volante: dezenas de 1 a 25"
                    >
                      {Array.from({ length: 25 }, (_, index) => {
                        const number = index + 1;
                        const label = String(number).padStart(2, '0');
                        const isPicked = draftNumbers.includes(number);
                        return (
                          <button
                            type="button"
                            key={number}
                            className={isPicked ? 'is-drawn' : ''}
                            aria-pressed={isPicked}
                            aria-label={`Espelho: Dezena ${label}`}
                            disabled={!isPicked && draftNumbers.length >= 20}
                            onClick={() => toggleDraftNumber(number)}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </LotterySlip>
                  <p className="comparison-slip-caption">
                    {draftNumbers.length >= 15
                      ? `${draftNumbers.length} dezenas marcadas (${formatBrl(priceForCount(draftNumbers.length))}).`
                      : `${draftNumbers.length} de 15–20 dezenas marcadas.`}
                  </p>
                </section>
              </div>
              {draftGames.length > 0 && (
                <div className="bet-create-queue" aria-label="Jogos adicionados à lista">
                  <strong>
                    Jogos na lista ({draftGames.length} {draftGames.length === 1 ? 'jogo' : 'jogos'}
                    ):
                  </strong>
                  <ul>
                    {draftGames.map((game, index) => (
                      <li key={game.join('-')}>
                        <span>
                          Jogo {String(index + 1).padStart(2, '0')} ({game.length} dez ·{' '}
                          {formatBrl(priceForCount(game.length))}):{' '}
                          {game.map((n) => String(n).padStart(2, '0')).join(' ')}
                        </span>
                        <button
                          type="button"
                          className="button button-secondary button-compact"
                          onClick={() => removeDraftGame(index)}
                        >
                          Remover
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {gamesToCreate.length > 0 ? (
                <RegisterBets
                  key={`create-${gamesToCreate.map((g) => g.join('-')).join('|')}`}
                  games={gamesToCreate}
                  online={online}
                  allowHistorical
                  originType={draftOrigin}
                  strategyName={draftOrigin === 'palpite_ia' ? 'Palpite IA' : 'Manual'}
                  title="Registrar Jogo Criado"
                  description={`${gamesToCreate.length} ${gamesToCreate.length === 1 ? 'jogo pronto' : 'jogos prontos'} para registrar (${formatBrl(gamesToCreate.reduce((sum, g) => sum + priceForCount(g.length), 0))}).`}
                  onCancel={() => setCreating(false)}
                  onSaved={(result) => {
                    setCreating(false);
                    setDraftNumbers([]);
                    setDraftGames([]);
                    setEpoch((n) => n + 1);
                    setDuplicateNotice(
                      `${result.added} jogo(s) registrado(s) para o concurso ${result.contest} (${result.duplicates} já estavam salvas).`
                    );
                  }}
                />
              ) : (
                <p className="bet-create-hint" role="status">
                  Marque de 15 a 20 dezenas no volante acima para habilitar o registro no próximo
                  concurso.
                </p>
              )}
            </section>
          )}
          {pricingOpen && (
            <BetPricesPanel
              pricesData={pricesData}
              online={online}
              notice={pricingNotice}
              onClose={() => {
                setPricingOpen(false);
                setPricingNotice('');
              }}
              onSaved={(updated, effectiveFrom) => {
                setPricesData(updated);
                setPricingNotice(`Vigência a partir de ${date(effectiveFrom)} salva no SQLite.`);
                setEpoch((n) => n + 1);
              }}
            />
          )}
          {duplicating && gamesToDuplicate.length > 0 && (
            <div className="bet-duplicate-panel" ref={duplicatePanelRef}>
              <RegisterBets
                key={gamesToDuplicate.map((g) => g.join('-')).join('|')}
                games={gamesToDuplicate}
                online={online}
                allowHistorical
                title="Duplicar Apostas para Concurso"
                description={`${gamesToDuplicate.length} ${gamesToDuplicate.length === 1 ? 'jogo selecionado' : 'jogos selecionados'} para registrar novamente.`}
                onCancel={() => {
                  setDuplicating(false);
                  setDuplicateOverrideGames(null);
                }}
                onSaved={(result) => {
                  setDuplicating(false);
                  setDuplicateOverrideGames(null);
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
              Nenhuma aposta registrada
              {filter || dateFilter || hitsFilter ? ' para os filtros selecionados' : ''}. Gere os
              jogos, selecione os que apostou e confirme o registro em Gerar Jogos.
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
                  <div className="is-outflow">
                    <dt>Valor pago</dt>
                    <dd>
                      {formatBrl(
                        summary.paid_cents ??
                          data.rows.reduce(
                            (acc, row) =>
                              acc + (row.price_cents ?? priceForCount(row.numbers.length)),
                            0
                          )
                      )}
                    </dd>
                  </div>
                  <div className="is-inflow">
                    <dt>Valor ganho</dt>
                    <dd>
                      {formatBrl(
                        summary.gain_cents ??
                          data.rows.reduce((acc, row) => acc + (row.gain_cents ?? 0), 0)
                      )}
                    </dd>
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
                    <col className="bets-column-gain" />
                    <col className="bets-column-registered" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col" className="bet-select-column" title="Selecionar apostas">
                        <CheckSquare size={15} aria-hidden="true" />
                        <span className="sr-only">Selecionar</span>
                      </th>
                      <th>Dezenas Jogadas</th>
                      <th>Concurso</th>
                      <th>Data Prevista</th>
                      <th>Data do Sorteio</th>
                      <th>Acertos</th>
                      <th>Ganho</th>
                      <th>Registrada em</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      let contestGroup = -1;
                      let lastContest: number | null = null;
                      return data.rows.map((b) => {
                        const isBoundary = lastContest !== null && b.contest !== lastContest;
                        if (b.contest !== lastContest) {
                          contestGroup += 1;
                          lastContest = b.contest;
                        }
                        const rowClass = `${contestGroup % 2 === 1 ? 'is-contest-odd' : 'is-contest-even'}${isBoundary ? ' is-contest-boundary' : ''}`;
                        return (
                          <tr key={b.id} className={rowClass}>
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
                                  {b.strategy_name && (
                                    <small className="bet-strategy-tag">{b.strategy_name}</small>
                                  )}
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
                            <td>
                              {b.hits === null ? 'Aguardando Resultado' : `${b.hits} acertos`}
                            </td>
                            <td className="bet-gain-cell">
                              {b.hits === 14 || b.hits === 15 ? (
                                editingPrizeId === b.id ? (
                                  <div className="bet-prize-editor">
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      className="bet-price-input bet-prize-inline-input"
                                      value={prizeInput}
                                      disabled={savingPrize}
                                      onChange={(e) => setPrizeInput(e.target.value)}
                                      aria-label={`Valor do ganho para aposta do concurso ${b.contest}`}
                                      placeholder="0,00"
                                    />
                                    <button
                                      type="button"
                                      className="button button-primary button-compact"
                                      disabled={savingPrize}
                                      onClick={() => void saveBetPrize(b.id)}
                                    >
                                      OK
                                    </button>
                                    <button
                                      type="button"
                                      className="button button-secondary button-compact"
                                      disabled={savingPrize}
                                      onClick={() => {
                                        setEditingPrizeId(null);
                                        setPrizeInput('');
                                      }}
                                    >
                                      ×
                                    </button>
                                  </div>
                                ) : (
                                  <div className="bet-prize-display">
                                    {(b.gain_cents ?? 0) > 0 && (
                                      <span className="bet-gain-value">
                                        {formatBrl(b.gain_cents ?? 0)}
                                      </span>
                                    )}
                                    {b.prize_pending && (
                                      <button
                                        type="button"
                                        className="button button-primary button-compact"
                                        title="Rateio oficial de 14/15 ainda não salvo para este concurso"
                                        onClick={() => void fetchContestPrize(b.contest)}
                                      >
                                        Buscar Rateio
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="button button-secondary button-compact"
                                      onClick={() => {
                                        setEditingPrizeId(b.id);
                                        const initial = b.prize_cents ?? b.gain_cents ?? 0;
                                        setPrizeInput(initial > 0 ? centsToInput(initial) : '');
                                      }}
                                    >
                                      {(b.gain_cents ?? 0) > 0 ? 'Editar' : 'Informar'}
                                    </button>
                                  </div>
                                )
                              ) : (b.gain_cents ?? 0) > 0 ? (
                                <span
                                  className="bet-gain-value"
                                  title={
                                    b.numbers.length > 15 && b.prize_breakdown?.length
                                      ? b.prize_breakdown
                                          .map(
                                            (t) =>
                                              `${t.count}× ${t.tier} acertos (${formatBrl(t.unit_cents)})`
                                          )
                                          .join(' + ')
                                      : undefined
                                  }
                                >
                                  {formatBrl(b.gain_cents ?? 0)}
                                  {b.numbers.length > 15 && b.prize_breakdown?.length ? (
                                    <small className="bet-breakdown-note">
                                      {' '}
                                      (
                                      {b.prize_breakdown
                                        .map((t) => `${t.count}×${t.tier}`)
                                        .join('+')}
                                      )
                                    </small>
                                  ) : null}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td>{timestamp(b.created_at)}</td>
                          </tr>
                        );
                      });
                    })()}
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
      <dialog
        ref={historyDialogRef}
        className="bet-history-dialog"
        aria-labelledby="bet-history-title"
        onCancel={(event) => {
          event.preventDefault();
          setHistoryOpen(false);
        }}
        onClick={(event) => {
          if (event.target === historyDialogRef.current) {
            setHistoryOpen(false);
          }
        }}
      >
        <div className="bet-history-shell">
          <header className="bet-history-header">
            <div>
              <h2 id="bet-history-title">Histórico das Dezenas</h2>
              <p>
                Desempenho do mesmo conjunto de dezenas em todos os concursos apostados. Resultados
                passados não alteram a probabilidade de sorteios futuros.
              </p>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Fechar histórico das dezenas"
              onClick={() => setHistoryOpen(false)}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>

          {historyData && (
            <div className="bet-history-toolbar">
              <div className="bet-history-counts">
                <span>
                  <strong>{historyData.unique_sets}</strong>{' '}
                  {historyData.unique_sets === 1 ? 'conjunto único' : 'conjuntos únicos'}
                </span>
                <span>
                  <strong>{historyData.repeated_sets}</strong>{' '}
                  {historyData.repeated_sets === 1
                    ? 'repetido em 2+ concursos'
                    : 'repetidos em 2+ concursos'}
                </span>
                <span>
                  <strong>{historyData.total_entries}</strong>{' '}
                  {historyData.total_entries === 1 ? 'aposta encontrada' : 'apostas encontradas'}
                </span>
              </div>
              <div className="bet-history-controls">
                <label className="bet-history-toggle">
                  <input
                    type="checkbox"
                    checked={historyOnlyRepeated}
                    onChange={(event) => setHistoryOnlyRepeated(event.target.checked)}
                  />
                  <span>Somente repetidos (2+)</span>
                </label>
                {visibleHistoryGroups.length > 0 && (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      const visibleKeys = visibleHistoryGroups.map((g) => g.key);
                      const allMarked = visibleKeys.every((key) => historyMarkedKeys.includes(key));
                      if (allMarked) {
                        setHistoryMarkedKeys((prev) =>
                          prev.filter((key) => !visibleKeys.includes(key))
                        );
                      } else {
                        setHistoryMarkedKeys((prev) =>
                          Array.from(new Set([...prev, ...visibleKeys]))
                        );
                      }
                    }}
                  >
                    {visibleHistoryGroups.every((g) => historyMarkedKeys.includes(g.key))
                      ? 'Desmarcar visíveis'
                      : 'Marcar visíveis'}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="bet-history-body">
            {historyLoading && (
              <p className="bet-history-feedback" role="status">
                Consultando histórico das dezenas no SQLite…
              </p>
            )}
            {historyError && (
              <p className="bet-history-error" role="alert">
                {historyError}
              </p>
            )}
            {!historyLoading &&
              !historyError &&
              historyData &&
              visibleHistoryGroups.length === 0 && (
                <p className="bet-history-feedback" role="status">
                  {historyOnlyRepeated
                    ? 'Nenhum dos conjuntos selecionados foi jogado em 2 ou mais concursos.'
                    : 'Nenhuma aposta encontrada para os jogos selecionados.'}
                </p>
              )}
            {!historyLoading &&
              !historyError &&
              visibleHistoryGroups.map((group) => {
                const isMarked = historyMarkedKeys.includes(group.key);
                return (
                  <section
                    key={group.key}
                    className={`bet-history-group${isMarked ? ' is-marked' : ''}`}
                    aria-label={`Conjunto de ${group.numbers.length} dezenas jogado ${group.times_played} ${group.times_played === 1 ? 'vez' : 'vezes'}`}
                  >
                    <div className="bet-history-group-head">
                      <label className="bet-history-check">
                        <input
                          type="checkbox"
                          checked={isMarked}
                          aria-label={`Marcar jogo ${group.numbers.map((n) => String(n).padStart(2, '0')).join(' ')} para repetir`}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setHistoryMarkedKeys((prev) =>
                              checked
                                ? Array.from(new Set([...prev, group.key]))
                                : prev.filter((k) => k !== group.key)
                            );
                          }}
                        />
                        <div className="bet-numbers bet-history-numbers">
                          {group.numbers.map((n) => (
                            <span key={n}>{String(n).padStart(2, '0')}</span>
                          ))}
                        </div>
                      </label>
                      <span
                        className={`bet-history-badge${group.times_played >= 2 ? ' is-repeated' : ''}`}
                      >
                        {group.times_played >= 2
                          ? `Jogado ${group.times_played} vezes`
                          : 'Jogado 1 vez'}
                      </span>
                    </div>

                    <dl className="bet-history-metrics">
                      <div>
                        <dt>Melhor acerto</dt>
                        <dd
                          className={
                            group.best_hits !== null && group.best_hits >= 11 ? 'is-winning' : ''
                          }
                        >
                          {group.best_hits === null ? 'Aguardando' : `${group.best_hits} acertos`}
                        </dd>
                      </div>
                      <div>
                        <dt>Premiadas (11–15)</dt>
                        <dd>{group.winning_count}</dd>
                      </div>
                      <div className="is-outflow">
                        <dt>Total pago</dt>
                        <dd>{formatBrl(group.paid_cents)}</dd>
                      </div>
                      <div className={group.gain_cents > 0 ? 'is-inflow' : ''}>
                        <dt>Total ganho</dt>
                        <dd>{formatBrl(group.gain_cents)}</dd>
                      </div>
                    </dl>

                    <div className="bet-history-table-wrap">
                      <table className="bet-history-table">
                        <thead>
                          <tr>
                            <th>Concurso</th>
                            <th>Data</th>
                            <th>Acertos</th>
                            <th>Ganho</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.entries.map((entry) => (
                            <tr key={entry.id}>
                              <td>
                                {entry.selected && (
                                  <span className="bet-history-selected-tag">Selecionada</span>
                                )}
                                <span>{entry.contest}</span>
                              </td>
                              <td>{date(entry.actual_date ?? entry.draw_date)}</td>
                              <td
                                className={
                                  entry.hits === null
                                    ? 'is-pending'
                                    : entry.hits >= 11
                                      ? 'is-winning'
                                      : ''
                                }
                              >
                                {entry.hits === null ? 'Aguardando' : `${entry.hits} acertos`}
                              </td>
                              <td className={entry.gain_cents > 0 ? 'is-inflow' : 'is-pending'}>
                                {entry.gain_cents > 0 ? formatBrl(entry.gain_cents) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })}
          </div>

          <footer className="bet-history-footer">
            <span className="bet-history-selection-status" role="status">
              {markedHistoryGames.length === 0
                ? 'Marque um ou mais conjuntos acima para repetir no próximo concurso.'
                : `${markedHistoryGames.length} ${markedHistoryGames.length === 1 ? 'conjunto marcado' : 'conjuntos marcados'} para repetir.`}
            </span>
            <div className="bet-history-footer-actions">
              <button
                type="button"
                className="button button-secondary button-compact"
                onClick={() => setHistoryOpen(false)}
              >
                Fechar
              </button>
              <button
                type="button"
                className="button button-primary button-compact"
                disabled={markedHistoryGames.length === 0}
                onClick={repeatFromHistory}
              >
                Repetir Selecionados
                {markedHistoryGames.length > 0 ? ` (${markedHistoryGames.length})` : ''}
              </button>
            </div>
          </footer>
        </div>
      </dialog>
    </div>
  );
}
