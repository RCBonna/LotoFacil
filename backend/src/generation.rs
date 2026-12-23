use crate::{
    analytics::{self, DrawIndicators, Window, WindowQuery},
    domain::Draw,
    storage::Storage,
};
use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{get, post},
};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use std::{
    collections::{BTreeMap, BTreeSet},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant},
};
const ALGORITHM: &str = "combinadic-affine-v3";
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Bound {
    pub min: u16,
    pub max: u16,
}
#[derive(Clone, Debug, Serialize)]
pub struct Rules {
    pub quantity: usize,
    pub numbers_per_game: u8,
    pub max_historical_overlap: u8,
    pub max_internal_overlap: Option<u8>,
    pub max_personal_overlap: Option<u8>,
    pub cycle_missing_min: Option<u8>,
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
struct Selectivity {
    recent_checked: usize,
    recent_matched: usize,
    recent_pct: f64,
    estimated_space_pct: f64,
    warning: Option<String>,
}
#[derive(Clone, Debug, Default, Serialize)]
struct BetHistoryMatch {
    exact_times: usize,
    exact_best_hits: Option<i64>,
    exact_contests: Vec<i64>,
    max_overlap: u8,
    max_overlap_contest: Option<i64>,
    pending_overlap: u8,
    pending_contest: Option<i64>,
}
#[derive(Clone, Serialize)]
struct BatchStats {
    avg_overlap: f64,
    max_overlap: u8,
    high_overlap_pairs: usize,
    total_pairs: usize,
    covered_numbers: usize,
    number_counts: [usize; 25],
    has_user_bets: bool,
    novel_games: usize,
    exact_repeated_games: usize,
    pending_high_overlap_games: usize,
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
    cycle_missing: Vec<u8>,
    selectivity: Option<Selectivity>,
    estimated_total_cost_cents: i64,
    personal_bets_count: usize,
}
#[derive(Clone, Serialize)]
struct Game {
    numbers: Vec<u8>,
    indicators: DrawIndicators,
    hot: u16,
    neutral: u16,
    cold: u16,
    historical_overlap: u8,
    historical_overlap_contest: Option<i64>,
    historical_overlap_numbers: Vec<u8>,
    user_bet_history: Option<BetHistoryMatch>,
}
#[derive(Clone, Serialize)]
struct Run {
    id: String,
    state: String,
    preview: Preview,
    checked: usize,
    total_checked: usize,
    batch_number: usize,
    can_next_batch: bool,
    space: usize,
    games: Vec<Game>,
    batch_stats: Option<BatchStats>,
    message: String,
}
#[derive(Default)]
struct Slot {
    preview: Option<Preview>,
    run: Option<Run>,
    stop: Arc<AtomicBool>,
    mch_cache: Option<analytics::MchStats>,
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
    #[serde(default)]
    next_batch: bool,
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
    max_historical_overlap: Option<u8>,
}
#[derive(Serialize)]
struct PalpiteResponse {
    numbers: Vec<u8>,
    summary: String,
    window: Window,
    used_fallback: bool,
}
#[derive(Serialize)]
struct Suggestion {
    text: String,
    summary: String,
    window: Window,
    historical_window: Window,
}
#[derive(Deserialize)]
struct SaveStrategyInput {
    name: String,
    text: String,
}
#[derive(Serialize)]
struct SavedStrategy {
    id: String,
    name: String,
    text: String,
    created_at: String,
    updated_at: String,
}
#[derive(Deserialize)]
struct WheelInput {
    numbers: Vec<u8>,
    guarantee: u8,
    max_games: Option<usize>,
}
#[derive(Serialize)]
struct WheelTierEstimate {
    hits: u8,
    min_cards: usize,
    avg_cards: f64,
    max_cards: usize,
}
#[derive(Serialize)]
struct WheelResponse {
    pool: Vec<u8>,
    guarantee: u8,
    total_subsets: usize,
    covered_subsets: usize,
    coverage_pct: f64,
    estimated_cost_cents: i64,
    tier_estimates: Vec<WheelTierEstimate>,
    min_fixed_return_cents: i64,
    avg_fixed_return_cents: i64,
    games: Vec<Vec<u8>>,
    detailed_games: Vec<Game>,
    batch_stats: Option<BatchStats>,
    reference_contest: Option<i64>,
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
        .route("/generation/mch-stats", get(mch_stats))
        .route(
            "/generation/strategies",
            get(list_strategies).post(save_strategy),
        )
        .route("/generation/strategies/{id}/delete", post(delete_strategy))
        .route("/generation/wheel", post(build_wheel))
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
        "multiplos3" => ("multiples3", 8),
        "soma" => ("sum", 450),
        "amplitude" => ("amplitude", 24),
        "sequencia" => ("longest_run", 20),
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
        numbers_per_game: 15,
        max_historical_overlap: 14,
        max_internal_overlap: None,
        max_personal_overlap: None,
        cycle_missing_min: None,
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
    let mut internal_overlap_set = false;
    let mut personal_overlap_set = false;
    let mut lists = BTreeSet::new();
    while i < words.len() {
        let w = words[i];
        let at = |j: usize| words.get(j).copied().unwrap_or("");
        let num = |j: usize| at(j).parse::<u32>().ok();
        // Diversificação: "no máximo N dezenas em comum entre jogos" / "entre os jogos"
        if (w == "no" && at(i + 1) == "maximo") || w == "maximo" {
            let offset = if w == "no" { 2 } else { 1 };
            if let Some(n) = num(i + offset)
                && at(i + offset + 1) == "dezenas"
                && at(i + offset + 2) == "em"
                && at(i + offset + 3) == "comum"
                && at(i + offset + 4) == "entre"
            {
                let (matched, consumed) = if at(i + offset + 5) == "jogos" {
                    let extra = if at(i + offset + 6) == "gerados" {
                        1
                    } else {
                        0
                    };
                    (true, offset + 6 + extra)
                } else if at(i + offset + 5) == "os" && at(i + offset + 6) == "jogos" {
                    let extra = if at(i + offset + 7) == "gerados" {
                        1
                    } else {
                        0
                    };
                    (true, offset + 7 + extra)
                } else {
                    (false, 0)
                };
                if matched {
                    if internal_overlap_set {
                        issues.push("Limite de sobreposição entre jogos repetido.".into());
                    }
                    internal_overlap_set = true;
                    if !(8..=14).contains(&n) {
                        issues.push(
                            "Use de 8 a 14 dezenas como limite de sobreposição entre jogos.".into(),
                        );
                    } else {
                        r.max_internal_overlap = Some(n as u8);
                    }
                    i += consumed;
                    continue;
                }
            }
            // Limite de coincidência com histórico pessoal:
            // "[no] maximo N dezenas em comum com [as] minhas apostas"
            // "[no] maximo N dezenas em comum com [o] historico pessoal"
            // "[no] maximo N [acertos|dezenas] no historico pessoal"
            if let Some(n) = num(i + offset) {
                let consumed = if at(i + offset + 1) == "dezenas"
                    && at(i + offset + 2) == "em"
                    && at(i + offset + 3) == "comum"
                    && at(i + offset + 4) == "com"
                {
                    if at(i + offset + 5) == "minhas" && at(i + offset + 6) == "apostas" {
                        Some(offset + 7)
                    } else if at(i + offset + 5) == "as"
                        && at(i + offset + 6) == "minhas"
                        && at(i + offset + 7) == "apostas"
                    {
                        Some(offset + 8)
                    } else if at(i + offset + 5) == "historico" && at(i + offset + 6) == "pessoal" {
                        Some(offset + 7)
                    } else if at(i + offset + 5) == "o"
                        && at(i + offset + 6) == "historico"
                        && at(i + offset + 7) == "pessoal"
                    {
                        Some(offset + 8)
                    } else {
                        None
                    }
                } else if matches!(at(i + offset + 1), "dezenas" | "acertos")
                    && at(i + offset + 2) == "no"
                    && at(i + offset + 3) == "historico"
                    && at(i + offset + 4) == "pessoal"
                {
                    Some(offset + 5)
                } else {
                    None
                };
                if let Some(step) = consumed {
                    if personal_overlap_set {
                        issues
                            .push("Limite de coincidência com histórico pessoal repetido.".into());
                    }
                    personal_overlap_set = true;
                    if !(9..=14).contains(&n) {
                        issues.push(
                            "Use de 9 a 14 dezenas como limite de coincidência com suas apostas."
                                .into(),
                        );
                    } else {
                        r.max_personal_overlap = Some(n as u8);
                    }
                    i += step;
                    continue;
                }
            }
        }
        // Regra de ciclo: "incluir faltantes do ciclo [atual]"
        if matches!(w, "incluir" | "com")
            && at(i + 1) == "faltantes"
            && at(i + 2) == "do"
            && at(i + 3) == "ciclo"
        {
            r.cycle_missing_min = Some(25); // sentinel: all missing cycle numbers
            i += if at(i + 4) == "atual" { 5 } else { 4 };
            continue;
        }
        // Regra de ciclo: "pelo menos N faltantes do ciclo [atual]"
        if w == "pelo"
            && at(i + 1) == "menos"
            && num(i + 2).is_some()
            && matches!(at(i + 3), "faltante" | "faltantes")
            && at(i + 4) == "do"
            && at(i + 5) == "ciclo"
        {
            let n = num(i + 2).unwrap();
            if !(1..=15).contains(&n) {
                issues.push("Informe entre 1 e 15 faltantes do ciclo.".into());
            } else {
                r.cycle_missing_min = Some(n as u8);
            }
            i += if at(i + 6) == "atual" { 7 } else { 6 };
            continue;
        }
        // Jogos de 15 a 20 dezenas: "jogos de N dezenas" / "com N dezenas"
        if matches!(w, "de" | "com") && num(i + 1).is_some() && at(i + 2) == "dezenas" {
            let n = num(i + 1).unwrap();
            if !(15..=20).contains(&n) {
                issues.push("Informe entre 15 e 20 dezenas por jogo.".into());
            } else {
                r.numbers_per_game = n as u8;
            }
            i += 3;
            continue;
        }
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
    let game_len = usize::from(r.numbers_per_game);
    if !(1..=10_000).contains(&r.quantity) {
        issues.push("Informe de 1 a 10.000 jogos (ex.: Gere 10 jogos).".into())
    }
    if r.fixed.len() > game_len
        || 25 - r.excluded.len() < game_len
        || r.fixed.iter().any(|n| r.excluded.contains(n))
    {
        issues.push(format!(
            "Fixas e excluídas são incompatíveis com um jogo de {game_len} dezenas."
        ))
    }
    let target_sum = u16::from(r.numbers_per_game);
    for (a, b) in [("evens", "odds"), ("frame", "core")] {
        if let (Some(a), Some(b)) = (r.bounds.get(a), r.bounds.get(b))
            && (a.min + b.min > target_sum || a.max + b.max < target_sum)
        {
            issues.push(format!(
                "Filtros complementares não permitem totalizar {target_sum} dezenas."
            ));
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
    if min > target_sum || max < target_sum {
        issues.push(format!(
            "Quentes, neutras e frias não permitem totalizar {target_sum} dezenas."
        ))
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
pub(crate) struct SynthesizedProfile {
    pub bounds: BTreeMap<String, Bound>,
    pub analysis: analytics::Analysis,
    pub sel_sum: f64,
    pub hist_sum: f64,
    pub out_of_sample_targets: usize,
}

pub(crate) fn synthesize_profile(
    all: &BTreeMap<i64, Draw>,
    window_count: usize,
    revision: i64,
) -> Result<SynthesizedProfile, String> {
    if all.is_empty() {
        return Err(
            "Importe o histórico de concursos antes de sintetizar regras pelas análises.".into(),
        );
    }
    let query = WindowQuery {
        window: Some("last".into()),
        count: Some(window_count),
        from: None,
        to: None,
    };
    let analysis = analytics::analyze(all, &query, revision)?;
    let find_metric = |agg: &analytics::Aggregate, key: &str| {
        agg.metrics
            .iter()
            .find(|m| m.key == key)
            .cloned()
            .unwrap_or(analytics::Metric {
                key: key.into(),
                samples: 0,
                mean: None,
                theoretical_mean: None,
                min: None,
                max: None,
                modes: vec![],
                distribution: vec![],
            })
    };
    let (evens_min, evens_max) = top_interval(
        &find_metric(&analysis.selected, "evens"),
        &find_metric(&analysis.historical, "evens"),
        3,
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
        3,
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

    // Out-of-sample rolling measurement for Q/N/F (eliminates in-sample bias)
    let draws_vec: Vec<&Draw> = all.values().collect();
    let w = analysis.window.samples.max(5);
    let (hot_avg_f, neutral_avg_f, oos_targets) = if draws_vec.len() > w + 5 {
        let start = draws_vec.len().saturating_sub(200).max(w);
        let mut counts = [0usize; 25];
        for d in &draws_vec[start - w..start] {
            for &n in &d.numbers {
                counts[usize::from(n - 1)] += 1;
            }
        }
        let mut hot_sum = 0usize;
        let mut neu_sum = 0usize;
        let mut n_targets = 0usize;
        for t in start..draws_vec.len() {
            let mut rank: [usize; 25] = std::array::from_fn(|i| i);
            rank.sort_by_key(|&i| (std::cmp::Reverse(counts[i]), i));
            let mut cat = [2u8; 25]; // 0=hot, 1=neutral, 2=cold
            for (pos, &i) in rank.iter().enumerate() {
                cat[i] = if pos < 8 {
                    0
                } else if pos < 17 {
                    1
                } else {
                    2
                };
            }
            for &n in &draws_vec[t].numbers {
                match cat[usize::from(n - 1)] {
                    0 => hot_sum += 1,
                    1 => neu_sum += 1,
                    _ => {}
                }
            }
            n_targets += 1;
            // Slide window forward by 1 draw
            for &n in &draws_vec[t - w].numbers {
                counts[usize::from(n - 1)] -= 1;
            }
            for &n in &draws_vec[t].numbers {
                counts[usize::from(n - 1)] += 1;
            }
        }
        (
            hot_sum as f64 / n_targets as f64,
            neu_sum as f64 / n_targets as f64,
            n_targets,
        )
    } else {
        (4.8, 5.4, 0)
    };

    let hot_avg = hot_avg_f.round() as u16;
    let neutral_avg = neutral_avg_f.round() as u16;
    let hot_min = hot_avg.saturating_sub(1).clamp(3, 5);
    let hot_max = (hot_avg + 1).clamp(hot_min + 1, 7);
    let neutral_min = neutral_avg.saturating_sub(1).clamp(4, 6);
    let neutral_max = (neutral_avg + 1).clamp(neutral_min + 1, 7);
    let cold_min = 15u16.saturating_sub(hot_max + neutral_max).clamp(3, 5);
    let cold_max = 15u16
        .saturating_sub(hot_min + neutral_min)
        .clamp(cold_min + 1, 7);

    let mut bounds = BTreeMap::new();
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
        bounds.insert(k.to_string(), Bound { min, max });
    }
    Ok(SynthesizedProfile {
        bounds,
        analysis,
        sel_sum,
        hist_sum,
        out_of_sample_targets: oos_targets,
    })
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
    let profile = synthesize_profile(&all, window_count, revision)
        .map_err(|m| fail(StatusCode::BAD_REQUEST, m))?;
    let b = &profile.bounds;
    let fmt_bound = |label: &str, key: &str| {
        let bound = &b[key];
        if bound.min == bound.max {
            format!("{} {label}", bound.min)
        } else {
            format!("{label} entre {} e {}", bound.min, bound.max)
        }
    };
    let effective_count = profile.analysis.window.samples;
    let text = format!(
        "Gere {quantity} jogos; últimos {effective_count} concursos; {}; {}; {}; {}; {}; {}; {}; {}; {}; no máximo 13 dezenas em comum com qualquer concurso do histórico; no máximo 12 dezenas em comum entre jogos",
        fmt_bound("quentes", "hot"),
        fmt_bound("neutras", "neutral"),
        fmt_bound("frias", "cold"),
        fmt_bound("pares", "evens"),
        fmt_bound("primos", "primes"),
        fmt_bound("moldura", "frame"),
        fmt_bound("fibonacci", "fibonacci"),
        fmt_bound("repetidas", "repeated"),
        fmt_bound("soma", "sum"),
    );
    let oos_note = if profile.out_of_sample_targets > 0 {
        format!(
            " (Q/N/F calibrado fora da amostra em {} alvos sem viés in-sample)",
            profile.out_of_sample_targets
        )
    } else {
        " (Q/N/F equilibrado pela referência teórica)".into()
    };
    let summary = format!(
        "Síntese calculada combinando a janela recente ({} concursos: {} a {}) e o histórico geral ({} concursos, revisão {}){oos_note}: média da soma {:.1} (janela) vs {:.1} (geral), faixas de pares ({}–{}), primos ({}–{}), moldura ({}–{}), fibonacci ({}–{}), repetidas ({}–{}), equilíbrio térmico Q/N/F ({}–{} / {}–{} / {}–{}), MCH ≤ 13 e diversificação ≤ 12 entre jogos.",
        profile.analysis.window.samples,
        profile.analysis.window.first_contest.unwrap_or(0),
        profile.analysis.window.last_contest.unwrap_or(0),
        profile.analysis.historical_window.samples,
        revision,
        profile.sel_sum,
        profile.hist_sum,
        b["evens"].min,
        b["evens"].max,
        b["primes"].min,
        b["primes"].max,
        b["frame"].min,
        b["frame"].max,
        b["fibonacci"].min,
        b["fibonacci"].max,
        b["repeated"].min,
        b["repeated"].max,
        b["hot"].min,
        b["hot"].max,
        b["neutral"].min,
        b["neutral"].max,
        b["cold"].min,
        b["cold"].max,
    );
    Ok(Json(Suggestion {
        text,
        summary,
        window: profile.analysis.window,
        historical_window: profile.analysis.historical_window,
    }))
}

async fn palpite(
    State(e): State<Engine>,
    body: Option<Json<PalpiteInput>>,
) -> Result<Json<PalpiteResponse>, Failure> {
    let input = body.map(|Json(v)| v).unwrap_or_default();
    let max_hist_overlap = input.max_historical_overlap.unwrap_or(14).clamp(10, 14);
    let (revision, all) = e.storage.snapshot().await.map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao consultar histórico.",
        )
    })?;
    let profile =
        synthesize_profile(&all, 30, revision).map_err(|m| fail(StatusCode::BAD_REQUEST, m))?;
    let strict_bounds = profile.bounds;
    let analysis = profile.analysis;

    let excluded_masks: Vec<u32> = input
        .exclude_games
        .iter()
        .filter(|g| g.len() == 15 && g.iter().all(|&n| (1..=25).contains(&n)))
        .map(|g| g.iter().fold(0u32, |m, n| m | (1 << (n - 1))))
        .collect();
    let history_masks: Vec<u32> = all
        .values()
        .rev()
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
            numbers_per_game: 15,
            max_historical_overlap: max_hist_overlap,
            max_internal_overlap: Some(12),
            max_personal_overlap: None,
            cycle_missing_min: None,
            fixed: vec![],
            excluded: vec![],
            bounds: strict_bounds.clone(),
        },
        issues: vec![],
        labels: vec![],
        classes,
        reference,
        reference_selection: None,
        cycle_missing: vec![],
        selectivity: None,
        estimated_total_cost_cents: 0,
        personal_bets_count: 0,
    };
    let fast = FastFilter::from_preview(&preview_ctx);
    let pool: Vec<u8> = (1..=25).collect();
    let space = choose(25, 15);
    let hash = seed(&preview_ctx.seed);
    let mut rank = hash as usize % space;
    let mut step = ((hash >> 32) as usize % space).max(1);
    while gcd(step, space) != 1 {
        step += 1;
    }

