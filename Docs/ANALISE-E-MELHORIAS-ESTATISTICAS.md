# Análise do Projeto e Melhorias em Análise, Geração de Apostas e Conferência

Data da análise: 12/12/2026  
Escopo: Inspeção estática do código (`backend/src/*`, `frontend/src/*`) e auditoria somente leitura da base SQLite local (`%LOCALAPPDATA%\LotoFacil\lotofacil.db`), **sem alteração de código ou dados**.

---

## 1. Resumo Executivo e Premissa Metodológica

O projeto atingiu um nível maduro de engenharia local: arquitetura limpa em Rust/Axum + React/TypeScript, integridade transacional em SQLite (WAL, `PRAGMA user_version = 7`), backtest cronológico sem vazamento de futuro (`walk-forward-v1`) e excelente aderência visual e de acessibilidade.

> **Premissa matemática fundamental:** Em um sorteio uniforme sem reposição de 15 dezenas entre 25 ($\binom{25}{15} = 3.268.760$), nenhuma combinação individual passa a ter maior probabilidade teórica de ser sorteada com base em frequências passadas. Portanto, melhorias sérias em ferramentas de análise lotérica devem mirar quatro frentes concretas e verificáveis:
> 1. **Rigor estatístico** (eliminar vieses de cálculo e separar ruído amostral de estrutura combinatória);
> 2. **Gestão de carteira e cobertura** (evitar sobreposição excessiva entre jogos do mesmo concurso e tornar explícita a seletividade dos filtros);
> 3. **Eficiência e reprodutibilidade** (acelerar busca em filtros restritivos e persistir experimentos/estratégias);
> 4. **Precisão e rastreabilidade na conferência** (cálculo financeiro exato, origem das apostas e diagnóstico real do portfólio jogado).

---

## 2. Diagnóstico Empírico da Base Local (`lotofacil.db`)

### 2.1. Integridade e Cobertura dos Dados

| Indicador da Base Local | Valor Observado | Observação |
| --- | --- | --- |
| Concursos armazenados (`results`) | **3.852** (`1` a `3852`) | **0 lacunas**, **0 concursos sem data** |
| Integridade SQLite (`PRAGMA integrity_check`) | `ok` | Esquema `user_version = 7`, `revision = 33` |
| Concursos com `prize_tiers_json` salvo | **20** (0,52%) | `prize_14_cents`: 20; `prize_15_cents`: 15 (ex.: `3851` acumulou) |
| Apostas registradas (`bets`) | **142** (em 28 concursos: `3822` a `3853`) | 138 conferidas, 4 pendentes (`3853`), 77 conjuntos únicos |
| Tabela de preços (`bet_prices`) | 12 linhas (2 vigências) | Contém vigência futura `2099-01-01` (provável resquício de teste E2E na base pessoal) |

### 2.2. Uniformidade Histórica e Comparação com a Distribuição Hipergeométrica

Nos 3.852 concursos reais:
- **Frequência por dezena:** esperado teórico de **2.311,20** aparições (60,00%).
  - Mais frequentes: `20` (2.400 · 62,31%), `10` (2.389 · 62,02%), `25` (2.389 · 62,02%), `11` (2.369 · 61,50%), `13` (2.351 · 61,03%).
  - Menos frequentes: `16` (2.208 · 57,32%), `08` (2.237 · 58,07%), `17` (2.263 · 58,75%), `06` (2.266 · 58,83%), `23` (2.268 · 58,88%).
  - Estatística $\chi^2 = 22{,}95$ (24 g.l., dentro da faixa central esperada para sorteios uniformes).
- **Soma das dezenas:** média observada **195,16** (teórico: 195,00), desvio-padrão **17,81**, P05 = 166, P25 = 183, P50 = 195, P75 = 208, P95 = 224. A faixa `165–230` cobre **93,59%** dos sorteios.
- **Indicadores estruturais vs. Hipergeométrica teórica** (amostra `N = 3.852`, repetidas `N = 3.851`):

