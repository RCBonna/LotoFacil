# Diário do Projeto

## 26/10/2026 — Repositório no GitHub

- Criado o repositório privado `RCBonna/LotoFacil`.
- Descrição: Simulador e análise estatística da Lotofácil.
- Inicializado o Git local com branch inicial `main`.
- Configurado o remoto `origin`: `git@github.com:RCBonna/LotoFacil.git`.
- Nenhum commit ou push realizado; os arquivos permanecem somente locais.
- Erros: nenhum durante a criação e vinculação. A inspeção inicial confirmou a ausência do Git local e do repositório remoto.
- Próximo passo: documentar o plano de construção e testes conjuntos do simulador.

## 26/10/2026 — Base Executável e Documentação

### Alterações e Progresso

- Criados plano de construção/testes, contexto do produto, sistema visual, README e documentação de instalação, uso, arquitetura e testes.
- Registradas as instruções do projeto em `AGENTS.md`.
- Implementado backend Rust/Axum/Tokio com `/api/health`, `/api/status`, erros 404 JSON e frontend compilado servido no mesmo endereço.
- Criada interface React/TypeScript/Vite em tema escuro com azul, cinza e preto; estado vazio real, verificação de conexão, ajuda e roteiro temporário de validação.
- Usada a skill Impeccable com direção já confirmada pelo usuário. Revisões estática de layout e mecânica executadas por dois agentes independentes, conforme a referência da skill; sem bloqueios. Detector geral e de layout sem achados. Revisão visual feita em capturas desktop, tablet e celular.
- Scripts iniciam backend/frontend e encerram a árvore de processos. Serviços limitados a `127.0.0.1`; artefatos Rust fora do OneDrive.
- Instalado Rust 1.99.1 no perfil local, sem modificar PATH global; MSVC já disponível. Dependências npm/Cargo fixadas nos lockfiles; Chromium instalado para testes.
- A planilha original permanece intacta: SHA256 `49794548D2BE9DF7FB3137A618A27F9EC54F1968DBB6A93338B33424682F42D5`, conferido antes/depois da implementação.
- Nenhum banco SQLite, importação, análise ou geração de jogos implementado nesta etapa. Nenhum commit ou push.

### Erros e Correções