    let mut chosen: Option<Game> = None;
    let mut relaxed: Option<Game> = None;
    let mut fallback: Option<Game> = None;
    for _ in 0..80_000 {
        let numbers = unrank(&pool, rank, 15);
        rank = (rank + step) % space;
        let mask = numbers.iter().fold(0u32, |m, &n| m | (1u32 << (n - 1)));
        if excluded_masks.contains(&mask) {
            continue;
        }
        if history_masks
            .iter()
            .any(|&hm| (mask & hm).count_ones() > u32::from(max_hist_overlap))
        {
            continue;
        }
        if fast.matches_mask(mask) {
            let game = evaluate(&numbers, &preview_ctx);
            if strict_bounds.iter().all(|(k, b)| {
                let v = value(&game, k);
                v >= b.min && v <= b.max
            }) {
                let diverse = excluded_masks
                    .iter()
                    .all(|&em| (mask & em).count_ones() <= 12);
                if diverse {
                    chosen = Some(game);
                    break;
                } else if relaxed.is_none() {
                    relaxed = Some(game);
                }
            }
        } else if fallback.is_none() {
            let ev = (mask & EVENS_MASK).count_ones();
            let s: u16 = numbers.iter().map(|&n| u16::from(n)).sum();
            if (6..=9).contains(&ev) && (165..=230).contains(&s) {
                fallback = Some(evaluate(&numbers, &preview_ctx));
            }
        }
    }

