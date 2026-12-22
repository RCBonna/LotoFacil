import revision from '../../VERSION?raw';
export const REVIEW_VERSION = revision.trim();

export interface Summary {
  total: number;
  last_import_at?: string | null;
  dates_missing?: number;
  first_contest: number | null;
  last_contest: number | null;
  missing: number;
  revision: number;
}
export interface Connection {
  state: 'checking' | 'online' | 'offline';
  version?: string;
  checkedAt?: Date;
  summary?: Summary;
}
export interface PrizeTier {
  hits: number;
  winners: number;
  prize_cents: number;
}
export interface NextContest {
  contest: number;
  draw_date: string;
  latest_contest: number;
  estimated_prize_cents?: number | null;
  source: string;
}
export interface Draw {
  draw_date?: string | null;
  contest: number;
  numbers: number[];
  prize_15_cents?: number | null;
  prize_14_cents?: number | null;
  prize_tiers?: PrizeTier[];
}
export interface WindowInfo {
  mode: string;
  requested_count: number | null;
  samples: number;
  first_contest: number | null;
  last_contest: number | null;
  missing: number;
}
export interface Bucket {
  value: number;
  count: number;
  percentage: number;
  theoretical_percentage?: number | null;
  z_score?: number | null;
}
export interface Metric {
  key: string;
  samples: number;
  mean: number | null;
  theoretical_mean?: number | null;
  min: number | null;
  max: number | null;
  modes: number[];
  distribution: Bucket[];
}
export interface LineExtremes {
  zero_rows: number;
  zero_rows_pct: number;
  full_rows: number;
  full_rows_pct: number;
  zero_columns: number;
  zero_columns_pct: number;
  full_columns: number;
  full_columns_pct: number;
}
export interface Aggregate {
  samples: number;
  metrics: Metric[];
  rows: Metric[];
  columns: Metric[];
  quadrants?: Metric[];
  diagonals?: Metric[];
  endings?: Metric[];
  line_extremes?: LineExtremes;
}
export interface Frequency {
  number: number;
  count: number;
  percentage: number;
  historical_count: number;
  historical_percentage: number;
  delta_pp: number;
  z_score?: number;
  last_seen: number | null;
  delay: number | null;
  observed_delay: number;
  avg_delay?: number;
  max_delay?: number;
  max_delay_contest?: number | null;
  category: 'hot' | 'neutral' | 'cold' | null;
}
export interface DrawIndicators extends Draw {
  evens: number;
  odds: number;
  primes: number;
  frame: number;
  core: number;
  fibonacci: number;
  multiples3?: number;
  sum: number;
  amplitude?: number;
  max_gap?: number;
  longest_run: number;
  consecutive_pairs: number;
  repeated: number | null;
  rows: number[];
  columns: number[];
  quadrants?: number[];
  diagonals?: number[];
  endings?: number[];
}
export interface MchBucket {
  mch: number;
  count: number;
  percentage: number;
  is_max: boolean;
}
export interface MchStats {
  revision: number;
  total_draws: number;
  compared_draws: number;
  buckets: MchBucket[];
  below_12_count: number;
  below_12_pct: number;
  mch_15_count: number;
  recent_compared: number;
  recent_buckets: MchBucket[];
}
export interface CycleNumberSeen {
  number: number;
  first_contest: number;
}
export interface CurrentCycle {
  cycle: number;
  start_contest: number;
  last_contest: number;
  draws_elapsed: number;
  closed: boolean;
  drawn: CycleNumberSeen[];
  missing: number[];
}
export interface ClosedCycle {
  cycle: number;
  start_contest: number;
  end_contest: number;
  duration: number;
  closing_numbers: number[];
}
export interface CyclesSummary {
  total_closed: number;
  mean_duration: number | null;
  min_duration: number | null;
  max_duration: number | null;
  distribution: Bucket[];
  current: CurrentCycle | null;
  closed_cycles: ClosedCycle[];
}
export interface Analysis {
  data_revision: number;
  window: WindowInfo;
  historical_window: WindowInfo;
  selected: Aggregate;
  historical: Aggregate;
  frequencies: Frequency[];
  examples: DrawIndicators[];
  cycles?: CyclesSummary;
}
export interface ResultsPage {
  rows: Draw[];
  next_before: number | null;
}
export interface Report {
  dates_completed?: number;
  preview_draws?: Draw[];
  new: number;
  unchanged: number;
  rejected: number;
  conflicts: number;
  added: number;
  bets_checked?: number;
  bets_winning?: number;
  bets_gain_cents?: number;
  settled_contests?: number[];
  issues: { row: number | null; contest: number | null; message: string }[];
  issues_truncated: boolean;
}
export interface Job {
  id: string;
  state: 'running' | 'review' | 'applying' | 'cancelling' | 'completed' | 'failed' | 'cancelled';
  source: string;
  message: string;
  done: number;
  total: number;
  report: Report | null;
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      cache: 'no-store',
      ...options,
      headers: { 'x-lotofacil-client': 'local-ui', ...options.headers },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error(
      'Não foi possível acessar o serviço local. Verifique a conexão e tente novamente.'
    );
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error('Resposta inesperada do serviço. Reinicie a aplicação e tente novamente.');
  }
  if (!response.ok) {
    throw new Error(
      data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
        ? data.message
        : 'A operação não foi concluída. Tente novamente.'
    );
  }
  return data as T;
}

export async function checkConnection(
  signal: AbortSignal
): Promise<{ version: string; summary: Summary }> {
  const [health, status] = await Promise.all([
    request<{ status: string; version: string; review_version: string }>('/health', { signal }),
    request<{ phase: string; storage_ready: boolean; import_available: boolean; summary: Summary }>(
      '/status',
      { signal }
    ),
  ]);
  if (
    health?.status !== 'ok' ||
    health.review_version !== REVIEW_VERSION ||
    status?.phase !== 'data' ||
    status.storage_ready !== true ||
    status.import_available !== true ||
    !Number.isInteger(status.summary?.total) ||
    !Number.isInteger(status.summary?.revision)
  ) {
    throw new Error(
      'Resposta incompatível com esta versão. Recarregue a tela após reiniciar o serviço.'
    );
  }
  return { version: health.version, summary: status.summary };
}
