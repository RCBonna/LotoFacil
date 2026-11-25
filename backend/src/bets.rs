use crate::{
    ApiResult, db_error, error,
    jobs::Jobs,
    source::{Caixa, NextContest},
};
use axum::{
    Json, Router,
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::{Row, SqliteConnection};
use std::collections::{BTreeMap, BTreeSet};

fn result_mask() -> String {
    (1..=15)
        .map(|i| format!("(1 << (r.n{i:02}-1))"))
        .collect::<Vec<_>>()
        .join(" | ")
}
pub async fn settle(connection: &mut SqliteConnection) -> Result<usize, sqlx::Error> {
    let query = format!(
        "SELECT b.id,b.mask,({}) result_mask FROM bets b JOIN results r ON r.contest=b.contest WHERE b.hits IS NULL",
        result_mask()
    );
    let rows = sqlx::query(&query).fetch_all(&mut *connection).await?;
    for row in &rows {
        let hits =
            (row.try_get::<i64, _>("mask")? & row.try_get::<i64, _>("result_mask")?).count_ones();
        sqlx::query("UPDATE bets SET hits=?,checked_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id=? AND hits IS NULL")
            .bind(i64::from(hits)).bind(row.try_get::<String,_>("id")?).execute(&mut *connection).await?;
    }
    Ok(rows.len())
}
pub fn router() -> Router<Jobs> {
    Router::new()
        .route("/bets", get(list).post(save))
        .route("/bets/next", get(next))
        .route("/bets/contest/{contest}", get(contest_info))
        .route("/bets/prices", get(list_prices).post(save_prices))
        .route("/bets/history", post(history))
        .route("/bets/delete", post(delete_bets))
        .route("/bets/{id}/delete", post(delete_bet))
        .route("/bets/{id}/prize", post(update_prize))
}

#[derive(Deserialize)]
struct DeleteBatch {
    ids: Vec<String>,
}

async fn delete_bets(State(jobs): State<Jobs>, Json(input): Json<DeleteBatch>) -> ApiResult<Value> {
    if input.ids.is_empty()
        || input.ids.len() > 1_000
        || input
            .ids
            .iter()
            .any(|id| id.trim().is_empty() || id.len() > 100)
    {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_BET_IDS",
            "Selecione entre 1 e 1.000 apostas válidas para excluir.",
        ));
    }
    let mut tx = jobs.storage.pool.begin().await.map_err(db_error)?;
    let mut deleted = 0u64;
    for id in &input.ids {
        let result = sqlx::query("DELETE FROM bets WHERE id=?")
            .bind(id)
            .execute(&mut *tx)
            .await
            .map_err(db_error)?;
        deleted += result.rows_affected();
    }
    tx.commit().await.map_err(db_error)?;
    Ok(Json(json!({"deleted": deleted})))
}

#[derive(Deserialize)]
struct HistoryRequest {
    ids: Vec<String>,
}

