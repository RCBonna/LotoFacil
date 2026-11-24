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
}

#[derive(Clone, Debug, Serialize)]
pub struct Metric {
    pub key: String,
    pub samples: usize,
    pub mean: Option<f64>,
    pub min: Option<u16>,
    pub max: Option<u16>,
    pub modes: Vec<u16>,
    pub distribution: Vec<Bucket>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Aggregate {
    pub samples: usize,
    pub metrics: Vec<Metric>,
    pub rows: Vec<Metric>,
    pub columns: Vec<Metric>,
}

#[derive(Clone, Debug, Serialize)]
pub struct Frequency {
    pub number: u8,
    pub count: usize,
    pub percentage: f64,
    pub historical_count: usize,
    pub historical_percentage: f64,
    pub delta_pp: f64,
    pub last_seen: Option<i64>,
    pub delay: Option<i64>,
    pub observed_delay: usize,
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
    pub sum: u16,
    pub longest_run: u16,
    pub consecutive_pairs: u16,
    pub repeated: Option<u16>,
    pub rows: [u16; 5],
    pub columns: [u16; 5],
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
        sum: 0,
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
    };
    for n in draw.numbers {
        item.evens += u16::from(n % 2 == 0);
        item.primes += u16::from([2, 3, 5, 7, 11, 13, 17, 19, 23].contains(&n));
        item.frame += u16::from(n <= 5 || n >= 21 || n % 5 == 0 || n % 5 == 1);
        item.fibonacci += u16::from([1, 2, 3, 5, 8, 13, 21].contains(&n));
        item.sum += u16::from(n);
        item.rows[usize::from((n - 1) / 5)] += 1;
        item.columns[usize::from((n - 1) % 5)] += 1;
    }
    item.odds = 15 - item.evens;
    item.core = 15 - item.frame;
    let mut run = 1;
    for pair in draw.numbers.windows(2) {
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
    Metric {
        key: key.into(),
        samples,
        mean: (samples > 0).then(|| sum as f64 / samples as f64),
        min: bins.keys().next().copied(),
        max: bins.keys().next_back().copied(),
        modes: bins
            .iter()
            .filter_map(|(&value, &count)| (count == maximum).then_some(value))
            .collect(),
        distribution: bins
            .into_iter()
            .map(|(value, count)| Bucket {
                value,
                count,
                percentage: percent(count, samples),
            })
            .collect(),
    }
}

fn aggregate(items: &[DrawIndicators]) -> Aggregate {
    Aggregate {
        samples: items.len(),
        metrics: vec![
            metric("evens", items.iter().map(|x| x.evens)),
            metric("odds", items.iter().map(|x| x.odds)),
            metric("primes", items.iter().map(|x| x.primes)),
            metric("frame", items.iter().map(|x| x.frame)),
            metric("core", items.iter().map(|x| x.core)),
            metric("fibonacci", items.iter().map(|x| x.fibonacci)),
            metric("sum", items.iter().map(|x| x.sum)),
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
            Frequency {
                number,
                count: counts[i],
                percentage: percent(counts[i], selected.len()),
                historical_count: historical_counts[i],
                historical_percentage: percent(historical_counts[i], all_items.len()),
                delta_pp: percent(counts[i], selected.len())
                    - percent(historical_counts[i], all_items.len()),
                last_seen,
                delay,
                observed_delay,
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

fn compute_cycles(draws: &BTreeMap<i64, Draw>) -> CyclesSummary {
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
