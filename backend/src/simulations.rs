use crate::{
    analytics::{self, WindowQuery},
    domain::Draw,
    generation::{self, Rules, Trial, TrialRequest},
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
const ALGORITHM: &str = "walk-forward-v2";
#[derive(Clone, Serialize)]
struct Review {
    id: String,
    text: String,
    mode: String,
    seed: String,
    from: i64,
    to: i64,
    revision: i64,
    rules: Rules,
    training: WindowQuery,
    targets: usize,
    missing_targets: usize,
    issues: Vec<String>,
    algorithm: &'static str,
    baseline_algorithm: &'static str,
    #[serde(skip)]
    history: BTreeMap<i64, Draw>,
    #[serde(skip)]
    base_price_cents: i64,
}
#[derive(Deserialize)]
struct Input {
    text: String,
    seed: Option<String>,
    from: i64,
    to: i64,
    mode: Option<String>,
}
#[derive(Deserialize)]
struct Confirm {
    id: String,
}
#[derive(Deserialize)]
struct SaveSimInput {
    name: String,
}
#[derive(Serialize)]
struct SavedSimulation {
    id: String,
    name: String,
    created_at: String,
    mode: String,
    from_contest: i64,
    to_contest: i64,
    revision: i64,
    text: String,
    total_games: usize,
    compared: usize,
    strategy: Vec<usize>,
    baseline: Vec<usize>,
    expected: Vec<f64>,
    paid_cents: i64,
    strategy_gain_cents: i64,
    baseline_gain_cents: i64,
}
#[derive(Clone, Serialize)]
struct Ticket {
    numbers: [u8; 15],
    hits: u8,
}
#[derive(Clone, Serialize)]
struct Target {
    contest: i64,
    draw_date: Option<String>,
    numbers: [u8; 15],
    state: String,
    message: String,
    strategy_seed: String,
    baseline_seed: String,
    training: Option<Trial>,
    count: usize,
    strategy: [usize; 16],
    baseline: [usize; 16],
    #[serde(skip)]
    strategy_games: Vec<Ticket>,
    #[serde(skip)]
    baseline_games: Vec<Ticket>,
}
#[derive(Clone, Serialize)]
struct Run {
    id: String,
    state: String,
    review: Review,
    processed: usize,
    total: usize,
    compared: usize,
    skipped: usize,
    total_games: usize,
    strategy: [usize; 16],
    baseline: [usize; 16],
    expected: [f64; 16],
    paid_cents: i64,
    strategy_gain_cents: i64,
    baseline_gain_cents: i64,
    expected_gain_cents: i64,
    rows: Vec<Target>,
    message: String,
}
#[derive(Default)]
struct Slot {
    review: Option<Review>,
    run: Option<Run>,
    stop: Arc<AtomicBool>,
}
#[derive(Clone)]
struct Engine {
    storage: Storage,
    slot: Arc<Mutex<Slot>>,
}
type Failure = (StatusCode, Json<serde_json::Value>);
fn fail(code: StatusCode, message: impl Into<String>) -> Failure {
    (code, Json(serde_json::json!({"message":message.into()})))
}
pub fn router(storage: Storage) -> Router<crate::jobs::Jobs> {
    Router::new()
        .route("/simulations/preview", post(preview))
        .route("/simulations", get(current).post(start))
        .route("/simulations/cancel", post(cancel))
        .route("/simulations/export", get(export))
        .route("/simulations/saved", get(list_saved).post(save_current))
        .route("/simulations/saved/{id}/delete", post(delete_saved))
        .with_state::<crate::jobs::Jobs>(Engine {
            storage,
            slot: Arc::default(),
        })
}
fn bin_gain_cents(bins: &[usize; 16], base15: i64, target: &Draw) -> i64 {
    let p11 = target
        .prize_tiers
        .iter()
        .find(|t| t.hits == 11)
        .map(|t| t.prize_cents)
        .unwrap_or(2 * base15);
    let p12 = target
        .prize_tiers
        .iter()
        .find(|t| t.hits == 12)
        .map(|t| t.prize_cents)
        .unwrap_or(4 * base15);
    let p13 = target
        .prize_tiers
        .iter()
        .find(|t| t.hits == 13)
        .map(|t| t.prize_cents)
        .unwrap_or(10 * base15);
    let p14 = target.prize_14_cents.unwrap_or(150_000);
    let p15 = target.prize_15_cents.unwrap_or(150_000_000);
    (bins[11] as i64) * p11
        + (bins[12] as i64) * p12
        + (bins[13] as i64) * p13
        + (bins[14] as i64) * p14
        + (bins[15] as i64) * p15
}
fn hyper_expected(total_games: usize) -> [f64; 16] {
    let mut out = [0.0; 16];
    for (k, slot) in out.iter_mut().enumerate() {
        *slot = analytics::hypergeometric_prob(25, 15, 15, k) * total_games as f64;
    }
    out
}
async fn preview(
    State(e): State<Engine>,
    Json(input): Json<Input>,
) -> Result<Json<Review>, Failure> {
    if input.text.len() > 4000
        || input.seed.as_ref().is_some_and(|s| s.len() > 100)
        || input.from < 1
        || input.to > 1_000_000
        || input.from > input.to
        || input.to - input.from >= 250
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Use intervalo de até 250 concursos, texto até 4.000 caracteres e semente até 100.",
        ));
    }
    let mode = match input.mode.as_deref() {
        Some("adaptive") => "adaptive".to_string(),
        _ => "fixed".to_string(),
    };
    let (rules, training, mut issues) = generation::parse(&input.text);
    if rules.quantity > 1000 {
        issues.push("Simulação permite até 1.000 jogos por concurso.".into())
    }
    if mode == "fixed"
        && training.window.as_deref() == Some("range")
        && training.to.is_some_and(|n| n >= input.from)
    {
        issues.push("O intervalo fixo de treinamento deve terminar antes do primeiro alvo.".into())
    }
    let (revision, history) = e.storage.snapshot().await.map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao consultar SQLite.",
        )
    })?;
    let base_price_cents: i64 = sqlx::query_scalar(
        "SELECT price_cents FROM bet_prices WHERE numbers_count = 15 AND effective_from <= date('now', '-3 hours') ORDER BY effective_from DESC LIMIT 1",
    )
    .fetch_optional(&e.storage.pool)
    .await
    .ok()
    .flatten()
    .unwrap_or(350);
    // Validate the grammar/window independently of all evaluation results.
    analytics::analyze(&BTreeMap::new(), &training, revision)
        .map_err(|m| fail(StatusCode::BAD_REQUEST, m))?;
    let targets = history.range(input.from..=input.to).count();
    let missing_targets = (input.to - input.from + 1) as usize - targets;
    if targets == 0 {
        issues.push("Nenhum concurso alvo disponível nesse intervalo.".into())
    }
    let review = Review {
        id: uuid::Uuid::new_v4().to_string(),
        text: input.text,
        mode,
        seed: input
            .seed
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| uuid::Uuid::new_v4().to_string()),
        from: input.from,
        to: input.to,
        revision,
        rules,
        training,
        targets,
        missing_targets,
        issues,
        algorithm: ALGORITHM,
        baseline_algorithm: "splitmix64-rejection-unrank-v1 + hypergeometric-exact",
        history,
        base_price_cents,
    };
    let mut s = e.slot.lock().unwrap();
    if s.run.as_ref().is_some_and(|r| r.state == "running") {
        return Err(fail(
            StatusCode::CONFLICT,
            "Aguarde ou cancele a simulação atual.",
        ));
    }
    s.review = Some(review.clone());
    Ok(Json(review))
}
async fn current(State(e): State<Engine>) -> Json<Option<Run>> {
    Json(e.slot.lock().unwrap().run.clone())
}
async fn cancel(State(e): State<Engine>) -> Json<serde_json::Value> {
    e.slot.lock().unwrap().stop.store(true, Ordering::Relaxed);
    Json(serde_json::json!({"ok":true}))
}
async fn export(State(e): State<Engine>) -> Result<Json<serde_json::Value>, Failure> {
    let s = e.slot.lock().unwrap();
    let r = s
        .run
        .as_ref()
        .filter(|r| r.state != "running")
        .ok_or_else(|| {
            fail(
                StatusCode::CONFLICT,
                "Aguarde terminar a execução para exportar.",
            )
        })?;
    let mut value = serde_json::to_value(r)
        .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "Falha ao exportar."))?;
    value["games"]=serde_json::json!(r.rows.iter().map(|t|serde_json::json!({"contest":t.contest,"strategy":t.strategy_games,"baseline":t.baseline_games})).collect::<Vec<_>>());
    Ok(Json(value))
}
fn next(random: &mut u64) -> u64 {
    *random = random.wrapping_add(0x9e3779b97f4a7c15);
    let mut z = *random;
    z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
    z ^ (z >> 31)
}
fn baseline(count: usize, seed: &str) -> Vec<[u8; 15]> {
    let mut random = generation::seed(seed);
    let space = generation::choose(25, 15) as u64;
    let threshold = space.wrapping_neg() % space;
    let mut used = BTreeSet::new();
    let mut games = Vec::with_capacity(count);
    let pool: Vec<u8> = (1..=25).collect();
    while games.len() < count {
        let value = next(&mut random);
        if value < threshold {
            continue;
        }
        let rank = (value % space) as usize;
        if used.insert(rank) {
            games.push(generation::unrank(&pool, rank, 15).try_into().unwrap());
        }
    }
    games
}
fn tickets(games: Vec<[u8; 15]>, target: &Draw) -> (Vec<Ticket>, [usize; 16]) {
    let mut bins = [0; 16];
    let items = games
        .into_iter()
        .map(|numbers| {
            let hits = numbers
                .iter()
                .filter(|n| target.numbers.contains(n))
                .count() as u8;
            bins[usize::from(hits)] += 1;
            Ticket { numbers, hits }
        })
        .collect();
    (items, bins)
}
async fn start(
    State(e): State<Engine>,
    Json(input): Json<Confirm>,
) -> Result<Json<serde_json::Value>, Failure> {
    let revision = e
        .storage
        .summary()
        .await
        .map_err(|_| {
            fail(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Falha ao conferir revisão.",
            )
        })?
        .revision;
    let mut s = e.slot.lock().unwrap();
    if s.run.as_ref().is_some_and(|r| r.state == "running") {
        return Err(fail(StatusCode::CONFLICT, "Simulação em andamento."));
    }
    let review = s
        .review
        .clone()
        .filter(|r| r.id == input.id)
        .ok_or_else(|| fail(StatusCode::CONFLICT, "Revise a simulação novamente."))?;
    if revision != review.revision || !review.issues.is_empty() {
        return Err(fail(
            StatusCode::CONFLICT,
            "Corrija a revisão ou revise novamente após atualizar os dados.",
        ));
    }
    let id = uuid::Uuid::new_v4().to_string();
    s.stop = Arc::default();
    let stop = s.stop.clone();
    s.run = Some(Run {
        id: id.clone(),
        state: "running".into(),
        review: review.clone(),
        processed: 0,
        total: review.targets,
        compared: 0,
        skipped: 0,
        total_games: 0,
        strategy: [0; 16],
        baseline: [0; 16],
        expected: [0.0; 16],
        paid_cents: 0,
        strategy_gain_cents: 0,
        baseline_gain_cents: 0,
        expected_gain_cents: 0,
        rows: vec![],
        message: "Executando concursos em ordem cronológica…".into(),
    });
    drop(s);
    tokio::task::spawn_blocking(move || {
        let deadline = Instant::now() + Duration::from_secs(45);
        for target in review
            .history
            .range(review.from..=review.to)
            .map(|(_, d)| d)
        {
            if stop.load(Ordering::Relaxed) || Instant::now() >= deadline {
                break;
            }
            let prefix: BTreeMap<i64, Draw> = review
                .history
                .range(..target.contest)
                .map(|(n, d)| (*n, d.clone()))
                .collect();
            let strategy_seed = format!("{}|target:{}|strategy", review.seed, target.contest);
            let baseline_seed = format!("{}|target:{}|baseline", review.seed, target.contest);
            let adaptive_rules = if review.mode == "adaptive" {
                let win_n = review.training.count.unwrap_or(30).clamp(5, 1_000_000);
                generation::synthesize_profile(&prefix, win_n, review.revision).map(|prof| {
                    let mut r = review.rules.clone();
                    r.bounds = prof.bounds;
                    r
                })
            } else {
                Ok(review.rules.clone())
            };
            let trial = match adaptive_rules {
                Err(m) => Err(m),
                Ok(eff_rules) => generation::backtest_games(TrialRequest {
                    history: &prefix,
                    query: &review.training,
                    rules: &eff_rules,
                    revision: review.revision,
                    seed: &strategy_seed,
                    target: target.contest,
                    stop: &stop,
                    deadline,
                }),
            };
            if stop.load(Ordering::Relaxed) || Instant::now() >= deadline {
                break;
            }
            let mut row = Target {
                contest: target.contest,
                draw_date: target.draw_date.clone(),
                numbers: target.numbers,
                state: "skipped".into(),
                message: String::new(),
                strategy_seed,
                baseline_seed,
                training: None,
                count: 0,
                strategy: [0; 16],
                baseline: [0; 16],
                strategy_games: vec![],
                baseline_games: vec![],
            };
            let mut s_gain = 0i64;
            let mut b_gain = 0i64;
            match trial {
                Err(message) => row.message = message,
                Ok(mut trial) => {
                    let count = trial.games.len();
                    let strategy = std::mem::take(&mut trial.games);
                    let random = baseline(count, &row.baseline_seed);
                    let (a, ab) = tickets(strategy, target);
                    let (b, bb) = tickets(random, target);
                    s_gain = bin_gain_cents(&ab, review.base_price_cents, target);
                    b_gain = bin_gain_cents(&bb, review.base_price_cents, target);
                    row.state = if count == review.rules.quantity {
                        "completed"
                    } else if count == 0 {
                        "skipped"
                    } else {
                        "partial"
                    }
                    .into();
                    row.message = trial.reason.clone();
                    row.training = Some(trial);
                    row.count = count;
                    row.strategy_games = a;
                    row.baseline_games = b;
                    row.strategy = ab;
                    row.baseline = bb;
                }
            }
            if stop.load(Ordering::Relaxed) || Instant::now() >= deadline {
                break;
            }
            let mut slot = e.slot.lock().unwrap();
            if let Some(r) = slot.run.as_mut() {
                r.processed += 1;
                if row.count > 0 {
                    r.compared += 1
                } else {
                    r.skipped += 1
                }
                r.total_games += row.count;
                r.paid_cents += (row.count as i64) * review.base_price_cents;
                r.strategy_gain_cents += s_gain;
                r.baseline_gain_cents += b_gain;
                r.expected = hyper_expected(r.total_games);
                r.expected_gain_cents = (r.expected[11] * (2 * review.base_price_cents) as f64
                    + r.expected[12] * (4 * review.base_price_cents) as f64
                    + r.expected[13] * (10 * review.base_price_cents) as f64
                    + r.expected[14] * 150_000.0
                    + r.expected[15] * 150_000_000.0)
                    .round() as i64;
                for k in 0..16 {
                    r.strategy[k] += row.strategy[k];
                    r.baseline[k] += row.baseline[k];
                }
                r.rows.push(row);
            }
        }
        let mut s = e.slot.lock().unwrap();
        if let Some(r) = s.run.as_mut() {
            let partial = r.rows.iter().any(|t| t.state != "completed")
                || r.processed < r.total
                || review.missing_targets > 0;
            r.state = if stop.load(Ordering::Relaxed) {
                "cancelled"
            } else if partial {
                "partial"
            } else {
                "completed"
            }
            .into();
            r.message=if r.state=="cancelled"{"Cancelado. Concursos já comparados foram preservados."}else if r.processed<r.total{"Limite global de 45 segundos atingido. Alvo incompleto descartado."}else if partial{"Concluído com alvos ausentes, ignorados ou quantidade parcial de jogos; confira os motivos."}else{"Comparação concluída para todos os concursos."}.into();
        }
    });
    Ok(Json(serde_json::json!({"id":id})))
}

