use crate::{
    analytics::{self, DrawIndicators, Window, WindowQuery},
    domain::Draw,
    storage::Storage,
};
use axum::{
    Json, Router,
    extract::State,
    http::StatusCode,
    routing::{get, post},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant},
};
const ALGORITHM: &str = "combinadic-affine-v2";
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Bound {
    pub min: u16,
    pub max: u16,
}
#[derive(Clone, Debug, Serialize)]
pub struct Rules {
    pub quantity: usize,
    pub max_historical_overlap: u8,
    pub fixed: Vec<u8>,
    pub excluded: Vec<u8>,
    pub bounds: BTreeMap<String, Bound>,
}
#[derive(Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum RepeatMode {
    #[default]
    Variable,
    Fixed,
}
#[derive(Clone, Serialize)]
struct ReferenceSelection {
    count: u16,
    mode: RepeatMode,
    fixed: Vec<u8>,
}
#[derive(Clone, Serialize)]
struct Preview {
    id: String,
    text: String,
    seed: String,
    algorithm: String,
    revision: i64,
    window: Window,
    history_window: Window,
    #[serde(skip)]
    history_draws: Vec<(i64, u32)>,
    rules: Rules,
    issues: Vec<String>,
    labels: Vec<String>,
    classes: [String; 25],
    reference: Option<Draw>,
    reference_selection: Option<ReferenceSelection>,
}
#[derive(Clone, Serialize)]
struct Game {
    numbers: [u8; 15],
    indicators: DrawIndicators,
    hot: u16,
    neutral: u16,
    cold: u16,
    historical_overlap: u8,
    historical_overlap_contest: Option<i64>,
    historical_overlap_numbers: Vec<u8>,
}
#[derive(Clone, Serialize)]
struct Run {
    id: String,
    state: String,
    preview: Preview,
    checked: usize,
    space: usize,
    games: Vec<Game>,
    message: String,
}
#[derive(Default)]
struct Slot {
    preview: Option<Preview>,
    run: Option<Run>,
    stop: Arc<AtomicBool>,
}
#[derive(Clone)]
struct Engine {
    storage: Storage,
    slot: Arc<Mutex<Slot>>,
}
#[derive(Deserialize)]
struct Text {
    text: String,
    seed: Option<String>,
    #[serde(default)]
    nine_repeated: bool,
    reference_count: Option<u16>,
    #[serde(default)]
    repeat_mode: RepeatMode,
    reference_contest: Option<i64>,
    max_historical_overlap: Option<u8>,
}
#[derive(Deserialize)]
struct Confirm {
    id: String,
}
#[derive(Default, Deserialize)]
struct SuggestInput {
    quantity: Option<usize>,
    window_count: Option<usize>,
}
#[derive(Default, Deserialize)]
struct PalpiteInput {
    #[serde(default)]
    exclude_games: Vec<Vec<u8>>,
}
#[derive(Serialize)]
struct PalpiteResponse {
    numbers: Vec<u8>,
    summary: String,
    window: Window,
}
#[derive(Serialize)]
struct Suggestion {
    text: String,
    summary: String,
    window: Window,
    historical_window: Window,
}
type Failure = (StatusCode, Json<serde_json::Value>);
fn fail(status: StatusCode, m: impl Into<String>) -> Failure {
    (status, Json(serde_json::json!({"message":m.into()})))
}
pub fn router(storage: Storage) -> Router<crate::jobs::Jobs> {
    Router::new()
        .route("/generation/preview", post(preview))
        .route("/generation/suggest", post(suggest))
        .route("/generation/palpite", post(palpite))
        .route("/generation", get(current).post(start))
        .route("/generation/cancel", post(cancel))
        .with_state::<crate::jobs::Jobs>(Engine {
            storage,
            slot: Arc::default(),
        })
}
fn normalize(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'ã' | 'â' => 'a',
            'é' | 'ê' => 'e',
            'í' => 'i',
            'ó' | 'ô' | 'õ' => 'o',
            'ú' => 'u',
            'ç' => 'c',
            _ => c,
        })
        .collect()
}
fn metric(s: &str) -> Option<(&'static str, u16)> {
    Some(match s {
        "pares" => ("evens", 15),
        "impares" => ("odds", 15),
        "primos" => ("primes", 9),
        "moldura" => ("frame", 15),
        "miolo" => ("core", 9),
        "fibonacci" => ("fibonacci", 7),
        "soma" => ("sum", 375),
        "sequencia" => ("longest_run", 15),
        "consecutivos" => ("consecutive_pairs", 14),
        "repetidas" => ("repeated", 15),
        "quentes" => ("hot", 8),
        "neutras" => ("neutral", 9),
        "frias" => ("cold", 8),
        "linha1" => ("row1", 5),
        "linha2" => ("row2", 5),
        "linha3" => ("row3", 5),
        "linha4" => ("row4", 5),
        "linha5" => ("row5", 5),
        "coluna1" => ("column1", 5),
        "coluna2" => ("column2", 5),
        "coluna3" => ("column3", 5),
        "coluna4" => ("column4", 5),
        "coluna5" => ("column5", 5),
        _ => return None,
    })
}
fn put(r: &mut Rules, issues: &mut Vec<String>, label: &str, min: u32, max: u32) {
    if let Some((key, limit)) = metric(label) {
        if min > max || max > u32::from(limit) {
            issues.push(format!(
                "Limite inválido para {label}: {min} a {max} (máximo {limit})."
            ));
        } else if r
            .bounds
            .insert(
                key.into(),
                Bound {
                    min: min as u16,
                    max: max as u16,
                },
            )
            .is_some()
        {
            issues.push(format!(
                "Regra repetida para {label}. Use um único intervalo."
            ));
        }
    }
}
#[derive(Default)]
struct ParsedReference {
    fixed: bool,
    contest: Option<i64>,
    count: Option<u16>,
    explicit_latest: bool,
}

fn consume_repeated_suffix(
    words: &[&str],
    mut pos: usize,
    min: u32,
    max: u32,
    parsed_ref: &mut ParsedReference,
    issues: &mut Vec<String>,
) -> usize {
    let at = |j: usize| words.get(j).copied().unwrap_or("");
    let num = |j: usize| at(j).parse::<u32>().ok();
    if matches!(at(pos), "fixas" | "fixa") {
        if min != max || !(1..=14).contains(&min) {
            issues.push(
                "Para fixar dezenas da referência em todos os jogos, informe uma quantidade exata entre 1 e 14 (ex.: 9 repetidas fixas)."
                    .into(),
            );
        } else {
            parsed_ref.fixed = true;
            parsed_ref.count = Some(min as u16);
        }
        pos += 1;
    }
    let has_prep = matches!(at(pos), "do" | "da" | "no");
    let next = if has_prep { pos + 1 } else { pos };
    if (at(next) == "ultimo" && at(next + 1) == "concurso")
        || (at(next) == "concurso" && at(next + 1) == "anterior")
    {
        parsed_ref.explicit_latest = true;
        if min == max && (1..=14).contains(&min) {
            parsed_ref.count = Some(min as u16);
        }
        pos = next + 2;
    } else if at(next) == "concurso"
        && let Some(contest) = num(next + 1)
    {
        if !(1..=1_000_000).contains(&contest) {
            issues.push("Informe um concurso de referência válido.".into());
        } else {
            parsed_ref.contest = Some(i64::from(contest));
            if min == max && (1..=14).contains(&min) {
                parsed_ref.count = Some(min as u16);
            }
        }
        pos = next + 2;
    }
    pos
}

