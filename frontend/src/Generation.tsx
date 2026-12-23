import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { RefreshCw } from 'lucide-react';
import { request } from './api';
import { RegisterBets } from './Bets';
import type { Analysis, Connection, WindowInfo, DrawIndicators, MchStats } from './api';
interface Rules {
  quantity: number;
  numbers_per_game?: number;
  max_historical_overlap: number;
  max_internal_overlap?: number | null;
  max_personal_overlap?: number | null;
  cycle_missing_min?: number | null;
  fixed: number[];
  excluded: number[];
  bounds: Record<string, { min: number; max: number }>;
}
interface Selectivity {
  recent_checked: number;
  recent_matched: number;
  recent_pct: number;
  estimated_space_pct: number;
  warning: string | null;
}
interface BetHistoryMatch {
  exact_times: number;
  exact_best_hits: number | null;
  exact_contests: number[];
  max_overlap: number;
  max_overlap_contest: number | null;
  pending_overlap: number;
  pending_contest: number | null;
}
interface BatchStats {
  avg_overlap: number;
  max_overlap: number;
  high_overlap_pairs: number;
  total_pairs: number;
  covered_numbers: number;
  number_counts: number[];
  has_user_bets?: boolean;
  novel_games?: number;
  exact_repeated_games?: number;
  pending_high_overlap_games?: number;
}
interface SavedStrategy {
  id: string;
  name: string;
  text: string;
  created_at: string;
  updated_at: string;
}
interface WheelTierEstimate {
  hits: number;
  min_cards: number;
  avg_cards: number;
  max_cards: number;
}
interface WheelResponse {
  pool: number[];
  guarantee: number;
  total_subsets: number;
  covered_subsets: number;
  coverage_pct: number;
  estimated_cost_cents: number;
  tier_estimates?: WheelTierEstimate[];
  min_fixed_return_cents?: number;
  avg_fixed_return_cents?: number;
  games: number[][];
  detailed_games?: Game[];
  batch_stats?: BatchStats | null;
  reference_contest?: number | null;
}
interface Preview {
  id: string;
  text: string;
  seed: string;
  algorithm: string;
  revision: number;
  window: WindowInfo;
  history_window: WindowInfo;
  rules: Rules;
  issues: string[];
  classes: string[];
  reference: { contest: number; numbers: number[] } | null;
  reference_selection?: { count: number; mode: 'variable' | 'fixed'; fixed: number[] } | null;
  cycle_missing?: number[];
  selectivity?: Selectivity | null;
  estimated_total_cost_cents?: number;
  personal_bets_count?: number;
}
interface Suggestion {
  text: string;
  summary: string;
  window: WindowInfo;
  historical_window: WindowInfo;
}
interface Game {
  numbers: number[];
  indicators: DrawIndicators;
  hot: number;
  neutral: number;
  cold: number;
  historical_overlap: number;
  historical_overlap_contest: number | null;
  historical_overlap_numbers: number[];
  user_bet_history?: BetHistoryMatch | null;
}
interface Run {
  id: string;
  state: string;
  preview: Preview;
  checked: number;
  total_checked?: number;
  batch_number?: number;
  can_next_batch?: boolean;
  space: number;
  games: Game[];
  batch_stats?: BatchStats | null;
  message: string;
}
const formatBrl = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (value: number) =>
  value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const WHEEL_ESTIMATES: Record<number, { full: number; g14: number; g13: number; g14Cov?: number }> =
  {
    16: { full: 16, g14: 1, g13: 1 },
    17: { full: 136, g14: 8, g13: 1 },
    18: { full: 816, g14: 30, g13: 6 },
    19: { full: 3876, g14: 165, g13: 21 },
    20: { full: 15504, g14: 200, g13: 54, g14Cov: 75.76 },
  };
const labels: Record<string, string> = {
  historical_overlap: 'Maior Coincidência Histórica',
  evens: 'Pares',
  odds: 'Ímpares',
  primes: 'Primos',
  frame: 'Moldura',
  core: 'Miolo',
  fibonacci: 'Fibonacci',
  multiples3: 'Múltiplos de 3',
  sum: 'Soma',
  amplitude: 'Amplitude',
  longest_run: 'Maior Sequência',
  consecutive_pairs: 'Pares Consecutivos',
  repeated: 'Repetidas da Referência',
  hot: 'Quentes',
  neutral: 'Neutras',
  cold: 'Frias',
  row1: 'Linha 1',
  row2: 'Linha 2',
  row3: 'Linha 3',
  row4: 'Linha 4',
  row5: 'Linha 5',
  column1: 'Coluna 1',
  column2: 'Coluna 2',
  column3: 'Coluna 3',
  column4: 'Coluna 4',
  column5: 'Coluna 5',
};
const digits = (ns: number[]) => ns.map((n) => String(n).padStart(2, '0')).join(' ');
const int = (n: number) => n.toLocaleString('pt-BR');
const ALL_NUMBERS = Array.from({ length: 25 }, (_, i) => i + 1);
const PRIMES_SET = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23]);
const FIBONACCI_SET = new Set([1, 2, 3, 5, 8, 13, 21]);
const isFrame = (n: number) => n <= 5 || n >= 21 || n % 5 === 0 || n % 5 === 1;
const isCore = (n: number) => !isFrame(n);
const isEven = (n: number) => n % 2 === 0;
const isOdd = (n: number) => n % 2 === 1;

interface WheelProfileRow {
  key: string;
  label: string;
  numbers: number[];
  groupStart?: boolean;
  tone?: 'hot' | 'neutral' | 'cold';
  refCount: number | null;
  refPct: number | null;
  userCount: number | null;
  userPct: number | null;
  status: 'idle' | 'aligned' | 'drift';
}

function allocateProportional(
  targets: Array<{ raw: number; cap: number }>,
  total: number
): number[] {
  const counts = targets.map((t) => Math.min(t.cap, Math.max(0, Math.floor(t.raw))));
  let remaining = total - counts.reduce((acc, v) => acc + v, 0);
  const order = targets
    .map((t, idx) => ({ idx, frac: t.raw - Math.floor(t.raw) }))
    .sort((a, b) => b.frac - a.frac);
  let guard = 0;
  while (remaining > 0 && guard < 100) {
    let progressed = false;
    for (const item of order) {
      if (remaining === 0) break;
      if (counts[item.idx] < targets[item.idx].cap) {
        counts[item.idx] += 1;
        remaining -= 1;
        progressed = true;
      }
    }
    if (!progressed) break;
    guard += 1;
  }
  return counts;
}

function buildWheelProfile(wheelPool: number[], analysis: Analysis | null): WheelProfileRow[] {
  const selectedCount = wheelPool.length;
  const baseN = selectedCount > 0 ? selectedCount : 15;
  const scale = baseN / 15;

  const hotSet = new Set<number>();
  const neutralSet = new Set<number>();
  const coldSet = new Set<number>();
  if (analysis) {
    for (const f of analysis.frequencies) {
      if (f.category === 'hot') hotSet.add(f.number);
      else if (f.category === 'neutral') neutralSet.add(f.number);
      else if (f.category === 'cold') coldSet.add(f.number);
    }
  }

  const metricMean = (key: string): number | null =>
    analysis?.historical.metrics.find((m) => m.key === key)?.mean ?? null;

  const evensMean = metricMean('evens');
  const oddsMean = metricMean('odds');
  const coreMean = metricMean('core');
  const frameMean = metricMean('frame');
  const primesMean = metricMean('primes');
  const fibMean = metricMean('fibonacci');

  const parityRefs =
    evensMean != null && oddsMean != null
      ? allocateProportional(
          [
            { raw: evensMean * scale, cap: 12 },
            { raw: oddsMean * scale, cap: 13 },
          ],
          baseN
        )
      : [null, null];

  const boardRefs =
    coreMean != null && frameMean != null
      ? allocateProportional(
          [
            { raw: coreMean * scale, cap: 9 },
            { raw: frameMean * scale, cap: 16 },
          ],
          baseN
        )
      : [null, null];

  let tempRefs: Array<number | null> = [null, null, null];
  if (analysis && analysis.window.samples > 0 && hotSet.size + neutralSet.size + coldSet.size > 0) {
    const sumCat = (cat: 'hot' | 'neutral' | 'cold') =>
      analysis.frequencies.filter((f) => f.category === cat).reduce((acc, f) => acc + f.count, 0) /
      analysis.window.samples;
    tempRefs = allocateProportional(
      [
        { raw: sumCat('hot') * scale, cap: hotSet.size },
        { raw: sumCat('neutral') * scale, cap: neutralSet.size },
        { raw: sumCat('cold') * scale, cap: coldSet.size },
      ],
      baseN
    );
  }

  const primesRef =
    primesMean != null ? Math.min(PRIMES_SET.size, Math.round(primesMean * scale)) : null;
  const fibRef = fibMean != null ? Math.min(FIBONACCI_SET.size, Math.round(fibMean * scale)) : null;

  const countIn = (pred: (n: number) => boolean) => wheelPool.filter(pred).length;

  const specs: Array<{
    key: string;
    label: string;
    numbers: number[];
    groupStart?: boolean;
    tone?: 'hot' | 'neutral' | 'cold';
    refCount: number | null;
    userRaw: number;
  }> = [
    {
      key: 'evens',
      label: 'Pares',
      numbers: ALL_NUMBERS.filter(isEven),
      refCount: parityRefs[0],
      userRaw: countIn(isEven),
    },
    {
      key: 'odds',
      label: 'Ímpares',
      numbers: ALL_NUMBERS.filter(isOdd),
      refCount: parityRefs[1],
      userRaw: countIn(isOdd),
    },
    {
      key: 'core',
      label: 'Miolo',
      numbers: ALL_NUMBERS.filter(isCore),
      groupStart: true,
      refCount: boardRefs[0],
      userRaw: countIn(isCore),
    },
    {
      key: 'frame',
      label: 'Moldura',
      numbers: ALL_NUMBERS.filter(isFrame),
      refCount: boardRefs[1],
      userRaw: countIn(isFrame),
    },
    {
      key: 'primes',
      label: 'Primos',
      numbers: ALL_NUMBERS.filter((n) => PRIMES_SET.has(n)),
      groupStart: true,
      refCount: primesRef,
      userRaw: countIn((n) => PRIMES_SET.has(n)),
    },
    {
      key: 'fibonacci',
      label: 'Fibonacci',
      numbers: ALL_NUMBERS.filter((n) => FIBONACCI_SET.has(n)),
      refCount: fibRef,
      userRaw: countIn((n) => FIBONACCI_SET.has(n)),
    },
    {
      key: 'hot',
      label: 'Quentes',
      numbers: Array.from(hotSet).sort((a, b) => a - b),
      groupStart: true,
      tone: 'hot',
      refCount: tempRefs[0],
      userRaw: countIn((n) => hotSet.has(n)),
    },
    {
      key: 'neutral',
      label: 'Neutras',
      numbers: Array.from(neutralSet).sort((a, b) => a - b),
      tone: 'neutral',
      refCount: tempRefs[1],
      userRaw: countIn((n) => neutralSet.has(n)),
    },
    {
      key: 'cold',
      label: 'Frias',
      numbers: Array.from(coldSet).sort((a, b) => a - b),
      tone: 'cold',
      refCount: tempRefs[2],
      userRaw: countIn((n) => coldSet.has(n)),
    },
  ];

  return specs.map((item) => {
    const userCount = selectedCount > 0 ? item.userRaw : null;
    const refPct = item.refCount != null ? Math.round((item.refCount / baseN) * 100) : null;
    const userPct = userCount != null ? Math.round((userCount / selectedCount) * 100) : null;
    const status: 'idle' | 'aligned' | 'drift' =
      userCount == null || item.refCount == null
        ? 'idle'
        : Math.abs(userCount - item.refCount) <= 1
          ? 'aligned'
          : 'drift';
    return {
      key: item.key,
      label: item.label,
      numbers: item.numbers,
      groupStart: item.groupStart,
      tone: item.tone,
      refCount: item.refCount,
      refPct,
      userCount,
      userPct,
      status,
    };
  });
}