    let used_fallback = chosen.is_none() && relaxed.is_none();
    let game = chosen
        .or(relaxed)
        .or(fallback)
        .unwrap_or_else(|| evaluate(&unrank(&pool, rank, 15), &preview_ctx));
    let ind = &game.indicators;
    let rep_part = ind
        .repeated
        .map(|r| format!(", {r} repetidas do último concurso"))
        .unwrap_or_default();
    let fallback_note = if used_fallback {
        " Aviso: busca usou critérios alternativos mais amplos (fallback) por restrição momentânea."
    } else {
        ""
    };
    let summary = format!(
        "Palpite IA gerado com calibração fora da amostra ({} concursos, revisão {}): {} pares, {} primos, {} moldura, {} Fibonacci{}, soma {}, {}Q/{}N/{}F.{fallback_note} Edite livremente; análise descritiva, sem alterar a probabilidade do sorteio.",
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
        numbers: game.numbers,
        summary,
        window: analysis.window,
        used_fallback,
    }))
}

async fn mch_stats(State(e): State<Engine>) -> Result<Json<analytics::MchStats>, Failure> {
    let summary = e.storage.summary().await.map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao consultar resumo do histórico.",
        )
    })?;
    if let Some(cached) = e
        .slot
        .lock()
        .unwrap()
        .mch_cache
        .clone()
        .filter(|c| c.revision == summary.revision)
    {
        return Ok(Json(cached));
    }
    let (revision, all) = e.storage.snapshot().await.map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao consultar histórico.",
        )
    })?;
    let stats = tokio::task::spawn_blocking(move || analytics::compute_mch_stats(&all, revision))
        .await
        .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "Falha ao calcular MCH."))?;
    e.slot.lock().unwrap().mch_cache = Some(stats.clone());
    Ok(Json(stats))
}