pub(crate) fn parse(text: &str) -> (Rules, WindowQuery, Vec<String>) {
    let (r, q, issues, _) = parse_with_reference(text);
    (r, q, issues)
}

fn parse_with_reference(text: &str) -> (Rules, WindowQuery, Vec<String>, ParsedReference) {
    let normalized = normalize(text);
    let words: Vec<_> = normalized
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .collect();
    let mut r = Rules {
        quantity: 0,
        max_historical_overlap: 14,
        fixed: vec![],
        excluded: vec![],
        bounds: BTreeMap::new(),
    };
    let mut q = WindowQuery::default();
    let mut issues = vec![];
    let mut parsed_ref = ParsedReference::default();
    if normalized
        .as_bytes()
        .windows(2)
        .any(|p| p[0] == b'-' && p[1].is_ascii_digit())
    {
        issues.push("Números negativos não são aceitos.".into());
    }
    let mut i = 0;
    let mut window_set = false;
    let mut overlap_set = false;
    let mut lists = BTreeSet::new();
    while i < words.len() {
        let w = words[i];
        let at = |j: usize| words.get(j).copied().unwrap_or("");
        let num = |j: usize| at(j).parse::<u32>().ok();
        if w == "no"
            && at(i + 1) == "maximo"
            && num(i + 2).is_some()
            && [
                "dezenas",
                "em",
                "comum",
                "com",
                "qualquer",
                "concurso",
                "do",
                "historico",
            ]
            .iter()
            .enumerate()
            .all(|(j, t)| at(i + 3 + j) == *t)
        {
            let n = num(i + 2).unwrap();
            if overlap_set {
                issues.push("Limite de coincidência histórica repetido.".into());
            }
            overlap_set = true;
            if !(10..=14).contains(&n) {
                issues.push("Use de 10 a 14 dezenas como limite de coincidência histórica.".into());
            } else {
                r.max_historical_overlap = n as u8;
            }
            i += 11;
            continue;
        }
        if w == "sem"
            && ["repetir", "jogos", "anteriores"]
                .iter()
                .enumerate()
                .all(|(j, t)| at(i + 1 + j) == *t)
        {
            // Already enforced by the default ceiling of 14; does not relax a stricter rule.
            i += 4;
            continue;
        }
        if let Some(n) = num(i) {
            if at(i + 1) == "jogos" {
                if r.quantity != 0 {
                    issues.push("Quantidade de jogos repetida.".into())
                }
                r.quantity = n as usize;
                i += 2;
                continue;
            }
            if at(i + 1) == "dezenas" && metric(at(i + 2)).is_some_and(|(m, _)| m == "repeated") {
                put(&mut r, &mut issues, at(i + 2), n, n);
                i = consume_repeated_suffix(&words, i + 3, n, n, &mut parsed_ref, &mut issues);
                continue;
            }
            if let Some((m, _)) = metric(at(i + 1)) {
                put(&mut r, &mut issues, at(i + 1), n, n);
                i = if m == "repeated" {
                    consume_repeated_suffix(&words, i + 2, n, n, &mut parsed_ref, &mut issues)
                } else {
                    i + 2
                };
                continue;
            }
        }
        if w == "ultimos" && num(i + 1).is_some() && at(i + 2) == "concursos" {
            if window_set {
                issues.push("Escolha apenas uma janela.".into())
            }
            window_set = true;
            q.window = Some("last".into());
            q.count = Some(num(i + 1).unwrap() as usize);
            i += 3;
            continue;
        }
        if w == "historico" && at(i + 1) == "completo" {
            if window_set {
                issues.push("Escolha apenas uma janela.".into())
            }
            window_set = true;
            q.window = Some("all".into());
            i += 2;
            continue;
        }
        if w == "concursos" && num(i + 1).is_some() && at(i + 2) == "a" && num(i + 3).is_some() {
            if window_set {
                issues.push("Escolha apenas uma janela.".into())
            }
            window_set = true;
            q.window = Some("range".into());
            q.from = Some(num(i + 1).unwrap() as i64);
            q.to = Some(num(i + 3).unwrap() as i64);
            i += 4;
            continue;
        }
        if [
            "fixas",
            "manter",
            "mantendo",
            "excluir",
            "excluindo",
            "excluidas",
        ]
        .contains(&w)
        {
            let fixed = ["fixas", "manter", "mantendo"].contains(&w);
            if !lists.insert(fixed) {
                issues.push("Lista de fixas/excluídas repetida.".into())
            }
            i += 1;
            let mut ns = vec![];
            while i < words.len() {
                if let Some(n) = num(i) {
                    if at(i + 1) == "jogos" || metric(at(i + 1)).is_some() {
                        break;
                    }
                    if !(1..=25).contains(&n) {
                        issues.push("Fixas/excluídas devem estar entre 1 e 25.".into())
                    } else {
                        ns.push(n as u8)
                    }
                    i += 1;
                } else if at(i) == "e" && num(i + 1).is_some() {
                    i += 1;
                } else {
                    break;
                }
            }
            if ns.is_empty() {
                issues.push("Informe dezenas após fixas/excluídas.".into())
            }
            let mut unique = ns.clone();
            unique.sort_unstable();
            unique.dedup();
            if unique.len() != ns.len() {
                issues.push("Dezenas repetidas em fixas/excluídas.".into())
            }
            if fixed {
                r.fixed = unique
            } else {
                r.excluded = unique
            }
            continue;
        }
        // "entre 4 e 6 primos" or "primos entre 4 e 6".
        if w == "entre" && num(i + 1).is_some() && at(i + 2) == "e" && num(i + 3).is_some() {
            let a = num(i + 1).unwrap();
            let b = num(i + 3).unwrap();
            if at(i + 4) == "dezenas" && metric(at(i + 5)).is_some_and(|(m, _)| m == "repeated") {
                put(&mut r, &mut issues, at(i + 5), a, b);
                i = consume_repeated_suffix(&words, i + 6, a, b, &mut parsed_ref, &mut issues);
                continue;
            }
            if let Some((m, _)) = metric(at(i + 4)) {
                put(&mut r, &mut issues, at(i + 4), a, b);
                i = if m == "repeated" {
                    consume_repeated_suffix(&words, i + 5, a, b, &mut parsed_ref, &mut issues)
                } else {
                    i + 5
                };
                continue;
            }
        }
        if let Some((m, _)) = metric(w) {
            if at(i + 1) == "entre"
                && num(i + 2).is_some()
                && at(i + 3) == "e"
                && num(i + 4).is_some()
            {
                let a = num(i + 2).unwrap();
                let b = num(i + 4).unwrap();
                put(&mut r, &mut issues, w, a, b);
                i = if m == "repeated" {
                    consume_repeated_suffix(&words, i + 5, a, b, &mut parsed_ref, &mut issues)
                } else {
                    i + 5
                };
                continue;
            }
            if m == "repeated" && matches!(at(i + 1), "fixas" | "fixa") && num(i + 2).is_some() {
                let n = num(i + 2).unwrap();
                put(&mut r, &mut issues, w, n, n);
                if !(1..=14).contains(&n) {
                    issues.push(
                        "Para fixar dezenas da referência em todos os jogos, informe uma quantidade exata entre 1 e 14 (ex.: 9 repetidas fixas)."
                            .into(),
                    );
                } else {
                    parsed_ref.fixed = true;
                    parsed_ref.count = Some(n as u16);
                }
                i = consume_repeated_suffix(&words, i + 3, n, n, &mut parsed_ref, &mut issues);
                continue;
            }
            if let Some(n) = num(i + 1) {
                put(&mut r, &mut issues, w, n, n);
                i = if m == "repeated" {
                    consume_repeated_suffix(&words, i + 2, n, n, &mut parsed_ref, &mut issues)
                } else {
                    i + 2
                };
                continue;
            }
        }
        if ![
            "gere", "gerar", "jogos", "usando", "os", "com", "e", "de", "nos", "dos", "do", "da",
            "das", "na", "no", "por", "favor",
        ]
        .contains(&w)
        {
            issues.push(format!("Trecho não reconhecido: {w}"));
        }
        i += 1;
    }
    if !(1..=10_000).contains(&r.quantity) {
        issues.push("Informe de 1 a 10.000 jogos (ex.: Gere 10 jogos).".into())
    }
    if r.fixed.len() > 15
        || 25 - r.excluded.len() < 15
        || r.fixed.iter().any(|n| r.excluded.contains(n))
    {
        issues.push("Fixas e excluídas são incompatíveis com um jogo de 15 dezenas.".into())
    }
    for (a, b) in [("evens", "odds"), ("frame", "core")] {
        if let (Some(a), Some(b)) = (r.bounds.get(a), r.bounds.get(b))
            && (a.min + b.min > 15 || a.max + b.max < 15)
        {
            issues.push("Filtros complementares não permitem totalizar 15 dezenas.".into());
        }
    }
    let categories = ["hot", "neutral", "cold"];
    let min: u16 = categories
        .iter()
        .filter_map(|k| r.bounds.get(*k))
        .map(|b| b.min)
        .sum();
    let max: u16 = categories
        .iter()
        .map(|k| {
            r.bounds
                .get(*k)
                .map_or(if *k == "neutral" { 9 } else { 8 }, |b| b.max)
        })
        .sum();
    if min > 15 || max < 15 {
        issues.push("Quentes, neutras e frias não permitem totalizar 15 dezenas.".into())
    }
    (r, q, issues, parsed_ref)
}
fn top_interval(
    selected: &analytics::Metric,
    historical: &analytics::Metric,
    take: usize,
    floor: u16,
    ceiling: u16,
) -> (u16, u16) {
    let mut scores = BTreeMap::new();
    for b in &selected.distribution {
        *scores.entry(b.value).or_insert(0.0) += b.percentage * 0.65;
    }
    for b in &historical.distribution {
        *scores.entry(b.value).or_insert(0.0) += b.percentage * 0.35;
    }
    let mut ranked: Vec<_> = scores.into_iter().collect();
    ranked.sort_by(|a, b| {
        b.1.partial_cmp(&a.1)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.0.cmp(&b.0))
    });
    let chosen: Vec<u16> = ranked.into_iter().take(take).map(|(v, _)| v).collect();
    let min = chosen
        .iter()
        .copied()
        .min()
        .unwrap_or(floor)
        .clamp(floor, ceiling);
    let max = chosen
        .iter()
        .copied()
        .max()
        .unwrap_or(ceiling)
        .clamp(min, ceiling);
    (min, max)
}
async fn suggest(
    State(e): State<Engine>,
    input: Option<Json<SuggestInput>>,
) -> Result<Json<Suggestion>, Failure> {
    let input = input.map(|j| j.0).unwrap_or_default();
    let quantity = input.quantity.unwrap_or(10).clamp(1, 10_000);
    let window_count = input.window_count.unwrap_or(30).clamp(5, 1_000_000);
    let (revision, all) = e.storage.snapshot().await.map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao consultar histórico para gerar síntese.",
        )
    })?;
    if all.is_empty() {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Importe o histórico de concursos antes de sintetizar regras pelas análises.",
        ));
    }
    let query = WindowQuery {
        window: Some("last".into()),
        count: Some(window_count),
        from: None,
        to: None,
    };
    let analysis =
        analytics::analyze(&all, &query, revision).map_err(|m| fail(StatusCode::BAD_REQUEST, m))?;
    let find_metric = |agg: &analytics::Aggregate, key: &str| {
        agg.metrics
            .iter()
            .find(|m| m.key == key)
            .cloned()
            .unwrap_or(analytics::Metric {
                key: key.into(),
                samples: 0,
                mean: None,
                min: None,
                max: None,
                modes: vec![],
                distribution: vec![],
            })
    };
    let (evens_min, evens_max) = top_interval(
        &find_metric(&analysis.selected, "evens"),
        &find_metric(&analysis.historical, "evens"),
        2,
        6,
        8,
    );
    let (primes_min, primes_max) = top_interval(
        &find_metric(&analysis.selected, "primes"),
        &find_metric(&analysis.historical, "primes"),
        3,
        4,
        6,
    );
    let (frame_min, frame_max) = top_interval(
        &find_metric(&analysis.selected, "frame"),
        &find_metric(&analysis.historical, "frame"),
        2,
        9,
        11,
    );
    let (fib_min, fib_max) = top_interval(
        &find_metric(&analysis.selected, "fibonacci"),
        &find_metric(&analysis.historical, "fibonacci"),
        3,
        3,
        5,
    );
    let (rep_min, rep_max) = top_interval(
        &find_metric(&analysis.selected, "repeated"),
        &find_metric(&analysis.historical, "repeated"),
        3,
        8,
        10,
    );
    let sel_sum = find_metric(&analysis.selected, "sum").mean.unwrap_or(195.0);
    let hist_sum = find_metric(&analysis.historical, "sum")
        .mean
        .unwrap_or(195.0);
    let center_sum = (sel_sum * 0.65 + hist_sum * 0.35).round() as i32;
    let sum_min = (center_sum - 18).clamp(165, 210) as u16;
    let sum_max = (center_sum + 18).clamp(sum_min as i32 + 10, 230) as u16;

    // Evaluate hot/neutral/cold distribution across the selected window draws
    let selected_draws: Vec<_> = all.values().rev().take(analysis.window.samples).collect();
    let mut hot_total = 0usize;
    let mut neutral_total = 0usize;
    for d in &selected_draws {
        for &n in &d.numbers {
            match analysis.frequencies[usize::from(n - 1)].category {
                Some("hot") => hot_total += 1,
                Some("neutral") => neutral_total += 1,
                _ => {}
            }
        }
    }
    let samples = selected_draws.len().max(1);
    let hot_avg = (hot_total as f64 / samples as f64).round() as u16;
    let neutral_avg = (neutral_total as f64 / samples as f64).round() as u16;
    let hot_min = hot_avg.saturating_sub(1).clamp(4, 6);
    let hot_max = (hot_avg + 1).clamp(hot_min + 1, 7);
    let neutral_min = neutral_avg.saturating_sub(1).clamp(4, 6);
    let neutral_max = (neutral_avg + 1).clamp(neutral_min + 1, 7);
    let cold_min = 15u16.saturating_sub(hot_max + neutral_max).clamp(2, 4);
    let cold_max = 15u16
        .saturating_sub(hot_min + neutral_min)
        .clamp(cold_min + 1, 5);

    let fmt_bound = |label: &str, min: u16, max: u16| {
        if min == max {
            format!("{min} {label}")
        } else {
            format!("{label} entre {min} e {max}")
        }
    };

    let effective_count = analysis.window.samples;
    let text = format!(
        "Gere {quantity} jogos; últimos {effective_count} concursos; {}; {}; {}; {}; {}; {}; {}; {}; {}; no máximo 14 dezenas em comum com qualquer concurso do histórico",
        fmt_bound("quentes", hot_min, hot_max),
        fmt_bound("neutras", neutral_min, neutral_max),
        fmt_bound("frias", cold_min, cold_max),
        fmt_bound("pares", evens_min, evens_max),
        fmt_bound("primos", primes_min, primes_max),
        fmt_bound("moldura", frame_min, frame_max),
        fmt_bound("fibonacci", fib_min, fib_max),
        fmt_bound("repetidas", rep_min, rep_max),
        fmt_bound("soma", sum_min, sum_max),
    );
    let summary = format!(
        "Síntese calculada combinando a janela recente ({} concursos: {} a {}) e o histórico geral ({} concursos, revisão {}): média da soma {:.1} (janela) vs {:.1} (geral), faixas modais ponderadas de pares ({evens_min}–{evens_max}), primos ({primes_min}–{primes_max}), moldura ({frame_min}–{frame_max}), fibonacci ({fib_min}–{fib_max}), repetidas ({rep_min}–{rep_max}) e equilíbrio térmico Q/N/F ({hot_min}–{hot_max} / {neutral_min}–{neutral_max} / {cold_min}–{cold_max}).",
        analysis.window.samples,
        analysis.window.first_contest.unwrap_or(0),
        analysis.window.last_contest.unwrap_or(0),
        analysis.historical_window.samples,
        revision,
        sel_sum,
        hist_sum,
    );
    Ok(Json(Suggestion {
        text,
        summary,
        window: analysis.window,
        historical_window: analysis.historical_window,
    }))
}