- Rustup inicialmente executado com nome de arquivo diferente de `rustup-init.exe` retornou erro de proxy. Corrigido o nome no diretório temporário e instalação concluída.
- npm inicialmente retornou `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. Resolvido com `NODE_USE_SYSTEM_CA=1` na sessão; TLS permaneceu validado e a configuração de segurança não foi relaxada.
- Inspeção visual encontrou foco automático indevido no título na primeira renderização de desenvolvimento (StrictMode). Ajustado para focar somente ao mudar de página; teste integrado confirmou a correção.
- Cancelamento de verificação também interrompe requisições paralelas remanescentes em caso de falha.

### Evidências de Validação Técnica

- `npm run check`: aprovado.
- `npm run build`: aprovado; JS inicial aproximadamente 240 kB / 76 kB gzip.
- `cargo test --manifest-path backend/Cargo.toml`: 3 testes aprovados, sem rede ou banco.
- `cargo clippy --manifest-path backend/Cargo.toml --all-targets -- -D warnings`: aprovado.
- `cargo fmt`: aplicado aos arquivos novos.
- `npm run build:backend`: compilação release aprovada.
- `npm run test:e2e`: 10 testes aprovados, incluindo rede indisponível, timeout, resposta incompatível/HTML, ajuda por teclado, estado temporário do roteiro e acessibilidade Axe nos tamanhos 1440, 768 e 390 px.
- `npm run format:check`: aprovado.
- Teste integrado com backend real: conexão aprovada; sem erros JavaScript, sem foco inicial indevido e sem overflow em 390, 641, 768, 1024 e 1440 px.
- `npm run dev` iniciou ambos os serviços; Ctrl+C liberou as portas 5173 e 4780, confirmado por inspeção de listeners.
- Produção local: `npm start` serviu frontend e API em `127.0.0.1:4780`; recursos carregaram, API ausente retornou JSON 404 e asset ausente retornou 404.
- Capturas locais ignoradas pelo Git em `.local/qa` e `test-results`; não são dados oficiais nem entregas de análise.

### Pendente de Validação Conjunta

- Conferir a tela e o roteiro com o usuário. Aceite do usuário ainda não registrado.
- Após aceite, implementar a etapa 3: importação oficial/manual, validação e atualização incremental em SQLite.

## 26/10/2026 — Versão de Auditoria, Layout Fixo e Importação SQLite

### Solicitação e Escopo

- Usuário autorizou o próximo passo prioritário e pediu versão visível a cada entrega, com cabeçalho/rodapé fixos e scroll central. Implementada etapa 3; indicadores continuam na etapa 4.
- Regra registrada em `AGENTS.md`. Fonte única `VERSION`, comando `npm run version:audit`, fuso America/Sao_Paulo. Frontend e backend incorporam a mesma revisão; mistura de revisões é recusada pela tela.

### Alterações

- Layout em `100dvh` com cabeçalho/rodapé fora do `main` rolável; tabela com scroll horizontal próprio e números/cabeçalhos alinhados à direita.
- SQLite fora do OneDrive, com WAL, esquema versão 1, tabela de concurso/15 dezenas e metadados operacionais separados.
- Importação por XLSX oficial ou arquivo selecionado; validação por cabeçalhos, resumo antes da gravação, rejeições/divergências explícitas e preservação dos arquivos originais.
- Tarefas serializadas com progresso, cancelamento de leitura, descarte de prévia e confirmação transacional. Falhas revertem o lote; não há substituição automática.
- Atualização consulta último concurso e somente ausentes/novos; limite de 500 consultas individuais e opção explícita de histórico XLSX para uma carga maior.
- Consulta por concurso, paginação de 30 e documentação de instalação/uso/arquitetura/testes atualizada.
- Revisões independentes de layout e detector, conforme Impeccable, sem bloqueios materiais; inspeção visual real em desktop, tablet e celular.

### Erros e Correções

- Perfil Rust debug bloqueado pelo Controle de Aplicativo do Windows (4551) em scripts de dependências. Configuração release compilou e os testes passaram sob a mesma política, sem desativação ou alteração das proteções. Scripts usam release, alinhados ao executável distribuído localmente.
- Compilação release inicialmente encontrou acesso negado ao substituir o executável da versão anterior em uso. Encerrada a instância anterior pelo terminal e recompilado. Documentada a ordem: parar, versionar, compilar e reiniciar.
- Ajustado acompanhamento de tarefa para distinguir timeout de desmontagem normal e permitir retomar consulta sem reiniciar a importação.

### Validação e Dados Reais

- 16 testes Rust release e 13 testes de interface aprovados; TypeScript, build frontend, Clippy release e formatação aprovados.
- Teste incremental com servidor simulado confirmou que concursos já presentes não são consultados novamente e que lacunas/novos são preenchidos sem duplicação.
- Carga real via interface e Caixa: 3.813 novos, zero inválidos/divergências, concursos 1 a 3813 e zero lacunas. Revisão de dados 1.
- Reimportação do XLSX local: zero novos e 3.813 repetidos. Atualização real: zero novos nesta consulta; total e revisão de dados preservados.
- Busca por concurso 1 e scroll central com chrome fixo aprovados. Capturas de integração em `.local/qa`, ignoradas pelo Git.
- XLSX original preservado: SHA256 `49794548D2BE9DF7FB3137A618A27F9EC54F1968DBB6A93338B33424682F42D5`.
- Nenhum commit/push. Auditoria do usuário da etapa 3 ainda pendente; próximo passo após ela: indicadores e comparação de janelas.

### Entrega para Auditoria

- `Versão: 2026.10.26 20:09`, gravada por `version:audit`, incorporada em frontend e backend, recompilada e reiniciada em `127.0.0.1:4780`.
- Após reinício: 3.813 concursos preservados, revisão dos dados 1, esquema SQLite 1, `PRAGMA integrity_check` retornou `ok`; tabela `results` conferida com exatamente concurso e 15 colunas de dezenas.
- Reexecutados na revisão final: 16 testes Rust release, 13 testes Playwright, TypeScript, build, Clippy e formatação aprovados.
- Axe com banco real em 1440/768/390 px: sem violações nas regras configuradas; sem erros JavaScript ou overflow horizontal da página. Capturas finais inspecionadas.
- Um script avulso de inspeção Axe exigiu contexto explícito (`browser.newContext()`); ajustado o harness e repetida a inspeção com sucesso, sem alteração no produto.

## 26/10/2026 — Iniciador PowerShell e Indicadores Estatísticos

### Escopo e Alterações

- Usuário pediu PS1 copiável para a Área de Trabalho e autorizou a próxima etapa; implementada etapa 4. Combinações permanecem na etapa 5, após auditoria.
- Criado `Iniciar-LotoFacil.ps1`, compatível com Windows PowerShell 5.1, UTF-8 com BOM. Inicia executável já compilado em segundo plano, aguarda prontidão, abre navegador, reutiliza instância da mesma revisão, gera logs fora do projeto e oferece `-Parar`/`-SemNavegador`. Nenhuma cópia foi colocada automaticamente na Área de Trabalho.
- Implementado motor Rust de indicadores e endpoint `/api/analytics`; leitura de revisão/resultados no mesmo snapshot transacional, sem alterar dados.
- Janelas completo, últimos N e intervalo; frequências, atrasos exatos quando aferíveis, ranking 8/9/8, pares/ímpares, primos, moldura/miolo, Fibonacci, soma, sequências, repetições, linhas/colunas, histogramas e conferência por concurso.
- Criada tela Análises com filtros, tabelas comparativas, mapa interativo, definições e resumo descritivo. Preservados cabeçalho/rodapé fixos e scroll central. Usada skill Impeccable; duas revisões independentes (layout e detector) sem bloqueios, além de inspeção visual real.
- Atualizados plano, manuais, instalação, arquitetura e roteiro de testes. Criada referência independente Python padrão, somente leitura, para comparar cálculos da API com SQLite.

### Erros e Limitações

- Windows bloqueou execução do novo harness de testes Rust com erro 4551. Ele compilou, mas a suíte atual de 22 testes não foi executada; não declarar aprovação. Nenhuma alteração de política de segurança foi feita. Aplicação release executou normalmente e foi validada pela API com referência independente.
- Clippy identificou cast redundante num helper de teste; corrigido e Clippy aprovado.
- Preparação de uma base temporária apontou inicialmente para `backend/schema.sql`; corrigido para `backend/src/schema.sql` antes de qualquer parada ou alteração da base real.

### Validação Realizada

- 19 testes de interface aprovados; TypeScript, build frontend, compilação release e Clippy aprovados.
- Iniciador testado pelo Windows PowerShell 5.1 a partir de cópia em outra pasta: inicialização em segundo plano, parada, prontidão e reutilização do mesmo PID. Sem Node/Cargo para iniciar uma versão já compilada.
- Referência independente: sete janelas verificadas sobre a base real de 3.813 concursos/revisão 1. Médias, histogramas, modos/empates, frequências, atrasos, classes, comparações e exemplos conferiram.
- Mesma referência executada em bases SQLite temporárias: concursos 1 e 3 (lacuna e predecessor ausente), depois base vazia. Sete janelas por base aprovadas. Base real restaurada sem alteração: 3.813 concursos, revisão 1.
- Axe com dados reais em 1440, 768 e 390 px: sem violações nas regras configuradas, sem erros JavaScript e sem overflow horizontal da página. Capturas de análises e indicadores inspecionadas.
- Nenhum commit/push. Auditoria do usuário da etapa 4 pendente.

### Revisão Entregue

- `Versão: 2026.10.26 20:28`; frontend e backend recompilados, serviço iniciado pelo PS1 copiado e executado com diretório corrente no TEMP, fora do projeto.
- Nova conferência independente após reinício: sete janelas aprovadas na base real, 3.813 concursos, revisão 1. Três consultas de janela inválida também foram recusadas pela API com HTTP 400.
- Verificações finais de formatação (Rust/Prettier), tipos, builds, Clippy e whitespace concluídas. Limitação de execução dos testes Rust permanece documentada.

## 26/10/2026 — Documentação e Publicação Autorizada

- Usuário solicitou atualização da documentação, commit, push e desligamento do computador após concluir a publicação.
- Documentados diagnóstico do Smart App Control, requisitos de assinatura de código, ausência de certificado disponível e automação ainda não implementada. Políticas do Windows preservadas.
- Criado documento de continuidade com estado implementado, evidências, limitação dos testes Rust e próxima etapa.
- Planilha original, SQLite, arquivos temporários e credenciais de assinatura mantidos fora do Git. Dados locais permanecem preservados.
- Versão de interface mantida em `2026.10.26 20:28`: esta entrega somente documenta e publica o código já entregue.
- Implementação publicada no commit `0754aacd803ea52dd5c185ba9a8ab606a8c095e9`, em `origin/main`; hash local conferido com o GitHub após o push.
- A checagem do primeiro staging identificou linhas vazias extras no fim de alguns arquivos novos; normalizadas antes do commit, sem mudança funcional.
- Tipos, formatação e referência independente em sete janelas novamente aprovados antes da publicação. A suíte Rust continua com a limitação Windows documentada.
- O desligamento autorizado pelo usuário será solicitado após confirmar a sincronização deste registro documental. Nenhum fechamento forçado de aplicativos foi solicitado.