function suggestWheelPool(size: number, analysis: Analysis, previousPool: number[]): number[] {
  const targets = buildWheelProfile(
    Array.from({ length: size }, (_, i) => i + 1),
    analysis
  ).map((row) => ({
    set: new Set(row.numbers),
    ref: row.refCount ?? 0,
  }));

  const missingSet = new Set(analysis.cycles?.current?.missing ?? []);
  const weights = new Map<number, number>();
  for (const n of ALL_NUMBERS) {
    const f = analysis.frequencies.find((item) => item.number === n);
    const recent = f?.percentage ?? 60;
    const hist = f?.historical_percentage ?? 60;
    const delayBonus = Math.min(f?.observed_delay ?? 0, 5) * 1.8;
    const cycleBonus = missingSet.has(n) ? 6 : 0;
    const w = Math.max(1, recent * 0.65 + hist * 0.35 + delayBonus + cycleBonus);
    weights.set(n, w);
  }

  const prevKey = previousPool.join('-');
  let bestPool: number[] = [];
  let bestError = Number.POSITIVE_INFINITY;
  let bestWeight = -1;

  for (let iter = 0; iter < 1200; iter++) {
    const picked = ALL_NUMBERS.map((n) => {
      const w = weights.get(n) ?? 1;
      const u = Math.max(1e-6, Math.random());
      return { n, key: Math.pow(u, 1 / w), w };
    })
      .sort((a, b) => b.key - a.key)
      .slice(0, size);

    const candidate = picked.map((p) => p.n).sort((a, b) => a - b);
    if (candidate.join('-') === prevKey) continue;

    let error = 0;
    for (const t of targets) {
      let count = 0;
      for (const n of candidate) {
        if (t.set.has(n)) count += 1;
      }
      error += Math.abs(count - t.ref);
    }

    const totalWeight = picked.reduce((acc, p) => acc + p.w, 0);
    if (error < bestError || (error === bestError && totalWeight > bestWeight)) {
      bestError = error;
      bestWeight = totalWeight;
      bestPool = candidate;
      if (error === 0 && iter > 250) break;
    }
  }

  return bestPool.length === size ? bestPool : ALL_NUMBERS.slice(0, size);
}
const exampleLabels = [
  'Quentes e Frias',
  'Fixas e Primos',
  'Fibonacci e Soma',
  'Pares e Histórico',
  'Referência Fixa',
];
const examples = [
  'Gere 10 jogos usando os últimos 30 concursos, com 7 quentes, 5 neutras e 3 frias',
  'Gere 10 jogos com 8 pares, entre 4 e 6 primos, mantendo 01 e 13 e excluindo 25',
  'Gere 20 jogos; histórico completo; fibonacci entre 3 e 5; soma entre 180 e 220',
  'Gere 10 jogos; 8 pares; 7 ímpares; entre 4 e 6 primos; no máximo 13 dezenas em comum com qualquer concurso do histórico',
  'Gere 10 jogos; últimos 30 concursos; 9 repetidas fixas do último concurso',
];
function renderGameMetricCell(g: Game, k: string) {
  if (k === 'user_bet_history') {
    const h = g.user_bet_history;
    if (!h || h.max_overlap === 0) return <td key={k}>—</td>;
    if (h.exact_times > 0) {
      const bestPart =
        h.exact_best_hits != null
          ? `máx. ${h.exact_best_hits}`
          : h.pending_overlap === 15
            ? 'pend.'
            : null;
      const tip = `Você já apostou este jogo ${h.exact_times}× (${h.exact_contests.join(', ')})${h.exact_best_hits != null ? `; melhor acerto: ${h.exact_best_hits}` : ''}`;
      return (
        <td key={k} className="bet-hist-exact" title={tip}>
          {h.exact_times}×{bestPart && <span className="bet-hist-contest"> ({bestPart})</span>}
        </td>
      );
    }
    if (h.pending_overlap >= 13 && h.pending_contest != null) {
      return (
        <td
          key={k}
          className="bet-hist-pending"
          title={`Coincide em ${h.pending_overlap} dezenas com aposta pendente no concurso ${h.pending_contest}`}
        >
          {h.pending_overlap}
          <span className="bet-hist-contest"> (pend.)</span>
        </td>
      );
    }
    return (
      <td
        key={k}
        title={
          h.max_overlap_contest != null
            ? `Maior coincidência com suas apostas salvas: ${h.max_overlap} dezenas no concurso ${h.max_overlap_contest}`
            : undefined
        }
      >
        {h.max_overlap}
        {h.max_overlap_contest != null && (
          <span className="bet-hist-contest"> ({h.max_overlap_contest})</span>
        )}
      </td>
    );
  }
  if (k === 'historical_overlap') {
    return (
      <td
        key={k}
        title={
          g.historical_overlap_contest != null
            ? `Maior coincidência histórica: ${g.historical_overlap} dezenas no concurso ${g.historical_overlap_contest}`
            : undefined
        }
      >
        {g.historical_overlap}
        {g.historical_overlap_contest != null && (
          <span className="generated-mch-contest"> ({g.historical_overlap_contest})</span>
        )}
      </td>
    );
  }
  return <td key={k}>{gameValue(g, k)}</td>;
}
function gameValue(g: Game, key: string): number | string {
  if (key === 'historical_overlap') return g.historical_overlap;
  if (key === 'hot' || key === 'neutral' || key === 'cold') return g[key];
  if (key.startsWith('row')) return g.indicators.rows[Number(key.slice(3)) - 1];
  if (key.startsWith('column')) return g.indicators.columns[Number(key.slice(6)) - 1];
  return (g.indicators as unknown as Record<string, number | null>)[key] ?? '—';
}
const DRAFT_STORAGE_KEY = 'lotofacil.generation.draft.v1';

interface GenerationDraft {
  text: string;
  selectedExample: number | null;
  analysisSummary: string;
}

function loadDraft(): GenerationDraft {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) {
      return { text: examples[1], selectedExample: null, analysisSummary: '' };
    }
    const parsed = JSON.parse(raw) as Partial<GenerationDraft>;
    const selectedExample =
      typeof parsed.selectedExample === 'number' &&
      Number.isInteger(parsed.selectedExample) &&
      parsed.selectedExample >= 0 &&
      parsed.selectedExample <= 5
        ? parsed.selectedExample
        : null;
    return {
      text:
        typeof parsed.text === 'string' && parsed.text.length <= 4000 ? parsed.text : examples[1],
      selectedExample,
      analysisSummary: typeof parsed.analysisSummary === 'string' ? parsed.analysisSummary : '',
    };
  } catch {
    return { text: examples[1], selectedExample: null, analysisSummary: '' };
  }
}