async fn palpite(
    State(e): State<Engine>,
    body: Option<Json<PalpiteInput>>,
) -> Result<Json<PalpiteResponse>, Failure> {
    let input = body.map(|Json(v)| v).unwrap_or_default();
    let (revision, all) = e.storage.snapshot().await.map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao consultar histórico.",
        )
    })?;
    if all.is_empty() {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Importe o histórico oficial antes de gerar um Palpite IA.",
        ));
    }
    let query = WindowQuery {
        window: Some("last".into()),
        count: Some(30),
        from: None,
        to: None,
    };
    let analysis =
        analytics::analyze(&all, &query, revision).map_err(|m| fail(StatusCode::BAD_REQUEST, m))?;
    let find_metric = |agg: &analytics::Aggregate, key: &str| {
        agg.metrics
            .iter()
            .find(|m| m.key == key)
            .cloned()
            .unwrap_or(analytics::Metric {
                key: key.into(),
                samples: 0,
                mean: None,
                min: None,
                max: None,
                modes: vec![],
                distribution: vec![],
            })
    };
    let (evens_min, evens_max) = top_interval(
        &find_metric(&analysis.selected, "evens"),
        &find_metric(&analysis.historical, "evens"),
        2,
        6,
        8,
    );
    let (primes_min, primes_max) = top_interval(
        &find_metric(&analysis.selected, "primes"),
        &find_metric(&analysis.historical, "primes"),
        3,
        4,
        6,
    );
    let (frame_min, frame_max) = top_interval(
        &find_metric(&analysis.selected, "frame"),
        &find_metric(&analysis.historical, "frame"),
        2,
        9,
        11,
    );
    let (fib_min, fib_max) = top_interval(
        &find_metric(&analysis.selected, "fibonacci"),
        &find_metric(&analysis.historical, "fibonacci"),
        3,
        3,
        5,
    );
    let (rep_min, rep_max) = top_interval(
        &find_metric(&analysis.selected, "repeated"),
        &find_metric(&analysis.historical, "repeated"),
        3,
        8,
        10,
    );
    let sel_sum = find_metric(&analysis.selected, "sum").mean.unwrap_or(195.0);
    let hist_sum = find_metric(&analysis.historical, "sum")
        .mean
        .unwrap_or(195.0);
    let center_sum = (sel_sum * 0.65 + hist_sum * 0.35).round() as i32;
    let sum_min = (center_sum - 18).clamp(165, 210) as u16;
    let sum_max = (center_sum + 18).clamp(sum_min as i32 + 10, 230) as u16;

    let selected_draws: Vec<_> = all.values().rev().take(analysis.window.samples).collect();
    let mut hot_total = 0usize;
    let mut neutral_total = 0usize;
    for d in &selected_draws {
        for &n in &d.numbers {
            match analysis.frequencies[usize::from(n - 1)].category {
                Some("hot") => hot_total += 1,
                Some("neutral") => neutral_total += 1,
                _ => {}
            }
        }
    }
    let samples = selected_draws.len().max(1);
    let hot_avg = (hot_total as f64 / samples as f64).round() as u16;
    let neutral_avg = (neutral_total as f64 / samples as f64).round() as u16;
    let hot_min = hot_avg.saturating_sub(1).clamp(4, 6);
    let hot_max = (hot_avg + 1).clamp(hot_min + 1, 7);
    let neutral_min = neutral_avg.saturating_sub(1).clamp(4, 6);
    let neutral_max = (neutral_avg + 1).clamp(neutral_min + 1, 7);
    let cold_min = 15u16.saturating_sub(hot_max + neutral_max).clamp(2, 4);
    let cold_max = 15u16
        .saturating_sub(hot_min + neutral_min)
        .clamp(cold_min + 1, 5);

    let mut strict_bounds = BTreeMap::new();
    for (k, min, max) in [
        ("evens", evens_min, evens_max),
        ("primes", primes_min, primes_max),
        ("frame", frame_min, frame_max),
        ("fibonacci", fib_min, fib_max),
        ("repeated", rep_min, rep_max),
        ("sum", sum_min, sum_max),
        ("hot", hot_min, hot_max),
        ("neutral", neutral_min, neutral_max),
        ("cold", cold_min, cold_max),
    ] {
        strict_bounds.insert(k.to_string(), Bound { min, max });
    }

    let excluded_masks: BTreeSet<u32> = input
        .exclude_games
        .iter()
        .filter(|g| g.len() == 15 && g.iter().all(|&n| (1..=25).contains(&n)))
        .map(|g| g.iter().fold(0u32, |m, n| m | (1 << (n - 1))))
        .collect();
    let history_masks: BTreeSet<u32> = all
        .values()
        .map(|d| d.numbers.iter().fold(0u32, |m, n| m | (1 << (n - 1))))
        .collect();
    let reference = all.values().next_back().cloned();
    let classes: [String; 25] = std::array::from_fn(|i| {
        analysis.frequencies[i]
            .category
            .unwrap_or("unavailable")
            .to_string()
    });
    let preview_ctx = Preview {
        id: String::new(),
        text: String::new(),
        seed: uuid::Uuid::new_v4().to_string(),
        algorithm: ALGORITHM.into(),
        revision,
        window: analysis.window.clone(),
        history_window: analysis.historical_window,
        history_draws: vec![],
        rules: Rules {
            quantity: 1,
            max_historical_overlap: 14,
            fixed: vec![],
            excluded: vec![],
            bounds: strict_bounds.clone(),
        },
        issues: vec![],
        labels: vec![],
        classes,
        reference,
        reference_selection: None,
    };

    let pool: Vec<u8> = (1..=25).collect();
    let space = choose(25, 15);
    let hash = seed(&preview_ctx.seed);
    let mut rank = hash as usize % space;
    let mut step = ((hash >> 32) as usize % space).max(1);
    while gcd(step, space) != 1 {
        step += 1;
    }

    let mut chosen: Option<Game> = None;
    let mut fallback: Option<Game> = None;
    for _ in 0..50_000 {
        let numbers: [u8; 15] = unrank(&pool, rank, 15).try_into().unwrap();
        rank = (rank + step) % space;
        let mask = numbers.iter().fold(0u32, |m, n| m | (1 << (n - 1)));
        if history_masks.contains(&mask) || excluded_masks.contains(&mask) {
            continue;
        }
        let game = evaluate(numbers, &preview_ctx);
        if fallback.is_none()
            && game.indicators.evens >= 6
            && game.indicators.evens <= 9
            && game.indicators.sum >= 165
            && game.indicators.sum <= 230
        {
            fallback = Some(game.clone());
        }
        if strict_bounds.iter().all(|(k, b)| {
            let v = value(&game, k);
            v >= b.min && v <= b.max
        }) {
            chosen = Some(game);
            break;
        }
    }

    let game = chosen
        .or(fallback)
        .unwrap_or_else(|| evaluate(unrank(&pool, rank, 15).try_into().unwrap(), &preview_ctx));
    let ind = &game.indicators;
    let rep_part = ind
        .repeated
        .map(|r| format!(", {r} repetidas do último concurso"))
        .unwrap_or_default();
    let summary = format!(
        "Palpite IA gerado com base nos últimos {} concursos (revisão {}): {} pares, {} primos, {} moldura, {} Fibonacci{}, soma {}, {}Q/{}N/{}F. Edite as dezenas livremente antes de adicionar; análise descritiva, sem alterar a probabilidade do sorteio.",
        analysis.window.samples,
        revision,
        ind.evens,
        ind.primes,
        ind.frame,
        ind.fibonacci,
        rep_part,
        ind.sum,
        game.hot,
        game.neutral,
        game.cold,
    );

    Ok(Json(PalpiteResponse {
        numbers: game.numbers.to_vec(),
        summary,
        window: analysis.window,
    }))
}
async fn preview(
    State(e): State<Engine>,
    Json(input): Json<Text>,
) -> Result<Json<Preview>, Failure> {
    if input.text.len() > 4000 || input.seed.as_ref().is_some_and(|s| s.len() > 100) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Texto ou semente muito longos.",
        ));
    }
    let (mut rules, query, mut issues, parsed_ref) = parse_with_reference(&input.text);
    if let Some(limit) = input.max_historical_overlap {
        if !(10..=14).contains(&limit) {
            return Err(fail(
                StatusCode::BAD_REQUEST,
                "Use de 10 a 14 dezenas como limite de coincidência histórica.",
            ));
        }
        if rules.max_historical_overlap != 14 && rules.max_historical_overlap != limit {
            issues.push(format!(
                "O texto define limite de coincidência histórica ({}) diferente da opção selecionada ({limit} dezenas). Ajuste o texto ou o seletor.",
                rules.max_historical_overlap
            ));
        } else {
            rules.max_historical_overlap = limit;
        }
    }
    let input_reference_count = input.reference_count.or(input.nine_repeated.then_some(9));
    if input_reference_count.is_some_and(|count| !(1..=14).contains(&count)) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Escolha entre 1 e 14 dezenas da referência.",
        ));
    }
    if let Some(count) = input_reference_count {
        if rules
            .bounds
            .get("repeated")
            .is_some_and(|b| b.min != count || b.max != count)
        {
            issues.push(format!("O texto conflita com a opção de exatamente {count} repetidas. Ajuste o texto ou desmarque a opção."));
        }
        rules.bounds.insert(
            "repeated".into(),
            Bound {
                min: count,
                max: count,
            },
        );
    }
    let effective_reference_count = input_reference_count.or(parsed_ref.count);
    let effective_repeat_mode = if parsed_ref.fixed {
        RepeatMode::Fixed
    } else {
        input.repeat_mode
    };
    let effective_reference_contest = input.reference_contest.or(parsed_ref.contest);
    let (revision, all) = e.storage.snapshot().await.map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao consultar histórico.",
        )
    })?;
    let analysis =
        analytics::analyze(&all, &query, revision).map_err(|m| fail(StatusCode::BAD_REQUEST, m))?;
    if analysis.window.samples == 0 {
        issues.push(
            "A janela não possui concursos. Importe o histórico ou escolha outra janela.".into(),
        )
    }
    let classes = std::array::from_fn(|i| {
        analysis.frequencies[i]
            .category
            .unwrap_or("unavailable")
            .to_string()
    });
    let reference_number = if effective_reference_contest.is_some()
        || effective_reference_count.is_some()
        || parsed_ref.explicit_latest
    {
        effective_reference_contest.or_else(|| all.keys().next_back().copied())
    } else {
        analysis.window.last_contest
    };
    let reference = reference_number.and_then(|n| all.get(&n)).cloned();
    if rules.bounds.contains_key("repeated") && reference.is_none() {
        issues.push("Concurso de referência ausente na base local. Importe os resultados ou informe outro concurso.".into());
    }
    let seed_text = input
        .seed
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let mut reference_selection = effective_reference_count.map(|count| ReferenceSelection {
        count,
        mode: effective_repeat_mode,
        fixed: vec![],
    });
    if let (Some(selection), Some(reference)) = (reference_selection.as_mut(), reference.as_ref())
        && selection.mode == RepeatMode::Fixed
    {
        let required: Vec<u8> = reference
            .numbers
            .iter()
            .copied()
            .filter(|n| rules.fixed.contains(n))
            .collect();
        let pool: Vec<u8> = reference
            .numbers
            .iter()
            .copied()
            .filter(|n| !rules.fixed.contains(n) && !rules.excluded.contains(n))
            .collect();
        let count = usize::from(selection.count);
        if required.len() > count || required.len() + pool.len() < count {
            issues.push(
                "Não é possível escolher o subconjunto fixo com as fixas/exclusões informadas."
                    .into(),
            );
        } else {
            let slots = count - required.len();
            let space = choose(pool.len(), slots);
            let hash = seed(&format!(
                "{seed_text}|reference-fixed-v1|{}|{count}",
                reference.contest
            ));
            let mut chosen = required;
            chosen.extend(unrank(&pool, hash as usize % space, slots));
            chosen.sort_unstable();
            for &number in &reference.numbers {
                if chosen.contains(&number) {
                    if !rules.fixed.contains(&number) {
                        rules.fixed.push(number);
                    }
                } else if !rules.excluded.contains(&number) {
                    rules.excluded.push(number);
                }
            }
            rules.fixed.sort_unstable();
            rules.excluded.sort_unstable();
            selection.fixed = chosen;
            if rules.fixed.len() > 15 {
                issues.push(
                    "As fixas informadas e o subconjunto automático ultrapassam 15 dezenas.".into(),
                );
            }
        }
    }
    let mut labels = vec![
        format!("{} jogos únicos de 15 dezenas", rules.quantity),
        format!("Fixas: {:?}; excluídas: {:?}", rules.fixed, rules.excluded),
    ];
    for (key, b) in &rules.bounds {
        labels.push(format!("{key}: {} a {}", b.min, b.max));
    }
    let p = Preview {
        id: uuid::Uuid::new_v4().to_string(),
        text: input.text,
        seed: seed_text,
        algorithm: ALGORITHM.into(),
        revision,
        window: analysis.window,
        history_window: analysis.historical_window,
        history_draws: all
            .values()
            .map(|d| {
                (
                    d.contest,
                    d.numbers.iter().fold(0u32, |mask, n| mask | 1 << (n - 1)),
                )
            })
            .collect(),
        rules,
        issues,
        labels,
        classes,
        reference,
        reference_selection,
    };
    // Verify each individual bound against available numbers and fixed selections.
    let available: Vec<u8> = (1..=25).filter(|n| !p.rules.excluded.contains(n)).collect();
    let mut p = p;
    for (key, b) in &p.rules.bounds {
        if let Some(set) = set_for(key, &p.classes, p.reference.as_ref()) {
            let fixed_yes = p.rules.fixed.iter().filter(|n| set.contains(n)).count();
            let optional_yes = available
                .iter()
                .filter(|n| !p.rules.fixed.contains(n) && set.contains(n))
                .count();
            let optional_no = available
                .iter()
                .filter(|n| !p.rules.fixed.contains(n) && !set.contains(n))
                .count();
            let slots = 15usize.saturating_sub(p.rules.fixed.len());
            let low = fixed_yes + slots.saturating_sub(optional_no);
            let high = fixed_yes + slots.min(optional_yes);
            if usize::from(b.max) < low || usize::from(b.min) > high {
                p.issues.push(format!(
                    "Filtro {key} incompatível com as dezenas disponíveis ({low} a {high})."
                ));
            }
        }
    }
    let mut s = e.slot.lock().unwrap();
    if s.run.as_ref().is_some_and(|r| r.state == "running") {
        return Err(fail(
            StatusCode::CONFLICT,
            "Aguarde ou cancele a geração em andamento.",
        ));
    }
    s.preview = Some(p.clone());
    Ok(Json(p))
}
fn set_for(key: &str, classes: &[String; 25], reference: Option<&Draw>) -> Option<Vec<u8>> {
    let values = (1..=25)
        .filter(|n| match key {
            "evens" => n % 2 == 0,
            "odds" => n % 2 == 1,
            "primes" => [2, 3, 5, 7, 11, 13, 17, 19, 23].contains(n),
            "frame" => *n <= 5 || *n >= 21 || n % 5 == 0 || n % 5 == 1,
            "core" => *n > 5 && *n < 21 && n % 5 != 0 && n % 5 != 1,
            "fibonacci" => [1, 2, 3, 5, 8, 13, 21].contains(n),
            "hot" | "neutral" | "cold" => classes[(*n - 1) as usize] == key,
            "repeated" => reference.is_some_and(|d| d.numbers.contains(n)),
            _ => false,
        })
        .collect::<Vec<_>>();
    let supported = [
        "evens",
        "odds",
        "primes",
        "frame",
        "core",
        "fibonacci",
        "hot",
        "neutral",
        "cold",
        "repeated",
    ]
    .contains(&key);
    supported.then_some(values)
}
fn evaluate(numbers: [u8; 15], p: &Preview) -> Game {
    let draw = Draw {
        draw_date: None,
        contest: p.reference.as_ref().map_or(1, |d| d.contest + 1),
        numbers,
        prize_15_cents: None,
        prize_14_cents: None,
        prize_tiers: vec![],
    };
    let indicators = analytics::indicators(&draw, p.reference.as_ref());
    let count = |key: &str| {
        numbers
            .iter()
            .filter(|n| p.classes[(**n - 1) as usize] == key)
            .count() as u16
    };
    Game {
        numbers,
        indicators,
        hot: count("hot"),
        neutral: count("neutral"),
        cold: count("cold"),
        historical_overlap: 0,
        historical_overlap_contest: None,
        historical_overlap_numbers: vec![],
    }
}
fn value(g: &Game, k: &str) -> u16 {
    let x = &g.indicators;
    match k {
        "evens" => x.evens,
        "odds" => x.odds,
        "primes" => x.primes,
        "frame" => x.frame,
        "core" => x.core,
        "fibonacci" => x.fibonacci,
        "sum" => x.sum,
        "longest_run" => x.longest_run,
        "consecutive_pairs" => x.consecutive_pairs,
        "repeated" => x.repeated.unwrap_or(0),
        "hot" => g.hot,
        "neutral" => g.neutral,
        "cold" => g.cold,
        _ => {
            if let Some(n) = k.strip_prefix("row").and_then(|n| n.parse::<usize>().ok()) {
                x.rows[n - 1]
            } else if let Some(n) = k
                .strip_prefix("column")
                .and_then(|n| n.parse::<usize>().ok())
            {
                x.columns[n - 1]
            } else {
                0
            }
        }
    }
}
pub(crate) fn choose(n: usize, k: usize) -> usize {
    if k > n {
        return 0;
    }
    (0..k.min(n - k)).fold(1, |v, i| v * (n - i) / (i + 1))
}
pub(crate) fn unrank(pool: &[u8], mut rank: usize, mut k: usize) -> Vec<u8> {
    let mut out = vec![];
    for (i, &n) in pool.iter().enumerate() {
        if k == 0 {
            break;
        }
        let c = choose(pool.len() - i - 1, k - 1);
        if rank < c {
            out.push(n);
            k -= 1
        } else {
            rank -= c
        }
    }
    out
}
fn gcd(mut a: usize, mut b: usize) -> usize {
    while b != 0 {
        (a, b) = (b, a % b)
    }
    a
}
pub(crate) fn seed(s: &str) -> u64 {
    s.bytes().fold(14695981039346656037u64, |h, b| {
        (h ^ b as u64).wrapping_mul(1099511628211)
    })
}
async fn current(State(e): State<Engine>) -> Json<Option<Run>> {
    Json(e.slot.lock().unwrap().run.clone())
}
async fn cancel(State(e): State<Engine>) -> Json<serde_json::Value> {
    e.slot.lock().unwrap().stop.store(true, Ordering::Relaxed);
    Json(serde_json::json!({"ok":true}))
}
async fn start(
    State(e): State<Engine>,
    Json(c): Json<Confirm>,
) -> Result<Json<serde_json::Value>, Failure> {
    let revision = e
        .storage
        .summary()
        .await
        .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "Falha ao ler revisão."))?
        .revision;
    let mut s = e.slot.lock().unwrap();
    if s.run.as_ref().is_some_and(|r| r.state == "running") {
        return Err(fail(
            StatusCode::CONFLICT,
            "Já existe uma geração em andamento.",
        ));
    }
    let p = s.preview.clone().filter(|p| p.id == c.id).ok_or_else(|| {
        fail(
            StatusCode::CONFLICT,
            "Revise o texto novamente; a revisão expirou.",
        )
    })?;
    if !p.issues.is_empty() || p.revision != revision {
        return Err(fail(
            StatusCode::CONFLICT,
            "Corrija as regras ou revise novamente após atualizar o histórico.",
        ));
    }
    let pool: Vec<u8> = (1..=25)
        .filter(|n| !p.rules.excluded.contains(n) && !p.rules.fixed.contains(n))
        .collect();
    let slots = 15 - p.rules.fixed.len();
    let space = choose(pool.len(), slots);
    let id = uuid::Uuid::new_v4().to_string();
    s.stop = Arc::default();
    let stop = s.stop.clone();
    s.run = Some(Run {
        id: id.clone(),
        state: "running".into(),
        preview: p.clone(),
        checked: 0,
        space,
        games: vec![],
        message: "Gerando jogos…".into(),
    });
    drop(s);
    tokio::task::spawn_blocking(move || {
        let started = Instant::now();
        let hash = seed(&p.seed);
        let mut rank = hash as usize % space;
        let mut step = ((hash >> 32) as usize % space).max(1);
        while gcd(step, space) != 1 {
            step += 1
        }
        let mut checked = 0;
        let mut games = Vec::with_capacity(p.rules.quantity);
        let mut reason = "Universo disponível esgotado; as regras não permitem mais jogos.";
        while checked < space {
            if stop.load(Ordering::Relaxed) {
                reason = "Geração cancelada; jogos já encontrados preservados.";
                break;
            }
            if started.elapsed() >= Duration::from_secs(30) {
                reason = "Limite de 30 segundos atingido; jogos parciais preservados.";
                break;
            }
            let mut ns = p.rules.fixed.clone();
            ns.extend(unrank(&pool, rank, slots));
            ns.sort_unstable();
            let mut g = evaluate(ns.try_into().unwrap(), &p);
            checked += 1;
            rank = (rank + step) % space;
            if p.rules.bounds.iter().all(|(k, b)| {
                let v = value(&g, k);
                v >= b.min && v <= b.max
            }) {
                let mask = g.numbers.iter().fold(0u32, |m, n| m | 1 << (n - 1));
                let mut maximum = 0u8;
                let mut best_contest = None;
                let mut best_mask = 0u32;
                for &(contest, historical) in p.history_draws.iter().rev() {
                    let overlap = (mask & historical).count_ones() as u8;
                    if overlap > maximum {
                        maximum = overlap;
                        best_contest = Some(contest);
                        best_mask = historical;
                        if maximum > p.rules.max_historical_overlap {
                            break;
                        }
                    }
                }
                if maximum > p.rules.max_historical_overlap {
                    if checked % 2048 == 0
                        && let Some(r) = e.slot.lock().unwrap().run.as_mut()
                    {
                        r.checked = checked;
                    }
                    continue;
                }
                g.historical_overlap = maximum;
                g.historical_overlap_contest = best_contest;
                g.historical_overlap_numbers = if maximum > 0 {
                    g.numbers
                        .iter()
                        .copied()
                        .filter(|n| (best_mask & (1 << (n - 1))) != 0)
                        .collect()
                } else {
                    vec![]
                };
                games.push(g);
                if games.len() == p.rules.quantity {
                    reason = "Quantidade solicitada gerada.";
                    break;
                }
            }
            if checked % 2048 == 0 {
                let mut s = e.slot.lock().unwrap();
                if let Some(r) = s.run.as_mut() {
                    r.checked = checked;
                }
            }
        }
        let mut s = e.slot.lock().unwrap();
        if let Some(r) = s.run.as_mut() {
            r.checked = checked;
            r.state = if stop.load(Ordering::Relaxed) {
                "cancelled"
            } else if games.len() == p.rules.quantity {
                "completed"
            } else {
                "partial"
            }
            .into();
            games.sort_unstable_by_key(|g| g.numbers);
            r.games = games;
            r.message = reason.into();
        }
    });
    Ok(Json(serde_json::json!({"id":id})))
}

