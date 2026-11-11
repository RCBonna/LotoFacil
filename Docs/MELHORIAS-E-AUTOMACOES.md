# Avaliação do Projeto, Melhorias e Automações

## 1. Avaliação Geral da Conversa e da Base de Código

A evolução conduzida entre as Etapas 1 e 7 (mais a extensão de Apostas e Volantes) resultou em uma aplicação sólida, bem testada e fiel às restrições de negócio:

### Pontos Fortes
- **Rigor Estatístico e Cronológico:** A separação entre frequência histórica observada e probabilidade teórica (distribuição hipergeométrica) é exemplar. O motor de simulações (`walk-forward-v1` em `backend/src/simulations.rs`) isola estritamente o passado (`history.range(..t)`), impedindo vazamento de dados futuros (*look-ahead bias*), e pareia cada concurso com uma amostra pseudoaleatória sem viés (`SplitMix64` + *rejection sampling*).
- **Integridade Transacional:** O uso do SQLite em modo WAL com migrações transacionais controladas por `PRAGMA user_version` (esquemas 1 → 2 → 3) e confirmação explícita antes de persistir importações garante que falhas de rede ou planilhas corrompidas não afetem a base histórica.
- **Estratégia de Verificação Independente ("Oráculos" Python):** Diante do bloqueio do *Smart App Control* do Windows (erro 4551) sobre os binários de teste do Rust, a criação dos scripts `tests/reference_*.py` combinada com 42 cenários Playwright + auditoria de acessibilidade `@axe-core/playwright` em três resoluções (390, 768 e 1440 px) manteve um padrão elevado de qualidade.
- **Interface e Acessibilidade:** Uso consistente de tokens OKLCH, alinhamento numérico tabular, navegação por teclado (`aria-pressed`, regiões focáveis com `tabIndex={0}`) e cabeçalho/rodapé fixos em `100dvh`.

### Pontos de Atenção e Dívidas Técnicas Identificadas
1. **Documentação Crescida por Empilhamento (`Add-Content`):**
   - Durante o chat, as atualizações em `Docs/MANUAL-DO-USUARIO.md`, `Docs/TECNICA.md`, `Docs/INSTALACAO.md`, `Docs/TESTES.md`, `Docs/CONTINUIDADE.md` e `README.md` foram feitas concatenando blocos ao final dos arquivos.
   - Como consequência, o topo do `README.md` ainda mencionava estar na "Etapa 4" enquanto o final já documentava até a Etapa 7 e Minhas Apostas. Há também seções granulares de ajustes cosméticos no fim de `DESIGN.md` e `MANUAL-DO-USUARIO.md` que podem ser consolidadas.
2. **Carga Silenciosa no Startup (`seed_default_data` em `backend/src/main.rs`):**
   - A alteração recente (registrada em 11/11/2026 no `DIARIO.md`) importa automaticamente `Docs/Lotofácil.xlsx` quando o banco SQLite está vazio (`summary.total == 0`).
   - Embora facilite o primeiro uso, isso altera a premissa original da Etapa 3 (toda gravação passa por prévia e confirmação explícita) e pode interferir em testes que esperam banco inicialmente vazio (`total: 0`, `revision: 0`) caso o arquivo `Docs/Lotofácil.xlsx` esteja presente.
   - **Recomendação:** Condicionar essa carga automática a uma variável de ambiente explícita (ex.: `LOTOFACIL_AUTO_SEED=true`) ou a uma flag de linha de comando (`--seed-if-empty`).
3. **Caminhos Fixados em Tempo de Compilação (`env!("CARGO_MANIFEST_DIR")`):**
   - `backend/src/main.rs` localiza `../frontend/dist` e `../Docs/Lotofácil.xlsx` usando `env!("CARGO_MANIFEST_DIR")`. Isso embute o caminho absoluto da pasta de desenvolvimento no binário, dificultando a Etapa 8 (distribuição independente) e o deploy em servidor.
4. **Estado de Execução em Slot Único em Memória:**
   - `generation.rs`, `combinations.rs` e `simulations.rs` mantêm apenas um `Slot` global em RAM. Reiniciar o processo limpa os jogos gerados e as simulações, e duas abas abertas disputam o mesmo estado.
5. **Desalinhamento Pontual de Versão no Working Tree:**
   - Existem modificações locais não comitadas no repositório (incluindo o registro de 11/11/2026 no `DIARIO.md`), enquanto o arquivo `VERSION` permanece em `2026.11.10 19:55`.

---

## 2. Recomendações de Automações