| Indicador | Faixa Central | Observado % | Teórico % | Diferença |
| --- | --- | ---: | ---: | ---: |
| Pares (`K=12`) | 6 a 8 pares | 77,30% | 77,38% | −0,08 p.p. |
| Primos (`K=9`) | 4 a 6 primos | 77,34% | 77,11% | +0,23 p.p. |
| Moldura (`K=16`) | 9 a 11 dezenas | 78,40% | 77,11% | +1,29 p.p. |
| Fibonacci (`K=7`) | 3 a 5 dezenas | 81,93% | 82,07% | −0,14 p.p. |
| Repetidas (`K=15`) | 8 a 10 dezenas | 78,94% | 78,92% | +0,02 p.p. |

- **Linhas e colunas nos extremos:** em 3.852 sorteios, alguma linha ficou zerada em **2,21%** (85 concursos) e cheia (5 dezenas) em **26,32%** (1.014); alguma coluna ficou zerada em **2,10%** (81) e cheia em **27,60%** (1.063).
- **Ciclo das dezenas:** **814 ciclos fechados**, duração média **4,73 concursos** (mín. 3, máx. 11; moda em 4 concursos com 320 ocorrências). Ciclo atual iniciado no concurso `3849` (4 concursos decorridos; dezenas faltantes: `03` e `25`). Maior atraso histórico observado: **12 concursos** (dezena `19`).

### 2.3. Três Achados Críticos (Evidência Direta do Código + SQLite)

#### Achado 1 — Viés *in-sample* em `Análise × Estatísticas` e `Palpite IA`
Em `backend/src/generation.rs` (`suggest`, linhas 678–702, e `palpite`, linhas 825–848), o algoritmo classifica as 25 dezenas em **8 Quentes / 9 Neutras / 8 Frias** usando os últimos 30 concursos e, em seguida, calcula a média de Q/N/F **nos mesmos 30 concursos** (`selected_draws`). Por tautologia amostral, as 8 dezenas que mais saíram nessa janela sempre apresentarão média artificialmente inflada *dentro da própria janela*.

Testando o comportamento real nos últimos **500 concursos** do SQLite (janela de 30 concursos):

| Medição (Janela = 30, 500 alvos) | Média Quentes | Média Neutras | Média Frias |
| --- | ---: | ---: | ---: |
| **In-sample** (como `suggest`/`palpite` calcula hoje) | **5,59** | **5,42** | **3,99** |
| **Out-of-sample** (concurso real seguinte `t`) | **4,81** | **5,40** | **4,78** |
| **Teórico uniforme** (`8/9/8 × 15/25`) | **4,80** | **5,40** | **4,80** |

**Consequência:** ambos os geradores automáticos deslocam artificialmente as faixas para excesso de quentes e déficit de frias, distorcendo a distribuição gerada em relação aos sorteios futuros reais.

#### Achado 2 — Seletividade Oculta de Filtros Conjuntos e Limite `MCH ≤ 12`
1. **Sobrevivência conjunta:** Embora cada filtro típico de `Análise × Estatísticas` pareça amplo isoladamente (`pares 7–8`: 60,2%; `moldura 9–10`: 59,4%; `soma 177–213`: 69,4%; `primos 4–6`: 76,4%; `repetidas 8–10`: 79,0%; `fibonacci 3–5`: 83,8%), a interseção desses 6 filtros (ainda sem contar Q/N/F) cobre apenas **13,8%** dos últimos 500 sorteios reais (69 de 500).
2. **Coincidência Histórica Máxima (MCH):** Com 3.852 concursos no histórico, a probabilidade de um sorteio novo coincidir em 13 ou 14 dezenas com algum concurso passado já é muito alta. Nos **últimos 500 sorteios reais**:
   - `MCH = 14`: **83 concursos (16,60%)**
   - `MCH = 13`: **414 concursos (82,80%)**
   - `MCH = 12`: **3 concursos (0,60%)**
   - `MCH ≤ 11`: **0 concursos (0,00%)**
   - Em todo o histórico (`1..3852`), nunca houve `MCH = 15`.

   Assim, impor `MCH ≤ 12` (ou menor) elimina mais de **99% dos sorteios reais modernos** e encarece severamente o tempo de geração. Hoje a tela `Confira as Regras` não alerta o usuário sobre o quão restritiva é a combinação de filtros escolhida.

