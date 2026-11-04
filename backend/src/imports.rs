use crate::domain::{Draw, Issue, Parsed};
use calamine::{Data, Reader, Xlsx, open_workbook_from_rs};
use std::{
    collections::{BTreeMap, BTreeSet},
    io::Cursor,
};

fn integer(cell: &Data) -> Option<i64> {
    match cell {
        Data::Int(n) => Some(*n),
        Data::Float(n) if n.is_finite() && n.fract() == 0.0 && (0.0..=1_000_000.0).contains(n) => {
            Some(*n as i64)
        }
        Data::String(s) => s.trim().parse().ok(),
        _ => None,
    }
}

fn header(cell: &Data) -> String {
    cell.to_string()
        .trim()
        .to_lowercase()
        .replace([' ', '_'], "")
}

pub fn parse_xlsx(bytes: Vec<u8>) -> Result<Parsed, String> {
    let mut workbook: Xlsx<_> = open_workbook_from_rs(Cursor::new(bytes))
        .map_err(|_| "O arquivo não é um XLSX válido ou está corrompido.".to_string())?;
    let mut selected = None;
    for sheet in workbook.sheet_names().to_vec() {
        let range = workbook
            .worksheet_range(&sheet)
            .map_err(|_| "Não foi possível ler a planilha.".to_string())?;
        for (offset, row) in range.rows().take(20).enumerate() {
            let keys: Vec<_> = row.iter().map(header).collect();
            let required: Vec<_> = std::iter::once("concurso".to_string())
                .chain((1..=15).map(|n| format!("bola{n}")))
                .collect();
            if required
                .iter()
                .all(|key| keys.iter().filter(|k| *k == key).count() == 1)
            {
                let columns: Vec<_> = required
                    .iter()
                    .map(|key| keys.iter().position(|k| k == key).unwrap())
                    .collect();
                if selected.is_some() {
                    return Err("Mais de uma tabela de resultados encontrada. Use um arquivo com uma única tabela.".into());
                }
                let date_column = keys
                    .iter()
                    .position(|k| ["datadosorteio", "datasorteio", "data"].contains(&k.as_str()));
                selected = Some((range.clone(), offset, columns, date_column));
                break;
            }
        }
    }
    let (range, offset, columns, date_column) = selected
        .ok_or("Cabeçalhos necessários: Concurso e Bola1 a Bola15, sem colunas duplicadas.")?;
    let mut parsed = Parsed::default();
    let mut draws = BTreeMap::new();
    let mut conflicting = BTreeSet::new();
    for (index, row) in range.rows().enumerate().skip(offset + 1) {
        if row
            .iter()
            .all(|c| matches!(c, Data::Empty) || c.to_string().trim().is_empty())
        {
            continue;
        }
        let contest = row.get(columns[0]).and_then(integer);
        let numbers: Option<Vec<_>> = columns[1..]
            .iter()
            .map(|&c| row.get(c).and_then(integer))
            .collect();
        let date = date_column
            .map(|c| match row.get(c) {
                Some(Data::DateTime(dt)) => {
                    let (y, m, d, _, _, _, _) = dt.to_ymd_hms_milli();
                    crate::domain::parse_date(&format!("{y:04}-{m:02}-{d:02}"))
                }
                Some(Data::String(s)) | Some(Data::DateTimeIso(s)) => crate::domain::parse_date(s),
                _ => Err("Data do sorteio ausente ou inválida.".into()),
            })
            .transpose();
        let draw = match (contest, numbers) {
            (Some(contest), Some(numbers)) => Draw::new(contest, numbers),
            _ => Err("Concurso ou dezenas ausentes, não inteiros ou inválidos.".into()),
        };
        let draw = draw.and_then(|mut d| {
            d.draw_date = date?;
            Ok(d)
        });
        let row_number = range.start().map_or(0, |(r, _)| r as usize) + index + 1;
        match draw {
            Ok(draw) => {
                if let Some(old) = draws.get(&draw.contest) {
                    if old == &draw {
                        parsed.duplicates += 1;
                    } else {
                        conflicting.insert(draw.contest);
                        parsed.issues.push(Issue { row: Some(row_number), contest, message: "Concurso repetido com dezenas divergentes no arquivo. Todas as versões deste concurso serão excluídas da importação.".into() });
                    }
                } else {
                    draws.insert(draw.contest, draw);
                }
            }
            Err(message) => parsed.issues.push(Issue {
                row: Some(row_number),
                contest,
                message,
            }),
        }
    }
    parsed.draws = draws
        .into_values()
        .filter(|d| !conflicting.contains(&d.contest))
        .collect();
    if parsed.draws.is_empty() && parsed.issues.is_empty() {
        return Err("A planilha não contém concursos.".into());
    }
    Ok(parsed)
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use rust_xlsxwriter::Workbook;
    pub fn fixture(rows: &[(i64, Vec<i64>)]) -> Vec<u8> {
        let mut book = Workbook::new();
        let sheet = book.add_worksheet();
        sheet.write_string(0, 0, "Campo Ignorado").unwrap();
        sheet.write_string(0, 1, "Concurso").unwrap();
        for n in 1..=15 {
            sheet.write_string(0, n + 1, format!("Bola{n}")).unwrap();
        }
        for (r, (contest, numbers)) in rows.iter().enumerate() {
            sheet
                .write_number((r + 1) as u32, 1, *contest as f64)
                .unwrap();
            for (c, number) in numbers.iter().enumerate() {
                sheet
                    .write_string((r + 1) as u32, (c + 2) as u16, format!("{number:02}"))
                    .unwrap();
            }
        }
        book.save_to_buffer().unwrap()
    }
    #[test]
    fn maps_headers_and_rejects_invalid_rows() {
        let parsed = parse_xlsx(fixture(&[(1, (1..=15).collect()), (2, vec![1; 15])])).unwrap();
        assert_eq!(parsed.draws.len(), 1);
        assert_eq!(parsed.issues.len(), 1);
        assert_eq!(parsed.issues[0].row, Some(3));
    }
    #[test]
    fn handles_repeated_and_conflicting_rows_without_guessing() {
        let parsed = parse_xlsx(fixture(&[
            (1, (1..=15).collect()),
            (1, (1..=15).collect()),
            (2, (1..=15).collect()),
            (2, (2..=16).collect()),
        ]))
        .unwrap();
        assert_eq!(parsed.draws.len(), 1);
        assert_eq!(parsed.duplicates, 1);
        assert_eq!(parsed.issues.len(), 1);
    }
    #[test]
    fn rejects_non_xlsx_input() {
        assert!(parse_xlsx(b"not a workbook".to_vec()).is_err());
    }
}
