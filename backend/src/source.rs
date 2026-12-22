use crate::domain::Draw;
use reqwest::{Client, Url};
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tokio_util::sync::CancellationToken;

pub const MAX_FILE: usize = 10 * 1024 * 1024;
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize)]
pub struct NextContest {
    pub contest: i64,
    pub draw_date: String,
    pub latest_contest: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub estimated_prize_cents: Option<i64>,
    pub source: String,
}
#[derive(Clone)]
pub struct Caixa {
    client: Client,
    #[cfg(test)]
    test_base: Option<String>,
}

#[derive(Deserialize)]
struct RateioItem {
    faixa: u8,
    #[serde(default, rename = "numeroDeGanhadores")]
    winners: i64,
    #[serde(rename = "valorPremio")]
    valor_premio: f64,
}

#[derive(Deserialize)]
struct Payload {
    numero: i64,
    #[serde(rename = "dataApuracao")]
    date: Option<String>,
    #[serde(rename = "listaDezenas")]
    numbers: Vec<String>,
    #[serde(default, rename = "listaRateioPremio")]
    rateio: Vec<RateioItem>,
}

impl Caixa {
    pub async fn next_contest(&self) -> Result<NextContest, String> {
        let cancel = CancellationToken::new();
        let base = self.base(&cancel).await?;
        let url = format!("{base}/api/lotofacil");
        let bytes = self.bytes(&url, &cancel).await?;
        decode_next(&bytes, url)
    }
    pub fn new() -> Result<Self, reqwest::Error> {
        Ok(Self {
            client: Client::builder()
                .timeout(Duration::from_secs(30))
                .connect_timeout(Duration::from_secs(10))
                .redirect(reqwest::redirect::Policy::none())
                .user_agent("LotoFacil/0.1 (local statistical research)")
                .build()?,
            #[cfg(test)]
            test_base: None,
        })
    }

    pub async fn base(&self, cancel: &CancellationToken) -> Result<String, String> {
        #[cfg(test)]
        if let Some(base) = &self.test_base {
            return Ok(base.clone());
        }
        #[derive(Deserialize)]
        struct Parameters {
            urlapiloterias: String,
        }
        let bytes = self
            .bytes(
                "https://loterias.caixa.gov.br/Style%20Library/json/params.txt",
                cancel,
            )
            .await?;
        let parameters: Parameters = serde_json::from_slice(&bytes).map_err(|_| {
            "A configuração oficial da Caixa mudou. Tente importar o XLSX manualmente.".to_string()
        })?;
        validate_base(&parameters.urlapiloterias)?;
        Ok(parameters.urlapiloterias.trim_end_matches('/').to_string())
    }

    #[cfg(test)]
    pub(crate) fn for_test(base: String) -> Self {
        let mut source = Self::new().unwrap();
        source.test_base = Some(base);
        source
    }

    pub async fn download(
        &self,
        base: &str,
        cancel: &CancellationToken,
    ) -> Result<Vec<u8>, String> {
        self.bytes(
            &format!("{base}/api/resultados/download?modalidade=Lotof%C3%A1cil"),
            cancel,
        )
        .await
    }

    pub async fn contest(
        &self,
        base: &str,
        number: Option<i64>,
        cancel: &CancellationToken,
    ) -> Result<Draw, String> {
        let suffix = number.map(|n| format!("/{n}")).unwrap_or_default();
        let bytes = self
            .bytes(&format!("{base}/api/lotofacil{suffix}"), cancel)
            .await?;
        let result = decode(&bytes)?;
        if number.is_some_and(|n| n != result.contest) {
            return Err(
                "A Caixa retornou outro concurso. Atualização interrompida sem gravação.".into(),
            );
        }
        Ok(result)
    }