#### Achado 3 — Sobreposição Alta e Concentração nas 142 Apostas Reais do Usuário
Analisando as **142 apostas registradas** em 28 concursos (média de 5,07 jogos/concurso, mínimo 4, máximo 10):
- **Sobreposição dentro do mesmo concurso:** média de **10,02 dezenas em comum** entre pares de jogos do mesmo concurso (vs. **9,00** esperado entre dois jogos independentes).
  - **73 de 328 pares (22,3%)** compartilham **12 ou mais dezenas** no mesmo concurso;
  - **63 pares** compartilham **13 ou mais dezenas**;
  - **9 pares** compartilham **14 dezenas** dentro do mesmo concurso (quase o mesmo cartão jogado duas vezes).
- **Concentração de perfil:** `7 pares` em **65,5%** das apostas (93/142, vs. 31,2% teórico); `moldura 9–10` em **93,7%** (133/142, vs. 60,3% teórico); dezenas mais jogadas `01` (108×) e `19` (107×), menos jogadas `02` (52×) e `10` (55×).
- **Repetição entre concursos:** 23 dos 77 conjuntos únicos foram jogados mais de uma vez (até **7 vezes** o mesmo jogo).
- **Resultado das 138 apostas conferidas:** 8 premiadas (**5,80%**: 6 com 11 acertos e 2 com 12 acertos) contra **14,61 premiadas esperadas (10,59%)** no modelo hipergeométrico; total pago **R\$ 483,00**, retorno **R\$ 70,00** (14,49%, saldo **−R\$ 413,00**). A alta correlação entre jogos do mesmo concurso amplia a variância (quando o concurso foge do padrão central do lote, vários jogos erram juntos).

---

## 3. Melhorias nos Padrões de Análise

### 3.1. Referência Teórica Hipergeométrica e Desvio Padronizado (z-score)
- **Situação atual (`analytics.rs`, `Analytics.tsx`):** As tabelas de frequência e distribuição comparam `Janela %` vs. `Geral %`, sem mostrar o esperado teórico nem indicar se uma diferença é ruído normal da amostra.
- **Melhoria proposta:**
  - Exibir coluna opcional ou linha de referência **Teórico %** (hipergeométrica exata para `evens`, `odds`, `primes`, `frame`, `core`, `fibonacci`, `repeated`, `rows`, `columns` e 60,00% para frequências individuais).
  - Calcular o **z-score** da janela selecionada para cada dezena e faixa: ajuda a visualizar imediatamente que uma variação de ±10 p.p. em 30 concursos é ruído esperado ($\sigma \approx 8{,}9$ p.p.), evitando decisões guiadas por flutuação aleatória.

### 3.2. Histórico Completo de Atrasos por Dezena
- **Situação atual:** `Frequency` expõe apenas `delay` (atraso atual exato) e `observed_delay`.
- **Melhoria proposta:** Acrescentar **atraso médio**, **atraso mediano** e **atraso máximo histórico** por dezena (com o concurso em que ocorreu), além do **percentil do atraso atual** em relação ao histórico da própria dezena.

### 3.3. Novos Indicadores Estruturais do Volante
- **Situação atual:** Cobre pares/ímpares, primos, moldura/miolo, Fibonacci, soma, maior sequência, pares consecutivos, repetidas, linhas/colunas e ciclos.
- **Melhoria proposta (todos com referência teórica exata):**
  - **Quadrantes do volante** (4 cantos de 2×2 ou 4 blocos simétricos) e **Diagonais** (principal e secundária);
  - **Distribuição de Finais / Terminações (0–9)** e **Múltiplos de 3** (`{3, 6, 9, 12, 15, 18, 21, 24}`);
  - **Contagem de Linhas/Colunas vazias (0) e cheias (5)**, completando a tabela `Distribuição no Volante`;
  - **Amplitude** (`n15 - n01`) e **dispersão/lacunas** (maior salto entre dezenas ordenadas consecutivas).

