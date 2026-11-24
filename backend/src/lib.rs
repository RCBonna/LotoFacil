pub mod analytics;
pub mod bets;
pub mod combinations;
pub mod domain;
pub mod generation;
pub mod imports;
pub mod jobs;
pub mod simulations;
pub mod source;
pub mod storage;

use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, Path, Query, Request, State},
    http::{StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use jobs::Jobs;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tower_http::{
    services::{ServeDir, ServeFile},
    trace::TraceLayer,
};

pub const REVIEW_VERSION: &str = include_str!("../../VERSION");

#[derive(Serialize)]
struct Health {
    status: &'static str,
    version: &'static str,
    review_version: &'static str,
}

#[derive(Serialize)]
struct ApiError {
    code: &'static str,
    message: String,
}

type ApiResult<T> = Result<Json<T>, (StatusCode, Json<ApiError>)>;
fn error(
    status: StatusCode,
    code: &'static str,
    message: impl Into<String>,
) -> (StatusCode, Json<ApiError>) {
    (
        status,
        Json(ApiError {
            code,
            message: message.into(),
        }),
    )
}
fn conflict(message: String) -> (StatusCode, Json<ApiError>) {
    error(StatusCode::CONFLICT, "TASK_CONFLICT", message)
}
fn db_error(cause: sqlx::Error) -> (StatusCode, Json<ApiError>) {
    tracing::error!(%cause, "Consulta SQLite falhou");
    error(
        StatusCode::INTERNAL_SERVER_ERROR,
        "STORAGE_ERROR",
        "Não foi possível consultar o SQLite. Verifique o serviço local.",
    )
}

async fn status(State(jobs): State<Jobs>) -> ApiResult<serde_json::Value> {
    let summary = jobs.storage.summary().await.map_err(db_error)?;
    Ok(Json(
        serde_json::json!({ "phase":"data", "storage_ready":true, "import_available":true, "summary":summary }),
    ))
}

async fn analytics(
    State(jobs): State<Jobs>,
    Query(query): Query<analytics::WindowQuery>,
) -> ApiResult<analytics::Analysis> {
    let (revision, draws) = jobs.storage.snapshot().await.map_err(db_error)?;
    analytics::analyze(&draws, &query, revision)
        .map(Json)
        .map_err(|message| error(StatusCode::BAD_REQUEST, "INVALID_WINDOW", message))
}

#[derive(Deserialize)]
struct ResultsQuery {
    page: Option<usize>,
    before: Option<i64>,
    contest: Option<i64>,
}
async fn results(
    State(jobs): State<Jobs>,
    Query(query): Query<ResultsQuery>,
) -> ApiResult<serde_json::Value> {
    if query.page.is_some_and(|p| p > 33_333)
        || (query.page.is_some() && query.before.is_some())
        || query.before.is_some_and(|n| n < 1)
        || query.contest.is_some_and(|n| !(1..=1_000_000).contains(&n))
    {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_QUERY",
            "Informe um número de concurso válido.",
        ));
    }
    let rows = if let Some(page) = query.page {
        jobs.storage.page_number(page, query.contest).await
    } else {
        jobs.storage.page(query.before, query.contest).await
    }
    .map_err(db_error)?;
    let next_before = if rows.len() == 30 {
        rows.last().map(|r| r.contest)
    } else {
        None
    };
    Ok(Json(
        serde_json::json!({ "rows": rows, "next_before":next_before }),
    ))
}

