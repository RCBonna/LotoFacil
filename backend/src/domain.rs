use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Draw {
    pub contest: i64,
    pub numbers: [u8; 15],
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
            numbers: numbers.try_into().expect("15 dezenas validadas"),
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
    pub unchanged: usize,
    pub rejected: usize,
    pub conflicts: usize,
    pub added: usize,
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
            None => report.new += 1,
            Some(old) if old == draw => report.unchanged += 1,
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
    report.issues_truncated = report.rejected + report.conflicts > report.issues.len();
    report
}

pub fn missing_contests(latest: i64, existing: &BTreeMap<i64, Draw>) -> Vec<i64> {
    (1..=latest).filter(|n| !existing.contains_key(n)).collect()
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