async fn list_strategies(State(e): State<Engine>) -> Result<Json<Vec<SavedStrategy>>, Failure> {
    let rows = sqlx::query(
        "SELECT id, name, text, created_at, updated_at FROM saved_strategies ORDER BY updated_at DESC, name ASC",
    )
    .fetch_all(&e.storage.pool)
    .await
    .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "Falha ao listar estratégias."))?;
    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        out.push(SavedStrategy {
            id: row.try_get("id").unwrap_or_default(),
            name: row.try_get("name").unwrap_or_default(),
            text: row.try_get("text").unwrap_or_default(),
            created_at: row.try_get("created_at").unwrap_or_default(),
            updated_at: row.try_get("updated_at").unwrap_or_default(),
        });
    }
    Ok(Json(out))
}

async fn save_strategy(
    State(e): State<Engine>,
    Json(input): Json<SaveStrategyInput>,
) -> Result<Json<SavedStrategy>, Failure> {
    let name = input.name.trim();
    let text = input.text.trim();
    if name.is_empty() || name.len() > 80 || text.is_empty() || text.len() > 4000 {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Informe um nome (até 80 caracteres) e um texto de regras válido.",
        ));
    }
    let id = uuid::Uuid::new_v4().to_string();
    sqlx::query(
        "INSERT INTO saved_strategies(id, name, text) VALUES(?, ?, ?)
         ON CONFLICT(name) DO UPDATE SET text = excluded.text, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')",
    )
    .bind(&id)
    .bind(name)
    .bind(text)
    .execute(&e.storage.pool)
    .await
    .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "Falha ao salvar estratégia."))?;
    let row = sqlx::query(
        "SELECT id, name, text, created_at, updated_at FROM saved_strategies WHERE name = ?",
    )
    .bind(name)
    .fetch_one(&e.storage.pool)
    .await
    .map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao recuperar estratégia.",
        )
    })?;
    Ok(Json(SavedStrategy {
        id: row.try_get("id").unwrap_or_default(),
        name: row.try_get("name").unwrap_or_default(),
        text: row.try_get("text").unwrap_or_default(),
        created_at: row.try_get("created_at").unwrap_or_default(),
        updated_at: row.try_get("updated_at").unwrap_or_default(),
    }))
}

async fn delete_strategy(
    State(e): State<Engine>,
    Path(id): Path<String>,
) -> Result<Json<serde_json::Value>, Failure> {
    let res = sqlx::query("DELETE FROM saved_strategies WHERE id = ?")
        .bind(&id)
        .execute(&e.storage.pool)
        .await
        .map_err(|_| {
            fail(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Falha ao excluir estratégia.",
            )
        })?;
    Ok(Json(
        serde_json::json!({ "deleted": res.rows_affected() > 0 }),
    ))
}