async fn fetch_result_prizes(
    State(jobs): State<Jobs>,
    Path(contest): Path<i64>,
) -> ApiResult<domain::Draw> {
    if !(1..=1_000_000).contains(&contest) {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "INVALID_CONTEST",
            "Informe um concurso válido.",
        ));
    }
    let existing = jobs
        .storage
        .get_contest(contest)
        .await
        .map_err(db_error)?
        .ok_or_else(|| {
            error(
                StatusCode::NOT_FOUND,
                "CONTEST_NOT_FOUND",
                "Concurso não encontrado na base local.",
            )
        })?;
    if !existing.prize_tiers.is_empty() {
        return Ok(Json(existing));
    }
    let cancel = tokio_util::sync::CancellationToken::new();
    let caixa = source::Caixa::new().map_err(|_| {
        error(
            StatusCode::BAD_GATEWAY,
            "CAIXA_UNAVAILABLE",
            "Não foi possível preparar a consulta à Caixa.",
        )
    })?;
    let base = caixa
        .base(&cancel)
        .await
        .map_err(|m| error(StatusCode::BAD_GATEWAY, "CAIXA_UNAVAILABLE", m))?;
    let fetched = caixa
        .contest(&base, Some(contest), &cancel)
        .await
        .map_err(|m| error(StatusCode::BAD_GATEWAY, "CAIXA_UNAVAILABLE", m))?;
    let updated = jobs
        .storage
        .save_prize_tiers(&fetched)
        .await
        .map_err(|m| error(StatusCode::CONFLICT, "PRIZE_SAVE_FAILED", m))?;
    Ok(Json(updated))
}

async fn file(State(jobs): State<Jobs>, bytes: Bytes) -> ApiResult<jobs::Job> {
    if bytes.is_empty() {
        return Err(error(
            StatusCode::BAD_REQUEST,
            "EMPTY_FILE",
            "Selecione uma planilha XLSX.",
        ));
    }
    jobs.start_file(bytes.to_vec())
        .await
        .map(Json)
        .map_err(conflict)
}
async fn official(State(jobs): State<Jobs>) -> ApiResult<jobs::Job> {
    jobs.start_official(false).await.map(Json).map_err(conflict)
}
async fn update(State(jobs): State<Jobs>) -> ApiResult<jobs::Job> {
    jobs.start_official(true).await.map(Json).map_err(conflict)
}
async fn current(State(jobs): State<Jobs>) -> Json<Option<jobs::Job>> {
    Json(jobs.current().await)
}
async fn task(State(jobs): State<Jobs>, Path(id): Path<String>) -> ApiResult<jobs::Job> {
    jobs.get(&id)
        .await
        .map(Json)
        .map_err(|e| error(StatusCode::NOT_FOUND, "TASK_NOT_FOUND", e))
}
async fn confirm(State(jobs): State<Jobs>, Path(id): Path<String>) -> ApiResult<jobs::Job> {
    jobs.confirm(&id).await.map(Json).map_err(conflict)
}
async fn cancel(State(jobs): State<Jobs>, Path(id): Path<String>) -> ApiResult<jobs::Job> {
    jobs.cancel(&id).await.map(Json).map_err(conflict)
}
async fn create_backup(State(jobs): State<Jobs>) -> ApiResult<storage::BackupInfo> {
    jobs.storage
        .create_backup("manual")
        .await
        .map(Json)
        .map_err(|m| error(StatusCode::INTERNAL_SERVER_ERROR, "BACKUP_ERROR", m))
}

async fn local_request(request: Request, next: Next) -> Response {
    if !matches!(
        *request.method(),
        axum::http::Method::GET | axum::http::Method::HEAD | axum::http::Method::OPTIONS
    ) && request
        .headers()
        .get("x-lotofacil-client")
        .and_then(|h| h.to_str().ok())
        != Some("local-ui")
    {
        return error(
            StatusCode::FORBIDDEN,
            "LOCAL_CLIENT_REQUIRED",
            "Requisição local inválida. Recarregue a aplicação.",
        )
        .into_response();
    }
    let mut response = next.run(request).await;
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        header::HeaderValue::from_static("no-store"),
    );
    response
}

