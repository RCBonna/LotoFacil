use crate::{
    analytics::{self, Window, WindowQuery},
    storage::Storage,
};
use axum::{
    Json, Router,
    extract::{Query, State},
    http::StatusCode,
    routing::post,
};
use serde::{Deserialize, Serialize};
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};

#[derive(Clone)]
struct Engine {
    storage: Storage,
    slot: Arc<Mutex<Slot>>,
}
#[derive(Default)]
struct Slot {
    generation: u64,
    job: Option<Job>,
    rows: Vec<(u32, u32, Option<i64>, usize)>,
    cancel: Arc<AtomicBool>,
    key: String,
}
#[derive(Clone, Serialize)]
struct Job {
    state: String,
    processed: usize,
    total: usize,
    revision: i64,
    window: Window,
    k: usize,
    expected: f64,
    probability: f64,
    groups: usize,
    message: String,
}
#[derive(Deserialize)]
struct Input {
    #[serde(flatten)]
    window: WindowQuery,
    k: usize,
    numbers: Option<Vec<u8>>,
    sort: Option<String>,
    min_count: Option<u32>,
}
#[derive(Deserialize)]
struct Page {
    page: Option<usize>,
}
#[derive(Serialize)]
struct Row {
    numbers: Vec<u8>,
    count: u32,
    percentage: f64,
    last_contest: Option<i64>,
    delay: usize,
    lift: f64,
}
type Failure = (StatusCode, Json<serde_json::Value>);
fn fail(status: StatusCode, message: impl Into<String>) -> Failure {
    (status, Json(serde_json::json!({"message":message.into()})))
}
fn choose(n: usize, k: usize) -> usize {
    if k > n {
        return 0;
    }
    (0..k.min(n - k)).fold(1, |v, i| v * (n - i) / (i + 1))
}
const fn binomials() -> [[usize; 16]; 26] {
    let mut table = [[0; 16]; 26];
    let mut n = 0;
    while n <= 25 {
        table[n][0] = 1;
        let mut k = 1;
        while k <= 15 && k <= n {
            table[n][k] = if k == n {
                1
            } else {
                table[n - 1][k - 1] + table[n - 1][k]
            };
            k += 1;
        }
        n += 1;
    }
    table
}
const BINOMIALS: [[usize; 16]; 26] = binomials();
fn index(mut mask: u32) -> usize {
    let mut rank = 0;
    let mut k = 1;
    while mask != 0 {
        rank += BINOMIALS[mask.trailing_zeros() as usize][k];
        mask &= mask - 1;
        k += 1;
    }
    rank
}
fn numbers(mask: u32) -> Vec<u8> {
    (1..=25).filter(|n| mask & (1 << (n - 1)) != 0).collect()
}
fn subsets(nums: &[u8; 15], k: usize, mut visit: impl FnMut(u32)) {
    let mut bits = (1u32 << k) - 1;
    loop {
        let mut mask = 0;
        for (i, n) in nums.iter().enumerate() {
            if bits & (1 << i) != 0 {
                mask |= 1 << (n - 1)
            }
        }
        visit(mask);
        let low = bits & bits.wrapping_neg();
        let next = bits + low;
        if next >= 1 << 15 {
            break;
        }
        bits = next | (((next ^ bits) >> 2) / low);
    }
}
pub fn router(storage: Storage) -> Router<crate::jobs::Jobs> {
    Router::new()
        .route("/combinations", post(start).get(page))
        .route("/combinations/cancel", post(cancel))
        .with_state::<crate::jobs::Jobs>(Engine {
            storage,
            slot: Arc::default(),
        })
}
async fn cancel(State(e): State<Engine>) -> Json<serde_json::Value> {
    let s = e.slot.lock().unwrap();
    s.cancel.store(true, Ordering::Relaxed);
    Json(serde_json::json!({"ok":true}))
}
async fn page(
    State(e): State<Engine>,
    Query(q): Query<Page>,
) -> Result<Json<serde_json::Value>, Failure> {
    let p = q.page.unwrap_or(0);
    if p > 200_000 {
        return Err(fail(StatusCode::BAD_REQUEST, "Página inválida."));
    }
    let s = e.slot.lock().unwrap();
    let samples = s.job.as_ref().map_or(0, |j| j.total);
    let expected = s.job.as_ref().map_or(0.0, |j| j.expected);
    let rows: Vec<_> = s
        .rows
        .iter()
        .skip(p * 30)
        .take(30)
        .map(|&(m, c, last_contest, delay)| Row {
            numbers: numbers(m),
            count: c,
            percentage: if samples == 0 {
                0.0
            } else {
                c as f64 * 100.0 / samples as f64
            },
            last_contest,
            delay,
            lift: if expected > 1e-9 {
                c as f64 / expected
            } else {
                0.0
            },
        })
        .collect();
    Ok(Json(
        serde_json::json!({"job":s.job,"rows":rows,"page":p,"has_more":(p+1)*30<s.rows.len()}),
    ))
}
async fn start(
    State(e): State<Engine>,
    Json(q): Json<Input>,
) -> Result<Json<serde_json::Value>, Failure> {
    if !(2..=15).contains(&q.k) {
        return Err(fail(StatusCode::BAD_REQUEST, "Escolha de 2 a 15 dezenas."));
    }
    let specific = if let Some(ns) = &q.numbers {
        let mask = ns
            .iter()
            .filter(|n| (1..=25).contains(*n))
            .fold(0u32, |m, n| m | 1 << (n - 1));
        if ns.len() != q.k || mask.count_ones() as usize != q.k {
            return Err(fail(
                StatusCode::BAD_REQUEST,
                "Informe dezenas distintas de 1 a 25, na quantidade escolhida.",
            ));
        }
        Some(mask)
    } else {
        None
    };
    let (revision, all) = e
        .storage
        .snapshot()
        .await
        .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "Falha ao ler SQLite."))?;
    let analysis = analytics::analyze(&all, &q.window, revision)
        .map_err(|m| fail(StatusCode::BAD_REQUEST, m))?;
    let w = analysis.window;
    let draws: Vec<_> = all
        .values()
        .filter(|d| {
            w.first_contest.is_some_and(|f| d.contest >= f)
                && w.last_contest.is_some_and(|t| d.contest <= t)
        })
        .cloned()
        .collect();
    let sort_mode = q.sort.clone().unwrap_or_else(|| "count".into());
    let min_count = q.min_count.unwrap_or(0);
    let key = format!(
        "{revision}:{:?}:{}:{specific:?}:{sort_mode}:{min_count}",
        q.window, q.k
    );
    let mut s = e.slot.lock().unwrap();
    if s.job.as_ref().is_some_and(|j| j.state == "running") {
        return Err(fail(
            StatusCode::CONFLICT,
            "Há um cálculo em andamento. Cancele ou aguarde.",
        ));
    }
    if s.key == key && s.job.as_ref().is_some_and(|j| j.state == "completed") {
        return Ok(Json(serde_json::json!({"cached":true})));
    }
    let probability = choose(25 - q.k, 15 - q.k) as f64 / choose(25, 15) as f64;
    s.generation += 1;
    let generation = s.generation;
    s.rows = Vec::new();
    s.key = key;
    s.cancel = Arc::default();
    let stop = s.cancel.clone();
    s.job = Some(Job {
        state: "running".into(),
        processed: 0,
        total: draws.len(),
        revision,
        window: w,
        k: q.k,
        expected: probability * draws.len() as f64,
        probability,
        groups: 0,
        message: String::new(),
    });
    drop(s);
    tokio::task::spawn_blocking(move || {
        let len = if specific.is_some() {
            1
        } else {
            choose(25, q.k)
        };
        let mut counts = vec![0u32; len];
        let mut last_idx = vec![u32::MAX; len];
        let mut last_contest_arr = vec![0i64; len];
        let capacity = if specific.is_some() {
            0
        } else {
            choose(25, q.k).min(draws.len().saturating_mul(choose(15, q.k)))
        };
        let mut masks = Vec::with_capacity(capacity);
        let total_draws = draws.len();
        for (i, d) in draws.iter().enumerate() {
            if stop.load(Ordering::Relaxed) {
                break;
            }
            if let Some(mask) = specific {
                let dm = d.numbers.iter().fold(0u32, |m, n| m | 1 << (n - 1));
                if dm & mask == mask {
                    counts[0] += 1;
                    last_idx[0] = i as u32;
                    last_contest_arr[0] = d.contest;
                }
            } else {
                subsets(&d.numbers, q.k, |m| {
                    let ix = index(m);
                    if counts[ix] == 0 {
                        masks.push(m)
                    }
                    counts[ix] += 1;
                    last_idx[ix] = i as u32;
                    last_contest_arr[ix] = d.contest;
                });
            }
            let mut s = e.slot.lock().unwrap();
            if s.generation != generation {
                return;
            }
            if let Some(j) = s.job.as_mut() {
                j.processed = i + 1;
            }
        }
        let mut rows: Vec<(u32, u32, Option<i64>, usize)> = if stop.load(Ordering::Relaxed) {
            Vec::new()
        } else if let Some(m) = specific {
            let lc = (counts[0] > 0).then_some(last_contest_arr[0]);
            let delay = if counts[0] > 0 {
                total_draws.saturating_sub(last_idx[0] as usize + 1)
            } else {
                total_draws
            };
            vec![(m, counts[0], lc, delay)]
        } else {
            masks
                .into_iter()
                .filter_map(|m| {
                    let ix = index(m);
                    let c = counts[ix];
                    if c < min_count {
                        return None;
                    }
                    let lc = Some(last_contest_arr[ix]);
                    let delay = total_draws.saturating_sub(last_idx[ix] as usize + 1);
                    Some((m, c, lc, delay))
                })
                .collect()
        };
        // Stable ordering by chosen mode, then lexicographically by numbers.
        rows.sort_unstable_by(|a, b| {
            let primary = match sort_mode.as_str() {
                "delay" => b.3.cmp(&a.3).then_with(|| b.1.cmp(&a.1)),
                _ => b.1.cmp(&a.1).then_with(|| a.3.cmp(&b.3)),
            };
            primary.then_with(|| {
                let diff = a.0 ^ b.0;
                if diff == 0 {
                    std::cmp::Ordering::Equal
                } else {
                    let bit = diff.trailing_zeros();
                    (b.0 & (1 << bit)).cmp(&(a.0 & (1 << bit)))
                }
            })
        });
        let mut s = e.slot.lock().unwrap();
        if s.generation != generation {
            return;
        }
        let cancelled = stop.load(Ordering::Relaxed);
        if !cancelled {
            s.rows = rows;
        }
        let groups = s.rows.len();
        if let Some(j) = s.job.as_mut() {
            j.state = if cancelled { "cancelled" } else { "completed" }.into();
            j.groups = groups;
            j.message = if cancelled {
                "Cálculo cancelado; resultados parciais descartados."
            } else {
                "Cálculo concluído."
            }
            .into();
        }
    });
    Ok(Json(serde_json::json!({"cached":false})))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn enumeration() {
        let ns = std::array::from_fn(|i| i as u8 + 1);
        for k in 2..=15 {
            let mut masks = std::collections::BTreeSet::new();
            subsets(&ns, k, |m| {
                assert_eq!(m.count_ones() as usize, k);
                assert!(index(m) < choose(25, k));
                masks.insert(m);
            });
            assert_eq!(masks.len(), choose(15, k));
        }
    }
    #[test]
    fn theoretical() {
        assert_eq!(choose(25, 15), 3268760);
        assert_eq!(choose(25, 2), 300);
        assert_eq!(index((1 << 15) - 1), 0);
    }
}