async fn history(State(jobs): State<Jobs>, Json(input): Json<HistoryRequest>) -> ApiResult<Value> {
    if input.ids.is_empty()
        || input.ids.len() > 1_000
        || input
            .ids
            .iter()
            .any(|id| id.trim().is_empty() || id.len() > 100)
    {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_BET_IDS",
            "Selecione entre 1 e 1.000 apostas válidas para consultar o histórico.",
        ));
    }
    let selected_ids: BTreeSet<String> = input.ids.iter().cloned().collect();
    let mut tx = jobs.storage.pool.begin().await.map_err(db_error)?;

    let id_placeholders = vec!["?"; input.ids.len()].join(",");
    let mask_sql = format!("SELECT DISTINCT mask FROM bets WHERE id IN ({id_placeholders})");
    let mut mask_query = sqlx::query(&mask_sql);
    for id in &input.ids {
        mask_query = mask_query.bind(id);
    }
    let mask_rows = mask_query.fetch_all(&mut *tx).await.map_err(db_error)?;
    let masks: Vec<i64> = mask_rows
        .iter()
        .map(|row| row.try_get::<i64, _>("mask"))
        .collect::<Result<_, _>>()
        .map_err(db_error)?;

    if masks.is_empty() {
        return Ok(Json(json!({
            "unique_sets": 0,
            "repeated_sets": 0,
            "total_entries": 0,
            "groups": [],
        })));
    }

    let price_expr = "COALESCE(b.price_cents, (SELECT p.price_cents FROM bet_prices p WHERE p.numbers_count = json_array_length(b.numbers) AND p.effective_from <= date(b.created_at, '-3 hours') ORDER BY p.effective_from DESC LIMIT 1), (SELECT p.price_cents FROM bet_prices p WHERE p.numbers_count = json_array_length(b.numbers) ORDER BY p.effective_from ASC LIMIT 1), 0)";
    let base15_expr = "COALESCE((SELECT p.price_cents FROM bet_prices p WHERE p.numbers_count = 15 AND p.effective_from <= date(b.created_at, '-3 hours') ORDER BY p.effective_from DESC LIMIT 1), (SELECT p.price_cents FROM bet_prices p WHERE p.numbers_count = 15 ORDER BY p.effective_from ASC LIMIT 1), 350)";
    let mask_placeholders = vec!["?"; masks.len()].join(",");
    let rows_sql = format!(
        "SELECT b.id, b.mask, b.contest, b.draw_date, b.numbers, b.hits, b.prize_cents,
                r.draw_date actual_date, r.prize_14_cents, r.prize_15_cents,
                ({price_expr}) effective_price_cents, ({base15_expr}) base15_cents
         FROM bets b
         LEFT JOIN results r ON r.contest = b.contest
         WHERE b.mask IN ({mask_placeholders})
         ORDER BY b.contest DESC, b.created_at DESC, b.id"
    );
    let mut rows_query = sqlx::query(&rows_sql);
    for mask in &masks {
        rows_query = rows_query.bind(mask);
    }
    let records = rows_query.fetch_all(&mut *tx).await.map_err(db_error)?;

    struct GroupAccum {
        numbers: Vec<u8>,
        checked_count: usize,
        pending_count: usize,
        best_hits: Option<i64>,
        winning_count: usize,
        paid_cents: i64,
        gain_cents: i64,
        entries: Vec<Value>,
    }

    let mut by_mask: BTreeMap<i64, GroupAccum> = BTreeMap::new();
    let mut total_entries = 0usize;

    for row in records {
        let mask: i64 = row.try_get("mask").map_err(db_error)?;
        let id: String = row.try_get("id").map_err(db_error)?;
        let contest: i64 = row.try_get("contest").map_err(db_error)?;
        let draw_date: String = row.try_get("draw_date").map_err(db_error)?;
        let actual_date: Option<String> = row.try_get("actual_date").map_err(db_error)?;
        let hits: Option<i64> = row.try_get("hits").map_err(db_error)?;
        let prize_cents: Option<i64> = row.try_get("prize_cents").map_err(db_error)?;
        let price_cents: i64 = row.try_get("effective_price_cents").map_err(db_error)?;
        let base15_cents: i64 = row.try_get("base15_cents").map_err(db_error)?;
        let official_14: Option<i64> = row.try_get("prize_14_cents").map_err(db_error)?;
        let official_15: Option<i64> = row.try_get("prize_15_cents").map_err(db_error)?;
        let numbers: Vec<u8> = serde_json::from_str(
            &row.try_get::<String, _>("numbers").map_err(db_error)?,
        )
        .map_err(|_| {
            error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "INVALID_STORED_BET",
                "Jogo salvo inválido. Verifique a integridade do banco.",
            )
        })?;
        let gain_cents = prize_cents.unwrap_or_else(|| {
            hits.map_or(0, |h| {
                compute_gain_cents(numbers.len(), h, base15_cents, official_14, official_15)
            })
        });
        let group = by_mask.entry(mask).or_insert_with(|| GroupAccum {
            numbers: numbers.clone(),
            checked_count: 0,
            pending_count: 0,
            best_hits: None,
            winning_count: 0,
            paid_cents: 0,
            gain_cents: 0,
            entries: Vec::new(),
        });
        if let Some(h) = hits {
            group.checked_count += 1;
            group.best_hits = Some(group.best_hits.map_or(h, |best| best.max(h)));
            if h >= 11 {
                group.winning_count += 1;
            }
        } else {
            group.pending_count += 1;
        }
        group.paid_cents += price_cents;
        group.gain_cents += gain_cents;
        group.entries.push(json!({
            "id": id,
            "contest": contest,
            "draw_date": draw_date,
            "actual_date": actual_date,
            "hits": hits,
            "price_cents": price_cents,
            "gain_cents": gain_cents,
            "selected": selected_ids.contains(&id),
        }));
        total_entries += 1;
    }

    let mut groups: Vec<GroupAccum> = by_mask.into_values().collect();
    groups.sort_by(|a, b| {
        b.entries
            .len()
            .cmp(&a.entries.len())
            .then_with(|| b.best_hits.unwrap_or(-1).cmp(&a.best_hits.unwrap_or(-1)))
            .then_with(|| b.winning_count.cmp(&a.winning_count))
            .then_with(|| a.numbers.cmp(&b.numbers))
    });

    let unique_sets = groups.len();
    let repeated_sets = groups.iter().filter(|g| g.entries.len() >= 2).count();
    let serialized: Vec<Value> = groups
        .into_iter()
        .map(|g| {
            let key = g
                .numbers
                .iter()
                .map(|n| format!("{n:02}"))
                .collect::<Vec<_>>()
                .join("-");
            json!({
                "key": key,
                "numbers": g.numbers,
                "times_played": g.entries.len(),
                "checked_count": g.checked_count,
                "pending_count": g.pending_count,
                "best_hits": g.best_hits,
                "winning_count": g.winning_count,
                "paid_cents": g.paid_cents,
                "gain_cents": g.gain_cents,
                "entries": g.entries,
            })
        })
        .collect();

    Ok(Json(json!({
        "unique_sets": unique_sets,
        "repeated_sets": repeated_sets,
        "total_entries": total_entries,
        "groups": serialized,
    })))
}

