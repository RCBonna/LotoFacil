use crate::domain::{Draw, Parsed, Report, compare};
use serde::Serialize;
use sqlx::{
    Row, SqliteConnection, SqlitePool,
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions},
};
use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio_util::sync::CancellationToken;

const COLUMNS: &str = "contest,n01,n02,n03,n04,n05,n06,n07,n08,n09,n10,n11,n12,n13,n14,n15,draw_date,prize_15_cents,prize_14_cents,prize_tiers_json";

#[derive(Clone)]
pub struct Storage {
    pub pool: SqlitePool,
    pub path: PathBuf,
}

#[derive(Clone, Debug, Serialize)]
pub struct BackupInfo {
    pub filename: String,
    pub bytes: u64,
    pub total_results: i64,
    pub total_bets: i64,
}

#[derive(Clone, Debug, Serialize)]
pub struct Summary {
    pub total: i64,
    pub first_contest: Option<i64>,
    pub last_contest: Option<i64>,
    pub missing: i64,
    pub revision: i64,
    pub last_import_at: Option<String>,
    pub dates_missing: i64,
}

impl Storage {
    pub async fn open(path: &Path) -> Result<Self, sqlx::Error> {
        let options = SqliteConnectOptions::new()
            .filename(path)
            .create_if_missing(true)
            .journal_mode(SqliteJournalMode::Wal)
            .busy_timeout(Duration::from_secs(10));
        let pool = SqlitePoolOptions::new()
            .max_connections(4)
            .connect_with(options)
            .await?;
        let schema: i64 = sqlx::query_scalar("PRAGMA user_version")
            .fetch_one(&pool)
            .await?;
        if schema > 8 {
            return Err(sqlx::Error::Protocol(
                "Banco pertence a uma versão mais recente da aplicação.".into(),
            ));
        }
        if (1..8).contains(&schema)
            && let Some(parent) = path.parent()
        {
            let backup_dir = parent.join("backups");
            if std::fs::create_dir_all(&backup_dir).is_ok() {
                let stamp = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_millis())
                    .unwrap_or(0);
                let backup_file =
                    backup_dir.join(format!("auto-pre-schema-v8-from-v{schema}-{stamp}.db"));
                let _ = sqlx::query("VACUUM INTO ?")
                    .bind(backup_file.to_string_lossy().as_ref())
                    .execute(&pool)
                    .await;
            }
        }
        let mut tx = pool.begin().await?;
        sqlx::raw_sql(include_str!("schema.sql"))
            .execute(&mut *tx)
            .await?;
        if schema == 1 {
            sqlx::query("ALTER TABLE results ADD COLUMN draw_date TEXT")
                .execute(&mut *tx)
                .await?;
        }
        if (1..8).contains(&schema) {
            for (column, col_type) in [
                ("price_cents", "INTEGER"),
                ("prize_cents", "INTEGER"),
                ("origin_type", "TEXT"),
                ("strategy_name", "TEXT"),
                ("rules_summary", "TEXT"),
            ] {
                let exists: i64 = sqlx::query_scalar(
                    "SELECT COUNT(*) FROM pragma_table_info('bets') WHERE name=?",
                )
                .bind(column)
                .fetch_one(&mut *tx)
                .await?;
                if exists == 0 {
                    sqlx::query(&format!("ALTER TABLE bets ADD COLUMN {column} {col_type}"))
                        .execute(&mut *tx)
                        .await?;
                }
            }
            for (column, col_type) in [
                ("prize_15_cents", "INTEGER"),
                ("prize_14_cents", "INTEGER"),
                ("prize_tiers_json", "TEXT"),
            ] {
                let exists: i64 = sqlx::query_scalar(
                    "SELECT COUNT(*) FROM pragma_table_info('results') WHERE name=?",
                )
                .bind(column)
                .fetch_one(&mut *tx)
                .await?;
                if exists == 0 {
                    sqlx::query(&format!(
                        "ALTER TABLE results ADD COLUMN {column} {col_type}"
                    ))
                    .execute(&mut *tx)
                    .await?;
                }
            }
        }
        sqlx::query("PRAGMA user_version=8")
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
        Ok(Self {
            pool,
            path: path.to_path_buf(),
        })
    }

    pub async fn all(&self) -> Result<BTreeMap<i64, Draw>, sqlx::Error> {
        let mut connection = self.pool.acquire().await?;
        load(&mut connection).await
    }

    pub async fn snapshot(&self) -> Result<(i64, BTreeMap<i64, Draw>), sqlx::Error> {
        let mut tx = self.pool.begin().await?;
        let revision = sqlx::query_scalar("SELECT revision FROM metadata WHERE id=1")
            .fetch_one(&mut *tx)
            .await?;
        let draws = load(&mut tx).await?;
        tx.commit().await?;
        Ok((revision, draws))
    }

    pub async fn summary(&self) -> Result<Summary, sqlx::Error> {
        let row = sqlx::query("SELECT COUNT(*) total, MIN(contest) first_contest, MAX(contest) last_contest, (SELECT revision FROM metadata WHERE id=1) revision, (SELECT MAX(created_at) FROM imports) last_import_at, COUNT(*) FILTER (WHERE draw_date IS NULL) dates_missing FROM results").fetch_one(&self.pool).await?;
        let total: i64 = row.try_get("total")?;
        let last_contest: Option<i64> = row.try_get("last_contest")?;
        Ok(Summary {
            total,
            first_contest: row.try_get("first_contest")?,
            last_contest,
            missing: last_contest.unwrap_or(0) - total,
            revision: row.try_get("revision")?,
            last_import_at: row.try_get("last_import_at")?,
            dates_missing: row.try_get("dates_missing")?,
        })
    }

    pub async fn page(
        &self,
        before: Option<i64>,
        contest: Option<i64>,
    ) -> Result<Vec<Draw>, sqlx::Error> {
        let query = format!(
            "SELECT {COLUMNS} FROM results WHERE (? IS NULL OR contest < ?) AND (? IS NULL OR contest = ?) ORDER BY contest DESC LIMIT 30"
        );
        let rows = sqlx::query(&query)
            .bind(before)
            .bind(before)
            .bind(contest)
            .bind(contest)
            .fetch_all(&self.pool)
            .await?;
        rows.into_iter().map(decode).collect()
    }

    pub async fn page_number(
        &self,
        page: usize,
        contest: Option<i64>,
    ) -> Result<Vec<Draw>, sqlx::Error> {
        let query = format!(
            "SELECT {COLUMNS} FROM results WHERE (? IS NULL OR contest = ?) ORDER BY contest DESC LIMIT 30 OFFSET ?"
        );
        let rows = sqlx::query(&query)
            .bind(contest)
            .bind(contest)
            .bind((page * 30) as i64)
            .fetch_all(&self.pool)
            .await?;
        rows.into_iter().map(decode).collect()
    }

    pub async fn preview(&self, parsed: &Parsed) -> Result<Report, sqlx::Error> {
        Ok(compare(parsed, &self.all().await?))
    }

    pub async fn apply(
        &self,
        parsed: &Parsed,
        source: &str,
        cancel: &CancellationToken,
    ) -> Result<Report, String> {
        let mut tx = self.pool.begin().await.map_err(db_error)?;
        let existing = load(&mut tx).await.map_err(db_error)?;
        let mut report = compare(parsed, &existing);
        let query = format!(
            "INSERT INTO results ({COLUMNS}) VALUES ({})",
            vec!["?"; 20].join(",")
        );
        for draw in &parsed.draws {
            if cancel.is_cancelled() {
                return Err("Operação cancelada. Nenhuma alteração aplicada.".into());
            }
            let tiers_json = (!draw.prize_tiers.is_empty())
                .then(|| serde_json::to_string(&draw.prize_tiers).ok())
                .flatten();
            if let Some(old) = existing.get(&draw.contest) {
                if old.numbers == draw.numbers {
                    if old.draw_date.is_none() && draw.draw_date.is_some() {
                        sqlx::query(
                            "UPDATE results SET draw_date=? WHERE contest=? AND draw_date IS NULL",
                        )
                        .bind(&draw.draw_date)
                        .bind(draw.contest)
                        .execute(&mut *tx)
                        .await
                        .map_err(db_error)?;
                    }
                    if (old.prize_15_cents.is_none() && draw.prize_15_cents.is_some())
                        || (old.prize_14_cents.is_none() && draw.prize_14_cents.is_some())
                        || (old.prize_tiers.is_empty() && tiers_json.is_some())
                    {
                        sqlx::query(
                            "UPDATE results SET prize_15_cents=COALESCE(prize_15_cents, ?), prize_14_cents=COALESCE(prize_14_cents, ?), prize_tiers_json=COALESCE(prize_tiers_json, ?) WHERE contest=?",
                        )
                        .bind(draw.prize_15_cents)
                        .bind(draw.prize_14_cents)
                        .bind(&tiers_json)
                        .bind(draw.contest)
                        .execute(&mut *tx)
                        .await
                        .map_err(db_error)?;
                    }
                }
                continue;
            }
            let mut statement = sqlx::query(&query).bind(draw.contest);
            for number in draw.numbers {
                statement = statement.bind(i64::from(number));
            }
            statement = statement
                .bind(&draw.draw_date)
                .bind(draw.prize_15_cents)
                .bind(draw.prize_14_cents)
                .bind(&tiers_json);
            statement.execute(&mut *tx).await.map_err(db_error)?;
            report.added += 1;
        }
        if report.added > 0 || report.dates_completed > 0 {
            sqlx::query("UPDATE metadata SET revision=revision+1 WHERE id=1")
                .execute(&mut *tx)
                .await
                .map_err(db_error)?;
        }
        let settled = crate::bets::settle(&mut tx).await.map_err(db_error)?;
        report.bets_checked = settled.checked;
        report.bets_winning = settled.winning;
        report.bets_gain_cents = settled.gain_cents;
        report.settled_contests = settled.contests;
        sqlx::query("INSERT INTO imports(id,source,report) VALUES(?,?,?)")
            .bind(uuid::Uuid::new_v4().to_string())
            .bind(source)
            .bind(serde_json::to_string(&report).map_err(|_| "Falha ao registrar resumo.")?)
            .execute(&mut *tx)
            .await
            .map_err(db_error)?;
        if cancel.is_cancelled() {
            return Err("Operação cancelada. Nenhuma alteração aplicada.".into());
        }
        tx.commit().await.map_err(db_error)?;
        Ok(report)
    }

    pub async fn get_contest(&self, contest: i64) -> Result<Option<Draw>, sqlx::Error> {
        let query = format!("SELECT {COLUMNS} FROM results WHERE contest = ?");
        let row = sqlx::query(&query)
            .bind(contest)
            .fetch_optional(&self.pool)
            .await?;
        row.map(decode).transpose()
    }

    pub async fn save_prize_tiers(&self, draw: &Draw) -> Result<Draw, String> {
        let existing = self
            .get_contest(draw.contest)
            .await
            .map_err(db_error)?
            .ok_or_else(|| "Concurso não encontrado na base local.".to_string())?;
        if existing.numbers != draw.numbers {
            return Err("As dezenas retornadas pela Caixa divergem do registro local.".into());
        }
        let tiers_json = (!draw.prize_tiers.is_empty())
            .then(|| serde_json::to_string(&draw.prize_tiers).ok())
            .flatten();
        sqlx::query(
            "UPDATE results
             SET draw_date=COALESCE(draw_date, ?),
                 prize_15_cents=COALESCE(prize_15_cents, ?),
                 prize_14_cents=COALESCE(prize_14_cents, ?),
                 prize_tiers_json=COALESCE(prize_tiers_json, ?)
             WHERE contest=?",
        )
        .bind(&draw.draw_date)
        .bind(draw.prize_15_cents)
        .bind(draw.prize_14_cents)
        .bind(&tiers_json)
        .bind(draw.contest)
        .execute(&self.pool)
        .await
        .map_err(db_error)?;
        self.get_contest(draw.contest)
            .await
            .map_err(db_error)?
            .ok_or_else(|| "Concurso não encontrado após atualização.".to_string())
    }

    pub async fn create_backup(&self, label: &str) -> Result<BackupInfo, String> {
        let parent = self
            .path
            .parent()
            .ok_or_else(|| "Diretório do banco SQLite inválido.".to_string())?;
        let backup_dir = parent.join("backups");
        std::fs::create_dir_all(&backup_dir)
            .map_err(|_| "Não foi possível criar a pasta de backups.".to_string())?;
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let safe_label: String = label
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
            .take(24)
            .collect();
        let prefix = if safe_label.is_empty() {
            "manual"
        } else {
            &safe_label
        };
        let filename = format!("lotofacil-{prefix}-{stamp}.db");
        let backup_path = backup_dir.join(&filename);
        sqlx::query("VACUUM INTO ?")
            .bind(backup_path.to_string_lossy().as_ref())
            .execute(&self.pool)
            .await
            .map_err(db_error)?;
        let verify_options = SqliteConnectOptions::new()
            .filename(&backup_path)
            .read_only(true);
        let verify_pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(verify_options)
            .await
            .map_err(db_error)?;
        let integrity: String = sqlx::query_scalar("PRAGMA integrity_check")
            .fetch_one(&verify_pool)
            .await
            .map_err(db_error)?;
        let total_results: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM results")
            .fetch_one(&verify_pool)
            .await
            .map_err(db_error)?;
        let total_bets: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM bets")
            .fetch_one(&verify_pool)
            .await
            .map_err(db_error)?;
        verify_pool.close().await;
        if integrity != "ok" {
            let _ = std::fs::remove_file(&backup_path);
            return Err("Verificação de integridade do backup falhou.".into());
        }
        let bytes = std::fs::metadata(&backup_path)
            .map(|m| m.len())
            .unwrap_or(0);
        prune_manual_backups(&backup_dir, 20);
        Ok(BackupInfo {
            filename,
            bytes,
            total_results,
            total_bets,
        })
    }
}

