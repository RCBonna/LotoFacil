use crate::{
    ApiResult, db_error,
    domain::Draw,
    error,
    jobs::Jobs,
    source::{Caixa, NextContest},
};
use axum::{
    Json, Router,
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, post},
};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::{Row, SqliteConnection};
use std::collections::BTreeSet;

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
        .route("/bets/delete", post(delete_bets))
        .route("/bets/{id}/delete", post(delete_bet))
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
#[derive(Deserialize)]
struct Save {
    contest: i64,
    draw_date: String,
    games: Vec<Vec<i64>>,
    confirmed: bool,
}
async fn save(State(jobs): State<Jobs>, Json(input): Json<Save>) -> ApiResult<Value> {
    if !input.confirmed || input.games.is_empty() || input.games.len() > 10_000 {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_BETS",
            "Confirme a aposta e selecione entre 1 e 10.000 jogos.",
        ));
    }
    let mut games = BTreeSet::new();
    for numbers in input.games {
        let draw = Draw::new(input.contest, numbers)
            .map_err(|m| error(StatusCode::BAD_REQUEST, "INVALID_BETS", m))?;
        games.insert(draw.numbers);
    }
    let target = official_next().await?;
    if input.contest != target.contest || input.draw_date != target.draw_date {
        return Err(error(
            StatusCode::CONFLICT,
            "STALE_TARGET",
            "O próximo concurso ou sua data mudou. Consulte a Caixa novamente antes de salvar.",
        ));
    }
    let mut tx = jobs.storage.pool.begin().await.map_err(db_error)?;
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
    let mut added = 0;
    for numbers in &games {
        let mask = numbers.iter().fold(0i64, |mask, n| mask | (1 << (n - 1)));
        let result=sqlx::query("INSERT INTO bets(id,contest,draw_date,numbers,mask,source) VALUES(?,?,?,?,?,?) ON CONFLICT(contest,mask) DO NOTHING")
            .bind(uuid::Uuid::new_v4().to_string()).bind(input.contest).bind(&input.draw_date)
            .bind(serde_json::to_string(numbers).expect("integer array"))
            .bind(mask).bind(&target.source).execute(&mut *tx).await.map_err(db_error)?;
        added += result.rows_affected();
    }
    tx.commit().await.map_err(db_error)?;
    Ok(Json(
        json!({"added":added,"duplicates":games.len() as u64-added,"contest":input.contest}),
    ))
}
#[derive(Deserialize)]
struct List {
    page: Option<usize>,
    contest: Option<i64>,
    draw_date: Option<String>,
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
    let mut tx = jobs.storage.pool.begin().await.map_err(db_error)?;
    let stats_row = sqlx::query(
        "SELECT COUNT(*) total,
                COUNT(*) FILTER (WHERE hits IS NULL) pending,
                COUNT(*) FILTER (WHERE hits IS NOT NULL) checked,
                COUNT(*) FILTER (WHERE hits = 11) h11,
                COUNT(*) FILTER (WHERE hits = 12) h12,
                COUNT(*) FILTER (WHERE hits = 13) h13,
                COUNT(*) FILTER (WHERE hits = 14) h14,
                COUNT(*) FILTER (WHERE hits = 15) h15
         FROM bets WHERE (? IS NULL OR contest=?) AND (? IS NULL OR draw_date=?)",
    )
    .bind(query.contest)
    .bind(query.contest)
    .bind(query.draw_date.as_deref())
    .bind(query.draw_date.as_deref())
    .fetch_one(&mut *tx)
    .await
    .map_err(db_error)?;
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
    let sql = format!(
        "SELECT b.*,r.draw_date actual_date,({}) result_mask FROM bets b LEFT JOIN results r ON r.contest=b.contest WHERE (? IS NULL OR b.contest=?) AND (? IS NULL OR b.draw_date=?) ORDER BY b.contest DESC,b.created_at DESC,b.id LIMIT ? OFFSET ?",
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
        rows.push(json!({"id":row.try_get::<String,_>("id").map_err(db_error)?,"contest":row.try_get::<i64,_>("contest").map_err(db_error)?,"draw_date":row.try_get::<String,_>("draw_date").map_err(db_error)?,"created_at":row.try_get::<String,_>("created_at").map_err(db_error)?,"numbers":numbers,"hits":row.try_get::<Option<i64>,_>("hits").map_err(db_error)?,"checked_at":row.try_get::<Option<String>,_>("checked_at").map_err(db_error)?,"actual_date":row.try_get::<Option<String>,_>("actual_date").map_err(db_error)?,"matched":matched,"missed":missed}));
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