async fn delete_bet(State(jobs): State<Jobs>, Path(id): Path<String>) -> ApiResult<Value> {
    if id.trim().is_empty() || id.len() > 100 {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_BET_ID",
            "Identificador de aposta inválido.",
        ));
    }
    let result = sqlx::query("DELETE FROM bets WHERE id=?")
        .bind(&id)
        .execute(&jobs.storage.pool)
        .await
        .map_err(db_error)?;
    if result.rows_affected() == 0 {
        return Err(error(
            StatusCode::NOT_FOUND,
            "BET_NOT_FOUND",
            "Aposta não encontrada no SQLite.",
        ));
    }
    Ok(Json(json!({"deleted": true, "id": id})))
}

fn comb(n: usize, k: usize) -> i64 {
    if k > n {
        return 0;
    }
    let k = k.min(n - k);
    let mut result = 1i64;
    for i in 0..k {
        result = result * (n - i) as i64 / (i + 1) as i64;
    }
    result
}

fn compute_gain_cents(
    numbers_count: usize,
    hits: i64,
    base_15_cents: i64,
    prize_14_cents: Option<i64>,
    prize_15_cents: Option<i64>,
) -> i64 {
    if !(11..=15).contains(&hits) || !(15..=20).contains(&numbers_count) {
        return 0;
    }
    let h = hits as usize;
    let total_misses = numbers_count.saturating_sub(h);
    let mut total = 0i64;
    for k in 11..=h {
        let misses_needed = 15usize.saturating_sub(k);
        if misses_needed <= total_misses {
            let tier_value = match k {
                11 => 2 * base_15_cents,
                12 => 4 * base_15_cents,
                13 => 10 * base_15_cents,
                14 => prize_14_cents.unwrap_or(0),
                15 => prize_15_cents.unwrap_or(0),
                _ => 0,
            };
            total += comb(h, k) * comb(total_misses, misses_needed) * tier_value;
        }
    }
    total
}

#[derive(Deserialize)]
struct UpdatePrize {
    prize_cents: Option<i64>,
}

async fn update_prize(
    State(jobs): State<Jobs>,
    Path(id): Path<String>,
    Json(input): Json<UpdatePrize>,
) -> ApiResult<Value> {
    if id.trim().is_empty() || id.len() > 100 {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_BET_ID",
            "Identificador de aposta inválido.",
        ));
    }
    if let Some(cents) = input.prize_cents
        && !(0..=10_000_000_000).contains(&cents)
    {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_PRIZE",
            "Informe um valor de prêmio válido.",
        ));
    }
    let result = sqlx::query("UPDATE bets SET prize_cents=? WHERE id=?")
        .bind(input.prize_cents)
        .bind(&id)
        .execute(&jobs.storage.pool)
        .await
        .map_err(db_error)?;
    if result.rows_affected() == 0 {
        return Err(error(
            StatusCode::NOT_FOUND,
            "BET_NOT_FOUND",
            "Aposta não encontrada no banco local.",
        ));
    }
    Ok(Json(json!({
        "updated": true,
        "id": id,
        "prize_cents": input.prize_cents,
    })))
}
async fn official_next() -> Result<NextContest, (StatusCode, Json<crate::ApiError>)> {
    Caixa::new()
        .map_err(|_| {
            error(
                StatusCode::BAD_GATEWAY,
                "CAIXA_UNAVAILABLE",
                "Não foi possível preparar a consulta à Caixa.",
            )
        })?
        .next_contest()
        .await
        .map_err(|m| error(StatusCode::BAD_GATEWAY, "CAIXA_UNAVAILABLE", m))
}
async fn next() -> ApiResult<NextContest> {
    official_next().await.map(Json)
}