fn prune_manual_backups(backup_dir: &Path, keep: usize) {
    let Ok(entries) = std::fs::read_dir(backup_dir) else {
        return;
    };
    let mut manual_files: Vec<PathBuf> = entries
        .filter_map(|e| e.ok().map(|entry| entry.path()))
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|name| name.starts_with("lotofacil-manual-") && name.ends_with(".db"))
        })
        .collect();
    manual_files.sort();
    if manual_files.len() > keep {
        let remove_count = manual_files.len() - keep;
        for old in manual_files.into_iter().take(remove_count) {
            let _ = std::fs::remove_file(old);
        }
    }
}

fn db_error(error: sqlx::Error) -> String {
    tracing::error!(%error, "Falha de persistência");
    "Não foi possível gravar no SQLite. A transação foi revertida; verifique espaço e permissões."
        .into()
}

async fn load(connection: &mut SqliteConnection) -> Result<BTreeMap<i64, Draw>, sqlx::Error> {
    let rows = sqlx::query(&format!("SELECT {COLUMNS} FROM results ORDER BY contest"))
        .fetch_all(connection)
        .await?;
    rows.into_iter()
        .map(|row| decode(row).map(|draw| (draw.contest, draw)))
        .collect()
}

fn decode(row: sqlx::sqlite::SqliteRow) -> Result<Draw, sqlx::Error> {
    let mut numbers = [0u8; 15];
    for (index, number) in numbers.iter_mut().enumerate() {
        *number = row.try_get::<i64, _>(index + 1)? as u8;
    }
    let prize_tiers_json: Option<String> = row.try_get("prize_tiers_json")?;
    let prize_tiers = prize_tiers_json
        .as_deref()
        .and_then(|raw| serde_json::from_str(raw).ok())
        .unwrap_or_default();
    Ok(Draw {
        contest: row.try_get(0)?,
        draw_date: row.try_get("draw_date")?,
        numbers,
        prize_15_cents: row.try_get("prize_15_cents")?,
        prize_14_cents: row.try_get("prize_14_cents")?,
        prize_tiers,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    async fn store() -> (tempfile::TempDir, Storage) {
        let dir = tempfile::tempdir().unwrap();
        let db = Storage::open(&dir.path().join("test.db")).await.unwrap();
        (dir, db)
    }
    fn parsed() -> Parsed {
        Parsed {
            draws: (1..=2)
                .map(|n| Draw::new(n, (1..=15).collect()).unwrap())
                .collect(),
            ..Parsed::default()
        }
    }
    #[tokio::test]
    async fn import_is_idempotent_and_conflicts_are_preserved() {
        let (_dir, db) = store().await;
        assert_eq!(
            db.apply(&parsed(), "test", &CancellationToken::new())
                .await
                .unwrap()
                .added,
            2
        );
        assert_eq!(
            db.apply(&parsed(), "test", &CancellationToken::new())
                .await
                .unwrap()
                .unchanged,
            2
        );
        let changed = Parsed {
            draws: vec![Draw::new(1, (2..=16).collect()).unwrap()],
            ..Parsed::default()
        };
        let result = db
            .apply(&changed, "test", &CancellationToken::new())
            .await
            .unwrap();
        assert_eq!(result.conflicts, 1);
        assert_eq!(db.all().await.unwrap()[&1].numbers[0], 1);
        assert_eq!(db.summary().await.unwrap().revision, 1);
        db.pool.close().await;
    }
    #[tokio::test]
    async fn database_failure_rolls_back_all_rows_and_metadata() {
        let (_dir, db) = store().await;
        sqlx::query("CREATE TRIGGER fail_insert BEFORE INSERT ON results WHEN NEW.contest=2 BEGIN SELECT RAISE(ABORT, 'test failure'); END").execute(&db.pool).await.unwrap();
        assert!(
            db.apply(&parsed(), "test", &CancellationToken::new())
                .await
                .is_err()
        );
        assert_eq!(db.summary().await.unwrap().total, 0);
        assert_eq!(db.summary().await.unwrap().revision, 0);
        db.pool.close().await;
    }
    #[tokio::test]
    async fn cancelled_import_changes_nothing() {
        let (_dir, db) = store().await;
        let token = CancellationToken::new();
        token.cancel();
        assert!(db.apply(&parsed(), "test", &token).await.is_err());
        assert_eq!(db.summary().await.unwrap().total, 0);
        db.pool.close().await;
    }
    #[tokio::test]
    async fn persists_across_restarts_and_paginates() {
        let (dir, db) = store().await;
        db.apply(&parsed(), "test", &CancellationToken::new())
            .await
            .unwrap();
        db.pool.close().await;
        let reopened = Storage::open(&dir.path().join("test.db")).await.unwrap();
        assert_eq!(reopened.summary().await.unwrap().total, 2);
        assert_eq!(reopened.page(Some(2), None).await.unwrap()[0].contest, 1);
        assert!(reopened.page(None, Some(3)).await.unwrap().is_empty());
        reopened.pool.close().await;
    }
}
