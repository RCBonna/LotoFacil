use crate::{
    domain::{Parsed, Report, missing_contests},
    imports::parse_xlsx,
    source::Caixa,
    storage::Storage,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JobStatus {
    Running,
    Review,
    Applying,
    Cancelling,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Clone, Debug, Serialize)]
pub struct Job {
    pub id: String,
    pub state: JobStatus,
    pub source: String,
    pub message: String,
    pub done: usize,
    pub total: usize,
    pub report: Option<Report>,
}

#[cfg(test)]
mod tests {
    use super::*;
    async fn fixture() -> (tempfile::TempDir, Jobs) {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::open(&dir.path().join("jobs.db")).await.unwrap();
        (dir, Jobs::new(storage, Caixa::new().unwrap()))
    }
    async fn settled(jobs: &Jobs, id: &str) -> Job {
        for _ in 0..300 {
            let job = jobs.get(id).await.unwrap();
            if !matches!(
                job.state,
                JobStatus::Running | JobStatus::Applying | JobStatus::Cancelling
            ) {
                return job;
            }
            tokio::time::sleep(std::time::Duration::from_millis(10)).await;
        }
        panic!("Tarefa não terminou no tempo de teste");
    }
    #[tokio::test]
    async fn review_gates_persistence_and_serializes_imports() {
        let (_dir, jobs) = fixture().await;
        let bytes = crate::imports::tests::fixture(&[(1, (1..=15).collect())]);
        let job = jobs.start_file(bytes.clone()).await.unwrap();
        assert_eq!(settled(&jobs, &job.id).await.state, JobStatus::Review);
        assert_eq!(jobs.storage.summary().await.unwrap().total, 0);
        assert!(jobs.start_file(bytes).await.is_err());
        jobs.confirm(&job.id).await.unwrap();
        assert_eq!(settled(&jobs, &job.id).await.state, JobStatus::Completed);
        assert_eq!(jobs.storage.summary().await.unwrap().total, 1);
        assert!(jobs.confirm(&job.id).await.is_err());
        jobs.storage.pool.close().await;
    }
    #[tokio::test]
    async fn discarded_review_and_failed_file_preserve_database() {
        let (_dir, jobs) = fixture().await;
        let bytes = crate::imports::tests::fixture(&[(1, (1..=15).collect())]);
        let job = jobs.start_file(bytes).await.unwrap();
        settled(&jobs, &job.id).await;
        jobs.cancel(&job.id).await.unwrap();
        assert_eq!(jobs.get(&job.id).await.unwrap().state, JobStatus::Cancelled);
        let bad = jobs.start_file(vec![1, 2, 3]).await.unwrap();
        assert_eq!(settled(&jobs, &bad.id).await.state, JobStatus::Failed);
        assert_eq!(jobs.storage.summary().await.unwrap().total, 0);
        jobs.storage.pool.close().await;
    }

    #[tokio::test]
    async fn update_fetches_only_holes_and_new_contests_and_is_idempotent() {
        use axum::{
            Json, Router,
            extract::{Path, State},
            routing::get,
        };
        let requests = Arc::new(Mutex::new(Vec::<i64>::new()));
        let app = Router::new()
            .route("/api/lotofacil", get(|| async { Json(serde_json::json!({"numero":5,"dataApuracao":"28/10/2026","listaDezenas":(1..=15).map(|n|format!("{n:02}")).collect::<Vec<_>>()})) }))
            .route("/api/lotofacil/{id}", get(|State(requests): State<Arc<Mutex<Vec<i64>>>>, Path(id):Path<i64>| async move {
                requests.lock().await.push(id);
                Json(serde_json::json!({"numero":id,"dataApuracao":"28/10/2026","listaDezenas":(1..=15).map(|n|format!("{n:02}")).collect::<Vec<_>>()}))
            })).with_state(requests.clone());
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            axum::serve(listener, app).await.unwrap();
        });
        let (_dir, original) = fixture().await;
        original
            .storage
            .apply(
                &Parsed {
                    draws: [1, 3]
                        .map(|n| {
                            let mut d = crate::domain::Draw::new(n, (1..=15).collect()).unwrap();
                            d.draw_date = Some("2026-10-28".into());
                            d
                        })
                        .to_vec(),
                    ..Parsed::default()
                },
                "test",
                &CancellationToken::new(),
            )
            .await
            .unwrap();
        let jobs = Jobs::new(
            original.storage.clone(),
            Caixa::for_test(format!("http://{address}")),
        );
        let job = jobs.start_official(true).await.unwrap();
        let preview = settled(&jobs, &job.id).await;
        assert_eq!(preview.report.unwrap().new, 3);
        assert_eq!(*requests.lock().await, [2, 4]);
        assert_eq!(jobs.storage.summary().await.unwrap().total, 2);
        jobs.confirm(&job.id).await.unwrap();
        assert_eq!(settled(&jobs, &job.id).await.state, JobStatus::Completed);
        assert_eq!(jobs.storage.summary().await.unwrap().total, 5);
        let repeated = jobs.start_official(true).await.unwrap();
        assert_eq!(settled(&jobs, &repeated.id).await.report.unwrap().new, 0);
        assert_eq!(*requests.lock().await, [2, 4]);
        jobs.cancel(&repeated.id).await.unwrap();
        jobs.storage.pool.close().await;
        server.abort();
    }
}