async fn build_wheel(
    State(e): State<Engine>,
    Json(input): Json<WheelInput>,
) -> Result<Json<WheelResponse>, Failure> {
    let mut pool: Vec<u8> = input
        .numbers
        .into_iter()
        .filter(|n| (1..=25).contains(n))
        .collect();
    pool.sort_unstable();
    pool.dedup();
    if !(16..=20).contains(&pool.len()) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Escolha entre 16 e 20 dezenas distintas para o fechamento.",
        ));
    }
    if !(13..=14).contains(&input.guarantee) {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Escolha garantia de 13 ou 14 acertos.",
        ));
    }
    let max_games = input.max_games.unwrap_or(200).clamp(1, 500);
    let unit_price: i64 = sqlx::query_scalar(
        "SELECT price_cents FROM bet_prices WHERE numbers_count = 15 AND effective_from <= date('now', '-3 hours') ORDER BY effective_from DESC LIMIT 1",
    )
    .fetch_optional(&e.storage.pool)
    .await
    .ok()
    .flatten()
    .unwrap_or(350);
    let (revision, all) = e.storage.snapshot().await.map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao ler histórico local.",
        )
    })?;
    let user_bets: Vec<(i64, u32, Option<i64>)> =
        sqlx::query("SELECT contest, mask, hits FROM bets ORDER BY contest DESC")
            .fetch_all(&e.storage.pool)
            .await
            .unwrap_or_default()
            .into_iter()
            .filter_map(|row| {
                let contest: i64 = row.try_get("contest").ok()?;
                let mask: i64 = row.try_get("mask").ok()?;
                let hits: Option<i64> = row.try_get("hits").ok()?;
                Some((contest, mask as u32, hits))
            })
            .collect();
    let mut user_bet_masks: Vec<u32> = user_bets.iter().map(|&(_, m, _)| m).collect();
    user_bet_masks.sort_unstable();
    user_bet_masks.dedup();
    let has_user_bets = !user_bets.is_empty();

    let guarantee = input.guarantee;
    let pool_clone = pool.clone();
    let result = tokio::task::spawn_blocking(move || {
        let total = choose(pool_clone.len(), 15);
        // Generate all 15-subsets of the pool as u32 bitmasks
        let mut all_masks = Vec::with_capacity(total);
        for rank in 0..total {
            let comb_nums = unrank(&pool_clone, rank, 15);
            let m = comb_nums
                .iter()
                .fold(0u32, |acc, &n| acc | (1u32 << (n - 1)));
            all_masks.push(m);
        }
        let mut covered = vec![false; total];
        let mut remaining = total;
        let mut chosen_masks: Vec<u32> = Vec::new();
        let min_ov = u32::from(guarantee);
        // Greedy covering set (deterministic)
        while remaining > 0 && chosen_masks.len() < max_games {
            let mut best_idx = 0usize;
            let mut best_gain = 0usize;
            // Sample candidates if total is very large (e.g. C(20,15)=15504)
            let stride = (total / 400).max(1);
            let mut idx = chosen_masks.len() % stride;
            while idx < total {
                if !covered[idx] {
                    let cand = all_masks[idx];
                    let mut gain = 0usize;
                    for (j, &target) in all_masks.iter().enumerate() {
                        if !covered[j] && (cand & target).count_ones() >= min_ov {
                            gain += 1;
                        }
                    }
                    if gain > best_gain {
                        best_gain = gain;
                        best_idx = idx;
                    }
                }
                idx += stride;
            }
            if best_gain == 0 {
                // Fallback: pick first uncovered
                if let Some(first_uncovered) = covered.iter().position(|&c| !c) {
                    best_idx = first_uncovered;
                } else {
                    break;
                }
            }
            let picked = all_masks[best_idx];
            chosen_masks.push(picked);
            for (j, &target) in all_masks.iter().enumerate() {
                if !covered[j] && (picked & target).count_ones() >= min_ov {
                    covered[j] = true;
                    remaining -= 1;
                }
            }
        }
        // Exact hit distribution across every possible 15-subset inside the chosen pool
        let mut min_c = [usize::MAX; 5]; // index 0=11, 1=12, 2=13, 3=14, 4=15
        let mut max_c = [0usize; 5];
        let mut sum_c = [0usize; 5];
        let mut min_fixed_ret = i64::MAX;
        let mut sum_fixed_ret = 0i128;
        for &target in &all_masks {
            let mut row = [0usize; 5];
            for &card in &chosen_masks {
                let h = (target & card).count_ones() as usize;
                if (11..=15).contains(&h) {
                    row[h - 11] += 1;
                }
            }
            for k in 0..5 {
                min_c[k] = min_c[k].min(row[k]);
                max_c[k] = max_c[k].max(row[k]);
                sum_c[k] += row[k];
            }
            let fixed_ret = (row[0] as i64) * (2 * unit_price)
                + (row[1] as i64) * (4 * unit_price)
                + (row[2] as i64) * (10 * unit_price);
            min_fixed_ret = min_fixed_ret.min(fixed_ret);
            sum_fixed_ret += i128::from(fixed_ret);
        }
        let tier_estimates: Vec<WheelTierEstimate> = (0..5)
            .map(|k| WheelTierEstimate {
                hits: (k + 11) as u8,
                min_cards: if total > 0 { min_c[k] } else { 0 },
                avg_cards: if total > 0 {
                    sum_c[k] as f64 / total as f64
                } else {
                    0.0
                },
                max_cards: max_c[k],
            })
            .collect();
        let min_fixed_return_cents = if total > 0 { min_fixed_ret } else { 0 };
        let avg_fixed_return_cents = if total > 0 {
            (sum_fixed_ret / total as i128) as i64
        } else {
            0
        };
        let mut games: Vec<Vec<u8>> = chosen_masks
            .into_iter()
            .map(|m| {
                (1u8..=25)
                    .filter(|n| (m & (1u32 << (n - 1))) != 0)
                    .collect()
            })
            .collect();
        games.sort_unstable();

        let mut classes = ["neutral"; 25];
        if let Ok(analysis) = crate::analytics::analyze(
            &all,
            &crate::analytics::WindowQuery {
                window: Some("last".into()),
                count: Some(30),
                from: None,
                to: None,
            },
            revision,
        ) {
            for f in analysis.frequencies {
                if let Some(cat) = f.category
                    && (1..=25).contains(&f.number)
                {
                    classes[(f.number - 1) as usize] = cat;
                }
            }
        }
        let reference = all.values().next_back();
        let reference_contest = reference.map(|d| d.contest);
        let next_contest = reference.map_or(1, |d| d.contest + 1);
        let rev_history: Vec<(i64, u32)> = all
            .values()
            .rev()
            .map(|d| {
                let m = d
                    .numbers
                    .iter()
                    .fold(0u32, |acc, &n| acc | (1u32 << (n - 1)));
                (d.contest, m)
            })
            .collect();
        let detailed_games: Vec<Game> = games
            .iter()
            .map(|nums| {
                let indicators = indicators_for_slice(next_contest, nums, reference);
                let count_cat = |cat: &str| {
                    nums.iter()
                        .filter(|n| classes[(**n - 1) as usize] == cat)
                        .count() as u16
                };
                let mask = nums.iter().fold(0u32, |acc, &n| acc | (1u32 << (n - 1)));
                let mut maximum = 0u8;
                let mut best_contest = None;
                let mut best_mask = 0u32;
                for &(contest, historical) in &rev_history {
                    let overlap = (mask & historical).count_ones() as u8;
                    if overlap > maximum {
                        maximum = overlap;
                        best_contest = Some(contest);
                        best_mask = historical;
                    }
                }
                let historical_overlap_numbers = if maximum > 0 {
                    nums.iter()
                        .copied()
                        .filter(|n| (best_mask & (1u32 << (n - 1))) != 0)
                        .collect()
                } else {
                    vec![]
                };
                Game {
                    numbers: nums.clone(),
                    indicators,
                    hot: count_cat("hot"),
                    neutral: count_cat("neutral"),
                    cold: count_cat("cold"),
                    historical_overlap: maximum,
                    historical_overlap_contest: best_contest,
                    historical_overlap_numbers,
                    user_bet_history: match_user_bets(mask, &user_bets),
                }
            })
            .collect();
        let batch_stats = compute_batch_stats(&detailed_games, has_user_bets);

        let covered_subsets = total - remaining;
        (
            total,
            covered_subsets,
            tier_estimates,
            min_fixed_return_cents,
            avg_fixed_return_cents,
            games,
            detailed_games,
            batch_stats,
            reference_contest,
        )
    })
    .await
    .map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao calcular fechamento.",
        )
    })?;

    let (
        total_subsets,
        covered_subsets,
        tier_estimates,
        min_fixed_return_cents,
        avg_fixed_return_cents,
        games,
        detailed_games,
        batch_stats,
        reference_contest,
    ) = result;
    let estimated_cost_cents = unit_price * games.len() as i64;
    let coverage_pct = if total_subsets > 0 {
        covered_subsets as f64 * 100.0 / total_subsets as f64
    } else {
        0.0
    };
    Ok(Json(WheelResponse {
        pool,
        guarantee,
        total_subsets,
        covered_subsets,
        coverage_pct,
        estimated_cost_cents,
        tier_estimates,
        min_fixed_return_cents,
        avg_fixed_return_cents,
        games,
        detailed_games,
        batch_stats,
        reference_contest,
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
            if rules.fixed.len() > usize::from(rules.numbers_per_game) {
                issues.push(format!(
                    "As fixas informadas e o subconjunto automático ultrapassam {} dezenas.",
                    rules.numbers_per_game
                ));
            }
        }
    }
    let cycle_missing: Vec<u8> = analysis
        .cycles
        .current
        .as_ref()
        .map(|c| c.missing.clone())
        .unwrap_or_default();
    if let Some(min_req) = rules.cycle_missing_min {
        if cycle_missing.is_empty() {
            // Cycle just closed; no missing numbers right now — treat as 0 required
            rules.cycle_missing_min = None;
        } else {
            let effective = if min_req == 25 {
                cycle_missing.len() as u8
            } else {
                min_req
            };
            if usize::from(effective) > cycle_missing.len() {
                issues.push(format!(
                    "O ciclo atual possui apenas {} dezenas faltantes ({:?}); ajuste o mínimo solicitado ({effective}).",
                    cycle_missing.len(),
                    cycle_missing
                ));
            } else {
                rules.cycle_missing_min = Some(effective);
            }
        }
    }
    let mut labels = vec![
        format!(
            "{} jogos únicos de {} dezenas",
            rules.quantity, rules.numbers_per_game
        ),
        format!("Fixas: {:?}; excluídas: {:?}", rules.fixed, rules.excluded),
    ];
    if let Some(ov) = rules.max_internal_overlap {
        labels.push(format!("Diversificação: máximo {ov} em comum entre jogos"));
    }
    if let Some(pov) = rules.max_personal_overlap {
        labels.push(format!(
            "Histórico pessoal: máximo {pov} em comum com minhas apostas"
        ));
    }
    if let Some(cm) = rules.cycle_missing_min {
        labels.push(format!("Ciclo atual: mínimo {cm} faltante(s)"));
    }
    for (key, b) in &rules.bounds {
        labels.push(format!("{key}: {} a {}", b.min, b.max));
    }
    let unit_price: i64 = sqlx::query_scalar(
        "SELECT price_cents FROM bet_prices WHERE numbers_count = ? AND effective_from <= date('now', '-3 hours') ORDER BY effective_from DESC LIMIT 1",
    )
    .bind(i64::from(rules.numbers_per_game))
    .fetch_optional(&e.storage.pool)
    .await
    .ok()
    .flatten()
    .unwrap_or(match rules.numbers_per_game {
        16 => 5_600,
        17 => 47_600,
        18 => 285_600,
        19 => 1_356_600,
        20 => 5_426_400,
        _ => 350,
    });
    let personal_bets_count = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM bets")
        .fetch_one(&e.storage.pool)
        .await
        .unwrap_or(0)
        .max(0) as usize;
    let estimated_total_cost_cents = unit_price.saturating_mul(rules.quantity as i64);
    let mut p = Preview {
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
        cycle_missing,
        selectivity: None,
        estimated_total_cost_cents,
        personal_bets_count,
    };
    // Verify each individual bound against available numbers and fixed selections.
    let available: Vec<u8> = (1..=25).filter(|n| !p.rules.excluded.contains(n)).collect();
    let game_len = usize::from(p.rules.numbers_per_game);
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
            let slots = game_len.saturating_sub(p.rules.fixed.len());
            let low = fixed_yes + slots.saturating_sub(optional_no);
            let high = fixed_yes + slots.min(optional_yes);
            if usize::from(b.max) < low || usize::from(b.min) > high {
                p.issues.push(format!(
                    "Filtro {key} incompatível com as dezenas disponíveis ({low} a {high})."
                ));
            }
        }
    }
    if p.issues.is_empty() && !all.is_empty() {
        p.selectivity = Some(estimate_selectivity(&p, &all));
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

const EVENS_MASK: u32 = (1 << 1)
    | (1 << 3)
    | (1 << 5)
    | (1 << 7)
    | (1 << 9)
    | (1 << 11)
    | (1 << 13)
    | (1 << 15)
    | (1 << 17)
    | (1 << 19)
    | (1 << 21)
    | (1 << 23);
const ODDS_MASK: u32 = ((1u32 << 25) - 1) ^ EVENS_MASK;
const PRIMES_MASK: u32 = (1 << 1)
    | (1 << 2)
    | (1 << 4)
    | (1 << 6)
    | (1 << 10)
    | (1 << 12)
    | (1 << 16)
    | (1 << 18)
    | (1 << 22);
const FRAME_MASK: u32 = (1 << 0)
    | (1 << 1)
    | (1 << 2)
    | (1 << 3)
    | (1 << 4)
    | (1 << 5)
    | (1 << 9)
    | (1 << 10)
    | (1 << 14)
    | (1 << 15)
    | (1 << 19)
    | (1 << 20)
    | (1 << 21)
    | (1 << 22)
    | (1 << 23)
    | (1 << 24);
const CORE_MASK: u32 = ((1u32 << 25) - 1) ^ FRAME_MASK;
const FIBO_MASK: u32 = (1 << 0) | (1 << 1) | (1 << 2) | (1 << 4) | (1 << 7) | (1 << 12) | (1 << 20);
const MULT3_MASK: u32 =
    (1 << 2) | (1 << 5) | (1 << 8) | (1 << 11) | (1 << 14) | (1 << 17) | (1 << 20) | (1 << 23);

struct FastFilter {
    mask_checks: Vec<(u32, u32, u32)>,
    need_full_eval: bool,
}

impl FastFilter {
    fn from_preview(p: &Preview) -> Self {
        let mut mask_checks = Vec::new();
        let mut need_full_eval = false;
        let class_mask = |label: &str| -> u32 {
            (0..25).fold(0u32, |m, i| {
                if p.classes[i] == label {
                    m | (1u32 << i)
                } else {
                    m
                }
            })
        };
        let ref_mask = p.reference.as_ref().map_or(0u32, |d| {
            d.numbers.iter().fold(0u32, |m, &n| m | (1u32 << (n - 1)))
        });
        for (k, b) in &p.rules.bounds {
            let m = match k.as_str() {
                "evens" => Some(EVENS_MASK),
                "odds" => Some(ODDS_MASK),
                "primes" => Some(PRIMES_MASK),
                "frame" => Some(FRAME_MASK),
                "core" => Some(CORE_MASK),
                "fibonacci" => Some(FIBO_MASK),
                "multiples3" => Some(MULT3_MASK),
                "hot" => Some(class_mask("hot")),
                "neutral" => Some(class_mask("neutral")),
                "cold" => Some(class_mask("cold")),
                "repeated" => Some(ref_mask),
                _ => {
                    if let Some(r) = k.strip_prefix("row").and_then(|s| s.parse::<u32>().ok()) {
                        Some(0b11111u32 << ((r - 1) * 5))
                    } else if let Some(c) =
                        k.strip_prefix("column").and_then(|s| s.parse::<u32>().ok())
                    {
                        let shift = c - 1;
                        Some(
                            (1 << shift)
                                | (1 << (shift + 5))
                                | (1 << (shift + 10))
                                | (1 << (shift + 15))
                                | (1 << (shift + 20)),
                        )
                    } else {
                        None
                    }
                }
            };
            if let Some(mask) = m {
                mask_checks.push((mask, u32::from(b.min), u32::from(b.max)));
            } else {
                need_full_eval = true;
            }
        }
        if let Some(cm) = p.rules.cycle_missing_min {
            let cyc_mask = p
                .cycle_missing
                .iter()
                .fold(0u32, |m, &n| m | (1u32 << (n - 1)));
            mask_checks.push((cyc_mask, u32::from(cm), 25));
        }
        Self {
            mask_checks,
            need_full_eval,
        }
    }

    #[inline]
    fn matches_mask(&self, mask: u32) -> bool {
        self.mask_checks.iter().all(|&(m, lo, hi)| {
            let c = (mask & m).count_ones();
            c >= lo && c <= hi
        })
    }
}

fn estimate_selectivity(p: &Preview, all: &BTreeMap<i64, Draw>) -> Selectivity {
    let draws: Vec<&Draw> = all.values().collect();
    let total = draws.len();
    let start = total.saturating_sub(500);
    let mut recent_checked = 0usize;
    let mut recent_matched = 0usize;
    // Check structural filters (excluding hot/neutral/cold/fixed/excluded/cycle) on recent real draws
    // + MCH against previous draws
    let masks: Vec<u32> = draws
        .iter()
        .map(|d| d.numbers.iter().fold(0u32, |m, &n| m | (1u32 << (n - 1))))
        .collect();
    for i in start..total {
        recent_checked += 1;
        let prev = if i > 0 && draws[i - 1].contest + 1 == draws[i].contest {
            Some(draws[i - 1])
        } else {
            None
        };
        let ind = analytics::indicators(draws[i], prev);
        let bounds_ok = p.rules.bounds.iter().all(|(k, b)| {
            let v = match k.as_str() {
                "evens" => Some(ind.evens),
                "odds" => Some(ind.odds),
                "primes" => Some(ind.primes),
                "frame" => Some(ind.frame),
                "core" => Some(ind.core),
                "fibonacci" => Some(ind.fibonacci),
                "multiples3" => Some(ind.multiples3),
                "sum" => Some(ind.sum),
                "amplitude" => Some(ind.amplitude),
                "longest_run" => Some(ind.longest_run),
                "consecutive_pairs" => Some(ind.consecutive_pairs),
                "repeated" => ind.repeated,
                _ => {
                    if let Some(r) = k.strip_prefix("row").and_then(|s| s.parse::<usize>().ok()) {
                        Some(ind.rows[r - 1])
                    } else {
                        k.strip_prefix("column")
                            .and_then(|s| s.parse::<usize>().ok())
                            .map(|c| ind.columns[c - 1])
                    }
                }
            };
            v.is_none_or(|val| val >= b.min && val <= b.max)
        });
        if !bounds_ok {
            continue;
        }
        let m = masks[i];
        let mch_ok = !masks[..i]
            .iter()
            .any(|&pm| (m & pm).count_ones() > u32::from(p.rules.max_historical_overlap));
        if mch_ok {
            recent_matched += 1;
        }
    }
    // Fast Monte Carlo on actual valid search space (5,000 samples)
    let pool: Vec<u8> = (1..=25)
        .filter(|n| !p.rules.excluded.contains(n) && !p.rules.fixed.contains(n))
        .collect();
    let slots = usize::from(p.rules.numbers_per_game).saturating_sub(p.rules.fixed.len());
    let space = choose(pool.len(), slots);
    let fast = FastFilter::from_preview(p);
    let rev_history: Vec<u32> = p.history_draws.iter().rev().map(|&(_, m)| m).collect();
    let sample_n = space.min(5_000);
    let mut passed = 0usize;
    if sample_n > 0 {
        let mut rank = seed(&p.seed) as usize % space;
        let mut step = ((seed(&p.seed) >> 32) as usize % space).max(1);
        while gcd(step, space) != 1 {
            step += 1;
        }
        for _ in 0..sample_n {
            let mut ns = p.rules.fixed.clone();
            ns.extend(unrank(&pool, rank, slots));
            rank = (rank + step) % space;
            let mask = ns.iter().fold(0u32, |m, &n| m | (1u32 << (n - 1)));
            if !fast.matches_mask(mask) {
                continue;
            }
            if fast.need_full_eval {
                ns.sort_unstable();
                let g = evaluate(&ns, p);
                if !p.rules.bounds.iter().all(|(k, b)| {
                    let v = value(&g, k);
                    v >= b.min && v <= b.max
                }) {
                    continue;
                }
            }
            if p.rules.numbers_per_game == 15
                && rev_history
                    .iter()
                    .any(|&hm| (mask & hm).count_ones() > u32::from(p.rules.max_historical_overlap))
            {
                continue;
            }
            passed += 1;
        }
    }
    let recent_pct = if recent_checked > 0 {
        recent_matched as f64 * 100.0 / recent_checked as f64
    } else {
        0.0
    };
    let estimated_space_pct = if sample_n > 0 {
        passed as f64 * 100.0 / sample_n as f64
    } else {
        0.0
    };
    let warning = if estimated_space_pct < 1.0 || recent_pct < 2.0 {
        Some(format!(
            "Filtros muito restritivos: aderência estimada de {:.2}% no espaço de busca e {:.1}% nos últimos {} sorteios reais. A geração pode demorar ou entregar menos jogos que o solicitado.",
            estimated_space_pct, recent_pct, recent_checked
        ))
    } else {
        None
    };
    Selectivity {
        recent_checked,
        recent_matched,
        recent_pct,
        estimated_space_pct,
        warning,
    }
}

fn match_user_bets(mask: u32, user_bets: &[(i64, u32, Option<i64>)]) -> Option<BetHistoryMatch> {
    if user_bets.is_empty() {
        return None;
    }
    let mut out = BetHistoryMatch::default();
    for &(contest, bet_mask, hits) in user_bets {
        let ov = (mask & bet_mask).count_ones() as u8;
        if bet_mask == mask {
            out.exact_times += 1;
            if out.exact_contests.len() < 5 {
                out.exact_contests.push(contest);
            }
            if let Some(h) = hits {
                out.exact_best_hits = Some(out.exact_best_hits.map_or(h, |best| best.max(h)));
            }
        }
        if ov > out.max_overlap {
            out.max_overlap = ov;
            out.max_overlap_contest = Some(contest);
        }
        if hits.is_none() && ov > out.pending_overlap {
            out.pending_overlap = ov;
            out.pending_contest = Some(contest);
        }
    }
    Some(out)
}

fn compute_batch_stats(games: &[Game], has_user_bets: bool) -> Option<BatchStats> {
    if games.is_empty() {
        return None;
    }
    let masks: Vec<u32> = games
        .iter()
        .map(|g| g.numbers.iter().fold(0u32, |m, &n| m | (1u32 << (n - 1))))
        .collect();
    let mut number_counts = [0usize; 25];
    for g in games {
        for &n in &g.numbers {
            number_counts[usize::from(n - 1)] += 1;
        }
    }
    let covered_numbers = number_counts.iter().filter(|&&c| c > 0).count();
    let mut sum_ov = 0usize;
    let mut max_ov = 0u8;
    let mut high_pairs = 0usize;
    let mut total_pairs = 0usize;
    // Cap pairwise check for huge batches (> 500) to keep O(1) latency
    let limit = masks.len().min(500);
    for i in 0..limit {
        for j in (i + 1)..limit {
            let ov = (masks[i] & masks[j]).count_ones() as u8;
            sum_ov += usize::from(ov);
            max_ov = max_ov.max(ov);
            if ov >= 12 {
                high_pairs += 1;
            }
            total_pairs += 1;
        }
    }
    let avg_overlap = if total_pairs > 0 {
        sum_ov as f64 / total_pairs as f64
    } else {
        0.0
    };
    let novel_games = games
        .iter()
        .filter(|g| {
            g.user_bet_history
                .as_ref()
                .is_none_or(|h| h.exact_times == 0)
        })
        .count();
    let exact_repeated_games = games.len().saturating_sub(novel_games);
    let pending_high_overlap_games = games
        .iter()
        .filter(|g| {
            g.user_bet_history
                .as_ref()
                .is_some_and(|h| h.pending_overlap >= 13)
        })
        .count();
    Some(BatchStats {
        avg_overlap,
        max_overlap: max_ov,
        high_overlap_pairs: high_pairs,
        total_pairs,
        covered_numbers,
        number_counts,
        has_user_bets,
        novel_games,
        exact_repeated_games,
        pending_high_overlap_games,
    })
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
            "multiples3" => n % 3 == 0,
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
        "multiples3",
        "hot",
        "neutral",
        "cold",
        "repeated",
    ]
    .contains(&key);
    supported.then_some(values)
}