### 3.4. Evolução da Tela de Combinações (`combinations.rs`)
- **Situação atual:** Conta ocorrência exata de subconjuntos de tamanho `k = 2..15` e mostra esperança matemática, mas sem atraso nem afinidade.
- **Melhoria proposta:**
  - **Atraso do grupo** (há quantos concursos a dupla/terno/quadra não sai junta) e **último concurso em que ocorreu**;
  - **Matriz de Co-ocorrência / Lift para duplas (`k = 2`)**: comparar a ocorrência observada com o teórico exato $\frac{15 \times 14}{25 \times 24} = 35{,}00\%$, destacando pares com maior desvio (positivo ou negativo) na janela;
  - **Otimização para `k ≥ 5`:** hoje `masks` + `rows` acumulam todos os subconjuntos distintos vistos na janela (em `k = 7` com 3.852 concursos, há até $\binom{25}{7} = 480.700$ entradas). Permitir um modo *Top-N* (ex.: top 1.000 por heap ou filtro de contagem mínima) reduz uso de RAM e tempo de ordenação.

### 3.5. Evolução das Simulações Retrospectivas (`simulations.rs`)
- **Situação atual:** `walk-forward-v1` excelente no rigor cronológico, mas limitado a 100 alvos, 30 s globais, memória volátil (1 slot em RAM), 1 único baseline aleatório e sem métrica financeira.
- **Melhoria proposta:**
  1. **Baseline Analítico Hipergeométrico (variância zero):** além da amostra aleatória pareada (`splitmix64`), exibir o número exato de acertos esperados pela distribuição hipergeométrica para os `N` jogos gerados — elimina o ruído de "sorte/azar do baseline" em janelas curtas.
  2. **ROI Financeiro Retrospectivo:** calcular custo total (via `bet_prices` vigente na data do concurso) vs. retorno (11/12/13 fixos + `prize_14_cents`/`prize_15_cents` quando disponíveis, com sinalização clara quando estimados).
  3. **Modo Walk-Forward Adaptativo para `Análise × Estatísticas`:** hoje a simulação avalia apenas texto fixo; permitir simular a própria síntese adaptativa (recalculando faixas com base estritamente em `..target` a cada concurso) valida se a heurística realmente agrega algo sobre o acaso.
  4. **Persistência e Comparação A/B no SQLite:** salvar execuções de simulação (parâmetros, revisão, distribuição de acertos e resumo financeiro) para comparar Estratégia A vs. Estratégia B lado a lado sem perder resultados ao reiniciar.

---

## 4. Melhorias na Geração de Apostas

### 4.1. Correção Metodológica e Refatoração de `suggest` e `palpite` (`generation.rs`)
- **Corrigir o viés *in-sample* de Q/N/F:** calcular as faixas térmicas usando validação *out-of-sample* rolante (classificar em `t-W..t-1` e medir em `t` nos últimos `M` concursos) ou usar diretamente a referência balanceada em torno do teórico (`4–6 quentes`, `4–6 neutras`, `4–6 frias`), deixando claro o peso descritivo.
- **Eliminar duplicação de código:** extrair a lógica idêntica (~80 linhas) entre `suggest` (linhas 620–702) e `palpite` (linhas 767–848) para uma função compartilhada `synthesize_bounds(&all, window_count)`.
- **Transparência no `Palpite IA`:**
  - Informar explicitamente no resumo caso a busca de 50.000 tentativas tenha caído no `fallback` (pares 6–9 e soma 165–230);
  - Permitir escolher o teto de MCH (ex.: 13 ou 14) e evitar sobreposição excessiva com os jogos já presentes na lista `exclude_games` (hoje só exclui igualdade exata de 15 dezenas).

