use std::{
    net::{IpAddr, Ipv4Addr, SocketAddr},
    path::PathBuf,
};
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();
    let address = SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 4780);
    let frontend = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../frontend/dist");
    let data_dir = data_directory()?;
    std::fs::create_dir_all(&data_dir)?;
    let storage = lotofacil_server::storage::Storage::open(&data_dir.join("lotofacil.db")).await?;
    let jobs =
        lotofacil_server::jobs::Jobs::new(storage.clone(), lotofacil_server::source::Caixa::new()?);
    let listener = tokio::net::TcpListener::bind(address)
        .await
        .map_err(|error| {
            std::io::Error::new(
                error.kind(),
                format!("Não foi possível iniciar em {address}: {error}"),
            )
        })?;
    tracing::info!(%address, "LotoFácil disponível em http://{address}");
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