async fn list_saved(State(e): State<Engine>) -> Result<Json<Vec<SavedSimulation>>, Failure> {
    let rows = sqlx::query(
        "SELECT id, name, created_at, mode, from_contest, to_contest, revision, text, total_games, compared, strategy_json, baseline_json, expected_json, paid_cents, strategy_gain_cents, baseline_gain_cents
         FROM saved_simulations ORDER BY created_at DESC LIMIT 50",
    )
    .fetch_all(&e.storage.pool)
    .await
    .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "Falha ao listar simulações salvas."))?;
    let mut out = Vec::with_capacity(rows.len());
    for row in rows {
        out.push(SavedSimulation {
            id: row.try_get("id").unwrap_or_default(),
            name: row.try_get("name").unwrap_or_default(),
            created_at: row.try_get("created_at").unwrap_or_default(),
            mode: row.try_get("mode").unwrap_or_default(),
            from_contest: row.try_get("from_contest").unwrap_or(0),
            to_contest: row.try_get("to_contest").unwrap_or(0),
            revision: row.try_get("revision").unwrap_or(0),
            text: row.try_get("text").unwrap_or_default(),
            total_games: row.try_get::<i64, _>("total_games").unwrap_or(0).max(0) as usize,
            compared: row.try_get::<i64, _>("compared").unwrap_or(0).max(0) as usize,
            strategy: serde_json::from_str(
                &row.try_get::<String, _>("strategy_json")
                    .unwrap_or_default(),
            )
            .unwrap_or_default(),
            baseline: serde_json::from_str(
                &row.try_get::<String, _>("baseline_json")
                    .unwrap_or_default(),
            )
            .unwrap_or_default(),
            expected: serde_json::from_str(
                &row.try_get::<String, _>("expected_json")
                    .unwrap_or_default(),
            )
            .unwrap_or_default(),
            paid_cents: row.try_get("paid_cents").unwrap_or(0),
            strategy_gain_cents: row.try_get("strategy_gain_cents").unwrap_or(0),
            baseline_gain_cents: row.try_get("baseline_gain_cents").unwrap_or(0),
        });
    }
    Ok(Json(out))
}