#[derive(Clone, Serialize)]
pub(crate) struct Trial {
    pub window: Window,
    pub classes: [String; 25],
    pub reference: Option<Draw>,
    pub history_count: usize,
    pub checked: usize,
    pub space: usize,
    pub games: Vec<[u8; 15]>,
    pub reason: String,
}
pub(crate) struct TrialRequest<'a> {
    pub history: &'a BTreeMap<i64, Draw>,
    pub query: &'a WindowQuery,
    pub rules: &'a Rules,
    pub revision: i64,
    pub seed: &'a str,
    pub target: i64,
    pub stop: &'a AtomicBool,
    pub deadline: Instant,
}
pub(crate) fn backtest_games(request: TrialRequest<'_>) -> Result<Trial, String> {
    let TrialRequest {
        history,
        query,
        rules,
        revision,
        seed: seed_text,
        target,
        stop,
        deadline,
    } = request;
    if history.keys().any(|n| *n >= target) {
        return Err("Histórico de treinamento contém concurso alvo/futuro.".into());
    }
    let a = analytics::analyze(history, query, revision)?;
    if a.window.samples == 0 {
        return Err("Sem concursos anteriores na janela de treinamento.".into());
    }
    let reference = history.get(&(target - 1)).cloned();
    if rules.bounds.contains_key("repeated") && reference.is_none() {
        return Err(
            "Concurso imediatamente anterior ausente; filtro de repetidas não aferível.".into(),
        );
    }
    let p = Preview {
        id: String::new(),
        text: String::new(),
        seed: seed_text.into(),
        algorithm: ALGORITHM.into(),
        revision,
        window: a.window.clone(),
        history_window: a.historical_window,
        history_draws: history
            .values()
            .map(|d| {
                (
                    d.contest,
                    d.numbers.iter().fold(0u32, |m, n| m | 1 << (n - 1)),
                )
            })
            .collect(),
        rules: rules.clone(),
        issues: vec![],
        labels: vec![],
        classes: std::array::from_fn(|i| a.frequencies[i].category.unwrap_or("unavailable").into()),
        reference: reference.clone(),
        reference_selection: None,
    };
    let pool: Vec<u8> = (1..=25)
        .filter(|n| !rules.fixed.contains(n) && !rules.excluded.contains(n))
        .collect();
    let slots = 15 - rules.fixed.len();
    let space = choose(pool.len(), slots);
    let hash = seed(seed_text);
    let mut rank = hash as usize % space;
    let mut step = ((hash >> 32) as usize % space).max(1);
    while gcd(step, space) != 1 {
        step += 1;
    }
    let budget = space.min(100_000);
    let mut checked = 0;
    let mut games = Vec::with_capacity(rules.quantity);
    while checked < budget && games.len() < rules.quantity {
        if stop.load(Ordering::Relaxed) || Instant::now() >= deadline {
            return Err("Execução interrompida; alvo em processamento descartado.".into());
        }
        let mut numbers = rules.fixed.clone();
        numbers.extend(unrank(&pool, rank, slots));
        numbers.sort_unstable();
        let g = evaluate(numbers.try_into().unwrap(), &p);
        checked += 1;
        rank = (rank + step) % space;
        if !rules.bounds.iter().all(|(k, b)| {
            let v = value(&g, k);
            v >= b.min && v <= b.max
        }) {
            continue;
        }
        let mask = g.numbers.iter().fold(0u32, |m, n| m | 1 << (n - 1));
        if p.history_draws
            .iter()
            .any(|&(_, m)| (mask & m).count_ones() > u32::from(rules.max_historical_overlap))
        {
            continue;
        }
        games.push(g.numbers);
    }
    let reason = if games.len() == rules.quantity {
        "Quantidade solicitada gerada."
    } else if checked == space {
        "Universo esgotado."
    } else {
        "Limite de 100.000 candidatos atingido."
    }
    .into();
    Ok(Trial {
        window: a.window,
        classes: p.classes,
        reference,
        history_count: history.len(),
        checked,
        space,
        games,
        reason,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn parse_example() {
        let (r, _, e) = parse(
            "Gere 10 jogos usando os últimos 30 concursos, com 7 quentes, 5 neutras e 3 frias",
        );
        assert!(e.is_empty(), "{e:?}");
        assert_eq!(r.quantity, 10);
        assert_eq!(r.bounds["hot"].min, 7);
    }
    #[test]
    fn conflicts() {
        assert!(
            !parse("Gere 10 jogos com 15 pares e 15 ímpares")
                .2
                .is_empty()
        );
        assert!(!parse("Gere 10 jogos com magia").2.is_empty());
    }
    #[test]
    fn unique_ranks() {
        let pool: Vec<_> = (1..=8).collect();
        let all: BTreeSet<_> = (0..choose(8, 3)).map(|r| unrank(&pool, r, 3)).collect();
        assert_eq!(all.len(), 56);
    }
    #[test]
    fn synthesized_suggestion_text_parses_without_issues() {
        let fmt_bound = |label: &str, min: u16, max: u16| {
            if min == max {
                format!("{min} {label}")
            } else {
                format!("{label} entre {min} e {max}")
            }
        };
        let text = format!(
            "Gere 10 jogos; últimos 30 concursos; {}; {}; {}; {}; {}; {}; {}; {}; {}; no máximo 14 dezenas em comum com qualquer concurso do histórico",
            fmt_bound("quentes", 5, 6),
            fmt_bound("neutras", 5, 6),
            fmt_bound("frias", 3, 4),
            fmt_bound("pares", 7, 8),
            fmt_bound("primos", 4, 6),
            fmt_bound("moldura", 9, 10),
            fmt_bound("fibonacci", 3, 5),
            fmt_bound("repetidas", 8, 10),
            fmt_bound("soma", 177, 213),
        );
        let (r, q, issues) = parse(&text);
        assert!(issues.is_empty(), "{issues:?}");
        assert_eq!(r.quantity, 10);
        assert_eq!(q.window.as_deref(), Some("last"));
        assert_eq!(q.count, Some(30));
        assert_eq!(r.bounds["evens"].min, 7);
        assert_eq!(r.bounds["evens"].max, 8);
    }
}