export function Generation({ connection }: { connection: Connection }) {
  const [initialDraft] = useState(loadDraft);
  const [text, setText] = useState(initialDraft.text);
  const [selectedExample, setSelectedExample] = useState<number | null>(
    initialDraft.selectedExample
  );
  const [seed, setSeed] = useState('');
  const [selectedGames, setSelectedGames] = useState<number[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [analysisSummary, setAnalysisSummary] = useState(initialDraft.analysisSummary);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [mchStats, setMchStats] = useState<MchStats | null>(null);
  const [strategies, setStrategies] = useState<SavedStrategy[]>([]);
  const [strategyNameInput, setStrategyNameInput] = useState('');
  const [activeSavedName, setActiveSavedName] = useState<string | null>(null);
  const [wheelPool, setWheelPool] = useState<number[]>([]);
  const [wheelAnalysis, setWheelAnalysis] = useState<Analysis | null>(null);
  const [wheelWizardSize, setWheelWizardSize] = useState<number | null>(null);
  const [wheelGuarantee, setWheelGuarantee] = useState<13 | 14>(14);
  const [wheelBusy, setWheelBusy] = useState(false);
  const [wheelResult, setWheelResult] = useState<WheelResponse | null>(null);
  const [wheelError, setWheelError] = useState('');
  const [wheelSelectedGames, setWheelSelectedGames] = useState<number[]>([]);
  const [wheelPage, setWheelPage] = useState(0);
  const [unit15PriceCents, setUnit15PriceCents] = useState(350);
  const [epoch, setEpoch] = useState(0);
  const [followRun, setFollowRun] = useState(true);
  const [page, setPage] = useState(0);
  const [ticketTarget, setTicketTarget] = useState<{
    source: 'run' | 'wheel';
    index: number;
  } | null>(null);
  const ticketDialog = useRef<HTMLDialogElement>(null);
  const ticketNumbers =
    ticketTarget === null
      ? null
      : ticketTarget.source === 'run'
        ? (run?.games[ticketTarget.index]?.numbers ?? null)
        : (wheelResult?.games[ticketTarget.index] ?? null);
  const totalGames =
    ticketTarget?.source === 'wheel' ? (wheelResult?.games.length ?? 0) : (run?.games.length ?? 0);
  const online = connection.state === 'online';
  const running = run?.state === 'running';
  useEffect(() => {
    try {
      const draft: GenerationDraft = { text, selectedExample, analysisSummary };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota or private browsing errors.
    }
  }, [text, selectedExample, analysisSummary]);
  useEffect(() => {
    if (!online) return;
    let disposed = false;
    void request<MchStats>('/generation/mch-stats')
      .then((stats) => {
        if (!disposed) setMchStats(stats);
      })
      .catch(() => {});
    void request<SavedStrategy[]>('/generation/strategies')
      .then((rows) => {
        if (!disposed) setStrategies(rows);
      })
      .catch(() => {});
    void request<{ current?: Array<{ numbers_count: number; price_cents: number }> }>(
      '/bets/prices'
    )
      .then((res) => {
        const p15 = res.current?.find((item) => item.numbers_count === 15)?.price_cents;
        if (!disposed && p15 && p15 > 0) setUnit15PriceCents(p15);
      })
      .catch(() => {});
    void request<Analysis>('/analytics?window=last&count=30')
      .then((res) => {
        if (!disposed) setWheelAnalysis(res);
      })
      .catch(() => {});
    return () => {
      disposed = true;
    };
  }, [online, connection.summary?.revision]);
  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const r = await request<Run | null>('/generation');
        if (!disposed) {
          setRun(r);
          if (r?.state === 'running') timer = setTimeout(() => void poll(), 500);
        }
      } catch (e) {
        if (!disposed) {
          setError(e instanceof Error ? e.message : 'Falha ao acompanhar geração.');
          timer = setTimeout(() => void poll(), 1500);
        }
      }
    }
    if (online && followRun) void poll();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [online, epoch, followRun]);
  useEffect(() => {
    const dialog = ticketDialog.current;
    if (!dialog) return;
    if (ticketNumbers && !dialog.open) dialog.showModal();
    if (!ticketNumbers && dialog.open) dialog.close();
  }, [ticketNumbers]);
  function resetSteps() {
    setSelectedGames([]);
    setFollowRun(false);
    setRun(null);
    setPage(0);
    setPreview(null);
    setNotice('');
    setError('');
    setTicketTarget((prev) => (prev?.source === 'run' ? null : prev));
  }
  function edit(value: string) {
    setSelectedExample(null);
    setActiveSavedName(null);
    setAnalysisSummary('');
    setText(value);
    resetSteps();
  }
  async function saveCustomStrategy() {
    const name = strategyNameInput.trim();
    if (!name || !text.trim()) return;
    setBusy(true);
    setError('');
    try {
      const saved = await request<SavedStrategy>('/generation/strategies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, text }),
      });
      setStrategies(await request<SavedStrategy[]>('/generation/strategies'));
      setStrategyNameInput('');
      setActiveSavedName(saved.name);
      setNotice(`Estratégia "${saved.name}" salva no SQLite.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao salvar estratégia.');
    } finally {
      setBusy(false);
    }
  }
  async function removeSavedStrategy(id: string) {
    try {
      await request(`/generation/strategies/${id}/delete`, { method: 'POST' });
      setStrategies(await request<SavedStrategy[]>('/generation/strategies'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao excluir estratégia.');
    }
  }
  function resetWheelOutput() {
    setWheelResult(null);
    setWheelSelectedGames([]);
    setWheelPage(0);
    setTicketTarget((prev) => (prev?.source === 'wheel' ? null : prev));
  }
  function toggleWheelNumber(n: number) {
    resetWheelOutput();
    setWheelError('');
    setWheelWizardSize(null);
    setWheelPool((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n);
      if (prev.length >= 20) return prev;
      return [...prev, n].sort((a, b) => a - b);
    });
  }
  function applyWheelWizard(size: number) {
    if (!wheelAnalysis) return;
    resetWheelOutput();
    setWheelError('');
    setWheelWizardSize(size);
    setWheelPool((prev) => suggestWheelPool(size, wheelAnalysis, prev));
  }
  async function generateWheel() {
    if (wheelPool.length < 16 || wheelPool.length > 20) return;
    setWheelBusy(true);
    setWheelError('');
    resetWheelOutput();
    try {
      const res = await request<WheelResponse>('/generation/wheel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numbers: wheelPool, guarantee: wheelGuarantee }),
      });
      setWheelResult(res);
    } catch (e) {
      setWheelError(e instanceof Error ? e.message : 'Falha ao calcular fechamento.');
    } finally {
      setWheelBusy(false);
    }
  }
  async function suggestFromAnalysis() {
    resetSteps();
    setSuggesting(true);
    setError('');
    try {
      const s = await request<Suggestion>('/generation/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity: 10, window_count: 30 }),
      });
      setText(s.text);
      setAnalysisSummary(s.summary);
      setSelectedExample(5);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao sintetizar regras pelas análises.');
    } finally {
      setSuggesting(false);
    }
  }
  function markGameSelected(index: number, source: 'run' | 'wheel' = 'run') {
    if (source === 'wheel') {
      setWheelSelectedGames((previous) =>
        previous.includes(index) ? previous : [...previous, index]
      );
      return;
    }
    setSelectedGames((previous) => (previous.includes(index) ? previous : [...previous, index]));
  }
  function openTicket(index: number, source: 'run' | 'wheel' = 'run') {
    const count = source === 'wheel' ? (wheelResult?.games.length ?? 0) : (run?.games.length ?? 0);
    if (index < 0 || index >= count) return;
    setTicketTarget({ source, index });
    markGameSelected(index, source);
  }
  async function interpret(e: FormEvent) {
    e.preventDefault();
    resetSteps();
    setBusy(true);
    setError('');
    setPreview(null);
    try {
      setPreview(
        await request<Preview>('/generation/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            seed,
          }),
        })
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao interpretar texto.');
    } finally {
      setBusy(false);
    }
  }
  async function generate() {
    if (!preview) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request('/generation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: preview.id }),
      });
      setRun(null);
      setSelectedGames([]);
      setPage(0);
      setFollowRun(true);
      setEpoch((e) => e + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar jogos.');
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    try {
      await request('/generation/cancel', { method: 'POST' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao cancelar.');
    }
  }
  async function nextBatch() {
    if (!run || !run.can_next_batch || running || busy || !online) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request('/generation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: run.preview.id, next_batch: true }),
      });
      setSelectedGames([]);
      setPage(0);
      setTicketTarget((prev) => (prev?.source === 'run' ? null : prev));
      setFollowRun(true);
      setEpoch((e) => e + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar outro lote.');
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    if (!run) return;
    try {
      await navigator.clipboard.writeText(run.games.map((g) => digits(g.numbers)).join('\r\n'));
      setNotice('Jogos copiados.');
    } catch {
      setError('Não foi possível copiar. Use Exportar CSV.');
    }
  }
  function csv() {
    if (!run) return;
    const safe = (v: unknown) =>
      '"' +
      String(v)
        .replace(/^[=+@\-\t\r]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const p = run.preview;
    const keys = Object.keys(labels);
    const header = [
      'Jogo',
      ...Array.from({ length: 15 }, (_, i) => `Dezena ${i + 1}`),
      ...keys.map((k) => labels[k]),
      'Semente',
      'Algoritmo',
      'Revisão',
      'Janela',
      'Histórico Comparado',
      'Regras',
      'Classes Congeladas',
      'Concurso de Referência',
      'Modo da Referência',
      'Subconjunto Fixo da Referência',
      'Estado',
      'Concurso MCH',
      'Dezenas MCH',
    ];
    const rows = run.games.map((g, i) => [
      i + 1,
      ...g.numbers,
      ...keys.map((k) => gameValue(g, k)),
      p.seed,
      p.algorithm,
      p.revision,
      JSON.stringify(p.window),
      JSON.stringify(p.history_window),
      JSON.stringify(p.rules),
      JSON.stringify(p.classes),
      p.reference?.contest ?? '',
      p.reference_selection?.mode ?? '',
      digits(p.reference_selection?.fixed ?? []),
      run.state,
      g.historical_overlap_contest ?? '',
      digits(g.historical_overlap_numbers),
    ]);
    const blob = new Blob(
      ['\ufeff' + [header, ...rows].map((r) => r.map(safe).join(';')).join('\r\n')],
      { type: 'text/csv;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lotofacil-jogos-${run.id}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('CSV exportado com jogos e parâmetros de reprodução.');
  }
  const activeStrategyLabel =
    activeSavedName ??
    (selectedExample === 5
      ? 'Análise × Estatísticas'
      : selectedExample != null
        ? exampleLabels[selectedExample]
        : 'Regra Customizada');
  const last = Math.max(0, Math.ceil((run?.games.length ?? 0) / 30) - 1);
  return (
    <div className="generation">
      {mchStats && mchStats.compared_draws > 0 && (
        <section className="analysis-section mch-overview" aria-labelledby="mch-overview-heading">
          <div className="analysis-section-heading">
            <div>
              <h2 id="mch-overview-heading">
                Coincidência Histórica Máxima (MCH) · Todo o Histórico
              </h2>
              <p>
                Distribuição observada da maior coincidência de cada sorteio frente a todos os
                concursos anteriores ({int(mchStats.compared_draws)} comparações em{' '}
                {int(mchStats.total_draws)} concursos).
              </p>
            </div>
          </div>
          <div
            className="mch-cards"
            role="list"
            aria-label="Percentuais históricos de MCH 12, 13 e 14"
          >
            {mchStats.buckets.map((bucket) => (
              <div
                key={bucket.mch}
                role="listitem"
                className={`mch-card${bucket.is_max ? ' is-max' : ''}`}
              >
                <div className="mch-card-head">
                  <span className="mch-card-label">MCH {bucket.mch}</span>
                  {bucket.is_max && <span className="mch-max-badge">Maior %</span>}
                </div>
                <strong className="mch-card-pct">{pct(bucket.percentage)}%</strong>
                <span className="mch-card-count">{int(bucket.count)} concursos</span>
              </div>
            ))}
          </div>
          <p className="mch-footnote">
            Abaixo de 12: {int(mchStats.below_12_count)} ({pct(mchStats.below_12_pct)}%) · MCH 15
            (idênticos): {int(mchStats.mch_15_count)}
            {mchStats.recent_compared > 0 && (
              <>
                {' · '}Últimos {int(mchStats.recent_compared)} concursos:{' '}
                {mchStats.recent_buckets
                  .map((b) => `MCH ${b.mch} = ${pct(b.percentage)}%`)
                  .join(' · ')}
              </>
            )}
            . Referência descritiva do histórico; não altera a probabilidade do próximo sorteio.
          </p>
        </section>
      )}
      <form onSubmit={(e) => void interpret(e)} className="generation-form">
        <label className="filter-field" htmlFor="generation-text">
          Descreva os Jogos
          <textarea
            id="generation-text"
            required
            maxLength={4000}
            rows={4}
            value={text}
            disabled={running || busy}
            onChange={(e) => edit(e.target.value)}
            aria-describedby="generation-help"
          />
        </label>
        <p id="generation-help">
          Informe quantidade e filtros. Para repetir dezenas de um concurso, escreva por exemplo{' '}
          <code>9 repetidas fixas do último concurso</code>,{' '}
          <code>9 repetidas do concurso 3830</code> ou <code>repetidas entre 8 e 10</code>. Para
          coincidência histórica (10 a 14), limite no histórico pessoal (9 a 14), diversificação,
          ciclo ou jogos combinados (15 a 20), acrescente{' '}
          <code>no máximo 13 dezenas em comum com qualquer concurso do histórico</code>,{' '}
          <code>no máximo 11 dezenas em comum com minhas apostas</code>,{' '}
          <code>no máximo 12 dezenas em comum entre jogos</code>,{' '}
          <code>incluir faltantes do ciclo</code> ou <code>com 16 dezenas</code>.
        </p>
        <div className="generation-examples">
          <button
            type="button"
            className={`button ${selectedExample === 5 ? 'button-primary' : 'button-secondary'}`}
            aria-pressed={selectedExample === 5}
            disabled={!online || busy || running || suggesting}
            onClick={() => void suggestFromAnalysis()}
          >
            {selectedExample === 5 && <span aria-hidden="true">✓</span>}
            {suggesting ? 'Analisando…' : 'Análise × Estatísticas'}
          </button>
          {examples.map((example, i) => (
            <button
              type="button"
              className={`button ${selectedExample === i ? 'button-primary' : 'button-secondary'}`}
              aria-pressed={selectedExample === i}
              disabled={busy || running || suggesting}
              key={example}
              onClick={() => {
                edit(example);
                setSelectedExample(i);
              }}
            >
              {selectedExample === i && <span aria-hidden="true">✓</span>}
              {exampleLabels[i]}
            </button>
          ))}
        </div>
        <p className="example-status" role="status">
          {selectedExample == null
            ? 'Nenhum modelo selecionado.'
            : `Modelo selecionado: ${selectedExample === 5 ? 'Análise × Estatísticas' : exampleLabels[selectedExample]}.`}
        </p>
        {analysisSummary && (
          <p className="generation-analysis-summary" role="status">
            {analysisSummary}
          </p>
        )}
        <details className="generation-strategies">
          <summary>Estratégias Salvas ({strategies.length})</summary>
          <div className="analysis-filters">
            <label className="filter-field">
              Nome da Estratégia
              <input
                maxLength={80}
                value={strategyNameInput}
                disabled={busy || running}
                onChange={(e) => setStrategyNameInput(e.target.value)}
                placeholder="Ex.: Minha Regra Equilibrada"
              />
            </label>
            <button
              type="button"
              className="button button-secondary"
              disabled={!online || busy || running || !strategyNameInput.trim() || !text.trim()}
              onClick={() => void saveCustomStrategy()}
            >
              Salvar Estratégia
            </button>
          </div>
          {strategies.length > 0 && (
            <div className="saved-strategies-list">
              {strategies.map((s) => (
                <div key={s.id} className="saved-strategy-chip">
                  <button
                    type="button"
                    className={`button button-compact ${activeSavedName === s.name ? 'button-primary' : 'button-secondary'}`}
                    onClick={() => {
                      edit(s.text);
                      setActiveSavedName(s.name);
                    }}
                  >
                    {s.name}
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-compact"
                    aria-label={`Excluir estratégia ${s.name}`}
                    onClick={() => void removeSavedStrategy(s.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </details>
        <details className="generation-reproduction">
          <summary>Opções de Reprodução</summary>
          <p>
            Informe a mesma semente para repetir a escolha com as mesmas regras e histórico. Ela
            também fica registrada no CSV.
          </p>
          <label className="filter-field">
            Semente Opcional
            <input
              maxLength={100}
              value={seed}
              disabled={busy || running}
              onChange={(e) => {
                setSeed(e.target.value);
                resetSteps();
              }}
              placeholder="Gerada automaticamente"
            />
          </label>
        </details>
        <div className="analysis-filters">
          <button className="button button-primary" disabled={!online || busy || running}>
            {busy ? 'Processando…' : 'Interpretar Texto'}
          </button>
        </div>
      </form>
      {error && (
        <p className="generation-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!online && <p role="status">Conecte o serviço para revisar regras e gerar jogos.</p>}
      {preview && (
        <section className="analysis-section generation-review" aria-labelledby="rules-heading">
          <div className="analysis-section-heading">
            <div>
              <h2 id="rules-heading">Confira as Regras</h2>
              <p>
                {int(preview.rules.quantity)} jogos únicos · {preview.rules.numbers_per_game ?? 15}{' '}
                dezenas por jogo
                {preview.estimated_total_cost_cents
                  ? ` · custo estimado ${formatBrl(preview.estimated_total_cost_cents)}`
                  : ''}
              </p>
            </div>
          </div>
          <div className="generation-body">
            <p>
              Janela: {preview.window.first_contest ?? '—'} a {preview.window.last_contest ?? '—'} ·{' '}
              {int(preview.window.samples)} concursos · {preview.window.missing} lacunas · revisão{' '}
              {preview.revision}
            </p>
            <p>
              Fixas: {digits(preview.rules.fixed) || 'Nenhuma'} · Excluídas:{' '}
              {digits(preview.rules.excluded) || 'Nenhuma'}
            </p>
            <p>
              Coincidência histórica: no máximo{' '}
              <strong>{preview.rules.max_historical_overlap} dezenas</strong> com qualquer um dos{' '}
              {int(preview.history_window.samples)} concursos de todo o histórico local (
              {preview.history_window.first_contest} a {preview.history_window.last_contest}). Jogos
              idênticos aos já sorteados são sempre excluídos.
              {preview.rules.max_internal_overlap != null && (
                <>
                  {' '}
                  Diversificação ativa: no máximo{' '}
                  <strong>{preview.rules.max_internal_overlap} dezenas</strong> em comum entre jogos
                  do lote.
                </>
              )}
              {preview.rules.max_personal_overlap != null && (
                <>
                  {' '}
                  Histórico pessoal: no máximo{' '}
                  <strong>{preview.rules.max_personal_overlap} dezenas</strong> em comum com
                  qualquer uma das {int(preview.personal_bets_count ?? 0)} apostas salvas.
                </>
              )}
              {preview.rules.cycle_missing_min != null && (
                <>
                  {' '}
                  Ciclo atual: mínimo <strong>{preview.rules.cycle_missing_min}</strong> faltante(s)
                  ({digits(preview.cycle_missing ?? []) || 'ciclo fechado'}).
                </>
              )}
            </p>
            {preview.rules.max_personal_overlap != null &&
              preview.rules.max_personal_overlap <= 10 &&
              (preview.personal_bets_count ?? 0) >= 30 && (
                <p className="gap-note">
                  Com muitas apostas salvas, exigir ≤ 10 dezenas em comum é matematicamente muito
                  restritivo e pode resultar em zero jogos.
                </p>
              )}
            {preview.selectivity && (
              <p className={preview.selectivity.warning ? 'gap-note' : undefined}>
                <strong>Seletividade estimada:</strong> {int(preview.selectivity.recent_matched)} de{' '}
                {int(preview.selectivity.recent_checked)} sorteios recentes (
                {pct(preview.selectivity.recent_pct)}%) atendem aos filtros · aprovação estimada no
                espaço de busca: {pct(preview.selectivity.estimated_space_pct)}%.
                {preview.selectivity.warning ? ` ${preview.selectivity.warning}` : ''}
              </p>
            )}
            {preview.history_window.missing > 0 && (
              <p className="gap-note">
                Há {preview.history_window.missing} lacunas no intervalo histórico; concursos
                ausentes não podem ser comparados.
              </p>
            )}
            <dl className="generation-rules">
              {Object.entries(preview.rules.bounds)
                .filter(([key]) => !['hot', 'neutral', 'cold'].includes(key))
                .map(([key, b]) => (
                  <div key={key}>
                    <dt>{labels[key] ?? key}</dt>
                    <dd>{b.min === b.max ? b.min : `${b.min} a ${b.max}`}</dd>
                  </div>
                ))}
            </dl>
            {Object.keys(preview.rules.bounds).length === 0 && (
              <p>Sem filtros de indicadores: somente fixas e excluídas, quando informadas.</p>
            )}
            <p>
              Algoritmo: {preview.algorithm}. Repetidas usa o concurso{' '}
              {preview.reference?.contest ?? '—'} como referência.
              {preview.reference && (
                <span className="reference-line">Dezenas: {digits(preview.reference.numbers)}</span>
              )}
            </p>
            {preview.reference_selection && (
              <p className="reference-selection-review">
                <strong>
                  {preview.reference_selection.count} dezenas da referência ·{' '}
                  {preview.reference_selection.mode === 'fixed'
                    ? 'Fixas em Todos os Jogos'
                    : 'Variáveis por Jogo'}
                </strong>
                {preview.reference_selection.mode === 'fixed' && (
                  <>
                    <span className="reference-line">
                      Subconjunto automático:{' '}
                      <strong>
                        {digits(preview.reference_selection.fixed) ||
                          'Indisponível; confira os erros abaixo'}
                      </strong>
                    </span>
                  </>
                )}{' '}
                As outras {15 - preview.reference_selection.count} dezenas serão de fora desse
                concurso.
              </p>
            )}
            <details className="generation-classes">
              <summary>Conferir Classes Congeladas</summary>
              <div
                className="generation-class-scroll"
                role="region"
                aria-label="Classes congeladas por dezena, tabela com rolagem horizontal"
                tabIndex={0}
              >
                <table aria-label="Classes Congeladas">
                  <tbody>
                    {[
                      ['hot', 'Quentes'],
                      ['neutral', 'Neutras'],
                      ['cold', 'Frias'],
                    ].map(([key, label]) => (
                      <tr key={key}>
                        <th scope="row">
                          <span className="class-filter-label">
                            {label}
                            <span className="class-filter-count">
                              {preview.rules.bounds[key]
                                ? preview.rules.bounds[key].min === preview.rules.bounds[key].max
                                  ? preview.rules.bounds[key].min
                                  : `${preview.rules.bounds[key].min} a ${preview.rules.bounds[key].max}`
                                : '—'}
                            </span>
                          </span>
                        </th>
                        {Array.from({ length: 25 }, (_, i) => (
                          <td key={i}>
                            {preview.classes[i] === key && (
                              <span className={`category-tag ${key}`}>
                                {String(i + 1).padStart(2, '0')}
                              </span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="class-filter-help">
                Quantidade ao lado da classe: filtro por jogo. — indica sem filtro.
              </p>
            </details>
            {preview.issues.length > 0 ? (
              <div role="alert">
                <h3>Corrija Antes de Gerar</h3>
                <ul>
                  {preview.issues.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p>
                Os filtros reconhecidos estão acima. Combinações de filtros muito restritivas podem
                produzir menos jogos que o solicitado.
              </p>
            )}
            <button
              className="button button-primary"
              disabled={
                !online ||
                busy ||
                running ||
                preview.issues.length > 0 ||
                preview.revision !== connection.summary?.revision
              }
              onClick={() => void generate()}
            >
              Confirmar Regras e Gerar
            </button>
            {preview.revision !== connection.summary?.revision && (
              <p>O histórico mudou. Interprete o texto novamente.</p>
            )}
          </div>
        </section>
      )}
      {run && (
        <section className="analysis-section generation-output" aria-labelledby="games-heading">
          <div className="analysis-section-heading">
            <div>
              <h2 id="games-heading">Jogos Gerados</h2>
              <p
                role="status"
                className={
                  !running && run.games.length < run.preview.rules.quantity
                    ? 'generation-incomplete'
                    : undefined
                }
              >
                {(run.batch_number ?? 1) > 1 ? `Lote ${run.batch_number} · ` : ''}
                {run.message} {int(run.games.length)} de {int(run.preview.rules.quantity)} jogos.
              </p>
            </div>
            <div className="generation-actions">
              {running ? (
                <button className="button button-secondary" onClick={() => void cancel()}>
                  Cancelar Geração
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={
                      !online ||
                      busy ||
                      !run.can_next_batch ||
                      run.preview.revision !== connection.summary?.revision
                    }
                    title={
                      run.can_next_batch
                        ? 'Buscar outro lote com jogos diferentes mantendo as mesmas regras'
                        : 'Não há outro lote disponível para estas regras'
                    }
                    onClick={() => void nextBatch()}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    Outro Lote
                  </button>
                  <button
                    className="button button-secondary"
                    disabled={!run.games.length}
                    onClick={() => void copy()}
                  >
                    Copiar Jogos
                  </button>
                  <button
                    className="button button-primary"
                    disabled={!run.games.length}
                    onClick={csv}
                  >
                    Exportar CSV
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="generation-body">
            <p>
              Revisão {run.preview.revision} · algoritmo {run.preview.algorithm}
            </p>
            <p>
              {int(run.checked)} candidatos verificados de {int(run.space)} possíveis com as
              fixas/excluídas.
            </p>
            {running && (
              <progress aria-label="Candidatos verificados" value={run.checked} max={run.space} />
            )}
            <details>
              <summary>Regras desta Geração</summary>
              <p>{run.preview.text}</p>
              <p>
                Janela: {run.preview.window.first_contest} a {run.preview.window.last_contest}. As
                classes e regras estão registradas no CSV.
              </p>
            </details>
          </div>
          {!running && run.games.length > 0 && (
            <>
              <div
                className="combo-table"
                tabIndex={0}
                role="region"
                aria-label="Jogos e indicadores, tabela com rolagem horizontal"
              >
                <table>
                  <thead>
                    <tr>
                      <th>
                        <label className="bet-selection">
                          <input
                            type="checkbox"
                            aria-label="Selecionar todos os jogos gerados"
                            checked={selectedGames.length === run.games.length}
                            onChange={(e) =>
                              setSelectedGames(e.target.checked ? run.games.map((_, i) => i) : [])
                            }
                          />
                          Jogo / Dezenas
                        </label>
                      </th>
                      {[
                        'historical_overlap',
                        'user_bet_history',
                        'evens',
                        'odds',
                        'primes',
                        'frame',
                        'core',
                        'fibonacci',
                        'sum',
                        'hot',
                        'neutral',
                        'cold',
                        ...Object.keys(run.preview.rules.bounds).filter(
                          (k) =>
                            ![
                              'historical_overlap',
                              'user_bet_history',
                              'evens',
                              'odds',
                              'primes',
                              'frame',
                              'core',
                              'fibonacci',
                              'sum',
                              'hot',
                              'neutral',
                              'cold',
                            ].includes(k)
                        ),
                      ].map((k) => (
                        <th key={k}>
                          {k === 'historical_overlap'
                            ? 'MCH'
                            : k === 'user_bet_history'
                              ? 'Hist. Pessoal'
                              : k === 'repeated'
                                ? 'Rep/Ref'
                                : labels[k]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {run.games.slice(page * 30, (page + 1) * 30).map((g, i) => (
                      <tr key={g.numbers.join('-')}>
                        <td>
                          <label className="bet-selection">
                            <input
                              type="checkbox"
                              aria-label={`Selecionar jogo ${page * 30 + i + 1} para registrar aposta`}
                              checked={selectedGames.includes(page * 30 + i)}
                              onChange={(e) => {
                                const index = page * 30 + i;
                                setSelectedGames((previous) =>
                                  e.target.checked
                                    ? [...previous, index]
                                    : previous.filter((n) => n !== index)
                                );
                              }}
                            />
                            <span className="generated-ticket">
                              <button
                                type="button"
                                className="generated-ticket-index"
                                aria-label={`Abrir volante do jogo ${page * 30 + i + 1}`}
                                title="Abrir volante para preenchimento na Caixa"
                                onClick={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  openTicket(page * 30 + i);
                                }}
                              >
                                {String(page * 30 + i + 1).padStart(2, '0')}.
                              </button>
                              {g.numbers.map((n, index) => {
                                const isFixed = run.preview.rules.fixed.includes(n);
                                const isMch = g.historical_overlap_numbers.includes(n);
                                const label = String(n).padStart(2, '0');
                                const mchTitle = g.historical_overlap_contest
                                  ? `MCH (Concurso ${g.historical_overlap_contest})`
                                  : 'MCH';
                                const title =
                                  isFixed && isMch
                                    ? `Dezena fixa e em comum com a ${mchTitle}`
                                    : isFixed
                                      ? 'Dezena fixa'
                                      : isMch
                                        ? `Em comum com a ${mchTitle}`
                                        : undefined;
                                return (
                                  <span key={n}>
                                    {index > 0 && ' '}
                                    {isFixed ? (
                                      <strong
                                        className={`generated-fixed-number${isMch ? ' generated-mch-number' : ''}`}
                                        title={title}
                                      >
                                        {label}
                                      </strong>
                                    ) : isMch ? (
                                      <span className="generated-mch-number" title={title}>
                                        {label}
                                      </span>
                                    ) : (
                                      label
                                    )}
                                  </span>
                                );
                              })}
                            </span>
                          </label>
                        </td>
                        {[
                          'historical_overlap',
                          'user_bet_history',
                          'evens',
                          'odds',
                          'primes',
                          'frame',
                          'core',
                          'fibonacci',
                          'sum',
                          'hot',
                          'neutral',
                          'cold',
                          ...Object.keys(run.preview.rules.bounds).filter(
                            (k) =>
                              ![
                                'historical_overlap',
                                'user_bet_history',
                                'evens',
                                'odds',
                                'primes',
                                'frame',
                                'core',
                                'fibonacci',
                                'sum',
                                'hot',
                                'neutral',
                                'cold',
                              ].includes(k)
                          ),
                        ].map((k) =>
                          k === 'user_bet_history' ? (
                            (() => {
                              const h = g.user_bet_history;
                              if (!h || h.max_overlap === 0) return <td key={k}>—</td>;
                              if (h.exact_times > 0) {
                                const bestPart =
                                  h.exact_best_hits != null
                                    ? `máx. ${h.exact_best_hits}`
                                    : h.pending_overlap === 15
                                      ? 'pend.'
                                      : null;
                                const tip = `Você já apostou este jogo ${h.exact_times}× (${h.exact_contests.join(', ')})${h.exact_best_hits != null ? `; melhor acerto: ${h.exact_best_hits}` : ''}`;
                                return (
                                  <td key={k} className="bet-hist-exact" title={tip}>
                                    {h.exact_times}×
                                    {bestPart && (
                                      <span className="bet-hist-contest"> ({bestPart})</span>
                                    )}
                                  </td>
                                );
                              }
                              if (h.pending_overlap >= 13 && h.pending_contest != null) {
                                return (
                                  <td
                                    key={k}
                                    className="bet-hist-pending"
                                    title={`Coincide em ${h.pending_overlap} dezenas com aposta pendente no concurso ${h.pending_contest}`}
                                  >
                                    {h.pending_overlap}
                                    <span className="bet-hist-contest"> (pend.)</span>
                                  </td>
                                );
                              }
                              return (
                                <td
                                  key={k}
                                  title={
                                    h.max_overlap_contest != null
                                      ? `Maior coincidência com suas apostas salvas: ${h.max_overlap} dezenas no concurso ${h.max_overlap_contest}`
                                      : undefined
                                  }
                                >
                                  {h.max_overlap}
                                  {h.max_overlap_contest != null && (
                                    <span className="bet-hist-contest">
                                      {' '}
                                      ({h.max_overlap_contest})
                                    </span>
                                  )}
                                </td>
                              );
                            })()
                          ) : k === 'historical_overlap' ? (
                            <td
                              key={k}
                              title={
                                g.historical_overlap_contest != null
                                  ? `Maior coincidência histórica: ${g.historical_overlap} dezenas no concurso ${g.historical_overlap_contest}`
                                  : undefined
                              }
                            >
                              {g.historical_overlap}
                              {g.historical_overlap_contest != null && (
                                <span className="generated-mch-contest">
                                  {' '}
                                  ({g.historical_overlap_contest})
                                </span>
                              )}
                            </td>
                          ) : (
                            <td key={k}>{gameValue(g, k)}</td>
                          )
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="analysis-footnote">
                <strong className="generation-legend-term">MCH</strong> -{' '}
                <strong>Maior Coincidência Histórica</strong> ·{' '}
                <strong className="generation-legend-term">Hist. Pessoal</strong> -{' '}
                <strong>coincidência ou repetições nas suas apostas</strong> ·{' '}
                <span className="generated-mch-number">Dezenas em âmbar</span> = em comum com a MCH
                {run.preview.rules.fixed.length > 0 && (
                  <>
                    {' '}
                    ·{' '}
                    <strong className="generated-fixed-number">
                      Dezenas fixas em azul e negrito
                    </strong>
                  </>
                )}
                {Object.hasOwn(run.preview.rules.bounds, 'repeated') && (
                  <>
                    {' '}
                    · <strong className="generation-legend-term">Rep/Ref</strong> ={' '}
                    <strong>Repetidas da Referência</strong>
                  </>
                )}
              </p>
              {run.batch_stats && (
                <p className="batch-health-note">
                  <strong>Saúde do lote gerado:</strong> cobertura de{' '}
                  <strong>{run.batch_stats.covered_numbers}/25</strong> dezenas · sobreposição média
                  entre jogos <strong>{pct(run.batch_stats.avg_overlap)}</strong> · máxima{' '}
                  <strong>{run.batch_stats.max_overlap}</strong>
                  {run.batch_stats.total_pairs > 0 && (
                    <>
                      {' '}
                      · pares com ≥ 12 iguais: {int(run.batch_stats.high_overlap_pairs)} de{' '}
                      {int(run.batch_stats.total_pairs)}
                    </>
                  )}
                  {run.batch_stats.has_user_bets && (
                    <>
                      {' · '}histórico pessoal:{' '}
                      <strong>
                        {int(run.batch_stats.novel_games ?? run.games.length)}/
                        {int(run.games.length)} inéditos
                      </strong>
                      {(run.batch_stats.exact_repeated_games ?? 0) > 0 && (
                        <> · {int(run.batch_stats.exact_repeated_games ?? 0)} já apostado(s)</>
                      )}
                      {(run.batch_stats.pending_high_overlap_games ?? 0) > 0 && (
                        <span className="gap-note">
                          {' '}
                          · {int(run.batch_stats.pending_high_overlap_games ?? 0)} com ≥ 13 iguais a
                          apostas pendentes
                        </span>
                      )}
                    </>
                  )}
                  .
                </p>
              )}
              <RegisterBets
                key={run.id}
                games={selectedGames.flatMap((i) => (run.games[i] ? [run.games[i].numbers] : []))}
                online={online}
                originType="generated"
                strategyName={activeStrategyLabel}
                rulesSummary={run.preview.text.slice(0, 280)}
              />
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
      <details className="combo-definitions generation-wheel">
        <summary>Fechamento / Desdobramento (16 a 20 Dezenas)</summary>
        <p>
          Escolha de 16 a 20 dezenas para gerar um conjunto compacto de jogos simples (15 dezenas)
          com cobertura garantida de 13 ou 14 acertos caso as 15 sorteadas estejam dentro do grupo
          escolhido.
        </p>
        <div className="wheel-workbench">
          <div className="wheel-left-col">
            <div className="wheel-grid" role="group" aria-label="Selecionar dezenas do fechamento">
              {ALL_NUMBERS.map((n) => {
                const active = wheelPool.includes(n);
                return (
                  <button
                    key={n}
                    type="button"
                    className={`wheel-cell${active ? ' is-selected' : ''}`}
                    aria-pressed={active}
                    disabled={!active && wheelPool.length >= 20}
                    onClick={() => toggleWheelNumber(n)}
                  >
                    {String(n).padStart(2, '0')}
                  </button>
                );
              })}
            </div>
            <div className="wheel-wizard" role="group" aria-label="Wizard de seleção pela análise">
              <span className="wheel-wizard-label">Wizard · Análise</span>
              <div className="wheel-wizard-buttons">
                {[16, 17, 18, 19, 20].map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={`button wheel-wizard-btn ${wheelWizardSize === size ? 'button-primary' : 'button-secondary'}`}
                    aria-pressed={wheelWizardSize === size}
                    disabled={!wheelAnalysis || wheelBusy}
                    title={`Sugerir ${size} dezenas alinhadas à análise`}
                    onClick={() => applyWheelWizard(size)}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {(() => {
            const profileRows = buildWheelProfile(wheelPool, wheelAnalysis);
            const baseN = wheelPool.length > 0 ? wheelPool.length : 15;
            return (
              <section
                className="wheel-profile"
                aria-label="Resumo proporcional dos indicadores do grupo"
                aria-live="polite"
              >
                <div className="wheel-profile-head">
                  <h3>Composição do Grupo</h3>
                  <p>
                    {wheelAnalysis
                      ? `Proporção de ${int(wheelAnalysis.historical_window.samples)} concursos · Q/N/F: últimos ${int(wheelAnalysis.window.samples)}`
                      : 'Aguardando base de análises…'}
                  </p>
                </div>
                <div
                  className="wheel-profile-scroll"
                  role="region"
                  tabIndex={0}
                  aria-label="Tabela de composição do grupo"
                >
                  <table className="wheel-profile-table">
                    <thead>
                      <tr>
                        <th scope="col">Indicador</th>
                        <th scope="col">Dezenas</th>
                        <th scope="col">Ref. Análise ({baseN} dez)</th>
                        <th scope="col">Seu Jogo ({wheelPool.length} dez)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profileRows.map((row) => (
                        <tr key={row.key} className={row.groupStart ? 'is-group-start' : undefined}>
                          <th scope="row">
                            {row.tone && (
                              <span
                                className={`wheel-temp-dot is-${row.tone}`}
                                aria-hidden="true"
                              />
                            )}
                            {row.label}
                          </th>
                          <td className="wheel-ind-cell">
                            <div className="wheel-ind-nums">
                              {row.numbers.map((n) => {
                                const selected = wheelPool.includes(n);
                                const label = String(n).padStart(2, '0');
                                return (
                                  <button
                                    key={n}
                                    type="button"
                                    className={`wheel-ind-num${selected ? ' is-selected' : ''}`}
                                    aria-pressed={selected}
                                    aria-label={`${row.label}: dezena ${label}`}
                                    disabled={!selected && wheelPool.length >= 20}
                                    onClick={() => toggleWheelNumber(n)}
                                  >
                                    {label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td>
                            {row.refCount != null ? (
                              <>
                                <strong>{row.refCount}</strong>
                                <span className="wheel-profile-pct">{row.refPct}%</span>
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td
                            className={
                              row.status === 'aligned'
                                ? 'is-aligned'
                                : row.status === 'drift'
                                  ? 'is-drift'
                                  : undefined
                            }
                          >
                            {row.userCount != null ? (
                              <>
                                <strong>{row.userCount}</strong>
                                <span className="wheel-profile-pct">{row.userPct}%</span>
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="wheel-profile-note">
                  Proporção descritiva do histórico; não aumenta a probabilidade do sorteio.
                </p>
              </section>
            );
          })()}
        </div>
        {(() => {
          const est = WHEEL_ESTIMATES[wheelPool.length];
          const cards = est ? (wheelGuarantee === 14 ? est.g14 : est.g13) : 0;
          return (
            <dl className="wheel-live-summary" aria-live="polite">
              <div>
                <dt>Dezenas marcadas</dt>
                <dd>
                  <strong>{wheelPool.length}</strong> de 16–20
                  {wheelPool.length < 16 && (
                    <span className="wheel-live-hint"> (marque mais {16 - wheelPool.length})</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Fechamento (G{wheelGuarantee})</dt>
                <dd>
                  {est ? (
                    <>
                      <strong>
                        {int(cards)} {cards === 1 ? 'cartão' : 'cartões'}
                      </strong>{' '}
                      · <strong>{formatBrl(cards * unit15PriceCents)}</strong>
                      {wheelGuarantee === 14 && est.g14Cov != null && (
                        <span className="wheel-live-hint"> ({pct(est.g14Cov)}% cobertura)</span>
                      )}
                    </>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div>
                <dt>Desdobramento completo</dt>
                <dd>
                  {est ? (
                    <>
                      {int(est.full)} cartões · {formatBrl(est.full * unit15PriceCents)}
                    </>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
            </dl>
          );
        })()}
        <div className="analysis-filters">
          <label className="filter-field wheel-guarantee-field">
            <span className="wheel-guarantee-label">
              Garantia (se 15 sorteadas estiverem no grupo)
            </span>
            <select
              value={wheelGuarantee}
              onChange={(e) => {
                setWheelGuarantee(Number(e.target.value) as 13 | 14);
                resetWheelOutput();
              }}
            >
              <option value={14}>Garantia de 14 acertos</option>
              <option value={13}>Garantia de 13 acertos (mais econômico)</option>
            </select>
          </label>
          <button
            type="button"
            className="button button-primary"
            disabled={!online || wheelBusy || wheelPool.length < 16 || wheelPool.length > 20}
            onClick={() => void generateWheel()}
          >
            {wheelBusy
              ? 'Calculando Fechamento…'
              : `Gerar Fechamento (${wheelPool.length} dezenas)`}
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={wheelPool.length === 0 || wheelBusy}
            onClick={() => {
              setWheelPool([]);
              setWheelWizardSize(null);
              resetWheelOutput();
              setWheelError('');
            }}
          >
            Limpar
          </button>
        </div>
        {wheelError && (
          <p className="generation-error" role="alert">
            {wheelError}
          </p>
        )}
        {wheelResult && (
          <div className="wheel-output">
            {wheelResult.tier_estimates && wheelResult.tier_estimates.length > 0 && (
              <details className="wheel-outcomes">
                <summary className="wheel-outcomes-title">
                  Premiação exata se as 15 sorteadas estiverem nas {wheelResult.pool.length} dezenas
                  escolhidas (avaliado em todos os {int(wheelResult.total_subsets)} cenários ·
                  faixas fixas 11–13: retorno mín.{' '}
                  {formatBrl(wheelResult.min_fixed_return_cents ?? 0)} / médio{' '}
                  {formatBrl(wheelResult.avg_fixed_return_cents ?? 0)})
                </summary>
                <div
                  className="combo-table"
                  role="region"
                  tabIndex={0}
                  aria-label="Estimativa de cartões premiados por faixa se acertar as 15 no grupo"
                >
                  <table>
                    <thead>
                      <tr>
                        <th>Faixa</th>
                        <th>Mín. Cartões</th>
                        <th>Média de Cartões</th>
                        <th>Máx. Cartões</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wheelResult.tier_estimates.map((tier) => (
                        <tr key={tier.hits}>
                          <th scope="row">{tier.hits} acertos</th>
                          <td>{int(tier.min_cards)}</td>
                          <td>{pct(tier.avg_cards)}</td>
                          <td>{int(tier.max_cards)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
            <p className="wheel-games-hint">
              Clique no número do jogo (ex.: <strong>01.</strong>) para abrir o volante padrão da
              Caixa ou selecione os jogos abaixo para registrar.
            </p>
            {(() => {
              const wheelCols = [
                'historical_overlap',
                'user_bet_history',
                'evens',
                'odds',
                'primes',
                'frame',
                'core',
                'fibonacci',
                'sum',
                'hot',
                'neutral',
                'cold',
                ...(wheelResult.reference_contest != null ? ['repeated'] : []),
              ];
              const wheelDetailed = wheelResult.detailed_games ?? [];
              return (
                <>
                  <div
                    className="combo-table wheel-games-table"
                    role="region"
                    tabIndex={0}
                    aria-label="Jogos gerados pelo fechamento"
                  >
                    <table>
                      <thead>
                        <tr>
                          <th>
                            <label className="bet-selection">
                              <input
                                type="checkbox"
                                aria-label="Selecionar todos os jogos do fechamento"
                                checked={
                                  wheelResult.games.length > 0 &&
                                  wheelSelectedGames.length === wheelResult.games.length
                                }
                                onChange={(e) =>
                                  setWheelSelectedGames(
                                    e.target.checked ? wheelResult.games.map((_, idx) => idx) : []
                                  )
                                }
                              />
                              Jogo / Dezenas
                            </label>
                          </th>
                          {wheelDetailed.length > 0 &&
                            wheelCols.map((k) => (
                              <th key={k}>
                                {k === 'historical_overlap'
                                  ? 'MCH'
                                  : k === 'user_bet_history'
                                    ? 'Hist. Pessoal'
                                    : k === 'repeated'
                                      ? 'Rep/Ref'
                                      : labels[k]}
                              </th>
                            ))}
                        </tr>
                      </thead>
                      <tbody>
                        {wheelResult.games
                          .slice(wheelPage * 30, wheelPage * 30 + 30)
                          .map((g, i) => {
                            const idx = wheelPage * 30 + i;
                            const detail = wheelDetailed[idx];
                            const mchTitle = detail?.historical_overlap_contest
                              ? `Em comum com a MCH (Concurso ${detail.historical_overlap_contest})`
                              : 'Em comum com a MCH';
                            return (
                              <tr key={g.join('-')}>
                                <td>
                                  <label className="bet-selection">
                                    <input
                                      type="checkbox"
                                      aria-label={`Selecionar jogo ${idx + 1} do fechamento para registrar aposta`}
                                      checked={wheelSelectedGames.includes(idx)}
                                      onChange={(e) =>
                                        setWheelSelectedGames((previous) =>
                                          e.target.checked
                                            ? [...previous, idx]
                                            : previous.filter((n) => n !== idx)
                                        )
                                      }
                                    />
                                    <span className="generated-ticket">
                                      <button
                                        type="button"
                                        className="generated-ticket-index"
                                        aria-label={`Abrir volante do jogo ${idx + 1} do fechamento`}
                                        title="Abrir volante para preenchimento na Caixa"
                                        onClick={(event) => {
                                          event.preventDefault();
                                          event.stopPropagation();
                                          openTicket(idx, 'wheel');
                                        }}
                                      >
                                        {String(idx + 1).padStart(2, '0')}.
                                      </button>
                                      {g.map((n, numIdx) => {
                                        const isMch =
                                          detail?.historical_overlap_numbers.includes(n) ?? false;
                                        const label = String(n).padStart(2, '0');
                                        return (
                                          <span key={n}>
                                            {numIdx > 0 && ' '}
                                            {isMch ? (
                                              <span
                                                className="generated-mch-number"
                                                title={mchTitle}
                                              >
                                                {label}
                                              </span>
                                            ) : (
                                              label
                                            )}
                                          </span>
                                        );
                                      })}
                                    </span>
                                  </label>
                                </td>
                                {detail && wheelCols.map((k) => renderGameMetricCell(detail, k))}
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                  {wheelDetailed.length > 0 && (
                    <p className="analysis-footnote">
                      <strong className="generation-legend-term">MCH</strong> -{' '}
                      <strong>Maior Coincidência Histórica</strong> ·{' '}
                      <strong className="generation-legend-term">Hist. Pessoal</strong> -{' '}
                      <strong>coincidência ou repetições nas suas apostas</strong> ·{' '}
                      <span className="generated-mch-number">Dezenas em âmbar</span> = em comum com
                      a MCH
                      {wheelResult.reference_contest != null && (
                        <>
                          {' '}
                          · <strong className="generation-legend-term">Rep/Ref</strong> ={' '}
                          <strong>Repetidas do Concurso {wheelResult.reference_contest}</strong>
                        </>
                      )}
                    </p>
                  )}
                  {wheelResult.batch_stats && (
                    <p className="batch-health-note">
                      <strong>Saúde do lote gerado:</strong> cobertura de{' '}
                      <strong>{wheelResult.batch_stats.covered_numbers}/25</strong> dezenas ·
                      sobreposição média entre jogos{' '}
                      <strong>{pct(wheelResult.batch_stats.avg_overlap)}</strong> · máxima{' '}
                      <strong>{wheelResult.batch_stats.max_overlap}</strong>
                      {wheelResult.batch_stats.total_pairs > 0 && (
                        <>
                          {' '}
                          · pares com ≥ 12 iguais: {int(
                            wheelResult.batch_stats.high_overlap_pairs
                          )}{' '}
                          de {int(wheelResult.batch_stats.total_pairs)}
                        </>
                      )}
                      {wheelResult.batch_stats.has_user_bets && (
                        <>
                          {' · '}histórico pessoal:{' '}
                          <strong>
                            {int(wheelResult.batch_stats.novel_games ?? wheelResult.games.length)}/
                            {int(wheelResult.games.length)} inéditos
                          </strong>
                          {(wheelResult.batch_stats.exact_repeated_games ?? 0) > 0 && (
                            <>
                              {' '}
                              · {int(wheelResult.batch_stats.exact_repeated_games ?? 0)} já
                              apostado(s)
                            </>
                          )}
                          {(wheelResult.batch_stats.pending_high_overlap_games ?? 0) > 0 && (
                            <span className="gap-note">
                              {' '}
                              · {int(wheelResult.batch_stats.pending_high_overlap_games ?? 0)} com ≥
                              13 iguais a apostas pendentes
                            </span>
                          )}
                        </>
                      )}
                      .
                    </p>
                  )}
                </>
              );
            })()}
            {wheelResult.games.length > 30 &&
              (() => {
                const wheelLast = Math.max(0, Math.ceil(wheelResult.games.length / 30) - 1);
                return (
                  <div className="combo-pagination">
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={wheelPage === 0}
                      onClick={() => setWheelPage(0)}
                    >
                      Início
                    </button>
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={wheelPage === 0}
                      onClick={() => setWheelPage((p) => p - 1)}
                    >
                      Anterior
                    </button>
                    <span>
                      Página {wheelPage + 1} de {wheelLast + 1}
                    </span>
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={wheelPage >= wheelLast}
                      onClick={() => setWheelPage((p) => p + 1)}
                    >
                      Próxima
                    </button>
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={wheelPage >= wheelLast}
                      onClick={() => setWheelPage(wheelLast)}
                    >
                      Fim
                    </button>
                  </div>
                );
              })()}
            <RegisterBets
              key={`wheel-${wheelResult.pool.join('-')}-${wheelResult.guarantee}`}
              games={wheelSelectedGames.flatMap((i) =>
                wheelResult.games[i] ? [wheelResult.games[i]] : []
              )}
              online={online}
              originType="generated"
              strategyName={`Fechamento ${wheelResult.pool.length} dez (G${wheelResult.guarantee})`}
              rulesSummary={`Fechamento de ${wheelResult.pool.length} dezenas (${digits(wheelResult.pool)}) com garantia ${wheelResult.guarantee}.`}
              title="Registrar Jogos do Fechamento"
            />
          </div>
        )}
      </details>
      <details className="combo-definitions">
        <summary>Regras Aceitas e Limites</summary>
        <p>
          Jogos idênticos a qualquer concurso do histórico local são sempre bloqueados (máximo
          padrão: 14 dezenas em comum). Para restringir mais, escreva “no máximo 13 dezenas em comum
          com qualquer concurso do histórico”. Aceita limites de 10 a 14; limite 13 também exclui
          coincidências de 14 e 15. Essa comparação usa todo o histórico local, mesmo se os
          indicadores usarem só os últimos 30 concursos. Para limitar a coincidência com suas
          apostas salvas, escreva “no máximo 11 dezenas em comum com minhas apostas” (aceita de 9 a
          14). Regras muito restritivas podem resultar em zero jogos. Não é uma vantagem
          probabilística demonstrada.
        </p>
        <p>
          Use “Gere 10 jogos”, “últimos 30 concursos”, “histórico completo” ou “concursos 1 a 100”.
          Sem janela explícita, usamos os últimos 30 concursos. Dezenas: “fixas 01 13” e “excluir
          25”. Repetição de concurso: “repetidas entre 8 e 10”, “9 repetidas fixas do último
          concurso” ou “9 repetidas fixas do concurso 3830”. Filtros: “8 pares”, “entre 4 e 6
          primos” ou “soma entre 180 e 220”.
        </p>
        <p>
          Indicadores: pares, ímpares, primos, moldura, miolo, fibonacci, soma, sequência (maior
          sequência), consecutivos (pares adjacentes), repetidas, quentes, neutras, frias, linha1 a
          linha5 e coluna1 a coluna5. Separe instruções por ponto e vírgula. Trechos desconhecidos
          bloqueiam a geração; não há IA externa.
        </p>
        <p>
          Até 10.000 jogos e 30 segundos por execução. Cancelamento, limite de tempo ou universo
          esgotado preservam jogos válidos encontrados e informam o motivo. Mesma semente, regras,
          algoritmo, classes e histórico completo produzem a mesma sequência; um corte por tempo
          pode mudar a quantidade parcial. Jogos ficam em memória até nova geração ou reinício;
          exporte para guardar.
        </p>
      </details>
      <p className="analysis-context">
        Jogos simulados, sem registro de aposta na Caixa. Frequências e filtros não aumentam a
        probabilidade teórica de uma combinação específica.
      </p>
      <dialog
        className="caixa-ticket-dialog"
        ref={ticketDialog}
        aria-labelledby="caixa-ticket-heading"
        onClose={() => setTicketTarget(null)}
      >
        {ticketTarget !== null && ticketNumbers && (
          <>
            <div className="caixa-ticket-dialog-heading">
              <div>
                <h2 id="caixa-ticket-heading">
                  Jogo {String(ticketTarget.index + 1).padStart(2, '0')} de{' '}
                  {String(totalGames).padStart(2, '0')}
                </h2>
                <p>Referência para marcar as dezenas no app da Caixa.</p>
              </div>
              <button
                type="button"
                className="button button-secondary button-compact"
                onClick={() => ticketDialog.current?.close()}
              >
                Fechar
              </button>
            </div>
            <div
              className="caixa-ticket-slip"
              aria-label={`Volante do jogo ${ticketTarget.index + 1}`}
            >
              <div className="caixa-ticket-brand">
                <strong>lotofácil</strong>
                <span>Jogo {String(ticketTarget.index + 1).padStart(2, '0')}</span>
              </div>
              <div className="caixa-ticket-controls">
                <strong>15 números</strong>
                <span>Selecione no app Caixa</span>
              </div>
              <p>Selecione os números:</p>
              <div className="caixa-ticket-grid">
                {Array.from({ length: 25 }, (_, index) => {
                  const number = index + 1;
                  return (
                    <span
                      className={ticketNumbers.includes(number) ? 'is-picked' : ''}
                      key={number}
                    >
                      {String(number).padStart(2, '0')}
                    </span>
                  );
                })}
              </div>
            </div>
            <div className="caixa-ticket-nav">
              <button
                type="button"
                className="button button-secondary button-compact"
                disabled={ticketTarget.index <= 0}
                onClick={() => openTicket(ticketTarget.index - 1, ticketTarget.source)}
              >
                Anterior
              </button>
              <label className="caixa-ticket-selected">
                <input
                  type="checkbox"
                  checked={
                    ticketTarget.source === 'wheel'
                      ? wheelSelectedGames.includes(ticketTarget.index)
                      : selectedGames.includes(ticketTarget.index)
                  }
                  onChange={(e) => {
                    const { index: idx, source } = ticketTarget;
                    const setter = source === 'wheel' ? setWheelSelectedGames : setSelectedGames;
                    setter((previous) =>
                      e.target.checked
                        ? previous.includes(idx)
                          ? previous
                          : [...previous, idx]
                        : previous.filter((n) => n !== idx)
                    );
                  }}
                />
                Marcado para salvar
              </label>
              <button
                type="button"
                className="button button-primary button-compact"
                disabled={ticketTarget.index >= totalGames - 1}
                onClick={() => openTicket(ticketTarget.index + 1, ticketTarget.source)}
              >
                Próximo
              </button>
            </div>
            <p className="caixa-ticket-note">
              As dezenas em magenta são as 15 deste jogo. Este volante é apenas uma referência e não
              envia nem confirma aposta na Caixa.
            </p>
          </>
        )}
      </dialog>
    </div>
  );
}