async fn save_current(
    State(e): State<Engine>,
    Json(input): Json<SaveSimInput>,
) -> Result<Json<serde_json::Value>, Failure> {
    let name = input.name.trim();
    if name.is_empty() || name.len() > 80 {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Informe um nome de até 80 caracteres para salvar a simulação.",
        ));
    }
    let run = e
        .slot
        .lock()
        .unwrap()
        .run
        .clone()
        .filter(|r| r.state != "running")
        .ok_or_else(|| {
            fail(
                StatusCode::CONFLICT,
                "Conclua uma simulação antes de salvá-la.",
            )
        })?;
    let id = uuid::Uuid::new_v4().to_string();
    sqlx::query(
        "INSERT INTO saved_simulations(id, name, mode, from_contest, to_contest, revision, text, total_games, compared, strategy_json, baseline_json, expected_json, paid_cents, strategy_gain_cents, baseline_gain_cents)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(name)
    .bind(&run.review.mode)
    .bind(run.review.from)
    .bind(run.review.to)
    .bind(run.review.revision)
    .bind(&run.review.text)
    .bind(run.total_games as i64)
    .bind(run.compared as i64)
    .bind(serde_json::to_string(&run.strategy).unwrap_or_default())
    .bind(serde_json::to_string(&run.baseline).unwrap_or_default())
    .bind(serde_json::to_string(&run.expected).unwrap_or_default())
    .bind(run.paid_cents)
    .bind(run.strategy_gain_cents)
    .bind(run.baseline_gain_cents)
    .execute(&e.storage.pool)
    .await
    .map_err(|_| fail(StatusCode::INTERNAL_SERVER_ERROR, "Falha ao salvar simulação."))?;
    Ok(Json(serde_json::json!({ "id": id, "saved": true })))
}

async fn delete_saved(
    State(e): State<Engine>,
    Path(id): Path<String>,
) -> Result<Json<serde_json::Value>, Failure> {
    let res = sqlx::query("DELETE FROM saved_simulations WHERE id = ?")
        .bind(&id)
        .execute(&e.storage.pool)
        .await
        .map_err(|_| {
            fail(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Falha ao excluir simulação.",
            )
        })?;
    Ok(Json(
        serde_json::json!({ "deleted": res.rows_affected() > 0 }),
    ))
}
