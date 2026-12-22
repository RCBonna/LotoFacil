use std::{
    net::{IpAddr, Ipv4Addr, SocketAddr},
    path::PathBuf,
};
use tokio_util::sync::CancellationToken;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();
    let host: IpAddr = std::env::var("LOTOFACIL_HOST")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(IpAddr::V4(Ipv4Addr::LOCALHOST));
    let port: u16 = std::env::var("LOTOFACIL_PORT")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(4780);
    let address = SocketAddr::new(host, port);
    let frontend = resolve_frontend_dir();
    let data_dir = data_directory()?;
    std::fs::create_dir_all(&data_dir)?;
    let storage = lotofacil_server::storage::Storage::open(&data_dir.join("lotofacil.db")).await?;
    let jobs =
        lotofacil_server::jobs::Jobs::new(storage.clone(), lotofacil_server::source::Caixa::new()?);
    if let Err(error) = seed_default_data(&storage).await {
        tracing::warn!(%error, "Não foi possível carregar a base local inicial");
    }
    let listener = tokio::net::TcpListener::bind(address)
        .await
        .map_err(|error| {
            std::io::Error::new(
                error.kind(),
                format!("Não foi possível iniciar em {address}: {error}"),
            )
        })?;
    tracing::info!(%address, frontend = %frontend.display(), "LotoFácil disponível em http://{address}");
    axum::serve(listener, lotofacil_server::app(frontend, jobs))
        .with_graceful_shutdown(async {
            if let Err(error) = tokio::signal::ctrl_c().await {
                tracing::error!(%error, "Falha ao aguardar encerramento");
            }
            tracing::info!("Encerrando LotoFácil");
        })
        .await?;
    storage.pool.close().await;
    Ok(())
}

async fn seed_default_data(storage: &lotofacil_server::storage::Storage) -> Result<(), String> {
    let auto_seed = std::env::var("LOTOFACIL_AUTO_SEED")
        .ok()
        .map(|v| v != "0" && !v.eq_ignore_ascii_case("false"))
        .unwrap_or_else(|| std::env::var_os("LOTOFACIL_DATA_DIR").is_none());
    if !auto_seed {
        return Ok(());
    }
    let summary = storage
        .summary()
        .await
        .map_err(|error| format!("{error}"))?;
    if summary.total > 0 {
        return Ok(());
    }
    let Some(workbook) = resolve_seed_workbook() else {
        return Ok(());
    };
    let bytes = tokio::fs::read(&workbook)
        .await
        .map_err(|error| format!("{error}"))?;
    let parsed = lotofacil_server::imports::parse_xlsx(bytes).map_err(|error| error.to_string())?;
    let report = storage
        .apply(&parsed, "Docs/Lotofácil.xlsx", &CancellationToken::new())
        .await
        .map_err(|error| error.to_string())?;
    tracing::info!(
        rows = report.added,
        total = parsed.draws.len(),
        "Base local inicial carregada do arquivo de referência"
    );
    Ok(())
}

fn data_directory() -> Result<PathBuf, Box<dyn std::error::Error>> {
    let path =
        if let Some(directory) = std::env::var_os("LOTOFACIL_DATA_DIR") {
            PathBuf::from(directory)
        } else {
            PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or(
                "LOCALAPPDATA não configurado. Defina LOTOFACIL_DATA_DIR fora do OneDrive.",
            )?)
            .join("LotoFacil")
        };
    if !path.is_absolute() {
        return Err("LOTOFACIL_DATA_DIR deve ser um caminho absoluto fora do OneDrive.".into());
    }
    if path.components().any(|c| {
        c.as_os_str()
            .to_string_lossy()
            .to_lowercase()
            .starts_with("onedrive")
    }) {
        return Err("O SQLite deve ficar fora do OneDrive.".into());
    }
    Ok(path)
}

fn resolve_frontend_dir() -> PathBuf {
    if let Ok(env_dir) = std::env::var("LOTOFACIL_FRONTEND_DIR") {
        let trimmed = env_dir.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            let web = exe_dir.join("web");
            if web.join("index.html").is_file() {
                return web;
            }
            let dist = exe_dir.join("frontend").join("dist");
            if dist.join("index.html").is_file() {
                return dist;
            }
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../frontend/dist")
}

fn resolve_seed_workbook() -> Option<PathBuf> {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            for candidate in [
                exe_dir.join("Lotofácil.xlsx"),
                exe_dir.join("Lotofacil.xlsx"),
                exe_dir.join("Docs").join("Lotofácil.xlsx"),
            ] {
                if candidate.is_file() {
                    return Some(candidate);
                }
            }
        }
    }
    let dev_workbook = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("Docs")
        .join("Lotofácil.xlsx");
    dev_workbook.is_file().then_some(dev_workbook)
}