### 2.1. Pipeline Único de Entrega para Auditoria (`npm run audit:deliver`)
Hoje, cada entrega exige parar o processo PowerShell, rodar `version:audit`, compilar frontend, compilar backend, reiniciar o serviço e testar `/api/health`.
- **Automação proposta:** Criar `scripts/deliver.mjs` acionado por `npm run audit:deliver` que execute em sequência atômica:
  1. Parada segura da instância ativa na porta `4780`.
  2. Atualização do carimbo em `VERSION` (`stamp-version.mjs`).
  3. Verificação estática (`npm run check`, `npm run format:check` e `cargo clippy`).
  4. Compilação (`npm run build` e `npm run build:backend`).
  5. Inicialização do serviço e verificação automática de que `GET /api/health` responde `review_version === VERSION`.

### 2.2. Backup Atômico Online via `VACUUM INTO` e Auto-Backup Pré-Migração
Atualmente, a documentação orienta parar o serviço e copiar a pasta do SQLite manualmente antes de atualizações.
- **Automação proposta no Backend (`storage.rs`):**
  - Antes de aplicar qualquer migração de schema (`if schema < CURRENT_SCHEMA`), executar automaticamente:
    ```sql
    VACUUM INTO 'caminho/backups/auto-pre-schema-vX-YYYYMMDD-HHMMSS.db';
    ```
  - O comando `VACUUM INTO` do SQLite gera uma cópia íntegra, compactada e consistente mesmo com o banco aberto em modo WAL.
  - Expor um botão **"Criar Backup Agora"** na interface (`POST /api/backups`) com verificação automática `PRAGMA integrity_check` na cópia gerada e retenção dos últimos N backups.

### 2.3. Runner Unificado para os Oráculos Python em Porta Efêmera (`npm run test:reference`)
Os scripts `tests/reference_*.py` atualmente exigem que a porta `4780` esteja livre (obrigando a parar o serviço de uso pessoal) e contêm caminhos fixos do Windows.
- **Automação proposta:**
  - Permitir que o backend receba `LOTOFACIL_PORT` (ex.: `0` ou `4781`).
  - Criar `scripts/run-references.mjs` (`npm run test:reference`) que suba uma instância isolada do backend em porta temporária com banco em diretório temporário e execute todos os `tests/reference_*.py` em sequência, sem interromper o serviço pessoal na porta `4780`.

### 2.4. Integração Contínua (GitHub Actions) para Executar a Suíte Rust
Como o *Smart App Control* do Windows bloqueia os executáveis de teste gerados pelo `cargo test` (erro 4551), os 27+ testes unitários do Rust são apenas compilados localmente, mas não executados.
- **Automação proposta:** Adicionar `.github/workflows/ci.yml` rodando em `ubuntu-latest` (onde não há bloqueio 4551) para executar automaticamente em cada push:
  - `cargo test --release --manifest-path backend/Cargo.toml`
  - `cargo clippy --release --manifest-path backend/Cargo.toml --all-targets -- -D warnings`
  - `npm ci && npm run check && npm run format:check && npm run build`
  - `npx playwright test`

### 2.5. Verificação Automática de Novos Sorteios (Agendador Opcional)
- **Automação proposta:** Uma rotina opcional em background (`tokio::time::interval`) ou acionada ao abrir a aplicação quando a última verificação tiver mais de 12 horas (especialmente após as 21h de segunda a sábado, horário de Brasília).
- Ao detectar novo concurso na Caixa, o sistema já prepara a prévia (`JobStatus::Review`) ou notifica no cabeçalho: *"Concurso 3823 disponível para confirmação"*, agilizando a atualização e a conferência de **Minhas Apostas**.

---

## 3. Recomendações de Melhorias de Produto e Arquitetura

1. **Catálogo Local de Estratégias e Simulações Salvas (SQLite Esquema 4):**
   - Permitir salvar textos de regras personalizadas (além dos exemplos fixos) no SQLite com nome, notas e semente padrão.
   - Permitir salvar o resumo de execuções de **Simulações Retrospectivas** no banco para comparar o desempenho histórico da Estratégia A vs. Estratégia B lado a lado ao longo do tempo.
2. **Gerenciamento Completo em Minhas Apostas:**
   - Adicionar opção para **excluir um lote ou aposta registrada por engano** (com confirmação explícita).
   - Adicionar botão **Exportar Apostas (CSV)** na tela Minhas Apostas, incluindo status de conferência, dezenas apostadas, acertos e dezenas faltantes.
   - Resumo consolidado no topo de Minhas Apostas: total de jogos registrados, total já apurados e contagem acumulada de faixas de acerto (11, 12, 13, 14 e 15 pontos).
3. **Empacotamento em Binário Único (`rust-embed`):**
   - Incorporar os arquivos estáticos de `frontend/dist` diretamente no binário `lotofacil-server` em modo release. Isso elimina erros de caminho relativo e permite copiar apenas um único executável para qualquer pasta ou servidor.
4. **Higienização e Consolidação da Documentação:**
   - Reorganizar `Docs/MANUAL-DO-USUARIO.md`, `Docs/TECNICA.md` e `Docs/INSTALACAO.md` por capítulos temáticos em vez de ordem cronológica de entregas, mantendo a ordem cronológica estritamente em `Docs/DIARIO.md`.