fn indicators_for_slice(contest: i64, numbers: &[u8], previous: Option<&Draw>) -> DrawIndicators {
    let mut arr15 = [0u8; 15];
    for (slot, &n) in arr15.iter_mut().zip(numbers.iter()) {
        *slot = n;
    }
    let mut item = DrawIndicators {
        contest,
        numbers: arr15,
        evens: 0,
        odds: 0,
        primes: 0,
        frame: 0,
        core: 0,
        fibonacci: 0,
        multiples3: 0,
        sum: 0,
        amplitude: numbers
            .last()
            .zip(numbers.first())
            .map_or(0, |(hi, lo)| u16::from(hi.saturating_sub(*lo))),
        max_gap: 0,
        longest_run: 1,
        consecutive_pairs: 0,
        repeated: previous.map(|p| numbers.iter().filter(|n| p.numbers.contains(n)).count() as u16),
        rows: [0; 5],
        columns: [0; 5],
        quadrants: [0; 4],
        diagonals: [0; 2],
        endings: [0; 10],
    };
    for &n in numbers {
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
    let total = numbers.len() as u16;
    item.odds = total.saturating_sub(item.evens);
    item.core = total.saturating_sub(item.frame);
    let mut run = 1;
    for pair in numbers.windows(2) {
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

fn evaluate(numbers: &[u8], p: &Preview) -> Game {
    let contest = p.reference.as_ref().map_or(1, |d| d.contest + 1);
    let indicators = indicators_for_slice(contest, numbers, p.reference.as_ref());
    let count = |key: &str| {
        numbers
            .iter()
            .filter(|n| p.classes[(**n - 1) as usize] == key)
            .count() as u16
    };
    Game {
        numbers: numbers.to_vec(),
        indicators,
        hot: count("hot"),
        neutral: count("neutral"),
        cold: count("cold"),
        historical_overlap: 0,
        historical_overlap_contest: None,
        historical_overlap_numbers: vec![],
        user_bet_history: None,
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
        "multiples3" => x.multiples3,
        "sum" => x.sum,
        "amplitude" => x.amplitude,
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
    let user_bets: Vec<(i64, u32, Option<i64>)> =
        sqlx::query("SELECT contest, mask, hits FROM bets ORDER BY contest DESC")
            .fetch_all(&e.storage.pool)
            .await
            .unwrap_or_default()
            .into_iter()
            .filter_map(|row| {
                let contest: i64 = row.try_get("contest").ok()?;
                let mask: i64 = row.try_get("mask").ok()?;
                let hits: Option<i64> = row.try_get("hits").ok()?;
                Some((contest, mask as u32, hits))
            })
            .collect();
    let mut user_bet_masks: Vec<u32> = user_bets.iter().map(|&(_, m, _)| m).collect();
    user_bet_masks.sort_unstable();
    user_bet_masks.dedup();
    let has_user_bets = !user_bets.is_empty();
    let mut s = e.slot.lock().unwrap();
    if s.run.as_ref().is_some_and(|r| r.state == "running") {
        return Err(fail(
            StatusCode::CONFLICT,
            "Já existe uma geração em andamento.",
        ));
    }
    let (p, prior_checked, batch_number) = if c.next_batch {
        let prev_run = s
            .run
            .as_ref()
            .filter(|r| r.preview.id == c.id)
            .ok_or_else(|| {
                fail(
                    StatusCode::CONFLICT,
                    "Nenhum lote anterior encontrado para continuar.",
                )
            })?;
        if !prev_run.can_next_batch || prev_run.total_checked >= prev_run.space {
            return Err(fail(
                StatusCode::CONFLICT,
                "Não há mais candidatos disponíveis para um novo lote com estas regras.",
            ));
        }
        (
            prev_run.preview.clone(),
            prev_run.total_checked,
            prev_run.batch_number + 1,
        )
    } else {
        let p = s.preview.clone().filter(|p| p.id == c.id).ok_or_else(|| {
            fail(
                StatusCode::CONFLICT,
                "Revise o texto novamente; a revisão expirou.",
            )
        })?;
        (p, 0usize, 1usize)
    };
    if !p.issues.is_empty() || p.revision != revision {
        return Err(fail(
            StatusCode::CONFLICT,
            "Corrija as regras ou revise novamente após atualizar o histórico.",
        ));
    }
    let pool: Vec<u8> = (1..=25)
        .filter(|n| !p.rules.excluded.contains(n) && !p.rules.fixed.contains(n))
        .collect();
    let slots = usize::from(p.rules.numbers_per_game) - p.rules.fixed.len();
    let space = choose(pool.len(), slots);
    if prior_checked >= space {
        return Err(fail(
            StatusCode::CONFLICT,
            "Universo disponível esgotado; não é possível gerar outro lote.",
        ));
    }
    let id = uuid::Uuid::new_v4().to_string();
    s.stop = Arc::default();
    let stop = s.stop.clone();
    s.run = Some(Run {
        id: id.clone(),
        state: "running".into(),
        preview: p.clone(),
        checked: 0,
        total_checked: prior_checked,
        batch_number,
        can_next_batch: false,
        space,
        games: vec![],
        batch_stats: None,
        message: "Gerando jogos…".into(),
    });
    drop(s);
    tokio::task::spawn_blocking(move || {
        let started = Instant::now();
        let hash = seed(&p.seed);
        let start_rank = hash as usize % space;
        let mut step = ((hash >> 32) as usize % space).max(1);
        while gcd(step, space) != 1 {
            step += 1
        }
        let mut rank = ((start_rank as u128 + (prior_checked as u128) * (step as u128))
            % (space as u128)) as usize;
        let fast = FastFilter::from_preview(&p);
        let fixed_mask = p
            .rules
            .fixed
            .iter()
            .fold(0u32, |m, &n| m | (1u32 << (n - 1)));
        let rev_history: Vec<(i64, u32)> = p.history_draws.iter().rev().copied().collect();
        let enforce_mch = p.rules.numbers_per_game == 15;
        let mut accepted_masks: Vec<u32> = Vec::with_capacity(p.rules.quantity);
        let mut checked = 0;
        let mut games = Vec::with_capacity(p.rules.quantity);
        let mut reason = "Universo disponível esgotado; as regras não permitem mais jogos.";
        while prior_checked + checked < space {
            if stop.load(Ordering::Relaxed) {
                reason = "Geração cancelada; jogos já encontrados preservados.";
                break;
            }
            if started.elapsed() >= Duration::from_secs(30) {
                reason = "Limite de 30 segundos atingido; jogos parciais preservados.";
                break;
            }
            let picked = unrank(&pool, rank, slots);
            checked += 1;
            rank = (rank + step) % space;
            let mask = picked
                .iter()
                .fold(fixed_mask, |m, &n| m | (1u32 << (n - 1)));
            // Fast bitmask rejection before building DrawIndicators
            if !fast.matches_mask(mask) {
                if checked % 4096 == 0
                    && let Some(r) = e.slot.lock().unwrap().run.as_mut()
                {
                    r.checked = checked;
                }
                continue;
            }
            if let Some(max_int) = p.rules.max_internal_overlap
                && accepted_masks
                    .iter()
                    .any(|&am| (mask & am).count_ones() > u32::from(max_int))
            {
                if checked % 4096 == 0
                    && let Some(r) = e.slot.lock().unwrap().run.as_mut()
                {
                    r.checked = checked;
                }
                continue;
            }
            if let Some(max_pers) = p.rules.max_personal_overlap
                && user_bet_masks
                    .iter()
                    .any(|&bm| (mask & bm).count_ones() > u32::from(max_pers))
            {
                if checked % 4096 == 0
                    && let Some(r) = e.slot.lock().unwrap().run.as_mut()
                {
                    r.checked = checked;
                }
                continue;
            }
            let mut ns = p.rules.fixed.clone();
            ns.extend(picked);
            ns.sort_unstable();
            let mut g = evaluate(&ns, &p);
            if !fast.need_full_eval
                || p.rules.bounds.iter().all(|(k, b)| {
                    let v = value(&g, k);
                    v >= b.min && v <= b.max
                })
            {
                let mut maximum = 0u8;
                let mut best_contest = None;
                let mut best_mask = 0u32;
                for &(contest, historical) in &rev_history {
                    let overlap = (mask & historical).count_ones() as u8;
                    if overlap > maximum {
                        maximum = overlap;
                        best_contest = Some(contest);
                        best_mask = historical;
                        if enforce_mch && maximum > p.rules.max_historical_overlap {
                            break;
                        }
                    }
                }
                if enforce_mch && maximum > p.rules.max_historical_overlap {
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
                g.user_bet_history = match_user_bets(mask, &user_bets);
                accepted_masks.push(mask);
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
            r.total_checked = prior_checked + checked;
            r.batch_number = batch_number;
            let was_stopped = stop.load(Ordering::Relaxed);
            r.can_next_batch =
                !was_stopped && games.len() == p.rules.quantity && r.total_checked < space;
            r.state = if was_stopped {
                "cancelled"
            } else if games.len() == p.rules.quantity {
                "completed"
            } else {
                "partial"
            }
            .into();
            games.sort_unstable_by(|a, b| a.numbers.cmp(&b.numbers));
            r.batch_stats = compute_batch_stats(&games, has_user_bets);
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
    let cycle_missing = a
        .cycles
        .current
        .as_ref()
        .map(|c| c.missing.clone())
        .unwrap_or_default();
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
        cycle_missing,
        selectivity: None,
        estimated_total_cost_cents: 0,
        personal_bets_count: 0,
    };
    let fast = FastFilter::from_preview(&p);
    let fixed_mask = rules.fixed.iter().fold(0u32, |m, &n| m | (1u32 << (n - 1)));
    let rev_history: Vec<u32> = p.history_draws.iter().rev().map(|&(_, m)| m).collect();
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
    let mut accepted_masks: Vec<u32> = Vec::with_capacity(rules.quantity);
    while checked < budget && games.len() < rules.quantity {
        if stop.load(Ordering::Relaxed) || Instant::now() >= deadline {
            return Err("Execução interrompida; alvo em processamento descartado.".into());
        }
        let picked = unrank(&pool, rank, slots);
        checked += 1;
        rank = (rank + step) % space;
        let mask = picked
            .iter()
            .fold(fixed_mask, |m, &n| m | (1u32 << (n - 1)));
        if !fast.matches_mask(mask) {
            continue;
        }
        if let Some(max_int) = rules.max_internal_overlap
            && accepted_masks
                .iter()
                .any(|&am| (mask & am).count_ones() > u32::from(max_int))
        {
            continue;
        }
        if rev_history
            .iter()
            .any(|&m| (mask & m).count_ones() > u32::from(rules.max_historical_overlap))
        {
            continue;
        }
        let mut numbers = rules.fixed.clone();
        numbers.extend(picked);
        numbers.sort_unstable();
        if fast.need_full_eval {
            let g = evaluate(&numbers, &p);
            if !rules.bounds.iter().all(|(k, b)| {
                let v = value(&g, k);
                v >= b.min && v <= b.max
            }) {
                continue;
            }
        }
        accepted_masks.push(mask);
        games.push(numbers.try_into().unwrap());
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