async fn contest_info(State(jobs): State<Jobs>, Path(contest): Path<i64>) -> ApiResult<Value> {
    if !(1..=1_000_000).contains(&contest) {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_CONTEST",
            "Informe um número de concurso válido.",
        ));
    }
    let row = sqlx::query("SELECT draw_date FROM results WHERE contest=?")
        .bind(contest)
        .fetch_optional(&jobs.storage.pool)
        .await
        .map_err(db_error)?;
    match row {
        Some(record) => {
            let draw_date: Option<String> = record.try_get("draw_date").map_err(db_error)?;
            Ok(Json(json!({
                "contest": contest,
                "known": true,
                "draw_date": draw_date,
            })))
        }
        None => Ok(Json(json!({
            "contest": contest,
            "known": false,
            "draw_date": null,
        }))),
    }
}
fn validate_bet_numbers(numbers: Vec<i64>) -> Result<Vec<u8>, String> {
    if !(15..=20).contains(&numbers.len()) {
        return Err("Cada aposta deve ter entre 15 e 20 dezenas.".into());
    }
    let mut unique = BTreeSet::new();
    for number in &numbers {
        if !(1..=25).contains(number) {
            return Err("As dezenas da aposta devem estar entre 01 e 25.".into());
        }
        if !unique.insert(*number as u8) {
            return Err("Aposta contém dezenas repetidas.".into());
        }
    }
    Ok(unique.into_iter().collect())
}

fn default_price_cents(numbers_count: usize) -> i64 {
    match numbers_count {
        15 => 350,
        16 => 5_600,
        17 => 47_600,
        18 => 285_600,
        19 => 1_356_600,
        20 => 5_426_400,
        _ => 350,
    }
}

async fn resolve_price_cents(
    tx: &mut SqliteConnection,
    numbers_count: usize,
    ref_date: &str,
) -> Result<i64, sqlx::Error> {
    let count = numbers_count as i64;
    if let Some(price) = sqlx::query_scalar::<_, i64>(
        "SELECT price_cents FROM bet_prices WHERE numbers_count=? AND effective_from<=? ORDER BY effective_from DESC LIMIT 1",
    )
    .bind(count)
    .bind(ref_date)
    .fetch_optional(&mut *tx)
    .await?
    {
        return Ok(price);
    }
    if let Some(price) = sqlx::query_scalar::<_, i64>(
        "SELECT price_cents FROM bet_prices WHERE numbers_count=? ORDER BY effective_from ASC LIMIT 1",
    )
    .bind(count)
    .fetch_optional(&mut *tx)
    .await?
    {
        return Ok(price);
    }
    Ok(default_price_cents(numbers_count))
}