struct Slot {
    job: Job,
    parsed: Option<Parsed>,
    cancel: CancellationToken,
}

#[derive(Clone)]
pub struct Jobs {
    current: Arc<Mutex<Option<Slot>>>,
    pub storage: Storage,
    source: Caixa,
}

impl Jobs {
    pub fn new(storage: Storage, source: Caixa) -> Self {
        Self {
            current: Arc::default(),
            storage,
            source,
        }
    }
    pub async fn current(&self) -> Option<Job> {
        self.current.lock().await.as_ref().map(|s| s.job.clone())
    }
    pub async fn get(&self, id: &str) -> Result<Job, String> {
        self.current().await.filter(|j| j.id == id).ok_or_else(|| {
            "Tarefa não encontrada. Se o serviço reiniciou, selecione novamente a fonte.".into()
        })
    }
    async fn create(&self, source: &str) -> Result<(Job, CancellationToken), String> {
        let mut slot = self.current.lock().await;
        if slot.as_ref().is_some_and(|s| {
            matches!(
                s.job.state,
                JobStatus::Running
                    | JobStatus::Review
                    | JobStatus::Applying
                    | JobStatus::Cancelling
            )
        }) {
            return Err(
                "Já existe uma tarefa ativa. Conclua ou cancele a revisão antes de iniciar outra."
                    .into(),
            );
        }
        let job = Job {
            id: uuid::Uuid::new_v4().to_string(),
            state: JobStatus::Running,
            source: source.into(),
            message: "Preparando a leitura…".into(),
            done: 0,
            total: 0,
            report: None,
        };
        let cancel = CancellationToken::new();
        *slot = Some(Slot {
            job: job.clone(),
            parsed: None,
            cancel: cancel.clone(),
        });
        Ok((job, cancel))
    }
    pub async fn start_file(&self, bytes: Vec<u8>) -> Result<Job, String> {
        let (job, cancel) = self.create("Planilha local").await?;
        let jobs = self.clone();
        let id = job.id.clone();
        tokio::spawn(async move {
            let result = tokio::task::spawn_blocking(move || parse_xlsx(bytes))
                .await
                .map_err(|_| "Falha ao ler o XLSX.".to_string())
                .and_then(|r| r);
            jobs.finish_preview(&id, result, &cancel).await;
        });
        Ok(job)
    }
    pub async fn start_official(&self, update: bool) -> Result<Job, String> {
        let (job, cancel) = self
            .create(if update {
                "Atualização Caixa"
            } else {
                "Histórico Caixa"
            })
            .await?;
        let jobs = self.clone();
        let id = job.id.clone();
        tokio::spawn(async move {
            let result = jobs.collect(&id, update, &cancel).await;
            jobs.finish_preview(&id, result, &cancel).await;
        });
        Ok(job)
    }
    async fn progress(&self, id: &str, done: usize, total: usize, message: &str) {
        let mut current = self.current.lock().await;
        if let Some(slot) = current
            .as_mut()
            .filter(|s| s.job.id == id && s.job.state == JobStatus::Running)
        {
            slot.job.done = done;
            slot.job.total = total;
            slot.job.message = message.into();
        }
    }
    async fn collect(
        &self,
        id: &str,
        update: bool,
        cancel: &CancellationToken,
    ) -> Result<Parsed, String> {
        self.progress(id, 0, 0, "Consultando a fonte oficial da Caixa…")
            .await;
        let base = self.source.base(cancel).await?;
        let existing = self
            .storage
            .all()
            .await
            .map_err(|_| "Falha ao consultar o histórico local.")?;
        if !update || existing.is_empty() || existing.values().any(|d| d.draw_date.is_none()) {
            self.progress(id, 0, 0, "Baixando o histórico oficial em XLSX…")
                .await;
            let bytes = self.source.download(&base, cancel).await?;
            return tokio::task::spawn_blocking(move || parse_xlsx(bytes))
                .await
                .map_err(|_| "Falha ao ler o XLSX.".to_string())?;
        }
        let latest = self.source.contest(&base, None, cancel).await?;
        if existing
            .keys()
            .next_back()
            .is_some_and(|&last| last > latest.contest)
        {
            return Err("A Caixa informou um último concurso anterior ao da base local. Nenhum dado foi alterado; confira a origem.".into());
        }
        let missing = missing_contests(latest.contest, &existing);
        if missing.len() > 500 {
            return Err("Há mais de 500 concursos ausentes. Use Buscar Histórico na Caixa para baixar o XLSX completo, sem consultas individuais em massa.".into());
        }
        let mut parsed = Parsed::default();
        for (index, &number) in missing.iter().enumerate() {
            self.progress(
                id,
                index,
                missing.len(),
                &format!("Buscando concurso {number}…"),
            )
            .await;
            let draw = if number == latest.contest {
                latest.clone()
            } else {
                self.source.contest(&base, Some(number), cancel).await?
            };
            parsed.draws.push(draw);
            tokio::select! { _ = cancel.cancelled() => return Err("Operação cancelada.".into()), _ = tokio::time::sleep(std::time::Duration::from_millis(250)) => {} }
        }
        self.progress(id, missing.len(), missing.len(), "Consulta concluída.")
            .await;
        Ok(parsed)
    }
    async fn finish_preview(
        &self,
        id: &str,
        parsed: Result<Parsed, String>,
        cancel: &CancellationToken,
    ) {
        let result = match parsed {
            Ok(parsed) => self
                .storage
                .preview(&parsed)
                .await
                .map(|report| (parsed, report))
                .map_err(|_| "Falha ao comparar com o SQLite.".into()),
            Err(error) => Err(error),
        };
        let mut current = self.current.lock().await;
        if let Some(slot) = current.as_mut().filter(|s| s.job.id == id) {
            if cancel.is_cancelled() {
                slot.job.state = JobStatus::Cancelled;
                slot.job.message = "Operação cancelada. Nenhum resultado gravado.".into();
            } else {
                match result {
                    Ok((parsed, report)) => {
                        slot.job.message =
                            "Leitura concluída. Revise o resumo antes de gravar no SQLite.".into();
                        slot.job.state = JobStatus::Review;
                        slot.job.report = Some(report);
                        slot.parsed = Some(parsed);
                    }
                    Err(error) => {
                        slot.job.state = JobStatus::Failed;
                        slot.job.message = error;
                    }
                }
            }
        }
    }
    pub async fn confirm(&self, id: &str) -> Result<Job, String> {
        let mut current = self.current.lock().await;
        let slot = current
            .as_mut()
            .filter(|s| s.job.id == id)
            .ok_or("Tarefa não encontrada.")?;
        if slot.job.state != JobStatus::Review {
            return Err("A tarefa não está aguardando revisão.".into());
        }
        let parsed = slot.parsed.take().ok_or("Selecione novamente a fonte.")?;
        slot.job.state = JobStatus::Applying;
        slot.job.message = "Gravando em uma transação SQLite…".into();
        let result = slot.job.clone();
        let jobs = self.clone();
        let id = id.to_string();
        let source = slot.job.source.clone();
        tokio::spawn(async move {
            let result = jobs
                .storage
                .apply(&parsed, &source, &CancellationToken::new())
                .await;
            let mut current = jobs.current.lock().await;
            if let Some(slot) = current.as_mut().filter(|s| s.job.id == id) {
                match result {
                    Ok(report) => {
                        slot.job.state = JobStatus::Completed;
                        slot.job.message = format!(
                            "Concluído: {} concursos incluídos. {} datas antigas preenchidas. Repetidos e divergências foram preservados.",
                            report.added, report.dates_completed
                        );
                        slot.job.report = Some(report);
                    }
                    Err(error) => {
                        slot.job.state = JobStatus::Failed;
                        slot.job.message = error;
                    }
                }
            }
        });
        Ok(result)
    }
    pub async fn cancel(&self, id: &str) -> Result<Job, String> {
        let mut current = self.current.lock().await;
        let slot = current
            .as_mut()
            .filter(|s| s.job.id == id)
            .ok_or("Tarefa não encontrada.")?;
        match slot.job.state {
            JobStatus::Applying => {
                return Err("A gravação já começou; aguarde a conclusão da transação.".into());
            }
            JobStatus::Running | JobStatus::Cancelling => {
                slot.cancel.cancel();
                slot.job.state = JobStatus::Cancelling;
                slot.job.message = "Cancelando leitura…".into();
            }
            JobStatus::Review => {
                slot.cancel.cancel();
                slot.parsed = None;
                slot.job.state = JobStatus::Cancelled;
                slot.job.message = "Revisão descartada. Nenhum resultado gravado.".into();
            }
            _ => return Err("Esta tarefa já foi encerrada.".into()),
        }
        Ok(slot.job.clone())
    }
}