### 4.2. Controle de Diversificação / Sobreposição Máxima entre Jogos do Mesmo Lote
- **Problema observado na base real:** 22,3% dos pares de jogos apostados pelo usuário no mesmo concurso tinham ≥ 12 dezenas em comum (incluindo 9 pares com 14 dezenas iguais).
- **Melhoria proposta:**
  - Adicionar regra opcional no parser e no gerador: ex. **`no máximo 11 dezenas em comum entre os jogos gerados`** (ou parâmetro de diversidade mínima de Hamming).
  - Na prática, antes de aceitar um candidato `g` no vetor `games` (`generation.rs`, linha 1418), verificar `(mask & prev_mask).count_ones() <= max_internal_overlap`.
  - **Benefício real:** aumenta a **cobertura de cenários** do lote para o mesmo orçamento (menos apostas correlacionadas perdendo juntas no mesmo sorteio).

### 4.3. Diagnóstico de Seletividade em `Confira as Regras` (Pré-Geração)
- **Situação atual:** `POST /api/generation/preview` valida conflitos básicos e mostra os limites interpretados, mas não informa quão restritiva é a regra.
- **Melhoria proposta:**
  - No `preview`, testar as regras contra os **últimos 500 concursos reais** (ou todo o histórico) e contra uma amostra rápida de 10.000 combinações aleatórias, exibindo:
    - *"Aderência histórica: X de 500 concursos recentes (Y%) satisfazem estas regras"*;
    - *"Tamanho estimado do universo válido: ~Z combinações (W% de 3.268.760)"*.
  - Alertar preventivamente quando a taxa de aprovação for `< 1%` (como ocorre ao combinar vários intervalos apertados com `MCH ≤ 12`), evitando frustração com timeout de 30 s.

### 4.4. Desdobramentos, Fechamentos e Geração de Jogos de 16 a 20 Dezenas
- **Situação atual:** `Gerar Jogos` só gera jogos simples de 15 dezenas (`slots = 15 - fixed.len()`); jogos de 16–20 dezenas existem apenas na criação manual em `Minhas Apostas`.
- **Melhoria proposta:**
  - Permitir gerar jogos com **16 a 20 dezenas** (ou selecionar um universo de 17–20 dezenas e aplicar **fechamento matemático / covering design** econômico, ex.: garantia de 13 ou 14 acertos caso as 15 sorteadas estejam dentro das 18 escolhidas, com a quantidade mínima de cartões simples);
  - Mostrar o **custo total do lote** em reais (usando `bet_prices`) ainda na etapa de revisão.

### 4.5. Integração com o Ciclo das Dezenas e Catálogo de Estratégias Salvas
- **Regras de ciclo no parser:** suportar expressões como `incluir faltantes do ciclo atual` ou `pelo menos 1 faltante do ciclo` (usando diretamente `analytics::compute_cycles`), sem prometer ganho probabilístico, apenas automatizando um critério já acompanhado pelo usuário na aba `Análises`.
- **Biblioteca de modelos próprios (SQLite):** permitir salvar, nomear, editar e excluir textos de regras favoritos no SQLite (além dos 6 modelos fixos e do único rascunho em `localStorage`).

### 4.6. Otimização de Performance do Motor de Geração (`generation.rs`)
- **Situação atual:** `start` chama `unrank` + `ns.sort_unstable()` + `evaluate` (que constrói `Draw` e calcula todos os indicadores, inclusive linhas/colunas/sequências) para cada candidato antes mesmo de filtrar os critérios mais baratos.
- **Melhoria proposta:**
  - Avaliar filtros baratos via **operações bit a bit em `u32`** (`(mask & EVENS_MASK).count_ones()`, `(mask & PRIMES_MASK).count_ones()`, `(mask & FRAME_MASK).count_ones()`, `(mask & REF_MASK).count_ones()`) e rejeitar imediatamente antes de alocar `Vec`/`Draw`;
  - Pré-indexar/paralelizar a checagem de `history_draws` (ou checar os 500 concursos mais recentes primeiro e manter o vetor contíguo de `u32` — cache-friendly — em vez de `(i64, u32)` para o fast-path de rejeição), reduzindo drasticamente o tempo em buscas com `MCH ≤ 13` ou `12`.