pub fn app(frontend: PathBuf, jobs: Jobs) -> Router {
    let combinations = combinations::router(jobs.storage.clone());
    let generation = generation::router(jobs.storage.clone());
    let simulations = simulations::router(jobs.storage.clone());
    let api = Router::new()
        .route(
            "/health",
            get(|| async {
                Json(Health {
                    status: "ok",
                    version: env!("CARGO_PKG_VERSION"),
                    review_version: REVIEW_VERSION.trim(),
                })
            }),
        )
        .route("/status", get(status))
        .route("/results", get(results))
        .route("/results/{contest}/prizes", post(fetch_result_prizes))
        .route("/analytics", get(analytics))
        .merge(combinations)
        .merge(generation)
        .merge(simulations)
        .merge(bets::router())
        .route("/imports/file", post(file))
        .route("/imports/official", post(official))
        .route("/imports/update", post(update))
        .route("/tasks/current", get(current))
        .route("/tasks/{id}", get(task))
        .route("/tasks/{id}/confirm", post(confirm))
        .route("/tasks/{id}/cancel", post(cancel))
        .route("/backups", post(create_backup))
        .fallback(|| async {
            error(
                StatusCode::NOT_FOUND,
                "NOT_FOUND",
                "Recurso da API não encontrado.",
            )
        })
        .layer(DefaultBodyLimit::max(source::MAX_FILE));
    Router::new()
        .nest("/api", api)
        .nest_service("/assets", ServeDir::new(frontend.join("assets")))
        .route_service("/favicon.svg", ServeFile::new(frontend.join("favicon.svg")))
        .fallback_service(
            ServeDir::new(&frontend).not_found_service(ServeFile::new(frontend.join("index.html"))),
        )
        .layer(middleware::from_fn(local_request))
        .layer(TraceLayer::new_for_http())
        .with_state(jobs)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{body::Body, http::Request};
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    async fn fixture() -> (tempfile::TempDir, Router) {
        let dir = tempfile::tempdir().unwrap();
        let storage = storage::Storage::open(&dir.path().join("test.db"))
            .await
            .unwrap();
        let router = app(
            PathBuf::from("missing-frontend"),
            Jobs::new(storage, source::Caixa::new().unwrap()),
        );
        (dir, router)
    }
    #[tokio::test]
    async fn api_reports_real_storage_and_review_version() {
        let (_dir, router) = fixture().await;
        for path in [
            "/api/health",
            "/api/status",
            "/api/results",
            "/api/analytics",
        ] {
            let response = router
                .clone()
                .oneshot(Request::builder().uri(path).body(Body::empty()).unwrap())
                .await
                .unwrap();
            assert_eq!(response.status(), StatusCode::OK);
            let json: serde_json::Value =
                serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
                    .unwrap();
            if path == "/api/health" {
                assert_eq!(json["review_version"], REVIEW_VERSION.trim());
            }
            if path == "/api/status" {
                assert_eq!(json["summary"]["total"], 0);
                assert_eq!(json["storage_ready"], true);
            }
        }
    }
    #[tokio::test]
    async fn protects_mutations_and_preserves_json_404() {
        let (_dir, router) = fixture().await;
        let response = router
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/imports/official")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::FORBIDDEN);
        let response = router
            .oneshot(
                Request::builder()
                    .uri("/api/ausente")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
        assert!(
            response.headers()["content-type"]
                .to_str()
                .unwrap()
                .contains("application/json")
        );
    }

    #[tokio::test]
    async fn analytics_rejects_invalid_windows_without_changing_data() {
        let (_dir, router) = fixture().await;
        for path in [
            "/api/analytics?window=last&count=0",
            "/api/analytics?window=range&from=3&to=1",
        ] {
            let response = router
                .clone()
                .oneshot(Request::builder().uri(path).body(Body::empty()).unwrap())
                .await
                .unwrap();
            assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        }
        let response = router
            .oneshot(
                Request::builder()
                    .uri("/api/status")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let json: serde_json::Value =
            serde_json::from_slice(&response.into_body().collect().await.unwrap().to_bytes())
                .unwrap();
        assert_eq!(json["summary"]["revision"], 0);
        assert_eq!(json["summary"]["total"], 0);
    }
}