#[derive(Deserialize)]
struct Save {
    contest: i64,
    draw_date: String,
    games: Vec<Vec<i64>>,
    confirmed: bool,
    #[serde(default)]
    historical: bool,
}
async fn save(State(jobs): State<Jobs>, Json(input): Json<Save>) -> ApiResult<Value> {
    if !(1..=1_000_000).contains(&input.contest) {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_CONTEST",
            "Informe um concurso válido.",
        ));
    }
    if !input.confirmed || input.games.is_empty() || input.games.len() > 10_000 {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_BETS",
            "Confirme a aposta e selecione entre 1 e 10.000 jogos.",
        ));
    }
    let mut games = BTreeSet::new();
    for numbers in input.games {
        let valid = validate_bet_numbers(numbers)
            .map_err(|m| error(StatusCode::BAD_REQUEST, "INVALID_BETS", m))?;
        games.insert(valid);
    }
    let (draw_date, source, price_ref_date) = if input.historical {
        let existing_date: Option<Option<String>> =
            sqlx::query_scalar("SELECT draw_date FROM results WHERE contest=?")
                .bind(input.contest)
                .fetch_optional(&jobs.storage.pool)
                .await
                .map_err(db_error)?;
        if let Some(Some(official_date)) = existing_date {
            (
                official_date.clone(),
                "registro-historico-local".to_string(),
                official_date,
            )
        } else {
            let parsed = crate::domain::parse_date(&input.draw_date).map_err(|_| {
                error(
                    StatusCode::BAD_REQUEST,
                    "INVALID_DATE",
                    "Informe uma data válida para o concurso anterior.",
                )
            })?;
            (
                parsed.clone(),
                "registro-historico-manual".to_string(),
                parsed,
            )
        }
    } else {
        let target = official_next().await?;
        if input.contest != target.contest || input.draw_date != target.draw_date {
            return Err(error(
                StatusCode::CONFLICT,
                "STALE_TARGET",
                "O próximo concurso ou sua data mudou. Consulte a Caixa novamente antes de salvar.",
            ));
        }
        (input.draw_date.clone(), target.source, String::new())
    };
    let mut tx = jobs.storage.pool.begin().await.map_err(db_error)?;
    if !input.historical {
        let known: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM results WHERE contest>=?")
            .bind(input.contest)
            .fetch_one(&mut *tx)
            .await
            .map_err(db_error)?;
        if known > 0 {
            return Err(error(
                StatusCode::CONFLICT,
                "DRAW_ALREADY_KNOWN",
                "O concurso já consta nos resultados locais. Consulte o próximo concurso novamente.",
            ));
        }
    }
    let ref_date = if price_ref_date.is_empty() {
        sqlx::query_scalar::<_, String>("SELECT date('now', '-3 hours')")
            .fetch_one(&mut *tx)
            .await
            .map_err(db_error)?
    } else {
        price_ref_date
    };
    let mut price_cache: BTreeMap<usize, i64> = BTreeMap::new();
    let mut added = 0;
    for numbers in &games {
        let price_cents = if let Some(&cached) = price_cache.get(&numbers.len()) {
            cached
        } else {
            let resolved = resolve_price_cents(&mut tx, numbers.len(), &ref_date)
                .await
                .map_err(db_error)?;
            price_cache.insert(numbers.len(), resolved);
            resolved
        };
        let mask = numbers.iter().fold(0i64, |mask, n| mask | (1 << (n - 1)));
        let result=sqlx::query("INSERT INTO bets(id,contest,draw_date,numbers,mask,source,price_cents) VALUES(?,?,?,?,?,?,?) ON CONFLICT(contest,mask) DO NOTHING")
            .bind(uuid::Uuid::new_v4().to_string()).bind(input.contest).bind(&draw_date)
            .bind(serde_json::to_string(numbers).expect("integer array"))
            .bind(mask).bind(&source).bind(price_cents).execute(&mut *tx).await.map_err(db_error)?;
        added += result.rows_affected();
    }
    let settled = if input.historical && added > 0 {
        settle(&mut tx).await.map_err(db_error)?
    } else {
        0
    };
    tx.commit().await.map_err(db_error)?;
    Ok(Json(
        json!({"added":added,"duplicates":games.len() as u64-added,"contest":input.contest,"settled":settled}),
    ))
}
#[derive(Deserialize)]
struct List {
    page: Option<usize>,
    contest: Option<i64>,
    draw_date: Option<String>,
    hits: Option<String>,
    export: Option<bool>,
}
async fn list(State(jobs): State<Jobs>, Query(query): Query<List>) -> ApiResult<Value> {
    let page = query.page.unwrap_or(0);
    if page > 333_333 || query.contest.is_some_and(|n| !(1..=1_000_000).contains(&n)) {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_PAGE",
            "Informe página e concurso válidos.",
        ));
    }
    if query
        .draw_date
        .as_ref()
        .is_some_and(|date| crate::domain::parse_date(date).ok().as_ref() != Some(date))
    {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_DATE",
            "Escolha uma data prevista válida.",
        ));
    }
    let hits_clause = match query
        .hits
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        None => "1=1".to_string(),
        Some("pending") => "b.hits IS NULL".to_string(),
        Some("winning") | Some("11+") => "b.hits >= 11".to_string(),
        Some(raw) => match raw.parse::<i64>() {
            Ok(n) if (0..=15).contains(&n) => format!("b.hits = {n}"),
            _ => {
                return Err(error(
                    StatusCode::BAD_REQUEST,
                    "INVALID_HITS",
                    "Escolha uma quantidade válida de acertos.",
                ));
            }
        },
    };
    let mut tx = jobs.storage.pool.begin().await.map_err(db_error)?;
    let price_expr = "COALESCE(b.price_cents, (SELECT p.price_cents FROM bet_prices p WHERE p.numbers_count = json_array_length(b.numbers) AND p.effective_from <= date(b.created_at, '-3 hours') ORDER BY p.effective_from DESC LIMIT 1), (SELECT p.price_cents FROM bet_prices p WHERE p.numbers_count = json_array_length(b.numbers) ORDER BY p.effective_from ASC LIMIT 1), 0)";
    let base15_expr = "COALESCE((SELECT p.price_cents FROM bet_prices p WHERE p.numbers_count = 15 AND p.effective_from <= date(b.created_at, '-3 hours') ORDER BY p.effective_from DESC LIMIT 1), (SELECT p.price_cents FROM bet_prices p WHERE p.numbers_count = 15 ORDER BY p.effective_from ASC LIMIT 1), 350)";
    let stats_sql = format!(
        "SELECT COUNT(*) total,
                COUNT(*) FILTER (WHERE b.hits IS NULL) pending,
                COUNT(*) FILTER (WHERE b.hits IS NOT NULL) checked,
                COUNT(*) FILTER (WHERE b.hits = 11) h11,
                COUNT(*) FILTER (WHERE b.hits = 12) h12,
                COUNT(*) FILTER (WHERE b.hits = 13) h13,
                COUNT(*) FILTER (WHERE b.hits = 14) h14,
                COUNT(*) FILTER (WHERE b.hits = 15) h15,
                COALESCE(SUM({price_expr}), 0) paid_cents
         FROM bets b WHERE (? IS NULL OR b.contest=?) AND (? IS NULL OR b.draw_date=?) AND ({hits_clause})"
    );
    let stats_row = sqlx::query(&stats_sql)
        .bind(query.contest)
        .bind(query.contest)
        .bind(query.draw_date.as_deref())
        .bind(query.draw_date.as_deref())
        .fetch_one(&mut *tx)
        .await
        .map_err(db_error)?;
    let winning_sql = format!(
        "SELECT json_array_length(b.numbers) numbers_count, b.hits, b.prize_cents, r.prize_14_cents, r.prize_15_cents, ({base15_expr}) base15_cents
         FROM bets b LEFT JOIN results r ON r.contest = b.contest WHERE (? IS NULL OR b.contest=?) AND (? IS NULL OR b.draw_date=?) AND ({hits_clause}) AND (b.hits >= 11 OR b.prize_cents IS NOT NULL)"
    );
    let winning_rows = sqlx::query(&winning_sql)
        .bind(query.contest)
        .bind(query.contest)
        .bind(query.draw_date.as_deref())
        .bind(query.draw_date.as_deref())
        .fetch_all(&mut *tx)
        .await
        .map_err(db_error)?;
    let mut gain_cents = 0i64;
    for w in winning_rows {
        let prize: Option<i64> = w.try_get("prize_cents").map_err(db_error)?;
        let hits: Option<i64> = w.try_get("hits").map_err(db_error)?;
        let cnt: i64 = w.try_get("numbers_count").map_err(db_error)?;
        let base15: i64 = w.try_get("base15_cents").map_err(db_error)?;
        let official_14: Option<i64> = w.try_get("prize_14_cents").map_err(db_error)?;
        let official_15: Option<i64> = w.try_get("prize_15_cents").map_err(db_error)?;
        gain_cents += prize.unwrap_or_else(|| {
            hits.map_or(0, |h| {
                compute_gain_cents(cnt.max(0) as usize, h, base15, official_14, official_15)
            })
        });
    }
    let total: i64 = stats_row.try_get("total").map_err(db_error)?;
    let summary = json!({
        "total": total,
        "pending": stats_row.try_get::<i64, _>("pending").map_err(db_error)?,
        "checked": stats_row.try_get::<i64, _>("checked").map_err(db_error)?,
        "hits_11": stats_row.try_get::<i64, _>("h11").map_err(db_error)?,
        "hits_12": stats_row.try_get::<i64, _>("h12").map_err(db_error)?,
        "hits_13": stats_row.try_get::<i64, _>("h13").map_err(db_error)?,
        "hits_14": stats_row.try_get::<i64, _>("h14").map_err(db_error)?,
        "hits_15": stats_row.try_get::<i64, _>("h15").map_err(db_error)?,
        "paid_cents": stats_row.try_get::<i64, _>("paid_cents").map_err(db_error)?,
        "gain_cents": gain_cents,
    });
    let limit: i64 = if query.export.unwrap_or(false) {
        10_000
    } else {
        30
    };
    let offset: i64 = if query.export.unwrap_or(false) {
        0
    } else {
        (page * 30) as i64
    };
    let numbers_sort_key =
        "(SELECT group_concat(printf('%02d', value), '-') FROM json_each(b.numbers))";
    let sql = format!(
        "SELECT b.*,r.draw_date actual_date,r.prize_14_cents,r.prize_15_cents,({}) result_mask,({price_expr}) effective_price_cents,({base15_expr}) base15_cents FROM bets b LEFT JOIN results r ON r.contest=b.contest WHERE (? IS NULL OR b.contest=?) AND (? IS NULL OR b.draw_date=?) AND ({hits_clause}) ORDER BY b.contest DESC,{numbers_sort_key} ASC,b.created_at DESC,b.id LIMIT ? OFFSET ?",
        result_mask()
    );
    let records = sqlx::query(&sql)
        .bind(query.contest)
        .bind(query.contest)
        .bind(query.draw_date.as_deref())
        .bind(query.draw_date.as_deref())
        .bind(limit)
        .bind(offset)
        .fetch_all(&mut *tx)
        .await
        .map_err(db_error)?;
    let mut rows = Vec::new();
    for row in records {
        let numbers: Vec<u8> = serde_json::from_str(
            &row.try_get::<String, _>("numbers").map_err(db_error)?,
        )
        .map_err(|_| {
            error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "INVALID_STORED_BET",
                "Jogo salvo inválido. Verifique a integridade do banco.",
            )
        })?;
        let mask: Option<i64> = row.try_get("result_mask").map_err(db_error)?;
        let matched: Vec<u8> = numbers
            .iter()
            .copied()
            .filter(|n| mask.is_some_and(|m| m & (1 << (n - 1)) != 0))
            .collect();
        let missed: Vec<u8> = (1..=25)
            .filter(|n| mask.is_some_and(|m| m & (1 << (n - 1)) != 0) && !numbers.contains(n))
            .collect();
        let hits: Option<i64> = row.try_get("hits").map_err(db_error)?;
        let prize_cents: Option<i64> = row.try_get("prize_cents").map_err(db_error)?;
        let base15_cents: i64 = row.try_get("base15_cents").map_err(db_error)?;
        let official_14: Option<i64> = row.try_get("prize_14_cents").map_err(db_error)?;
        let official_15: Option<i64> = row.try_get("prize_15_cents").map_err(db_error)?;
        let row_gain_cents = prize_cents.unwrap_or_else(|| {
            hits.map_or(0, |h| {
                compute_gain_cents(numbers.len(), h, base15_cents, official_14, official_15)
            })
        });
        rows.push(json!({"id":row.try_get::<String,_>("id").map_err(db_error)?,"contest":row.try_get::<i64,_>("contest").map_err(db_error)?,"draw_date":row.try_get::<String,_>("draw_date").map_err(db_error)?,"created_at":row.try_get::<String,_>("created_at").map_err(db_error)?,"numbers":numbers,"price_cents":row.try_get::<i64,_>("effective_price_cents").map_err(db_error)?,"prize_cents":prize_cents,"gain_cents":row_gain_cents,"hits":hits,"checked_at":row.try_get::<Option<String>,_>("checked_at").map_err(db_error)?,"actual_date":row.try_get::<Option<String>,_>("actual_date").map_err(db_error)?,"matched":matched,"missed":missed}));
    }
    let dates: Vec<String> =
        sqlx::query_scalar("SELECT DISTINCT draw_date FROM bets ORDER BY draw_date DESC")
            .fetch_all(&mut *tx)
            .await
            .map_err(db_error)?;
    tx.commit().await.map_err(db_error)?;
    Ok(Json(
        json!({"total":total,"rows":rows,"dates":dates,"summary":summary}),
    ))
}