---

## 5. Melhorias na Conferência e Gestão de Apostas

### 5.1. Correções de Precisão Financeira em `backend/src/bets.rs`
Três pontos objetivos encontrados na auditoria do código e do banco:
1. **Data de referência do preço base (`base15_expr`, linhas 127 e 645):**
   - Hoje consulta `p.effective_from <= date(b.created_at, '-3 hours')`. Para apostas registradas retroativamente (`draw_date < created_at`, já existem **10 apostas** assim na base local), uma mudança futura na tabela de preços alterará retroativamente o valor calculado de 11/12/13 acertos!
   - **Correção:** usar `COALESCE(r.draw_date, b.draw_date)` como data de referência para `base15_expr` e `price_expr`.
2. **Uso dos valores reais de `prize_tiers_json` e alerta para 14/15 sem rateio salvo:**
   - Hoje `compute_gain_cents` ignora os valores de 11/12/13 salvos em `results.prize_tiers_json` (calculando sempre `2x/4x/10x * base15`) e usa `prize_14_cents.unwrap_or(0)` / `prize_15_cents.unwrap_or(0)` silenciosamente. Como **99,48% dos concursos antigos (3.832 de 3.852)** ainda não têm rateio gravado, qualquer aposta retroativa com 14 ou 15 acertos aparecerá com ganho zerado na faixa principal.
   - **Correção:** ler primeiro as faixas reais de `prize_tiers_json` quando presentes; quando `hits >= 14` e `prize_14_cents`/`prize_15_cents` for `NULL`, exibir selo explícito **"Rateio oficial pendente"** com botão direto para chamar `POST /api/results/{contest}/prizes`.
3. **Higiene da tabela `bet_prices`:**
   - Foi detectada na base pessoal uma vigência `2099-01-01` (R\$ 4,00 para 15 dezenas), compatível com resquício de teste E2E executado contra a instância local. Garantir que testes automatizados usem banco isolado (e oferecer ação explícita na UI de Preços para excluir vigências futuras cadastradas por engano).

### 5.2. Rastreabilidade de Estratégia na Aposta (`bets`)
- **Situação atual:** A coluna `bets.source` armazena apenas a origem do concurso alvo (`https://servicebus3.caixa.gov.br/...`, `registro-historico-local`, `registro-historico-manual`). Não há registro de *como* o jogo foi criado.
- **Melhoria proposta:**
  - Adicionar colunas opcionais em `bets` (nova migração de esquema): `origin_type` (`generated`, `palpite_ia`, `manual`, `duplicated`), `strategy_name` e `rules_summary`.
  - Permitir filtrar e agrupar o desempenho em **Minhas Apostas** por estratégia (ex.: *"Análise × Estatísticas vs. Palpite IA vs. Manual"*), respondendo com dados reais qual fluxo gera melhor cobertura e retorno ao longo do tempo.

### 5.3. Painel de Diagnóstico e Saúde da Carteira em `Minhas Apostas`
Aproveitando os dados já presentes no SQLite, adicionar uma seção expansível **Perfil das Minhas Apostas** com:
1. **Conferência Real vs. Esperado Hipergeométrico:** tabela comparando os acertos acumulados (6 a 15) com o esperado teórico para o mesmo volume de apostas conferidas (como feito na Seção 2.3);
2. **Evolução Financeira por Concurso:** gráfico/tabela compacta por concurso mostrando gasto, ganho, saldo do concurso e saldo acumulado;
3. **Diagnóstico de Sobreposição e Cobertura do Próximo Concurso (Pré-Aposta):** para as apostas pendentes (ex.: concurso `3853`), mostrar em um volante 5 × 5 quantas vezes cada dezena aparece no lote, dezenas descobertas (0×) e alerta se dois jogos do mesmo concurso tiverem ≥ 13 dezenas iguais;
4. **Detalhamento por Faixa em Apostas Combinadas (16–20 dezenas):** exibir o desmembramento das premiações multiplicadas (ex.: *"16 dezenas com 14 acertos = 2× 14 acertos + 14× 13 acertos"*), dando transparência total ao valor exibido em `Ganho`.

