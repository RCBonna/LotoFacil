use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PrizeTier {
    pub hits: u8,
    pub winners: i64,
    pub prize_cents: i64,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Draw {
    pub contest: i64,
    #[serde(default)]
    pub draw_date: Option<String>,
    pub numbers: [u8; 15],
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prize_15_cents: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prize_14_cents: Option<i64>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub prize_tiers: Vec<PrizeTier>,
}

impl Draw {
    pub fn new(contest: i64, numbers: Vec<i64>) -> Result<Self, String> {
        if !(1..=1_000_000).contains(&contest) {
            return Err("Número de concurso inválido.".into());
        }
        if numbers.len() != 15 || numbers.iter().any(|n| !(1..=25).contains(n)) {
            return Err("São necessárias 15 dezenas inteiras entre 1 e 25.".into());
        }
        let mut numbers: Vec<u8> = numbers.into_iter().map(|n| n as u8).collect();
        numbers.sort_unstable();
        if numbers.windows(2).any(|pair| pair[0] == pair[1]) {
            return Err("Há dezenas repetidas no concurso.".into());
        }
        Ok(Self {
            contest,
            draw_date: None,
            numbers: numbers.try_into().expect("15 dezenas validadas"),
            prize_15_cents: None,
            prize_14_cents: None,
            prize_tiers: vec![],
        })
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Issue {
    pub row: Option<usize>,
    pub contest: Option<i64>,
    pub message: String,
}

#[derive(Clone, Default)]
pub struct Parsed {
    pub draws: Vec<Draw>,
    pub issues: Vec<Issue>,
    pub duplicates: usize,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Report {
    pub new: usize,
    #[serde(default)]
    pub dates_completed: usize,
    #[serde(default)]
    pub preview_draws: Vec<Draw>,
    pub unchanged: usize,
    pub rejected: usize,
    pub conflicts: usize,
    pub added: usize,
    #[serde(default)]
    pub bets_checked: usize,
    #[serde(default)]
    pub bets_winning: usize,
    #[serde(default)]
    pub bets_gain_cents: i64,
    #[serde(default)]
    pub settled_contests: Vec<i64>,
    pub issues: Vec<Issue>,
    pub issues_truncated: bool,
}

pub fn compare(parsed: &Parsed, existing: &BTreeMap<i64, Draw>) -> Report {
    let mut report = Report {
        rejected: parsed.issues.len(),
        unchanged: parsed.duplicates,
        issues: parsed.issues.iter().take(100).cloned().collect(),
        ..Report::default()
    };
    for draw in &parsed.draws {
        match existing.get(&draw.contest) {
            None => {
                report.new += 1;
                if report.preview_draws.len() < 11 {
                    report.preview_draws.push(draw.clone());
                }
            }
            Some(old)
                if old.numbers == draw.numbers
                    && (old.draw_date.is_none()
                        || draw.draw_date.is_none()
                        || old.draw_date == draw.draw_date) =>
            {
                if old.draw_date.is_none() && draw.draw_date.is_some() {
                    report.dates_completed += 1;
                } else {
                    report.unchanged += 1;
                }
            }
            Some(_) => {
                report.conflicts += 1;
                if report.issues.len() < 100 {
                    report.issues.push(Issue {
                        row: None,
                        contest: Some(draw.contest),
                        message: "Divergência com o SQLite. Concurso preservado, sem substituição."
                            .into(),
                    });
                }
            }
        }
    }
    if report.new > 10 {
        report.preview_draws.clear();
    }
    report.issues_truncated = report.rejected + report.conflicts > report.issues.len();
    report
}

pub fn missing_contests(latest: i64, existing: &BTreeMap<i64, Draw>) -> Vec<i64> {
    (1..=latest).filter(|n| !existing.contains_key(n)).collect()
}

/// Valid Gregorian civil date, stored as ISO YYYY-MM-DD without timezone conversion.
pub fn parse_date(text: &str) -> Result<String, String> {
    let s = text.trim();
    let parts: Vec<_> = if s.contains('/') {
        s.split('/').collect()
    } else {
        s.split('-').collect()
    };
    if parts.len() != 3 {
        return Err("Data do sorteio inválida.".into());
    }
    let values: Option<Vec<u32>> = parts.iter().map(|p| p.parse().ok()).collect();
    let v = values.ok_or("Data do sorteio inválida.")?;
    let (y, m, d) = if s.contains('/') {
        (v[2], v[1], v[0])
    } else {
        (v[0], v[1], v[2])
    };
    let leap = y % 4 == 0 && (y % 100 != 0 || y % 400 == 0);
    let max = match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if leap {
                29
            } else {
                28
            }
        }
        _ => 0,
    };
    if !(1900..=2100).contains(&y) || d == 0 || d > max {
        return Err("Data do sorteio inválida.".into());
    }
    Ok(format!("{y:04}-{m:02}-{d:02}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn validates_and_orders_without_accepting_invalid_values() {
        let mut numbers: Vec<i64> = (1..=15).rev().collect();
        assert_eq!(Draw::new(1, numbers.clone()).unwrap().numbers[0], 1);
        numbers[0] = 1;
        assert!(Draw::new(1, numbers).is_err());
        assert!(Draw::new(0, (1..=15).collect()).is_err());
        assert!(Draw::new(1, (12..=26).collect()).is_err());
        assert!(Draw::new(1, (1..=14).collect()).is_err());
    }
    #[test]
    fn incremental_plan_fills_holes_and_new_contests() {
        let existing = [1, 3]
            .map(|n| (n, Draw::new(n, (1..=15).collect()).unwrap()))
            .into();
        assert_eq!(missing_contests(5, &existing), [2, 4, 5]);
        assert!(missing_contests(3, &existing).contains(&2));
    }
}
