use crate::{
    analytics::{self, WindowQuery},
    domain::Draw,
    generation::{self, Rules, Trial, TrialRequest},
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
const ALGORITHM: &str = "walk-forward-v1";
#[derive(Clone, Serialize)]
struct Review {
    id: String,
    text: String,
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
}
#[derive(Deserialize)]
struct Input {
    text: String,
    seed: Option<String>,
    from: i64,
    to: i64,
}
#[derive(Deserialize)]
struct Confirm {
    id: String,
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
        .with_state::<crate::jobs::Jobs>(Engine {
            storage,
            slot: Arc::default(),
        })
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
        || input.to - input.from >= 100
    {
        return Err(fail(
            StatusCode::BAD_REQUEST,
            "Use intervalo de até 100 concursos, texto até 4.000 caracteres e semente até 100.",
        ));
    }
    let (rules, training, mut issues) = generation::parse(&input.text);
    if rules.quantity > 1000 {
        issues.push("Simulação inicial permite até 1.000 jogos por concurso.".into())
    }
    if training.window.as_deref() == Some("range") && training.to.is_some_and(|n| n >= input.from) {
        issues.push("O intervalo fixo de treinamento deve terminar antes do primeiro alvo.".into())
    }
    let (revision, history) = e.storage.snapshot().await.map_err(|_| {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Falha ao consultar SQLite.",
        )
    })?;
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
        baseline_algorithm: "splitmix64-rejection-unrank-v1",
        history,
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
        rows: vec![],
        message: "Executando concursos em ordem cronológica…".into(),
    });
    drop(s);
    tokio::task::spawn_blocking(move || {
        let deadline = Instant::now() + Duration::from_secs(30);
        for target in review
            .history
            .range(review.from..=review.to)
            .map(|(_, d)| d)
        {
            if stop.load(Ordering::Relaxed) || Instant::now() >= deadline {
                break;
            }
            let prefix = review
                .history
                .range(..target.contest)
                .map(|(n, d)| (*n, d.clone()))
                .collect();
            let strategy_seed = format!("{}|target:{}|strategy", review.seed, target.contest);
            let baseline_seed = format!("{}|target:{}|baseline", review.seed, target.contest);
            let trial = generation::backtest_games(TrialRequest {
                history: &prefix,
                query: &review.training,
                rules: &review.rules,
                revision: review.revision,
                seed: &strategy_seed,
                target: target.contest,
                stop: &stop,
                deadline,
            });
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
            match trial {
                Err(message) => row.message = message,
                Ok(mut trial) => {
                    let count = trial.games.len();
                    let strategy = std::mem::take(&mut trial.games);
                    let random = baseline(count, &row.baseline_seed);
                    let (a, ab) = tickets(strategy, target);
                    let (b, bb) = tickets(random, target);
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
            r.message=if r.state=="cancelled"{"Cancelado. Concursos já comparados foram preservados."}else if r.processed<r.total{"Limite global de 30 segundos atingido. Alvo incompleto descartado."}else if partial{"Concluído com alvos ausentes, ignorados ou quantidade parcial de jogos; confira os motivos."}else{"Comparação concluída para todos os concursos."}.into();
        }
    });
    Ok(Json(serde_json::json!({"id":id})))
}
