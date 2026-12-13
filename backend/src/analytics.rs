use crate::domain::Draw;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct WindowQuery {
    pub window: Option<String>,
    pub count: Option<usize>,
    pub from: Option<i64>,
    pub to: Option<i64>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Window {
    pub mode: String,
    pub requested_count: Option<usize>,
    pub samples: usize,
    pub first_contest: Option<i64>,
    pub last_contest: Option<i64>,
    pub missing: i64,
}

#[derive(Clone, Debug, Serialize)]
pub struct Bucket {
    pub value: u16,
    pub count: usize,
    pub percentage: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theoretical_percentage: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub z_score: Option<f64>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Metric {
    pub key: String,
    pub samples: usize,
    pub mean: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theoretical_mean: Option<f64>,
    pub min: Option<u16>,
    pub max: Option<u16>,
    pub modes: Vec<u16>,
    pub distribution: Vec<Bucket>,
}

#[derive(Clone, Debug, Serialize)]
pub struct LineExtremes {
    pub zero_rows: usize,
    pub zero_rows_pct: f64,
    pub full_rows: usize,
    pub full_rows_pct: f64,
    pub zero_columns: usize,
    pub zero_columns_pct: f64,
    pub full_columns: usize,
    pub full_columns_pct: f64,
}

#[derive(Clone, Debug, Serialize)]
pub struct Aggregate {
    pub samples: usize,
    pub metrics: Vec<Metric>,
    pub rows: Vec<Metric>,
    pub columns: Vec<Metric>,
    pub quadrants: Vec<Metric>,
    pub diagonals: Vec<Metric>,
    pub endings: Vec<Metric>,
    pub line_extremes: LineExtremes,
}

#[derive(Clone, Debug, Serialize)]
pub struct Frequency {
    pub number: u8,
    pub count: usize,
    pub percentage: f64,
    pub historical_count: usize,
    pub historical_percentage: f64,
    pub delta_pp: f64,
    pub z_score: f64,
    pub last_seen: Option<i64>,
    pub delay: Option<i64>,
    pub observed_delay: usize,
    pub avg_delay: f64,
    pub max_delay: usize,
    pub max_delay_contest: Option<i64>,
    pub category: Option<&'static str>,
}

#[derive(Clone, Debug, Serialize)]
pub struct DrawIndicators {
    pub contest: i64,
    pub numbers: [u8; 15],
    pub evens: u16,
    pub odds: u16,
    pub primes: u16,
    pub frame: u16,
    pub core: u16,
    pub fibonacci: u16,
    pub multiples3: u16,
    pub sum: u16,
    pub amplitude: u16,
    pub max_gap: u16,
    pub longest_run: u16,
    pub consecutive_pairs: u16,
    pub repeated: Option<u16>,
    pub rows: [u16; 5],
    pub columns: [u16; 5],
    pub quadrants: [u16; 4],
    pub diagonals: [u16; 2],
    pub endings: [u16; 10],
}

#[derive(Clone, Debug, Serialize)]
pub struct MchBucket {
    pub mch: u8,
    pub count: usize,
    pub percentage: f64,
    pub is_max: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct MchStats {
    pub revision: i64,
    pub total_draws: usize,
    pub compared_draws: usize,
    pub buckets: Vec<MchBucket>,
    pub below_12_count: usize,
    pub below_12_pct: f64,
    pub mch_15_count: usize,
    pub recent_compared: usize,
    pub recent_buckets: Vec<MchBucket>,
}

#[derive(Clone, Debug, Serialize)]
pub struct CycleNumberSeen {
    pub number: u8,
    pub first_contest: i64,
}

#[derive(Clone, Debug, Serialize)]
pub struct CurrentCycle {
    pub cycle: usize,
    pub start_contest: i64,
    pub last_contest: i64,
    pub draws_elapsed: usize,
    pub closed: bool,
    pub drawn: Vec<CycleNumberSeen>,
    pub missing: Vec<u8>,
}

#[derive(Clone, Debug, Serialize)]
pub struct ClosedCycle {
    pub cycle: usize,
    pub start_contest: i64,
    pub end_contest: i64,
    pub duration: u16,
    pub closing_numbers: Vec<u8>,
}

#[derive(Clone, Debug, Serialize)]
pub struct CyclesSummary {
    pub total_closed: usize,
    pub mean_duration: Option<f64>,
    pub min_duration: Option<u16>,
    pub max_duration: Option<u16>,
    pub distribution: Vec<Bucket>,
    pub current: Option<CurrentCycle>,
    pub closed_cycles: Vec<ClosedCycle>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Analysis {
    pub data_revision: i64,
    pub window: Window,
    pub historical_window: Window,
    pub selected: Aggregate,
    pub historical: Aggregate,
    pub frequencies: Vec<Frequency>,
    pub examples: Vec<DrawIndicators>,
    pub cycles: CyclesSummary,
}

pub fn comb_f64(n: usize, k: usize) -> f64 {
    if k > n {
        return 0.0;
    }
    let k = k.min(n - k);
    let mut acc = 1.0;
    for i in 0..k {
        acc = acc * (n - i) as f64 / (i + 1) as f64;
    }
    acc
}

pub fn hypergeometric_prob(pop: usize, successes: usize, draws: usize, k: usize) -> f64 {
    if k > successes || k > draws || draws > pop || (draws - k) > (pop - successes) {
        return 0.0;
    }
    comb_f64(successes, k) * comb_f64(pop - successes, draws - k) / comb_f64(pop, draws)
}

fn hyper_set_size(key: &str) -> Option<usize> {
    match key {
        "evens" => Some(12),
        "odds" => Some(13),
        "primes" => Some(9),
        "frame" => Some(16),
        "core" => Some(9),
        "fibonacci" => Some(7),
        "multiples3" => Some(8),
        "repeated" => Some(15),
        "row1" | "row2" | "row3" | "row4" | "row5" => Some(5),
        "column1" | "column2" | "column3" | "column4" | "column5" => Some(5),
        "quad1" | "quad2" | "quad3" | "quad4" => Some(4),
        "diag1" | "diag2" => Some(5),
        _ => key
            .strip_prefix("end")
            .and_then(|d| d.parse::<usize>().ok())
            .map(|d| if d >= 1 && d <= 5 { 3 } else { 2 }),
    }
}

pub fn indicators(draw: &Draw, previous: Option<&Draw>) -> DrawIndicators {
    let mut item = DrawIndicators {
        contest: draw.contest,
        numbers: draw.numbers,
        evens: 0,
        odds: 0,
        primes: 0,
        frame: 0,
        core: 0,
        fibonacci: 0,
        multiples3: 0,
        sum: 0,
        amplitude: u16::from(draw.numbers[14].saturating_sub(draw.numbers[0])),
        max_gap: 0,
        longest_run: 1,
        consecutive_pairs: 0,
        repeated: previous.filter(|p| p.contest + 1 == draw.contest).map(|p| {
            draw.numbers
                .iter()
                .filter(|n| p.numbers.contains(n))
                .count() as u16
        }),
        rows: [0; 5],
        columns: [0; 5],
        quadrants: [0; 4],
        diagonals: [0; 2],
        endings: [0; 10],
    };
    for n in draw.numbers {
        item.evens += u16::from(n % 2 == 0);
        item.primes += u16::from([2, 3, 5, 7, 11, 13, 17, 19, 23].contains(&n));
        item.frame += u16::from(n <= 5 || n >= 21 || n % 5 == 0 || n % 5 == 1);
        item.fibonacci += u16::from([1, 2, 3, 5, 8, 13, 21].contains(&n));
        item.multiples3 += u16::from(n % 3 == 0);
        item.sum += u16::from(n);
        let row = usize::from((n - 1) / 5);
        let col = usize::from((n - 1) % 5);
        item.rows[row] += 1;
        item.columns[col] += 1;
        if row <= 1 && col <= 1 {
            item.quadrants[0] += 1;
        } else if row <= 1 && col >= 3 {
            item.quadrants[1] += 1;
        } else if row >= 3 && col <= 1 {
            item.quadrants[2] += 1;
        } else if row >= 3 && col >= 3 {
            item.quadrants[3] += 1;
        }
        if row == col {
            item.diagonals[0] += 1;
        }
        if row + col == 4 {
            item.diagonals[1] += 1;
        }
        item.endings[usize::from(n % 10)] += 1;
    }
    item.odds = 15 - item.evens;
    item.core = 15 - item.frame;
    let mut run = 1;
    for pair in draw.numbers.windows(2) {
        let gap = u16::from(pair[1].saturating_sub(pair[0]));
        item.max_gap = item.max_gap.max(gap);
        if pair[1] == pair[0] + 1 {
            run += 1;
            item.consecutive_pairs += 1;
        } else {
            run = 1;
        }
        item.longest_run = item.longest_run.max(run);
    }
    item
}

fn metric(key: &str, values: impl Iterator<Item = u16>) -> Metric {
    let mut bins = BTreeMap::new();
    let mut sum = 0usize;
    let mut samples = 0usize;
    for value in values {
        *bins.entry(value).or_insert(0usize) += 1;
        sum += usize::from(value);
        samples += 1;
    }
    let maximum = bins.values().copied().max().unwrap_or(0);
    let set_size = hyper_set_size(key);
    let theoretical_mean = if let Some(k_size) = set_size {
        Some(15.0 * k_size as f64 / 25.0)
    } else if key == "sum" {
        Some(195.0)
    } else {
        None
    };
    Metric {
        key: key.into(),
        samples,
        mean: (samples > 0).then(|| sum as f64 / samples as f64),
        theoretical_mean,
        min: bins.keys().next().copied(),
        max: bins.keys().next_back().copied(),
        modes: bins
            .iter()
            .filter_map(|(&value, &count)| (count == maximum).then_some(value))
            .collect(),
        distribution: bins
            .into_iter()
            .map(|(value, count)| {
                let theo = set_size.map(|k_size| {
                    hypergeometric_prob(25, k_size, 15, usize::from(value)) * 100.0
                });
                let z = theo.and_then(|tp| {
                    if samples == 0 {
                        return None;
                    }
                    let p = tp / 100.0;
                    let se = (p * (1.0 - p) / samples as f64).sqrt();
                    if se > 1e-9 {
                        Some((count as f64 / samples as f64 - p) / se)
                    } else {
                        None
                    }
                });
                Bucket {
                    value,
                    count,
                    percentage: percent(count, samples),
                    theoretical_percentage: theo,
                    z_score: z,
                }
            })
            .collect(),
    }
}

fn aggregate(items: &[DrawIndicators]) -> Aggregate {
    let samples = items.len();
    let zero_rows = items.iter().filter(|x| x.rows.contains(&0)).count();
    let full_rows = items.iter().filter(|x| x.rows.contains(&5)).count();
    let zero_columns = items.iter().filter(|x| x.columns.contains(&0)).count();
    let full_columns = items.iter().filter(|x| x.columns.contains(&5)).count();
    Aggregate {
        samples,
        metrics: vec![
            metric("evens", items.iter().map(|x| x.evens)),
            metric("odds", items.iter().map(|x| x.odds)),
            metric("primes", items.iter().map(|x| x.primes)),
            metric("frame", items.iter().map(|x| x.frame)),
            metric("core", items.iter().map(|x| x.core)),
            metric("fibonacci", items.iter().map(|x| x.fibonacci)),
            metric("multiples3", items.iter().map(|x| x.multiples3)),
            metric("sum", items.iter().map(|x| x.sum)),
            metric("amplitude", items.iter().map(|x| x.amplitude)),
            metric("max_gap", items.iter().map(|x| x.max_gap)),
            metric("longest_run", items.iter().map(|x| x.longest_run)),
            metric(
                "consecutive_pairs",
                items.iter().map(|x| x.consecutive_pairs),
            ),
            metric("repeated", items.iter().filter_map(|x| x.repeated)),
        ],
        rows: (0..5)
            .map(|i| {
                metric(
                    &format!("row{}", i + 1),
                    items.iter().map(move |x| x.rows[i]),
                )
            })
            .collect(),
        columns: (0..5)
            .map(|i| {
                metric(
                    &format!("column{}", i + 1),
                    items.iter().map(move |x| x.columns[i]),
                )
            })
            .collect(),
        quadrants: (0..4)
            .map(|i| {
                metric(
                    &format!("quad{}", i + 1),
                    items.iter().map(move |x| x.quadrants[i]),
                )
            })
            .collect(),
        diagonals: (0..2)
            .map(|i| {
                metric(
                    &format!("diag{}", i + 1),
                    items.iter().map(move |x| x.diagonals[i]),
                )
            })
            .collect(),
        endings: (0..10)
            .map(|i| {
                metric(
                    &format!("end{i}"),
                    items.iter().map(move |x| x.endings[i]),
                )
            })
            .collect(),
        line_extremes: LineExtremes {
            zero_rows,
            zero_rows_pct: percent(zero_rows, samples),
            full_rows,
            full_rows_pct: percent(full_rows, samples),
            zero_columns,
            zero_columns_pct: percent(zero_columns, samples),
            full_columns,
            full_columns_pct: percent(full_columns, samples),
        },
    }
}

fn percent(count: usize, samples: usize) -> f64 {
    if samples == 0 {
        0.0
    } else {
        count as f64 * 100.0 / samples as f64
    }
}
fn describe(mode: &str, requested_count: Option<usize>, items: &[DrawIndicators]) -> Window {
    let first_contest = items.first().map(|x| x.contest);
    let last_contest = items.last().map(|x| x.contest);
    Window {
        mode: mode.into(),
        requested_count,
        samples: items.len(),
        first_contest,
        last_contest,
        missing: first_contest
            .zip(last_contest)
            .map_or(0, |(first, last)| last - first + 1 - items.len() as i64),
    }
}

pub fn analyze(
    all: &BTreeMap<i64, Draw>,
    query: &WindowQuery,
    revision: i64,
) -> Result<Analysis, String> {
    let mode = query.window.as_deref().unwrap_or("last");
    match mode {
        "all" if query.count.is_none() && query.from.is_none() && query.to.is_none() => {},
        "last" if query.from.is_none() && query.to.is_none() && (1..=1_000_000).contains(&query.count.unwrap_or(30)) => {},
        "range" if query.count.is_none() && query.from.zip(query.to).is_some_and(|(f,t)|f>=1 && t<=1_000_000 && f<=t) => {},
        _ => return Err("Janela inválida. Use histórico completo, quantidade positiva ou intervalo de concursos válido.".into()),
    }
    let all_items: Vec<_> = all
        .values()
        .map(|draw| indicators(draw, all.get(&(draw.contest - 1))))
        .collect();
    let selected: Vec<_> = match mode {
        "all" => all_items.clone(),
        "last" => all_items
            .iter()
            .skip(all_items.len().saturating_sub(query.count.unwrap_or(30)))
            .cloned()
            .collect(),
        _ => all_items
            .iter()
            .filter(|x| x.contest >= query.from.unwrap() && x.contest <= query.to.unwrap())
            .cloned()
            .collect(),
    };
    let mut counts = [0usize; 25];
    let mut historical_counts = [0usize; 25];
    for item in &selected {
        for n in item.numbers {
            counts[usize::from(n - 1)] += 1;
        }
    }
    for item in &all_items {
        for n in item.numbers {
            historical_counts[usize::from(n - 1)] += 1;
        }
    }
    let mut ranking: Vec<_> = (0..25).collect();
    ranking.sort_by_key(|&i| (std::cmp::Reverse(counts[i]), i));
    let mut categories = ["cold"; 25];
    for (rank, &i) in ranking.iter().enumerate() {
        categories[i] = if rank < 8 {
            "hot"
        } else if rank < 17 {
            "neutral"
        } else {
            "cold"
        };
    }
    let mut cur_delay = [0usize; 25];
    let mut sum_delay = [0usize; 25];
    let mut delay_samples = [0usize; 25];
    let mut max_delay = [0usize; 25];
    let mut max_delay_contest = [None::<i64>; 25];
    for item in &all_items {
        let mut present = [false; 25];
        for n in item.numbers {
            present[usize::from(n - 1)] = true;
        }
        for i in 0..25 {
            if present[i] {
                sum_delay[i] += cur_delay[i];
                delay_samples[i] += 1;
                if cur_delay[i] > max_delay[i] {
                    max_delay[i] = cur_delay[i];
                    max_delay_contest[i] = Some(item.contest);
                }
                cur_delay[i] = 0;
            } else {
                cur_delay[i] += 1;
                if cur_delay[i] > max_delay[i] {
                    max_delay[i] = cur_delay[i];
                    max_delay_contest[i] = Some(item.contest);
                }
            }
        }
    }
    let frequencies = (0..25)
        .map(|i| {
            let number = (i + 1) as u8;
            let last_index = selected.iter().rposition(|x| x.numbers.contains(&number));
            let last_seen = last_index.map(|index| selected[index].contest);
            let observed_delay =
                last_index.map_or(selected.len(), |index| selected.len() - index - 1);
            let delay =
                last_seen
                    .zip(selected.last().map(|x| x.contest))
                    .and_then(|(seen, last)| {
                        let gap = last - seen;
                        (gap == observed_delay as i64).then_some(gap)
                    });
            let sel_n = selected.len();
            let z_score = if sel_n > 0 {
                let p = 0.6;
                let se = (p * (1.0 - p) / sel_n as f64).sqrt();
                (counts[i] as f64 / sel_n as f64 - p) / se
            } else {
                0.0
            };
            let avg_delay = if delay_samples[i] > 0 {
                sum_delay[i] as f64 / delay_samples[i] as f64
            } else {
                0.0
            };
            Frequency {
                number,
                count: counts[i],
                percentage: percent(counts[i], sel_n),
                historical_count: historical_counts[i],
                historical_percentage: percent(historical_counts[i], all_items.len()),
                delta_pp: percent(counts[i], sel_n)
                    - percent(historical_counts[i], all_items.len()),
                z_score,
                last_seen,
                delay,
                observed_delay,
                avg_delay,
                max_delay: max_delay[i],
                max_delay_contest: max_delay_contest[i],
                category: (!selected.is_empty()).then_some(categories[i]),
            }
        })
        .collect();
    Ok(Analysis {
        data_revision: revision,
        window: describe(
            mode,
            (mode == "last").then(|| query.count.unwrap_or(30)),
            &selected,
        ),
        historical_window: describe("all", None, &all_items),
        selected: aggregate(&selected),
        historical: aggregate(&all_items),
        frequencies,
        examples: selected.iter().rev().take(10).cloned().collect(),
        cycles: compute_cycles(all),
    })
}

pub fn compute_cycles(draws: &BTreeMap<i64, Draw>) -> CyclesSummary {
    if draws.is_empty() {
        return CyclesSummary {
            total_closed: 0,
            mean_duration: None,
            min_duration: None,
            max_duration: None,
            distribution: vec![],
            current: None,
            closed_cycles: vec![],
        };
    }
    const ALL_MASK: u32 = (1u32 << 25) - 1;
    let total_draws = draws.len();
    let mut cycle_num = 1usize;
    let mut start_contest: Option<i64> = None;
    let mut last_contest = 0i64;
    let mut draws_in_cycle = 0usize;
    let mut seen_contest = [None::<i64>; 25];
    let mut mask = 0u32;
    let mut closed_cycles = Vec::new();
    let mut last_closed_current: Option<CurrentCycle> = None;

    for (idx, draw) in draws.values().enumerate() {
        if start_contest.is_none() {
            start_contest = Some(draw.contest);
        }
        last_contest = draw.contest;
        draws_in_cycle += 1;
        let mut newly_seen = Vec::new();
        for &n in &draw.numbers {
            let bit = 1u32 << (n - 1);
            if (mask & bit) == 0 {
                mask |= bit;
                seen_contest[usize::from(n - 1)] = Some(draw.contest);
                newly_seen.push(n);
            }
        }
        if mask == ALL_MASK {
            newly_seen.sort_unstable();
            let start = start_contest.unwrap();
            closed_cycles.push(ClosedCycle {
                cycle: cycle_num,
                start_contest: start,
                end_contest: draw.contest,
                duration: draws_in_cycle as u16,
                closing_numbers: newly_seen,
            });
            if idx + 1 == total_draws {
                let drawn = (1u8..=25)
                    .map(|number| CycleNumberSeen {
                        number,
                        first_contest: seen_contest[usize::from(number - 1)]
                            .unwrap_or(draw.contest),
                    })
                    .collect();
                last_closed_current = Some(CurrentCycle {
                    cycle: cycle_num,
                    start_contest: start,
                    last_contest: draw.contest,
                    draws_elapsed: draws_in_cycle,
                    closed: true,
                    drawn,
                    missing: vec![],
                });
            }
            cycle_num += 1;
            start_contest = None;
            draws_in_cycle = 0;
            seen_contest = [None; 25];
            mask = 0;
        }
    }

    let current = if let Some(start) = start_contest {
        let mut drawn = Vec::new();
        let mut missing = Vec::new();
        for number in 1u8..=25 {
            if let Some(first_contest) = seen_contest[usize::from(number - 1)] {
                drawn.push(CycleNumberSeen {
                    number,
                    first_contest,
                });
            } else {
                missing.push(number);
            }
        }
        Some(CurrentCycle {
            cycle: cycle_num,
            start_contest: start,
            last_contest,
            draws_elapsed: draws_in_cycle,
            closed: false,
            drawn,
            missing,
        })
    } else {
        last_closed_current
    };

    let total_closed = closed_cycles.len();
    let mut counts: BTreeMap<u16, usize> = BTreeMap::new();
    let mut sum = 0u64;
    let mut min_duration = None;
    let mut max_duration = None;
    for c in &closed_cycles {
        *counts.entry(c.duration).or_insert(0) += 1;
        sum += u64::from(c.duration);
        min_duration = Some(min_duration.map_or(c.duration, |m: u16| m.min(c.duration)));
        max_duration = Some(max_duration.map_or(c.duration, |m: u16| m.max(c.duration)));
    }
    let distribution = counts
        .into_iter()
        .map(|(value, count)| Bucket {
            value,
            count,
            percentage: percent(count, total_closed),
            theoretical_percentage: None,
            z_score: None,
        })
        .collect();
    closed_cycles.reverse();

    CyclesSummary {
        total_closed,
        mean_duration: (total_closed > 0).then(|| sum as f64 / total_closed as f64),
        min_duration,
        max_duration,
        distribution,
        current,
        closed_cycles,
    }
}

fn build_mch_buckets(counts: [usize; 3], total: usize) -> Vec<MchBucket> {
    let max_count = counts.into_iter().max().unwrap_or(0);
    [12u8, 13, 14]
        .into_iter()
        .enumerate()
        .map(|(idx, mch)| MchBucket {
            mch,
            count: counts[idx],
            percentage: percent(counts[idx], total),
            is_max: total > 0 && counts[idx] == max_count && max_count > 0,
        })
        .collect()
}

pub fn compute_mch_stats(all: &BTreeMap<i64, Draw>, revision: i64) -> MchStats {
    let masks: Vec<u32> = all
        .values()
        .map(|d| d.numbers.iter().fold(0u32, |m, &n| m | (1u32 << (n - 1))))
        .collect();
    let total_draws = masks.len();
    let compared_draws = total_draws.saturating_sub(1);
    let recent_start = total_draws.saturating_sub(500).max(1);
    let mut all_counts = [0usize; 3];
    let mut recent_counts = [0usize; 3];
    let mut below_12 = 0usize;
    let mut mch_15 = 0usize;
    let mut recent_compared = 0usize;
    for i in 1..total_draws {
        let m = masks[i];
        let mut best = 0u32;
        for &prev in &masks[..i] {
            let ov = (m & prev).count_ones();
            if ov > best {
                best = ov;
                if best == 15 {
                    break;
                }
            }
        }
        let is_recent = i >= recent_start;
        if is_recent {
            recent_compared += 1;
        }
        match best {
            12 => {
                all_counts[0] += 1;
                if is_recent {
                    recent_counts[0] += 1;
                }
            }
            13 => {
                all_counts[1] += 1;
                if is_recent {
                    recent_counts[1] += 1;
                }
            }
            14 => {
                all_counts[2] += 1;
                if is_recent {
                    recent_counts[2] += 1;
                }
            }
            15 => mch_15 += 1,
            _ => below_12 += 1,
        }
    }
    MchStats {
        revision,
        total_draws,
        compared_draws,
        buckets: build_mch_buckets(all_counts, compared_draws),
        below_12_count: below_12,
        below_12_pct: percent(below_12, compared_draws),
        mch_15_count: mch_15,
        recent_compared,
        recent_buckets: build_mch_buckets(recent_counts, recent_compared),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn draws() -> BTreeMap<i64, Draw> {
        (1..=3)
            .map(|i| (i, Draw::new(i, (i..=(i + 14)).collect()).unwrap()))
            .collect()
    }
    #[test]
    fn known_draw_defines_all_sets_and_sequences() {
        let first = Draw::new(1, (1..=15).collect()).unwrap();
        let item = indicators(&first, None);
        assert_eq!(
            (
                item.evens,
                item.odds,
                item.primes,
                item.frame,
                item.core,
                item.fibonacci,
                item.sum
            ),
            (7, 8, 6, 9, 6, 6, 120)
        );
        assert_eq!((item.longest_run, item.consecutive_pairs), (15, 14));
        assert_eq!(item.rows, [5, 5, 5, 0, 0]);
        assert_eq!(item.columns, [3; 5]);
        assert_eq!(item.repeated, None);
        let second = Draw::new(2, (2..=16).collect()).unwrap();
        assert_eq!(indicators(&second, Some(&first)).repeated, Some(14));
    }
    #[test]
    fn windows_frequencies_classification_and_comparison_are_reproducible() {
        let result = analyze(
            &draws(),
            &WindowQuery {
                count: Some(2),
                ..WindowQuery::default()
            },
            7,
        )
        .unwrap();
        assert_eq!(result.data_revision, 7);
        assert_eq!(result.window.samples, 2);
        assert_eq!(result.window.first_contest, Some(2));
        let one = &result.frequencies[0];
        assert_eq!(one.count, 0);
        assert_eq!(one.last_seen, None);
        assert_eq!(one.delay, None);
        assert_eq!(one.observed_delay, 2);
        let two = &result.frequencies[1];
        assert_eq!(two.count, 1);
        assert_eq!(two.percentage, 50.0);
        assert_eq!(two.delay, Some(1));
        assert_eq!(
            result.frequencies.iter().map(|x| x.count).sum::<usize>(),
            30
        );
        assert_eq!(
            result
                .frequencies
                .iter()
                .filter(|x| x.category == Some("hot"))
                .count(),
            8
        );
        assert_eq!(
            result
                .frequencies
                .iter()
                .filter(|x| x.category == Some("neutral"))
                .count(),
            9
        );
        assert_eq!(
            result
                .frequencies
                .iter()
                .filter(|x| x.category == Some("cold"))
                .count(),
            8
        );
        assert!(
            result.frequencies[2..10]
                .iter()
                .all(|x| x.category == Some("hot"))
        );
        assert_eq!(result.historical.samples, 3);
    }
    #[test]
    fn missing_contests_do_not_create_exact_delay_or_fake_predecessor() {
        let mut all = draws();
        all.remove(&2);
        let result = analyze(
            &all,
            &WindowQuery {
                window: Some("all".into()),
                ..WindowQuery::default()
            },
            1,
        )
        .unwrap();
        assert_eq!(result.window.missing, 1);
        assert_eq!(result.frequencies[0].delay, None);
        assert_eq!(result.examples[0].repeated, None);
        assert_eq!(
            result
                .selected
                .metrics
                .iter()
                .find(|m| m.key == "repeated")
                .unwrap()
                .samples,
            0
        );
    }
    #[test]
    fn range_uses_only_selected_contests_but_predecessor_may_be_outside_window() {
        let result = analyze(
            &draws(),
            &WindowQuery {
                window: Some("range".into()),
                from: Some(2),
                to: Some(2),
                ..WindowQuery::default()
            },
            1,
        )
        .unwrap();
        assert_eq!(result.window.samples, 1);
        assert_eq!(result.examples[0].repeated, Some(14));
        assert!(
            analyze(
                &draws(),
                &WindowQuery {
                    count: Some(0),
                    ..WindowQuery::default()
                },
                1
            )
            .is_err()
        );
        assert!(
            analyze(
                &draws(),
                &WindowQuery {
                    window: Some("range".into()),
                    from: Some(3),
                    to: Some(2),
                    ..WindowQuery::default()
                },
                1
            )
            .is_err()
        );
    }
    #[test]
    fn empty_window_has_no_invented_statistics_or_classes() {
        let result = analyze(&BTreeMap::new(), &WindowQuery::default(), 0).unwrap();
        assert_eq!(result.window.samples, 0);
        assert!(
            result
                .selected
                .metrics
                .iter()
                .all(|m| m.mean.is_none() && m.modes.is_empty())
        );
        assert!(result.frequencies.iter().all(|x| x.category.is_none()));
        assert_eq!(result.cycles.total_closed, 0);
        assert!(result.cycles.current.is_none());
    }
    #[test]
    fn cycles_track_closing_and_restart() {
        let mut map = BTreeMap::new();
        map.insert(1, Draw::new(1, (1..=15).collect()).unwrap());
        map.insert(2, Draw::new(2, (11..=25).collect()).unwrap());
        let closed_at_end = analyze(&map, &WindowQuery::default(), 1).unwrap().cycles;
        assert_eq!(closed_at_end.total_closed, 1);
        assert_eq!(closed_at_end.min_duration, Some(2));
        assert_eq!(closed_at_end.max_duration, Some(2));
        let cur = closed_at_end.current.as_ref().unwrap();
        assert!(cur.closed);
        assert_eq!(cur.cycle, 1);
        assert!(cur.missing.is_empty());

        map.insert(3, Draw::new(3, (1..=15).collect()).unwrap());
        let open_next = analyze(&map, &WindowQuery::default(), 2).unwrap().cycles;
        assert_eq!(open_next.total_closed, 1);
        let cur2 = open_next.current.as_ref().unwrap();
        assert!(!cur2.closed);
        assert_eq!(cur2.cycle, 2);
        assert_eq!(cur2.start_contest, 3);
        assert_eq!(cur2.draws_elapsed, 1);
        assert_eq!(cur2.missing, (16u8..=25).collect::<Vec<_>>());
    }
}