### 5.4. Teimosinha (Múltiplos Concursos) e Conferência Rápida contra o Histórico
- **Suporte a Teimosinha:** como o usuário já repetiu 23 jogos em múltiplos concursos (até 7× cada), permitir registrar um lote para `N` concursos consecutivos (ex.: 3, 6 ou 12 concursos) ou oferecer botão **"Repetir Jogos do Último Concurso"** em 1 clique com prévia de custo total.
- **Conferir Jogo Avulso no Histórico Completo:** na tela `Minhas Apostas` (ou `Gerar Jogos`), botão **"Testar no Histórico (3.852 concursos)"** para qualquer jogo de 15–20 dezenas, retornando a contagem histórica de 11, 12, 13, 14 e 15 acertos e o concurso de maior coincidência — útil para inspeção descritiva antes de jogar.

### 5.5. Conferência Pós-Importação Mais Informativa
- **Situação atual:** `storage::apply` retorna `report.bets_checked` (apenas a quantidade de apostas conferidas).
- **Melhoria proposta:**
  - Retornar também um resumo imediato de premiação no toast/painel de importação (ex.: *"Concurso 3853 importado · 4 apostas conferidas · 1 premiada (11 acertos · R\$ 7,00)"*) com link direto filtrando **Minhas Apostas** naquele concurso;
  - Se houver apostas registradas para concursos sem `prize_tiers_json`, oferecer botão **"Atualizar rateios das apostas conferidas"** (consultando na Caixa somente os concursos necessários, sem varrer toda a base).

---

## 6. Roadmap Sugerido (Priorização por Impacto × Esforço)

| Prioridade | Frente | Melhoria | Impacto | Esforço |
| :---: | --- | --- | --- | --- |
| **P1** | Conferência | Corrigir `base15_expr` (`draw_date` em vez de `created_at`), ler `prize_tiers_json` real e alertar rateio 14/15 pendente (`bets.rs`) | Alto (precisão) | Baixo |
| **P1** | Geração | Corrigir viés *in-sample* de Q/N/F, unificar `suggest`/`palpite` e sinalizar fallback no `Palpite IA` (`generation.rs`) | Alto (rigor) | Baixo |
| **P1** | Geração | Adicionar filtro de **sobreposição máxima entre jogos do lote** (diversificação) + diagnóstico de sobreposição pré-aposta | Alto (cobertura) | Médio |
| **P2** | Geração | Mostrar **seletividade / aderência histórica** das regras em `Confira as Regras` antes de gerar (alerta para regras `< 1%` como `MCH ≤ 12`) | Alto (UX/clareza) | Baixo |
| **P2** | Análise | Adicionar **Teórico % (hipergeométrica)** e **z-score** nas tabelas de `Análises` + atraso médio/máximo por dezena | Alto (rigor) | Médio |
| **P2** | Conferência | Salvar **origem/estratégia da aposta** em `bets` + painel **Perfil das Minhas Apostas** (real vs. esperado e saldo por concurso) | Alto (gestão) | Médio |
| **P3** | Simulações | Baseline hipergeométrico exato, **ROI financeiro**, walk-forward adaptativo de `Análise × Estatísticas` e persistência A/B no SQLite | Médio-Alto | Médio-Alto |
| **P3** | Geração | Aceleração por bitmask no gerador, **biblioteca de estratégias salvas**, regras de ciclo e **fechamentos / jogos de 16–20 dezenas** | Médio-Alto | Alto |
| **P3** | Conferência | Suporte a **Teimosinha**, conferência rápida de jogo avulso no histórico completo e resumo de prêmios direto na importação | Médio | Médio |

---

*Documento gerado exclusivamente para análise e planejamento estratégico. Nenhum arquivo de código-fonte ou registro do banco SQLite foi alterado.*