#[derive(Deserialize, Serialize)]
struct PriceEntry {
    numbers_count: i64,
    price_cents: i64,
}

#[derive(Deserialize)]
struct SavePrices {
    effective_from: String,
    prices: Vec<PriceEntry>,
}

async fn load_prices_payload(tx: &mut SqliteConnection) -> Result<Value, sqlx::Error> {
    let today: String = sqlx::query_scalar("SELECT date('now', '-3 hours')")
        .fetch_one(&mut *tx)
        .await?;
    let mut current = Vec::with_capacity(6);
    for count in 15..=20 {
        let row = sqlx::query(
            "SELECT effective_from, price_cents FROM bet_prices WHERE numbers_count=? AND effective_from<=? ORDER BY effective_from DESC LIMIT 1",
        )
        .bind(count)
        .bind(&today)
        .fetch_optional(&mut *tx)
        .await?;
        let (effective_from, price_cents) = match row {
            Some(r) => (
                r.try_get::<String, _>("effective_from")?,
                r.try_get::<i64, _>("price_cents")?,
            ),
            None => (today.clone(), default_price_cents(count as usize)),
        };
        current.push(json!({
            "numbers_count": count,
            "price_cents": price_cents,
            "effective_from": effective_from,
        }));
    }
    let rows = sqlx::query(
        "SELECT effective_from, numbers_count, price_cents FROM bet_prices ORDER BY effective_from DESC, numbers_count ASC",
    )
    .fetch_all(&mut *tx)
    .await?;
    let mut grouped: BTreeMap<String, Vec<PriceEntry>> = BTreeMap::new();
    for row in rows {
        grouped
            .entry(row.try_get::<String, _>("effective_from")?)
            .or_default()
            .push(PriceEntry {
                numbers_count: row.try_get("numbers_count")?,
                price_cents: row.try_get("price_cents")?,
            });
    }
    let schedules: Vec<Value> = grouped
        .into_iter()
        .rev()
        .map(|(effective_from, prices)| json!({ "effective_from": effective_from, "prices": prices }))
        .collect();
    Ok(json!({
        "today": today,
        "current": current,
        "schedules": schedules,
    }))
}