    async fn bytes(&self, url: &str, cancel: &CancellationToken) -> Result<Vec<u8>, String> {
        for attempt in 0..3 {
            if attempt > 0 {
                tokio::select! { _ = cancel.cancelled() => return Err("Operação cancelada.".into()), _ = tokio::time::sleep(Duration::from_millis(500 * attempt)) => {} }
            }
            let response = tokio::select! {
                _ = cancel.cancelled() => return Err("Operação cancelada.".into()),
                response = self.client.get(url).send() => response,
            };
            let mut response = match response {
                Ok(response) if response.status().is_success() => response,
                Ok(response) if (response.status().is_server_error() || response.status().as_u16() == 429) && attempt < 2 => continue,
                Ok(response) => return Err(format!("A Caixa respondeu HTTP {}. Nenhuma alteração aplicada; tente novamente ou importe a planilha.", response.status().as_u16())),
                Err(_) if attempt < 2 => continue,
                Err(_) => return Err("Não foi possível acessar a Caixa. Verifique a internet e tente novamente; o histórico foi preservado.".into()),
            };
            let mut bytes = Vec::new();
            loop {
                let chunk = tokio::select! {
                    _ = cancel.cancelled() => return Err("Operação cancelada.".into()),
                    chunk = response.chunk() => chunk.map_err(|_| "Download interrompido. Nenhuma alteração aplicada.".to_string())?,
                };
                let Some(chunk) = chunk else {
                    return Ok(bytes);
                };
                if bytes.len() + chunk.len() > MAX_FILE {
                    return Err("Arquivo excede o limite de 10 MB.".into());
                }
                bytes.extend_from_slice(&chunk);
            }
        }
        Err("Não foi possível acessar a Caixa.".into())
    }
}

fn validate_base(base: &str) -> Result<(), String> {
    let url = Url::parse(base).map_err(|_| "Endereço oficial inválido.".to_string())?;
    let server = url
        .host_str()
        .and_then(|h| h.strip_suffix(".caixa.gov.br"))
        .and_then(|h| h.strip_prefix("servicebus"));
    if url.scheme() != "https"
        || !server.is_some_and(|n| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit()))
        || url.path().trim_end_matches('/') != "/portaldeloterias"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || url.port().is_some_and(|p| p != 443)
    {
        return Err("A configuração aponta para um endereço não reconhecido da Caixa. Nenhuma requisição enviada a esse endereço.".into());
    }
    Ok(())
}

fn decode_next(bytes: &[u8], source: String) -> Result<NextContest, String> {
    #[derive(Deserialize)]
    struct NextPayload {
        numero: i64,
        #[serde(rename = "numeroConcursoProximo")]
        next: i64,
        #[serde(rename = "dataProximoConcurso")]
        date: String,
        #[serde(default, rename = "valorEstimadoProximoConcurso")]
        estimated_prize: Option<f64>,
    }
    let payload: NextPayload = serde_json::from_slice(bytes)
        .map_err(|_| "A Caixa não informou o próximo concurso e sua data.".to_string())?;
    if !(1..1_000_000).contains(&payload.numero)
        || payload.next <= payload.numero
        || payload.next > 1_000_000
    {
        return Err("Próximo concurso oficial inválido. Tente consultar novamente.".into());
    }
    let estimated_prize_cents = payload
        .estimated_prize
        .filter(|value| value.is_finite() && *value > 0.0)
        .map(|value| (value * 100.0).round() as i64);
    Ok(NextContest {
        contest: payload.next,
        draw_date: crate::domain::parse_date(&payload.date)?,
        latest_contest: payload.numero,
        estimated_prize_cents,
        source,
    })
}

fn decode(bytes: &[u8]) -> Result<Draw, String> {
    let payload: Payload = serde_json::from_slice(bytes)
        .map_err(|_| "Resultado oficial em formato inesperado.".to_string())?;
    let numbers: Result<Vec<i64>, _> = payload.numbers.iter().map(|n| n.parse()).collect();
    let mut draw = Draw::new(
        payload.numero,
        numbers.map_err(|_| "Dezenas oficiais inválidas.".to_string())?,
    )?;
    draw.draw_date = payload
        .date
        .as_deref()
        .map(crate::domain::parse_date)
        .transpose()?;
    for item in payload.rateio {
        if !(1..=5).contains(&item.faixa) {
            continue;
        }
        let hits = 16 - item.faixa;
        let cents = if item.valor_premio.is_finite() && item.valor_premio > 0.0 {
            (item.valor_premio * 100.0).round() as i64
        } else {
            0
        };
        draw.prize_tiers.push(crate::domain::PrizeTier {
            hits,
            winners: item.winners.max(0),
            prize_cents: cents.max(0),
        });
        if cents > 0 {
            match item.faixa {
                1 => draw.prize_15_cents = Some(cents),
                2 => draw.prize_14_cents = Some(cents),
                _ => {}
            }
        }
    }
    draw.prize_tiers.sort_by_key(|a| std::cmp::Reverse(a.hits));
    Ok(draw)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{Router, routing::get};
    #[test]
    fn validates_official_configuration_and_payload() {
        assert!(validate_base("https://servicebus3.caixa.gov.br/portaldeloterias").is_ok());
        assert!(validate_base("http://servicebus3.caixa.gov.br/portaldeloterias").is_err());
        assert!(
            validate_base("https://servicebus3.caixa.gov.br.evil.test/portaldeloterias").is_err()
        );
        assert!(decode(br#"{"numero":1,"listaDezenas":["01"]}"#).is_err());
        let with_rateio = decode(
            br#"{"numero":3835,"dataApuracao":"22/11/2026","listaDezenas":["01","02","03","04","05","06","07","08","09","10","11","12","13","14","15"],"listaRateioPremio":[{"faixa":1,"numeroDeGanhadores":2,"valorPremio":969054.85},{"faixa":2,"numeroDeGanhadores":188,"valorPremio":2161.58},{"faixa":3,"numeroDeGanhadores":7322,"valorPremio":35.0}]}"#,
        )
        .unwrap();
        assert_eq!(with_rateio.prize_15_cents, Some(96_905_485));
        assert_eq!(with_rateio.prize_14_cents, Some(216_158));
        assert_eq!(with_rateio.prize_tiers.len(), 3);
        assert_eq!(with_rateio.prize_tiers[0].hits, 15);
        assert_eq!(with_rateio.prize_tiers[0].winners, 2);
        assert_eq!(with_rateio.prize_tiers[1].hits, 14);
        assert_eq!(with_rateio.prize_tiers[1].winners, 188);
        let accumulated = decode(
            br#"{"numero":3832,"dataApuracao":"17/11/2026","listaDezenas":["01","02","03","04","05","06","07","08","09","10","11","12","13","14","15"],"listaRateioPremio":[{"faixa":1,"valorPremio":0.0},{"faixa":2,"valorPremio":1896.35}]}"#,
        )
        .unwrap();
        assert_eq!(accumulated.prize_15_cents, None);
        assert_eq!(accumulated.prize_14_cents, Some(189_635));
    }
    #[test]
    fn decodes_next_contest_estimated_prize() {
        let next = decode_next(
            br#"{"numero":3860,"numeroConcursoProximo":3861,"dataProximoConcurso":"22/12/2026","valorEstimadoProximoConcurso":1800000.5}"#,
            "https://servicebus3.caixa.gov.br/portaldeloterias/api/lotofacil".into(),
        )
        .unwrap();
        assert_eq!(next.contest, 3861);
        assert_eq!(next.latest_contest, 3860);
        assert_eq!(next.draw_date, "2026-12-22");
        assert_eq!(next.estimated_prize_cents, Some(180_000_050));

        let without_estimate = decode_next(
            br#"{"numero":3860,"numeroConcursoProximo":3861,"dataProximoConcurso":"22/12/2026","valorEstimadoProximoConcurso":0.0}"#,
            "https://servicebus3.caixa.gov.br/portaldeloterias/api/lotofacil".into(),
        )
        .unwrap();
        assert_eq!(without_estimate.estimated_prize_cents, None);
    }
    #[tokio::test]
    async fn http_failure_and_cancellation_are_recoverable() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            axum::serve(
                listener,
                Router::new().route(
                    "/api/lotofacil",
                    get(|| async { axum::http::StatusCode::NOT_FOUND }),
                ),
            )
            .await
            .unwrap()
        });
        let source = Caixa::new().unwrap();
        assert!(
            source
                .contest(
                    &format!("http://{address}"),
                    None,
                    &CancellationToken::new()
                )
                .await
                .unwrap_err()
                .contains("404")
        );
        let token = CancellationToken::new();
        token.cancel();
        assert!(
            source
                .contest(&format!("http://{address}"), None, &token)
                .await
                .is_err()
        );
        server.abort();
    }
}