async fn list_prices(State(jobs): State<Jobs>) -> ApiResult<Value> {
    let mut tx = jobs.storage.pool.begin().await.map_err(db_error)?;
    let payload = load_prices_payload(&mut tx).await.map_err(db_error)?;
    tx.commit().await.map_err(db_error)?;
    Ok(Json(payload))
}

async fn save_prices(State(jobs): State<Jobs>, Json(input): Json<SavePrices>) -> ApiResult<Value> {
    let effective_from = crate::domain::parse_date(&input.effective_from).map_err(|_| {
        error(
            StatusCode::BAD_REQUEST,
            "INVALID_DATE",
            "Informe uma data de vigência válida.",
        )
    })?;
    let mut by_count = BTreeMap::new();
    for entry in &input.prices {
        if !(15..=20).contains(&entry.numbers_count)
            || entry.price_cents <= 0
            || entry.price_cents > 1_000_000_000
        {
            return Err(error(
                StatusCode::BAD_REQUEST,
                "INVALID_PRICES",
                "Informe valores positivos para as faixas de 15 a 20 dezenas.",
            ));
        }
        by_count.insert(entry.numbers_count, entry.price_cents);
    }
    if by_count.len() != 6 {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_PRICES",
            "Informe os valores para todas as faixas de 15 a 20 dezenas.",
        ));
    }
    let mut tx = jobs.storage.pool.begin().await.map_err(db_error)?;
    for (numbers_count, price_cents) in by_count {
        sqlx::query(
            "INSERT INTO bet_prices(effective_from, numbers_count, price_cents) VALUES(?,?,?)
             ON CONFLICT(effective_from, numbers_count) DO UPDATE SET price_cents = excluded.price_cents",
        )
        .bind(&effective_from)
        .bind(numbers_count)
        .bind(price_cents)
        .execute(&mut *tx)
        .await
        .map_err(db_error)?;
    }
    let payload = load_prices_payload(&mut tx).await.map_err(db_error)?;
    tx.commit().await.map_err(db_error)?;
    Ok(Json(payload))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compute_gain_uses_official_rateio_for_14_and_15_hits() {
        assert_eq!(
            compute_gain_cents(15, 11, 350, Some(216_158), Some(96_905_485)),
            700
        );
        assert_eq!(
            compute_gain_cents(15, 12, 350, Some(216_158), Some(96_905_485)),
            1_400
        );
        assert_eq!(
            compute_gain_cents(15, 13, 350, Some(216_158), Some(96_905_485)),
            3_500
        );
        assert_eq!(
            compute_gain_cents(15, 14, 350, Some(216_158), Some(96_905_485)),
            216_158
        );
        assert_eq!(
            compute_gain_cents(15, 15, 350, Some(216_158), Some(96_905_485)),
            96_905_485
        );
        // 16 dezenas com 14 acertos = 2 premios de 14 acertos + 14 premios de 13 acertos
        assert_eq!(
            compute_gain_cents(16, 14, 350, Some(200_000), Some(90_000_000)),
            2 * 200_000 + 14 * 3_500
        );
    }
}
