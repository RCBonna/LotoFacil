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

## 27/10/2026 — Etapa 5: Combinações

- Usuário autorizou retomar o serviço e implementar a próxima funcionalidade. Serviço iniciado, SQLite preservado (3.813 concursos, revisão 1).
- Implementadas consulta específica e ranking de grupos de 2 a 15 dezenas; janelas completa, recentes e intervalo; resultados paginados, progresso, cancelamento e cache do último cálculo por revisão/janela/grupo/tamanho.
- Contagem em thread de trabalho, máscaras de 25 bits e índice combinatório denso. Limite estrutural C(25,k), até 5.200.300 contadores; apenas um cálculo ativo e um resultado em memória, sem persistência adicional.
- Correções durante implementação: integração da rota/tela, referência de tipos Rust, remoção de botão duplicado, índice combinatório pré-calculado e liberação do cache anterior antes do novo cálculo.
- Validação: TypeScript, build frontend/backend, Clippy com warnings negados e Prettier aprovados; 22 testes Playwright aprovados, incluindo tela real e Axe em 390/768/1440 px; screenshots inspecionados. Referência Python independente conferiu os 14 tamanhos, todas as páginas em três concursos, desempates, cache, consulta zero, janela vazia, entradas inválidas e cancelamento. Ranking k=8 sobre os 3.813 concursos: 1.081.575 grupos observados, aproximadamente 1,34 s nesta máquina.
- Suíte Rust (24 testes definidos) compilou, mas o harness não concluiu nem produziu resultados; execução interrompida. Bloqueio Windows era conhecido, mas a causa da tentativa atual não foi confirmada por evento. Nenhuma política alterada.
- Sem commit ou push. Etapa 6 aguarda validação do usuário.
- Entrega final: `Versão: 2026.10.27 07:19`, serviço recompilado e reiniciado; saúde e revisão confirmadas, base continua com 3.813 concursos/revisão 1. Documentos de usuário, técnica, instalação, testes, plano e continuidade atualizados.

## 27/10/2026 — Atalhos de Paginação

- Pedido: acesso direto ao início e ao fim das listas.
- Implementados botões Início/Fim em Resultados e Combinações, indicador Página X de Y e estados desabilitados nas extremidades. Layout permite quebra em telas pequenas; mantidos cabeçalho/rodapé fixos.
- API de resultados passa a aceitar página por offset; cursor anterior preservado. Não se pressupõe sequência sem lacunas.
- TypeScript, build frontend e Clippy aprovados. Versão da entrega: 2026.10.27 07:28. Testes de navegação direta preparados para desktop/celular; resultado registrado após execução.
- Manuais e instruções de atualização ajustados. Sem commit/push.
- Validação concluída: 24 testes Playwright aprovados (incluindo saltos e retorno após salto em 390/1440 px), Axe nas telas existentes sem violações nas regras testadas; API confirmou página final 127 com 3 registros e concurso 1, além de rejeição de páginas inválidas/parametrização ambígua. Prettier aprovado. Serviço ativo na versão 2026.10.27 07:28.

## 27/10/2026 — Formatação dos Percentuais

- Coluna Por Concurso em Combinações passa a exibir sempre duas casas decimais no padrão pt-BR (66,67%, 60,00%, 0,00%). Valores calculados/API permanecem com a precisão original.
- Formatação restrita aos percentuais da coluna solicitada; contagens continuam inteiras. Build frontend/TypeScript aprovados. Versão: 2026.10.27 07:39.
- Sem novas dependências ou mudanças de instalação. Sem commit/push.
- Serviço recompilado/reiniciado; verificação no navegador confirmou duas casas nas 30 linhas da primeira página, incluindo 66,67%, 63,33% e 60,00%.

## 27/10/2026 — Etapa 6: Geração de Jogos

- Usuário confirmou que desejava gerar novos jogos e autorizou implementação.
- Adicionada tela Gerar Jogos com exemplos, semente opcional, interpretação local, revisão explícita, classes congeladas, confirmação, indicadores por jogo, paginação Início/Fim, cópia e CSV com metadados de reprodução.
- Backend interpreta quantidade/janela/fixas/excluídas/filtros exatos e intervalos; trechos desconhecidos e conflitos impedem confirmação. Snapshot/revisão e regras ficam no servidor; confirmação por id, com bloqueio de revisão antiga e concorrência.
- Geração percorre índices combinatórios por permutação afim com semente FNV-1a, sem jogos duplicados. Limites 10.000 jogos/30 segundos; cancelamento e universo esgotado preservam jogos válidos parciais. Nenhuma gravação de apostas/histórico ou nova dependência.
- Referência Python independente aprovada: três exemplos com filtros e reprodução; classes recalculadas a partir dos últimos 30 resultados; todos os indicadores, fixas/excluídas, 10.000 jogos únicos, rejeição de conflitos/trechos desconhecidos, entrega parcial de universo unitário e cancelamento.
- Erros corrigidos: largura numérica no parser; avisos Clippy; tabela horizontal sem foco de teclado detectada por Axe, corrigida com região rotulada e tabindex.
- TypeScript e Clippy com -D warnings aprovados. 24 testes anteriores passaram; três novos testes detectaram a falha de acessibilidade acima e foram repetidos após correção. Resultado final registrado abaixo.
- Suíte Rust: três testes de domínio adicionados (parser, conflitos e unranking); compilados por Clippy --all-targets. Execução unitária não validada nesta etapa devido ao histórico de bloqueio/não conclusão no Windows; não relatar aprovação dessa suíte.
- Manuais, técnica, instalação, plano e design atualizados. Versão final prevista: 2026.10.27 07:56. Etapa 7 aguarda validação conjunta. Sem commit/push.
- Validação final: três testes novos aprovados após correção, com Axe sem violações nas regras testadas em 390/768/1440 px, CSV com metadados/10 jogos e bloqueio de texto desconhecido. Total de cenários de interface aprovados nesta etapa: 24 anteriores + 3 novos. Screenshots desktop/celular inspecionados. Prettier e git diff --check aprovados.
- Serviço recompilado/reiniciado em 2026.10.27 07:56; saúde conferida. Base permanece com 3.813 concursos, revisão 1, sem lacunas.

## 27/10/2026 — Coincidência Histórica na Geração

- Pedido: impedir jogos já sorteados e permitir limites de dezenas já ocorridas juntas; quarto exemplo com primos/pares/ímpares.
- Bloqueio de jogos idênticos implementado como padrão de máximo 14 dezenas em comum. Texto permite teto de 10 a 14 contra qualquer concurso do histórico local completo, independentemente da janela dos indicadores; limites duplicados/inválidos bloqueados.
- Revisão mostra teto, quantidade/intervalo/lacunas do histórico comparado; tabela informa máximo exato por jogo. CSV inclui regra, coincidência e histórico comparado. Algoritmo v2 registra a mudança de comportamento/reprodução; snapshots de máscaras ficam em memória.
- Referência independente aprovada contra 3.814 concursos: concurso 1 bloqueado mesmo com janela recente de um concurso; teto padrão e todos os tetos 10..14; máximo recalculado por interseção de conjuntos; limites inválidos/repetidos e frase de proteção padrão.
- TypeScript, builds e Clippy aprovados. Corrigido aviso Clippy na atualização de progresso. Versão: 2026.10.27 14:49. Testes de interface em execução; resultado abaixo. Sem commit/push.
- Suíte completa de interface: 27 testes aprovados, incluindo Exemplo 4, teto na revisão, coluna de coincidência, conteúdo CSV e Axe em três resoluções. Referência histórica independente aprovada.
- Ajustada ajuda de reprodução para exigir também o mesmo histórico completo. Versão final de auditoria: 2026.10.27 14:51; nova compilação/reinício para essa entrega.
- Entrega final 14:51 reiniciada e conferida; três cenários da geração repetidos após ajuste da ajuda e aprovados. Screenshots inspecionados; regra e Exemplo 4 confirmados na interface. Histórico local: 3.814 concursos, revisão 2.

## 27/10/2026 — Modelos Selecionados e Repetição entre Concursos

- Pedido: substituir nomes genéricos dos exemplos, destacar botão clicado e remover marcação ao editar; avaliar repetição entre concursos consecutivos, especialmente 7..14 dezenas.
- Modelos renomeados por regras, com aria-pressed, destaque, marca e mensagem do modelo ativo. Edição de texto limpa seleção; semente não interfere.
- Acrescentada seção explícita em Análises reaproveitando o histograma repeated existente, cobrindo 5..15 dezenas e comparação janela/histórico/referência uniforme. Pares sem antecessor não entram no denominador; não liga lacunas.
- Conferência da base local: 3.814 concursos, 3.813 pares; 9 repetidas em 1.237 pares = 32,44%. Referência hipergeométrica 32,15%, média teórica 9. Sem atribuição preditiva.
- TypeScript/build frontend aprovados; sem mudança de cálculo/persistência no backend. Versão: 2026.10.27 15:02. Testes de seleção e da tabela real preparados; resultado registrado após execução. Sem commit/push.
- Validação final: 28 testes Playwright aprovados, incluindo seleção/troca/edição/seed, tabela real e Axe em desktop/tablet/celular. Referência Python independente recalculou interseções consecutivas, histograma e média; confirmou 1.237/3.813 = 32,4416469971% e referência 32,1543949388%, soma teórica 100%/média 9. Screenshots dos botões e tabela inspecionados. Prettier aprovado; serviço recompilado/reiniciado na versão 15:02.

## 28/10/2026 — Datas dos Concursos e Prévia da Atualização

- Usuário solicitou data do concurso no SQLite/tabela, data+dezenas antes de incluir até 10 novos e horário da última importação ao entrar.
- Migração SQLite 1→2 transacional, date nullable para legado; parser gregoriano para JSON oficial e texto/Excel na planilha; divergências preservadas. Atualização detecta legado e usa XLSX completo para preencher datas, retornando depois ao incremental.
- UI inclui Data do Sorteio, última importação confirmada com segundos/fuso São Paulo e prévia completa para 1..10 concursos novos; acima de 10 somente resumo. Datas preenchidas aparecem no resumo; revisão descartada não altera último horário.
- Backup com serviço parado, integrity_check ok, fora do OneDrive: LOCALAPPDATA/LotoFacil/backups/before-dates-20261028-073252-0.db (e cópia do caminho virtualizado sufixo -1).
- Teste isolado aprovado: migração de banco v1, preservação, datas ISO/ptBR/Excel, ano bissexto/invalidade, limites 10/11, prévia antes de gravar, confirmação, idempotência, divergência e cancelamento.
- Enriquecimento real autorizado pelo pedido de datas: fonte oficial retornou 0 novos, 0 inválidos, 0 divergências e exatamente 3.815 datas preenchíveis. Somente nesse cenário foi confirmada a transação: total permanece 3.815, revisão 3→4, nenhuma dezena alterada, datas pendentes 0. Último concurso 3815 em 27/10/2026.
- TypeScript, builds e Clippy aprovados. Erro Clippy sobre função após testes corrigido movendo parser; fixtures incrementais ajustadas para datas. Referência independente de análises passou a selecionar colunas numéricas explicitamente.
- Versão: 2026.10.28 07:34. Testes de interface em execução. Sem commit/push.
- Validação final: 30 testes Playwright aprovados (incluindo prévias 10/11 e data/hora São Paulo). Referência independente de análises aprovada em sete janelas após a migração, base 3.815/revisão 4. Axe real e ausência de overflow aprovados em 390/1440 px; screenshots inspecionados.
- Comparação somente leitura com o backup confirmou identidade de todos os concursos e 15 dezenas; 3.815/3.815 datas preenchidas, user_version 2 e integrity_check ok. Última importação persiste após reinício. Prettier aprovado. Um helper visual precisou usar newContext para executar Axe; corrigido, sem mudança do produto.

## 28/10/2026 — Concurso Selecionado no Volante

- Pedido: clicar em um jogo da tabela para visualizar no volante lateral, inicialmente sem seleção.
- Implementados seleção por linha/botão do concurso, teclado Enter/Espaço, destaque da linha, 15 dezenas marcadas e identificação por concurso/data. Incluído Limpar Volante; consulta/página/revisão removem seleção.
- Volante acompanha rolagem no desktop; telas menores levam ao painel após selecionar. Imagem acessível descreve as dezenas; seleção usa cor, peso e sublinhado.
- TypeScript/build frontend aprovados. Corrigido helper de edição que tentou reatribuir variável const; nenhum impacto nos dados.
- Versão: 2026.10.28 07:54. Testes de clique/teclado/limpeza/página e Axe em 390/768/1440 px preparados; resultado registrado abaixo. Sem alteração de SQLite, commit ou push.
- Ajustes da regressão: testes antigos buscavam qualquer role=status e ficaram ambíguos com a legenda acessível do volante; seletores foram delimitados ao painel de conexão. A interrupção do primeiro runner também encerrou o serviço local; ele foi reiniciado e os oito cenários afetados por conexão recusada foram repetidos. Sem alteração dos dados.
- Validação final: 33 cenários de interface aprovados (25 da regressão e oito reexecutados após reinício), incluindo as três resoluções do volante e Axe sem violações nas regras testadas. Cliques, teclado, correspondência exata das 15 dezenas, limpeza e paginação conferidos; screenshots inspecionados. Builds, TypeScript e Prettier aprovados. Serviço ativo na versão 2026.10.28 07:54.

## 04/11/2026 — Publicação Autorizada

- Usuário solicitou commit e push das entregas acumuladas: combinações, geração/regras históricas, paginação, repetição entre concursos, datas/importação e seleção no volante.
- Conferência atual: TypeScript e Prettier aprovados; branch main alinhada ao origin/main antes da publicação. Testes funcionais anteriores estão registrados acima, sem alegar nova execução nesta publicação.
- Banco SQLite, backups, XLSX, credenciais e artefatos locais permanecem ignorados. Versão funcional preservada (2026.10.28 07:54); nenhuma mudança de código nesta etapa de publicação.

## 04/11/2026 — Etapa 7: Simulações Retrospectivas

- Usuário autorizou a primeira entrega de teste retrospectivo com referência aleatória.
- Implementados revisão de regras/intervalo/semente, execução cronológica, progresso/cancelamento, quantidades pareadas por alvo, distribuição 0..15 com destaque 11..15, média/melhor por alvo, metadados de treino/classes e exportações resumo CSV/experimento JSON.
- Estratégia recebe somente prefixo de concursos anteriores; classes e teto histórico congelados por alvo, com repetidas usando alvo−1 e ignorando quando o predecessor necessário não está disponível. Alvos ausentes, sem treino ou com quantidade parcial são explícitos.
- Aleatório separado: SplitMix64 com rejection sampling de ranks e unranking, sem filtros e sem duplicatas por alvo. Mesma quantidade efetiva da estratégia, sementes derivadas por alvo/grupo. Sem uso do resultado para escolher jogos ou ajustar filtros.
- Limites: 100 alvos no intervalo, 1.000 jogos/alvo, 100.000 candidatos/alvo e 30 s globais. Cancelar/tempo descarta alvo incompleto; resultados pareados concluídos permanecem. Sem persistência de simulações ou alteração do histórico oficial.
- Conferência independente em SQLite temporário aprovada: histogramas/acertos, regras, classes, tamanho dos grupos, reprodução de jogos, amostragem aleatória recalculada em Python, lacunas/predecessor, parcial, revisão antiga, regras inválidas e cancelamento. Alteração do alvo/futuro não mudou os jogos gerados; pontuação de 15 acertos foi possível sem veto indevido pelo próprio alvo.
- Validação: 36 testes Playwright aprovados, incluindo Simulações real/CSV/JSON/Axe em 390/768/1440 px; TypeScript/builds, Rustfmt, Clippy --all-targets com -D warnings e Prettier aprovados. Screenshots inspecionados. Execução do harness unitário Rust não foi validada nesta etapa; mantém-se a limitação Windows registrada anteriormente.
- Correções: helper de edição com const reatribuído impediu inicialmente derivação Serialize da janela; corrigido. Roteiro de validação conjunta atualizado para os critérios de simulação.
- Base observada nesta sessão: 3.820 concursos, revisão 5, datas completas, sem lacunas (atualização anterior do usuário). Nenhuma importação feita nesta implementação.
- Versão final: 2026.11.04 20:11; recompilação/reinício e rechecagem da tela após ajuste do roteiro. Etapa 8 aguarda validação conjunta. Sem commit/push.
- Rechecagem final aprovada: três cenários de Simulações e roteiro de validação (4 testes), na versão 20:11; saúde local e git diff --check conferidos. Serviço permanece no ar.

## 04/11/2026 — Composição dos Indicadores no Volante

- Usuário pediu a referência do mapa de frequências aplicada aos quadros Indicadores por Concurso e Distribuição dos Indicadores, quando houver composição possível.
- Adicionados dois volantes independentes: clique/teclado na linha do resumo e seletor da distribuição. Grupos fixos Pares/Ímpares/Primos/Moldura/Miolo/Fibonacci; linha selecionada destacada e contagem/definição no painel.
- Soma, sequências, pares consecutivos e repetição ficam sem marcação com explicação de dependência de concurso. Não transformar médias ou bins em sorteios fictícios. Mapa de Frequências preservado.
- Mesmo layout de duas colunas no desktop e empilhamento responsivo; painéis acompanham rolagem e seleção leva ao painel em telas estreitas. Sem modificação de backend/SQLite além da versão incorporada.
- TypeScript/build frontend aprovados. Versão: 2026.11.04 20:46. Testes das seis composições, independência entre quadros, casos não representáveis, teclado e Axe em três resoluções preparados; resultados abaixo. Sem commit/push.
- Validação final: 39 testes Playwright aprovados, incluindo grupos exatos nos dois painéis, seleções independentes, quatro casos não representáveis, teclado, Axe e overflow em 390/768/1440 px. Screenshots dos painéis inspecionados; TypeScript/builds, Prettier e git diff --check aprovados. Serviço ativo na versão 2026.11.04 20:46.

## 04/11/2026 — Visual dos Volantes Inspirado no Modelo

- Usuário pediu cores, imagens e cabeçalho similares ao volante enviado, preservando o layout dos números.
- Criada superfície compartilhada LotterySlip: cabeçalho magenta, trevo vetorial de quatro pétalas, wordmark branco itálico, marcas decorativas e fundo amarelo-claro. Aplicada a Resultados, Mapa de Frequências e aos dois volantes de indicadores, mantendo ordem/grade 5×5 e interações.
- Seleções em magenta escuro com texto claro; Q/N/F e distinção semântica das frequências preservadas com tints claros. Foco ajustado para a superfície clara e wrappers posicionados conforme as grades responsivas anteriores.
- TypeScript/build frontend aprovados. Sem imagem/fontes externas, pacotes novos, alteração de API ou SQLite. Versão: 2026.11.04 21:23. Validação de contraste, comportamento e capturas visuais em andamento; resultados abaixo. Sem commit/push.
- Validação final: suíte completa com 39 testes Playwright aprovada, incluindo Axe em 390/768/1440 px, seleção/teclado e conjuntos exatos. Cabeçalhos/trevo/cores conferidos em capturas de Resultados, Frequências e Indicadores. Grade e interações preservadas; Prettier e git diff --check aprovados. Serviço ativo na versão 2026.11.04 21:23.

## 04/11/2026 — Remoção do Sublinhado dos Volantes

- A pedido do usuário, removido sublinhado das dezenas marcadas nos volantes de Resultados e composição dos indicadores; destaque por preenchimento e negrito preservado. Conferido também o mapa de frequências e a distribuição.
- Build/TypeScript aprovados; serviço recompilado/reiniciado, versão 2026.11.04 21:31. Verificação real no navegador confirmou textDecorationLine=none nos quatro painéis. Sem novo teste de suíte para ajuste cosmético; nenhum dado alterado. Manual/técnica atualizados, sem commit/push.

## 04/11/2026 — Publicação das Simulações e Volantes

- Usuário autorizou commit e push das alterações acumuladas desde afdd9df: simulações retrospectivas, volantes de composição e aparência inspirada no modelo, incluindo remoção do sublinhado.
- Conferência pré-publicação: TypeScript e Prettier aprovados; main alinhada ao remoto. Validações funcionais anteriores e limitações estão registradas acima; não foram repetidas nesta publicação. Versão funcional preservada: 2026.11.04 21:31.
- SQLite, backups, planilhas e artefatos locais permanecem fora da publicação.


## 05/11/2026 — Limpeza dos Passos da Geração

- Corrigida a permanência de jogos antigos após editar regras: texto, exemplos e semente invalidam revisão, resultados, paginação e mensagens. Nova interpretação também limpa a saída anterior.
- Consulta da execução anterior desativada após edição, com descarte de respostas pendentes pelo ciclo do efeito. Nova geração reativa acompanhamento. Manual e documentação técnica atualizados; instalação sem mudanças. TypeScript aprovado; validação funcional e recompilação em andamento. Sem commit/push.
- Primeira tentativa de teste apontou o defeito na versão antiga ainda servida em 4780; outra execução foi interrompida pelo reinício do serviço. Corrigida a sequência operacional: parar, atualizar versão, recompilar frontend/backend e reiniciar antes de repetir os testes. Builds aprovados; versão 2026.11.05 17:20.
- Validação final: 3 testes Playwright aprovados (390/768/1440 px), incluindo limpeza após texto, exemplo e semente, nova geração e CSV; Axe sem violações nos critérios executados. Prettier e git diff --check aprovados. Serviço disponível para auditoria, sem commit/push.


## 05/11/2026 — Grade das Classes Congeladas

- Ajustado título expansível para azul; listas substituídas por tabela de três linhas e 26 colunas, conforme posições 01–25 descritas pelo usuário. Mantidos rótulos e cores semânticas das classes, intervalo antes da grade e rolagem local. Sem alterações em classificações, API ou instalação. Validação em andamento; sem commit/push.
- Builds frontend/backend, TypeScript, Prettier e diff aprovados. Verificação no navegador em 390/768/1440 px confirmou 3×26 células e correspondência exata com classes da revisão; sem overflow da página e Axe sem violações. Capturas locais geradas. Helper de Axe exigiu browser.newContext (corrigido; repetição aprovada). Serviço reiniciado, Versão: 2026.11.05 17:34.


## 05/11/2026 — Cor dos Títulos Expansíveis

- Padronizado globalmente details > summary em azul de link, incluindo Como o Cálculo Funciona e tópicos equivalentes de Geração, Simulações e importação. Cursor interativo consistente; sem mudança de conteúdo, API ou instalação. Validação em andamento, sem commit/push.
- Frontend/backend recompilados e serviço reiniciado: Versão: 2026.11.05 18:41. TypeScript, Prettier e diff aprovados. Navegador confirmou cor do token de link e abertura por Enter em Combinações, Geração, Simulações e Análises. Primeira comparação do helper usou link da marca (cor distinta); corrigido para comparar diretamente o token, com conferência aprovada.


## 05/11/2026 — Contornos da Grade de Classes

- Adicionadas linhas cinza entre todas as células e centralizadas as dezenas, mantendo cores e posições das classes. Rótulos à esquerda. Ajuste visual sem mudanças de instalação ou API; sem commit/push.
- Builds frontend/backend e TypeScript aprovados; diff sem erros. Navegador confirmou bordas de 1px e alinhamento central nas 75 células numéricas; captura visual conferida. Serviço ativo, Versão: 2026.11.05 18:44.


## 05/11/2026 — Referência de 9 Dezenas e Registro de Apostas

- Usuário autorizou referência última/específica, registro dos jogos apostados para concurso/data oficiais e conferência automática após importação. Interpretado como exatamente 9 dezenas, explícito na UI/revisão; mantém teto histórico independente. Impeccable aplicado.
- Fonte oficial verificada: payload fornece numeroConcursoProximo e dataProximoConcurso. Consulta e reconfirmação no salvamento, sem estimar dados; validações de jogos, declaração pessoal e deduplicação por concurso/máscara. Nova página Minhas Apostas, seleção dos jogos gerados e datas/acertos locais.
- Esquema 3 acrescenta bets; conferência transacional junto à importação, relatório bets_checked. Dados, apostas e logs preservados em rollback. Documentação de instalação/usuário/técnica/testes e plano atualizados. TypeScript e Clippy all-targets aprovados; testes nativos isolados e validação visual em andamento. Sem commit/push.

- Backup pré-migração: C:/Users/rcbon/AppData/Local/Packages/OpenAI.Codex_2p2nqsd0c76g0/LocalCache/Local/LotoFacil/backups/before-bets-20261105-190035.db. Integridade aprovada. Serviço atualizado para 2026.11.05 19:00; migração para 3 preservou exatamente todos os 3.820 concursos/dezenas/datas, nenhuma aposta de teste no banco pessoal.
- Integração nativa isolada aprovada: schema 2→3, exatamente 9 com última/específica (independente da janela), referência ausente/conflitante, consulta oficial real, salvar/duplicar/alvo obsoleto/validação, prévia/descartar sem acertos, transação de importação com acertos 5/15, reimportação sem reconferir, filtro e persistência após reiniciar. Python padrão sem openpyxl; utilizado runtime Python já disponível com a dependência. Teste UI inicial exigiu seletor por role de combobox em vez de rótulo exato contendo opções; helper corrigido, repetição em andamento.

- Validação final: 42 testes Playwright aprovados (suíte completa), incluindo Axe/viewport 390/768/1440, seleção e confirmação das apostas com respostas simuladas somente nos testes. Captura de Minhas Apostas conferida. Integração nativa ampliada confirmou rollback conjunto de resultado/acertos quando log falha, persistência após reinício e deduplicação; regressão de datas/migração 1→3 aprovada. Rustfmt, Clippy all-targets, TypeScript, Prettier e builds aprovados. Limitação prévia de execução dos testes unitários Rust permanece documentada; não foi reportada aprovação deles.
- Serviço reiniciado após fixtures, memória de geração/simulação de testes limpa. Nenhuma aposta de teste no banco pessoal. Versão de auditoria 2026.11.05 19:00; docs/instalação atualizados; aguarda validação conjunta. Sem commit/push.


## 05/11/2026 — Subconjunto Fixo Automático e Quantidade 8/9/10

- Solicitados modo fixo com escolha automática e quantidade configurável 8/9/10, para último concurso da base ou específico. Adicionados controles quantidade/composição, invalidação ao editar e revisão explícita das escolhidas/complemento externo. Impeccable aplicado.
- Escolha determinística pela semente, respeitando fixas/exclusões: fixar selecionadas e excluir outras da referência garante o mesmo subconjunto em todos os jogos. Variável preserva alternativas por jogo. Filtros adicionais podem impedir/restringir; sem pesos preditivos ou seleção manual. Snapshot e CSV guardam modo/subconjunto. API antiga nine_repeated mantida compatível; esquema SQLite e instalação inalterados. Validação em andamento, sem commit/push.
- Validação final: integração nativa ampliada aprovada (8/9/10 × fixo/variável × última/específica, complemento externo, fixas/exclusões, mesma semente, conflitos e universo parcial); regressão de apostas/conferência/rollback/persistência aprovada. Seis testes Playwright de geração/registro aprovados em 390/768/1440 px, com Axe sem violações e controles sem overflow. TypeScript/builds/Rustfmt/Clippy all-targets/Prettier/diff aprovados. Capturas dos controles e revisão fixa conferidas. Versão: 2026.11.05 19:21. Documentação atualizada; sem migração ou commit/push.


## 05/11/2026 — Exemplo de Referência Fixa

- Adicionado botão Referência Fixa: 10 jogos, janela 30, 9 dezenas fixas automáticas do último concurso da base. Seleção visível; personalizar referência limpa marcação e passos. Outros exemplos desativam referência para evitar herança de configurações. Manual/design atualizados; instalação inalterada. Sem commit/push. Validação em andamento.
- Builds/TypeScript e formatação aprovados. Navegador em 390/768/1440 px confirmou botão marcado, referência fixa9/última, revisão com 9 escolhidas, desmarcação e limpeza ao personalizar e referência desativada ao trocar por outro exemplo; sem overflow. Serviço ativo na versão 2026.11.05 19:26.


## 05/11/2026 — Cabeçalho Compacto MCH

- Abreviado cabeçalho da tabela de jogos gerados para MCH, com legenda MCH - Maior Coincidência Histórica imediatamente abaixo. CSV mantém nome completo. Ajuste visual, instalação/API inalteradas; sem commit/push.
- Builds/TypeScript aprovados; 3 testes Playwright de geração/CSV e acessibilidade em 390/768/1440 px aprovados, incluindo cabeçalho MCH. Serviço recompilado/reiniciado na versão 2026.11.05 19:58. Sem commit/push.


## 05/11/2026 — Cabeçalho Rep/Ref

- Abreviado Repetidas da Referência para Rep/Ref na tabela gerada, com legenda junto à de MCH quando a coluna estiver presente. CSV mantém o nome completo. Manual atualizado; instalação inalterada. Sem commit/push.
- Builds/TypeScript aprovados; conferência real do cabeçalho/legenda no navegador concluída. Helper inicial usou singular não reconhecido pelo parser atual; repetido com gramática aceita (2 jogos). Sem alteração de parser nesta tarefa. Versão: 2026.11.05 20:04.

## 05/11/2026 — Publicação Autorizada

- Usuário solicitou commit/push e desligamento do notebook após a publicação. Incluídas alterações de geração, referências 8/9/10 fixas/variáveis, registro/conferência de apostas, ajustes visuais e documentação. TypeScript, Prettier e diff conferidos novamente; validações funcionais anteriores permanecem registradas acima. Versão 2026.11.05 20:04 preservada. SQLite, backups e artefatos locais excluídos do Git.


## 06/11/2026 — Dezenas Sorteadas que Faltaram

- Substituída linha textual Acertos por caixas com as sorteadas não apostadas, conforme interpretação comunicada ao usuário. Acertos continuam azuis na primeira linha e identificados para leitores de tela. API acrescenta missed calculado dos resultados existentes, sem alterar SQLite; pendentes sem linha e 15 acertos com Nenhuma. Manual/técnica/design atualizados; instalação inalterada. Validação em andamento, sem commit/push.
- Validação final: integração nativa isolada confirmou missed = resultado menos aposta, incluindo 5/15 acertos; demais cenários de apostas aprovados. Três testes Playwright em 390/768/1440 px passaram, incluindo pendentes sem segunda linha, caixas exatas, ausência de overflow e Axe sem violações. Captura visual conferida. Builds/TypeScript/Clippy all-targets/Rustfmt/Prettier/diff aprovados. Serviço ativo, Versão: 2026.11.06 17:38. Sem commit/push.


## 06/11/2026 — Numeração e Destaque das Fixas

- Numeração visual dos jogos com mínimo de dois dígitos e espaçamento após o índice. Fixas manuais/automáticas destacadas em azul e negrito a partir das regras congeladas da execução, com legenda; demais dezenas preservadas. Manual/design atualizados; sem mudança de cálculo, SQLite ou instalação. Impeccable aplicado; validação em andamento. Sem commit/push.
- Validação final: builds/TypeScript/Prettier/diff aprovados. Navegador em 390/768/1440 px confirmou índices 01–10 e correspondência exata do destaque com as fixas em todos os jogos, nos modos automático e manual; sem overflow e Axe aprovado nos cenários automáticos. Captura visual conferida. Serviço ativo, Versão: 2026.11.06 17:59. Sem commit/push.


## 06/11/2026 — Aviso de Geração Incompleta

- Mensagem de execução encerrada com menos jogos que solicitado em vermelho e negrito; progresso e conclusão completa preservam apresentação normal. Criado token semântico de erro e siglas MCH/Rep/Ref em negrito na legenda. Manual/design atualizados; sem alteração de cálculo, dados ou instalação. Impeccable aplicado; validação em andamento. Sem commit/push.
- Validação final: builds/TypeScript/Prettier/diff aprovados. Navegador em 390/768/1440 px confirmou execução parcial em vermelho, completa sem destaque vermelho, siglas em strong e Axe sem violações (incluindo contraste). Captura conferida. Serviço ativo, Versão: 2026.11.06 18:19. Sem commit/push.


## 06/11/2026 — Revisão Compacta da Geração

- Dezenas da referência e subconjunto automático em linhas próprias. Filtros quentes/neutras/frias movidos para os rótulos da tabela congelada, com intervalo/sem filtro explícitos; demais indicadores preservados. Semente continua opcional em detalhes recolhidos de reprodução e no CSV, removida dos resumos principais. Manual/design atualizados, sem mudança de instalação ou dados. Impeccable aplicado; validação em andamento. Sem commit/push.
- Validação final: builds/TypeScript/Prettier e diff aprovados. Três testes de geração/CSV aprovados (390/768/1440), preservando reprodução. Conferência adicional nas mesmas larguras validou linhas próprias, semente recolhida, filtros exatos/intervalos/sem filtro na tabela, sem duplicação acima, sem overflow e Axe sem violações. Captura conferida. Serviço ativo, Versão: 2026.11.06 18:38. Sem commit/push.


## 06/11/2026 — Contraste das Siglas da Legenda

- Siglas MCH/Rep/Ref em branco e negrito, mantendo descrições na cor atual. Usuário também solicitou lista de datas previstas; aguardando esclarecimento do local/finalidade porque segundo print não foi anexado. Impeccable aplicado, sem commit/push.
- Esclarecido pelo usuário: lista em Minhas Apostas para filtrar datas previstas. Adicionado seletor com datas reais distintas das apostas, opção Todas e combinação com concurso/paginação. API valida draw_date e retorna opções completas no mesmo snapshot. Sem alteração de dados/esquema; documentação atualizada.
- Validação final: integração isolada com filtro de data/combinação/inválida aprovada; 3 testes Playwright (390/768/1440) com seleção de data e preservação da lista aprovados, incluindo Axe. Conferência adicional com as datas reais da base e captura da legenda branca concluída sem alterar apostas. Builds/TypeScript/Clippy all-targets/Rustfmt/Prettier/diff aprovados. Serviço ativo, Versão: 2026.11.06 19:32. Sem commit/push.


## 06/11/2026 — Publicação dos Ajustes de Apostas e Geração

- Usuário autorizou commit/push e atualização dos textos. Atualizados README e continuidade, corrigindo referência à publicação anterior cc4a218 e estado atual confirmado por API (3.822 concursos, revisão 7, sem lacunas/datas ausentes). Manual/técnica/design já refletem os ajustes entregues.
- Incluídos os ajustes de apresentação de 06/11, filtro por data prevista, API correspondente e testes. TypeScript e Prettier reconferidos e aprovados; testes funcionais e Clippy/builds anteriores desta versão registrados nas respectivas entregas, sem alegar nova execução da suíte completa nesta publicação.
- Versão funcional preservada: 2026.11.06 19:32. Nenhuma mudança de instalação/esquema. SQLite, backups, apostas pessoais e artefatos temporários não fazem parte do commit.

## 10/11/2026 — Comparação Visual de Apostas Apuradas

- Em **Minhas Apostas**, adicionada seleção de jogos apurados do mesmo concurso e painel de comparação abaixo da tabela, sem modal.
- Cada jogo selecionado compara o volante da aposta (verde para acertos e vermelho para dezenas não sorteadas) com o volante do resultado oficial.
- Incluídos resumo de dezenas divergentes e tabela comparativa de pares, ímpares, primos, moldura, miolo, Fibonacci e soma.
- Apostas pendentes permanecem indisponíveis para comparação; não houve alteração do SQLite nem de dados pessoais.
- Validação: TypeScript e Prettier aprovados; teste Playwright aprovado em 390, 768 e 1440 px, com Axe sem violações. Serviço recompilado e reiniciado na Versão: 2026.11.10 10:42. Sem commit/push.
- Correção posterior solicitada na auditoria: tabela de apostas compactada, ação de comparar movida para seu cabeçalho e prioridade de estilo corrigida para o volante da aposta mostrar acertos em verde e erros em vermelho. Builds/TypeScript/Prettier e Playwright em 390/1440 px aprovados; serviço reiniciado na Versão: 2026.11.10 10:53.
- Ajuste adicional de auditoria: colunas de Minhas Apostas passaram a ter dimensões explícitas; Dezenas Jogadas alinha à esquerda e as colunas numéricas à direita, eliminando o deslocamento visual entre cabeçalho e valores. Build/TypeScript/Prettier e Playwright em 390/1440 px aprovados; serviço reiniciado na Versão: 2026.11.10 11:42.
- Comparar Apostas agora rola o conteúdo central até Comparação com o Concurso correspondente; a preferência de redução de movimento desativa a rolagem suave. Build/TypeScript/Prettier e Playwright em 390/1440 px aprovados; serviço reiniciado na Versão: 2026.11.10 19:07.
- Em Jogos Gerados, o índice do jogo passa a abrir um diálogo com volante de referência inspirado no app Caixa: seis colunas e as 15 dezenas preenchidas em magenta. Não altera a seleção para registrar aposta nem envia dados para a Caixa. Build/TypeScript/Prettier e Playwright em 390/1440 px aprovados; serviço reiniciado na Versão: 2026.11.10 19:39.
- Ajuste visual de auditoria: índices clicáveis dos jogos passam a usar branco sublinhado; o azul permanece exclusivo das dezenas fixas/destacadas. Build/TypeScript/Prettier e Playwright em 390 px aprovados; serviço reiniciado na Versão: 2026.11.10 19:48.
- Correção do ajuste visual: identificada regra residual do índice ainda em azul; alterada diretamente para `--color-text` (branco). Build/TypeScript/Prettier e Playwright em 1440 px aprovados com conferência visual; serviço reiniciado na Versão: 2026.11.10 19:55.

## 11/11/2026 — Base inicial carregada automaticamente

- Ajustado o startup do backend para detectar base SQLite vazia e importar automaticamente os resultados locais do arquivo `Docs/Lotofácil.xlsx` quando ele estiver disponível, preservando a regra de manter o SQLite fora do OneDrive e sem alterar dados pessoais.
- A carga automática evita que a aplicação comece vazia e garante que a navegação de resultados, análise, geração, simulações, combinações e apostas use dados reais locais desde o primeiro acesso.
- Validação: `npm run test:e2e` executado em banco local limpo, com 42 testes aprovados em 2,3 minutos; a suíte foi reiniciada após limpar `LOCALAPPDATA/LotoFacil` para confirmar a reprodução em estado inicial.


## 11/11/2026 — Avaliação Arquitetural, Recomendações de Automação e Diagnóstico para Servidor Linux

- Avaliados o histórico completo de conversas de construção, código-fonte (`backend/`, `frontend/`, `scripts/`, `tests/`) e todos os documentos da pasta `Docs/`.
- Criado `Docs/MELHORIAS-E-AUTOMACOES.md`: consolida pontos fortes, dívidas técnicas identificadas (documentação por empilhamento, `seed_default_data` não condicional em `main.rs`, caminhos fixados via `env!("CARGO_MANIFEST_DIR")`, estado em slot único em memória) e propostas de automação (`audit:deliver`, backup online via `VACUUM INTO`, runner de oráculos em porta efêmera e CI em Linux para executar `cargo test` sem bloqueio 4551).
- Criado `Docs/SERVIDOR-LINUX.md`: diagnóstico detalhado dos 7 pontos de acoplamento com Windows desktop (`LOCALAPPDATA`, bind fixo `127.0.0.1`, caminhos em compile-time, `native-tls` vs `rustls-tls`, sinal `SIGTERM` para shutdown limpo do SQLite WAL, segurança/proxy reverso e dependências de Windows nos scripts Python/PowerShell), além do roteiro de implantação via `systemd` e Caddy.
- Atualizado `README.md` corrigindo o resumo do estado atual (que ainda mencionava Etapa 4 no topo) e indexando os dois novos documentos. Nenhuma alteração funcional em código ou banco SQLite; sem commit/push.

- Identificado que o banco com as 21 apostas pessoais do usuário permanecia em `Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\LotoFacil\lotofacil.db` (3.825 concursos, 21 apostas: 10 do concurso 3822, 5 do 3823 e 6 pendentes do 3826), enquanto a execução dos testes E2E com `seed_default_data` havia criado um banco novo sem apostas em `%LOCALAPPDATA%\LotoFacil\lotofacil.db`.
- Com autorização do usuário e serviço parado, gerados backups consistentes de ambos os arquivos em `%LOCALAPPDATA%\LotoFacil\backups\before-unify-*-20261111-180138.db` e restaurado o banco com as 21 apostas para `%LOCALAPPDATA%\LotoFacil\lotofacil.db` (`PRAGMA integrity_check = ok`).


## 11/11/2026 — Implementação das Recomendações de Melhorias e Automações

### Alterações Realizadas

- **Proteção de `seed_default_data` e Rede Configurável (`backend/src/main.rs`):**
  - `seed_default_data` agora verifica `LOTOFACIL_AUTO_SEED` e por padrão não faz carga inicial automática quando `LOTOFACIL_DATA_DIR` está definido, evitando popular diretórios temporários de testes isolados ou ocultar bases reais.
  - Adicionado suporte às variáveis de ambiente `LOTOFACIL_HOST` (padrão `127.0.0.1`) e `LOTOFACIL_PORT` (padrão `4780`), além de adaptação em `Iniciar-LotoFacil.ps1`.
- **Backups Online via `VACUUM INTO` (`backend/src/storage.rs`, `backend/src/lib.rs`, `frontend/src/Results.tsx`):**
  - `Storage::open` gera automaticamente um backup `before-migration-v{versão}-*.db` via `VACUUM INTO` antes de migrar esquemas `1` ou `2` para `3`.
  - Criado o método `Storage::create_backup` e o endpoint `POST /api/backups`, que geram um snapshot consistente em `%LOCALAPPDATA%/LotoFacil/backups/`, validam `PRAGMA integrity_check` em conexão somente leitura e mantêm os 20 backups manuais mais recentes.
  - Na tela **Resultados**, adicionado o botão **Criar Backup Agora** com confirmação visual do arquivo gerado e contagens de concursos e apostas.
- **Evoluções em Minhas Apostas (`backend/src/bets.rs`, `frontend/src/Bets.tsx`, `frontend/src/analytics.css`):**
  - `GET /api/bets` passa a retornar o objeto `summary` (`total`, `pending`, `checked`, `hits_11`..`hits_15`) respeitando os filtros de concurso e data prevista, além do parâmetro `export=true` (até 10.000 linhas).
  - Adicionada faixa de resumo (`bets-summary-strip`) em **Minhas Apostas** exibindo Total, Aguardando, Conferidas e faixas de 11 a 15 acertos (com fallback local caso a API seja simulada).
  - Adicionado botão **Exportar CSV** no cabeçalho de **Apostas Registradas**, com BOM UTF-8 e sanitização contra injeção de fórmulas.
  - Adicionado endpoint `POST /api/bets/{id}/delete` e ação de exclusão segura em dois passos (**Excluir** → **Confirmar** / **Cancelar**) na coluna **Registrada em**, mantendo as 7 colunas da tabela.
- **Scripts de Automação e Integração Contínua:**
  - `scripts/deliver.mjs` (`npm run audit:deliver`): automatiza parada do serviço local, carimbo de `VERSION`, `npm run check`, `npm run format:check`, `cargo clippy --release --all-targets -- -D warnings`, `npm run build` e `npm run build:backend`.
  - `scripts/run-references.mjs` (`npm run test:reference` e `npm run test:reference:all`) e atualização dos 8 scripts `tests/reference_*.py` para suportarem `LOTOFACIL_PORT`, `LOTOFACIL_BASE_URL`, `LOTOFACIL_API_URL` e execução multiplataforma, permitindo rodar testes isolados na porta `4781` sem parar o serviço principal na porta `4780`.
  - Ajustado `playwright.config.ts` (`npm run dev:frontend` + `reuseExistingServer: true`) para não conflitar quando o backend já estiver ativo na porta `4780`.
  - Criado `.github/workflows/ci.yml` em `ubuntu-latest` para executar `cargo fmt --check`, `cargo clippy`, `cargo test --release`, `npm run check`, `npm run format:check` e `npm run build`.
- **Documentação Atualizada:** `Docs/MANUAL-DO-USUARIO.md`, `Docs/TECNICA.md`, `Docs/INSTALACAO.md`, `Docs/TESTES.md` e `Docs/DIARIO.md`.

### Validação e Entrega

- `npm run audit:deliver`: aprovado (`tsc --noEmit`, Prettier, `cargo clippy --release --all-targets -- -D warnings`, builds frontend e backend).
- `npx playwright test tests/foundation.spec.ts tests/bets.spec.ts`: 16 testes aprovados (incluindo Axe WCAG 2.1 AA em 390, 768 e 1440 px e ausência de overflow horizontal).
- Oráculos Python: `tests/reference_repetition.py` (porta 4780) e `tests/reference_simulations.py` (isolado na porta 4781 com o serviço principal ativo na 4780) aprovados.
- Endpoint `POST /api/backups` validado ao vivo (`lotofacil-manual-*.db` criado com 3.826 concursos e 21 apostas, `integrity_check = ok`).
- Serviço ativo em `http://127.0.0.1:4780`, **Versão: 2026.11.11 18:25**, com as 21 apostas preservadas. Nenhum commit ou push realizado.


### Ajustes de Auditoria Visual (11/11/2026 19:11)

- **Exclusão Múltipla em Minhas Apostas (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`, `backend/src/bets.rs`):**
  - Removido o botão **Excluir** individual de cada linha da tabela (a coluna **Registrada em** volta a exibir apenas data/hora limpa).
  - As caixas de seleção da coluna **Selecionar** agora permitem marcar qualquer aposta (inclusive aguardando resultado ou de concursos distintos) para exclusão em lote, mantendo **Comparar Apostas** habilitado quando todas as apostas selecionadas já estão conferidas e pertencem ao mesmo concurso.
  - Adicionado o botão **Excluir** (`Excluir (N)`) ao lado de **Comparar Apostas** no cabeçalho da tabela, com confirmação em dois passos (**Confirmar Exclusão (N)** / **Cancelar**) acionando `POST /api/bets/delete` em transação única.
- **Seletor de Coincidência Histórica Máxima (`frontend/src/Generation.tsx`, `frontend/src/generation.css`, `backend/src/generation.rs`):**
  - Adicionado o seletor **Coincidência Histórica Máxima** na tela **Gerar Jogos** com as opções **Padrão (14 dezenas ou conforme o texto)**, **No máximo 14 dezenas (excluir já sorteados)** e **No máximo 13 dezenas (excluir 14 e 15 em comum)**.
  - `POST /api/generation/preview` recebe `max_historical_overlap` opcional e valida eventuais conflitos caso o texto especifique outro limite diferente do seletor.
- **Validação:** `npm run audit:deliver` aprovado; 6 cenários Playwright (`tests/bets.spec.ts` e `tests/generation.spec.ts` em 390, 768 e 1440 px, com Axe sem violações) aprovados. Serviço ativo na **Versão: 2026.11.11 19:11**. Sem commit/push.

### Termômetro de Ondas e Fogos de 15 Acertos em Minhas Apostas (11/11/2026 19:47)

- **Indicador Visual de Acertos (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`):**
  - Implementado o componente `HitThermalSignal` posicionado à direita de cada célula da coluna **Dezenas Jogadas** (entre as dezenas da aposta e a coluna **Concurso**), aplicando a skill `impeccable`.
  - Para apostas de **8 a 14 acertos**, renderiza um ícone SVG de ondas de sinal rotacionado em `-90°` (apontando para a direita), composto por 1 ponto base + 6 arcos concêntricos (7 estágios progressivos) com escala cromática OKLCH de frio a quente: azul frio (`<= 8`), ciano (`9`), esmeralda (`10`), amarelo (`11`), âmbar (`12`), laranja (`13`) e vermelho-magenta (`14`).
  - Para apostas **Aguardando Resultado** (`hits === null`), exibe as ondas em estado neutro/apagado (`is-pending`).
  - Para **15 acertos** (`hits >= 15`), substitui o sinal por uma animação vetorial de **fogos de artifício** (`is-jackpot`, com respeito a `prefers-reduced-motion`).
- **Documentação e Testes:**
  - Atualizado `Docs/MANUAL-DO-USUARIO.md` e `tests/bets.spec.ts` para validar os estados do indicador (`is-prize`, `is-pending`, contagem e acessibilidade Axe WCAG 2.1 AA em 390, 768 e 1440 px).
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/bets.spec.ts` aprovado (3/3 cenários). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.11 19:47**. Sem commit/push.

### Botão Dinâmico "Análise × Estatísticas" em Gerar Jogos (11/11/2026 20:05)

- **Síntese Estatística Dinâmica (`backend/src/generation.rs`, `frontend/src/Generation.tsx`, `frontend/src/generation.css`):**
  - Criado o endpoint `POST /api/generation/suggest`, que avalia os concursos anteriores do SQLite cruzando a **janela recente** (últimos 30 concursos, peso 65%) com o **histórico completo** (peso 35%).
  - Calcula as faixas modais ponderadas de `pares`, `primos`, `moldura`, `fibonacci` e `repetidas`, o intervalo da `soma` centrado na média ponderada (±18 pontos) e o equilíbrio térmico `quentes`/`neutras`/`frias` observado nos sorteios da janela recente (garantindo compatibilidade matemática para somar 15 dezenas).
  - Adicionado o 6º botão de modelo **Análise × Estatísticas** ao lado de **Referência Fixa** em `Generation.tsx` (aplicando a skill `impeccable`), que preenche automaticamente o campo **Descreva os Jogos** com o texto gerado e exibe um quadro descritivo (`.generation-analysis-summary`) detalhando as médias e faixas apuradas na revisão atual da base.
- **Documentação e Testes:**
  - Atualizados `Docs/MANUAL-DO-USUARIO.md`, `Docs/TECNICA.md`, teste unitário `synthesized_suggestion_text_parses_without_issues` em `backend/src/generation.rs` e testes E2E/Axe em `tests/generation.spec.ts`.
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/generation.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, sem violações Axe). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.11 20:05**. Sem commit/push.

### Posicionamento e Largura em Gerar Jogos (11/11/2026 20:19)

- **Ordem dos Botões e Largura dos Textos (`frontend/src/Generation.tsx`, `frontend/src/generation.css`):**
  - Movido **Análise × Estatísticas** para a **1ª posição** da lista de modelos de geração (`.generation-examples`).
  - Expandida a largura útil (`width: 100%; max-width: none;`) dos textos marcados pelo usuário (`.generation-form > p`, `.generation-form .generation-analysis-summary` e `.generation-reference p`), alinhando-os à largura completa da caixa de texto e dos painéis.
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/generation.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.11 20:19**. Commit e push autorizados pelo usuário.

### Cabeçalho e Quadro Resumo na Comparação de Apostas (12/11/2026 18:37)

- **Comparação em Minhas Apostas (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`):**
  - Atualizado o título de cada aposta comparada (`BetComparison`) para exibir na mesma fonte e destaque de **Aposta 01** (e demais apostas selecionadas): `Aposta NN · X acertos · Y sorteadas fora da aposta`, mantendo abaixo apenas `Concurso N`.
  - Removida a linha redundante (`X acertos · Y não sorteadas · Z sorteadas fora da aposta`) do quadro resumo inferior (`.bet-comparison-summary`), ajustando o espaçamento interno de `.comparison-number-groups` conforme a skill `impeccable`.
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/bets.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.12 18:37**. Sem commit/push.

### Marcação das Dezenas em Comum com a MCH em Jogos Gerados (12/11/2026 21:16)

- **Identificação do Concurso e Dezenas da MCH (`backend/src/generation.rs`):**
  - `Preview` passa a armazenar `history_draws: Vec<(i64, u32)>` e `Game` passa a retornar `historical_overlap_contest: Option<i64>` e `historical_overlap_numbers: Vec<u8>`.
  - Ao aceitar um jogo, o motor identifica o concurso histórico que atingiu a maior coincidência (em caso de empate, o concurso mais recente) e lista as dezenas em comum.
- **Destaque Visual, Coluna MCH e CSV (`frontend/src/Generation.tsx`, `frontend/src/generation.css`):**
  - Na tabela **Jogos Gerados**, as dezenas em comum com a MCH recebem destaque em âmbar sublinhado (`.generated-mch-number`), preservando o azul e negrito quando também forem fixas.
  - A coluna **MCH** exibe a contagem acompanhada do concurso de referência (`13 (3412)`) e tooltip detalhado; a legenda inferior explica a marcação e o CSV exportado inclui as colunas **Concurso MCH** e **Dezenas MCH**.
- **Documentação e Testes:**
  - Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/generation.spec.ts`.
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/generation.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.12 21:16**. Commit e push autorizados pelo usuário.

### Persistência de Rascunho em Gerar Jogos (13/11/2026 19:38)

- **Preservação Local (`frontend/src/Generation.tsx`):**
  - Implementada persistência em `localStorage` (`lotofacil.generation.draft.v1`) para guardar automaticamente o último texto em **Descreva os Jogos**, o último botão de modelo selecionado (incluindo o resumo de **Análise × Estatísticas** e a ativação de **Referência Fixa**, quando aplicável) e a última seleção de **Coincidência Histórica Máxima** ao alternar de tela ou reabrir o navegador.
- **Documentação e Testes:**
  - Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/generation.spec.ts` (incluindo verificação entre troca de abas e recarregamento de página).
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/generation.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.13 19:38**. Sem commit/push.

### Remoção do Sublinhado das Dezenas da MCH (13/11/2026 19:46)

- **Ajuste Visual (`frontend/src/generation.css`, `frontend/src/Generation.tsx`):**
  - Removido o sublinhado de `.generated-mch-number`, mantendo apenas o destaque em cor âmbar (`oklch(0.86 0.14 82)`).
  - Atualizados o texto da legenda (`.analysis-footnote` para `Dezenas em âmbar = em comum com a MCH`), `Docs/MANUAL-DO-USUARIO.md` e `tests/generation.spec.ts`.
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/generation.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.13 19:46**. Commit e push autorizados pelo usuário.

### Duplicação de Apostas Selecionadas em Minhas Apostas (14/11/2026 19:18)

- **Duplicação Linear (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`):**
  - Estendido `RegisterBets` com `title`, `description`, `onSaved` e `onCancel` (`.bet-registration-heading` com botão **Cancelar**).
  - Adicionado o botão **Duplicar** / **Duplicar (N)** em `bet-section-actions` na seção **Apostas Registradas**, habilitado quando há uma ou mais apostas selecionadas.
  - Ao acionar **Duplicar (N)**, o painel inline `.bet-duplicate-panel` reutiliza `RegisterBets` com os jogos únicos selecionados (deduplicados por dezenas) para consultar o próximo concurso oficial da Caixa (`GET /api/bets/next`), confirmar o novo registro (`POST /api/bets`), atualizar a listagem, limpar a seleção e exibir confirmação inline (`.bet-duplicate-notice`).
- **Documentação e Testes:**
  - Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/bets.spec.ts` (cobrindo estado desabilitado/habilitado, consulta do próximo concurso, confirmação e duplicação de 2 apostas selecionadas).
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/bets.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.14 19:18**. Sem commit/push.

### Criação Manual de Jogos com Volante Espelho em Minhas Apostas (16/11/2026 06:14)

- **Inclusão Manual (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`, `frontend/src/generation.css`):**
  - Adicionado o botão **Criar Jogo** em `bet-section-actions` na tela **Minhas Apostas**, abrindo o painel inline `.bet-create-panel`.
  - À esquerda, implementado o volante interativo no formato do aplicativo da Caixa (`.caixa-ticket-slip` em 6 colunas com botões circulares `01` a `25`, contador `N/15 números`, ações **Limpar** e **+ Adicionar Outro Jogo**).
  - À direita, implementado o **Espelho do Volante · Conferência** usando `LotterySlip` e `.lottery-board` (grade 5 × 5 do volante físico) atualizado em tempo real conforme as dezenas marcadas.
  - Reutilizado `RegisterBets` para consultar o próximo concurso oficial da Caixa (`GET /api/bets/next`), confirmar e gravar um ou mais jogos criados no SQLite (`POST /api/bets`).
- **Documentação e Testes:**
  - Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/bets.spec.ts` (cobrindo abertura do painel, marcação de 15 dezenas no volante Caixa, sincronização em tempo real no volante espelho e registro no SQLite).
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/bets.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.16 06:14**. Sem commit/push.

### Valor Pago, Vigência de Preços e Apostas de 15 a 20 Dezenas (16/11/2026 10:48)

- **Banco e Backend (`backend/src/schema.sql`, `backend/src/storage.rs`, `backend/src/bets.rs`):**
  - Criada a tabela `bet_prices` com chave `(effective_from, numbers_count)` e semente inicial de **R$ 3,50** para 15 dezenas (e múltiplos combinatórios oficiais para 16 a 20 dezenas a partir de `2020-01-01`).
  - Adicionada a coluna `price_cents` em `bets` (migração `user_version = 4` com backup automático pré-migração via `VACUUM INTO`).
  - `POST /api/bets` agora aceita de **15 a 20 dezenas** únicas por aposta e grava `price_cents` conforme a vigência na **Data de Registro** (`America/Sao_Paulo`).
  - `GET /api/bets` retorna `paid_cents` no `summary` (soma do filtro ativo com fallback pela vigência da data de registro) e `price_cents` por linha.
  - Adicionados `GET /api/bets/prices` e `POST /api/bets/prices` para consultar e cadastrar novas vigências futuras sem alterar apostas já registradas.
- **Interface (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`):**
  - Exibido **Valor pago** na faixa `bets-summary-strip` de **Minhas Apostas** e incluída a coluna `Valor Pago` no **Exportar CSV**.
  - Liberada a marcação de **15 a 20 dezenas** no painel **Criar Jogo Manualmente** (com exibição do valor vigente em tempo real).
  - Adicionado o botão **Tabela de Preços** abrindo o painel inline `BetPricesPanel` para visualizar os valores vigentes e cadastrar novas vigências por data (com cálculo automático de 16 a 20 dezenas a partir do valor de 15 dezenas).
- **Documentação e Testes:**
  - Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/bets.spec.ts` (cobrindo jogo de 16 dezenas, exibição de `Valor pago` e cadastro de vigência futura em `Tabela de Preços`).
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/bets.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.16 10:48**. Sem commit/push.

### Navegação Anterior/Próximo no Volante Caixa e Rótulo Salvar Apostas (18/11/2026 20:06)

- **Volante Caixa em Gerar Jogos (`frontend/src/Generation.tsx`, `frontend/src/generation.css`):**
  - Substituído o estado isolado do diálogo por `ticketIndex` (índice na lista `run.games`), exibindo `Jogo XX de YY` no cabeçalho.
  - Adicionada barra de navegação `.caixa-ticket-nav` com botões **Anterior** (desabilitado no primeiro jogo) e **Próximo** (desabilitado no último jogo), além da caixa **Marcado para salvar** sincronizada com `selectedGames`.
  - Ao abrir o volante e ao avançar/voltar entre os jogos, o jogo exibido é marcado automaticamente para registro posterior.
- **Rótulo de Ação (`frontend/src/Bets.tsx`):**
  - Alterado o botão **Salvar Apostas no SQLite** para **Salvar Apostas**.
- **Documentação e Testes:**
  - Atualizados `Docs/MANUAL-DO-USUARIO.md`, `tests/generation.spec.ts` e `tests/bets.spec.ts`.
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/generation.spec.ts tests/bets.spec.ts` aprovado (6/6 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.18 20:06**. Sem commit/push.

### Formatação pt-BR sem R$, Valor Ganho e Coluna Ganho em Minhas Apostas (18/11/2026 20:44)

- **Banco e Backend (`backend/src/schema.sql`, `backend/src/storage.rs`, `backend/src/bets.rs`):**
  - Adicionada a coluna `prize_cents INTEGER` em `bets` (migração `user_version = 5` com backup automático prévio via `VACUUM INTO`).
  - Criado o endpoint `POST /api/bets/{id}/prize` para gravar/editar o valor de rateio oficial da Caixa em apostas de 14 ou 15 acertos.
  - `GET /api/bets` agora calcula e retorna `gain_cents` no `summary` e por linha: automático para 11, 12 e 13 acertos (`2×`, `4×` e `10×` o valor vigente de 15 dezenas na data de registro, com desdobramento combinatório para 16 a 20 dezenas) e pelo `prize_cents` informado para 14 e 15 acertos.
- **Interface (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`):**
  - Removido `R$` da exibição monetária em **Minhas Apostas**, mantendo formatação pt-BR com ponto de milhar e duas casas decimais (`2.856,00`, `54.264,00`), com inputs alinhados à direita na **Tabela de Preços**.
  - Movido **Valor pago** para o final da faixa de resumo em vermelho (`.is-outflow`), seguido de **Valor ganho** em verde (`.is-inflow`).
  - Adicionada a coluna **Ganho** na tabela de apostas (exibindo em verde os ganhos fixos de 11 a 13 acertos e botão inline **Informar** / **Editar** para 14 e 15 acertos), além da coluna `Valor Ganho` no CSV.
- **Testes e Documentação:**
  - Adicionado mock de `/api/bets/prices` em `tests/bets.spec.ts` (evitando gravação no banco local durante testes E2E) e atualizados `tests/bets.spec.ts` e `Docs/MANUAL-DO-USUARIO.md`.
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/bets.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.18 20:44**. Sem commit/push.

### Registro Retroativo de Concurso Anterior em Minhas Apostas (20/11/2026 15:57)

- **Backend (`backend/src/bets.rs`):**
  - Criado o endpoint `GET /api/bets/contest/{contest}` para verificar se um concurso anterior já existe na base local (`results`) e devolver sua data oficial do sorteio (`draw_date`).
  - Estendido `POST /api/bets` com a flag opcional `historical` (padrão `false`, preservando integralmente as travas de `STALE_TARGET` e `DRAW_ALREADY_KNOWN` no modo *Próximo concurso*).
  - No modo `historical: true`, utiliza automaticamente a data oficial do sorteio da Caixa (`results.draw_date`) quando o concurso já está importado (tanto para `draw_date` quanto para a vigência de preço em `bet_prices`), grava sem duplicatas (`UNIQUE(contest, mask)`) e executa `settle()` na mesma transação para conferir acertos e ganhos imediatamente.
- **Interface (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`):**
  - Estendido `RegisterBets` com `allowHistorical` (ativado em **Duplicar** e **Criar Jogo Manualmente** na tela **Minhas Apostas**, mantendo **Gerar Jogos** exclusivo para *Próximo concurso*).
  - Adicionado o seletor segmentado `.bet-mode-switch` (**Próximo concurso** | **Concurso anterior**), busca de concurso anterior, preenchimento automático da data oficial do sorteio (ou campo manual caso ainda não importado) e confirmação explícita de registro retroativo.
- **Testes e Documentação:**
  - Atualizados `tests/bets.spec.ts` (cobrindo duplicação para o concurso anterior `3834` com data oficial `19/11/2026` e `historical: true`) e `Docs/MANUAL-DO-USUARIO.md`.
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/bets.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.20 15:57**. Sem commit/push.

### Agrupamento Visual por Concurso e Destaque Levemente Vermelho nas Dezenas Ausentes (20/11/2026 18:37)

- **Interface (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`):**
  - Agrupamento visual por concurso na tabela de **Minhas Apostas** (`is-contest-even` na superfície base e `is-contest-odd` com elevação sutil `oklch(0.215 0.009 255)`, além de separador discreto `is-contest-boundary` na transição entre concursos).
  - Aplicado fundo levemente vermelho (`oklch(0.27 0.075 26)`), borda correspondente (`oklch(0.41 0.105 26)`) e texto de alto contraste (`oklch(0.93 0.025 26)`) em cada caixinha de **Sorteadas que faltaram**.
- **Validação:** `npm run audit:deliver` aprovado e `npx playwright test tests/bets.spec.ts` aprovado (3/3 cenários em 390, 768 e 1440 px, com Axe WCAG 2.1 AA sem violações). Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.20 18:37**. Sem commit/push.

### Ocultação de Revisar Importação sem Itens Pendentes (20/11/2026 18:56)

- **Resultados (`frontend/src/Results.tsx`):**
  - O quadro **Revisar Importação** agora só é exibido quando há resultados ou ocorrências reais para revisar (`new > 0`, `dates_completed > 0`, `rejected > 0`, `conflicts > 0` ou `issues.length > 0`).
  - Quando uma atualização/leitura retorna em `review` sem nada para gravar (todos zerados), o painel permanece oculto, a tarefa vazia é encerrada automaticamente no serviço (liberando os botões) e é exibida uma mensagem discreta de status (`Base já atualizada — nenhum resultado novo para revisar.`).
- **Testes:** Adicionado cenário em `tests/results-dates.spec.ts` validando a ocultação do painel e a liberação do botão **Atualizar Resultados**.
- **Validação:** `npm run audit:deliver` aprovado; `tests/foundation.spec.ts` (13/13) e `tests/results-dates.spec.ts` (3/3) aprovados. Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.20 18:56**. Sem commit/push.

### Menu Interativo e Abertura no Chrome em Iniciar-LotoFacil.ps1 (23/11/2026)

- **Iniciador (`Iniciar-LotoFacil.ps1`, `Docs/Iniciar-LotoFacil.ps1`):**
  - Corrigida a causa da falha silenciosa no Windows PowerShell 5.1: arquivo regravado com UTF-8 BOM e fallback do caminho `LotoFácil` via `[char]0x00E1` + detecção automática por `$PSScriptRoot`.
  - Adicionado menu interativo ao executar sem parâmetros (`[1] Iniciar servico e abrir no Chrome`, `[2] Abrir no Chrome`, `[3] Parar servico (baixar)`, `[0] Sair`), exibindo o status atual (`ATIVO` ou `PARADO`) e pausando em caso de erro para leitura.
  - Adicionada função `Open-InChrome` para abrir `http://127.0.0.1:4780` diretamente no Google Chrome (com fallback para o navegador padrão se o Chrome não for encontrado).
  - Preservada compatibilidade total com `-Parar`, `-SemNavegador` e `-Iniciar` (usados por `npm run audit:deliver`). Sem commit/push.

### Unificação da Repetição de Concurso no Texto de Geração (23/11/2026 19:24)

- **Parser e Backend (`backend/src/generation.rs`):**
  - Estendido o parser local (`parse_with_reference`) para interpretar cláusulas completas de repetição diretamente no texto: `9 repetidas fixas`, `9 repetidas fixas do último concurso`, `9 repetidas do concurso 3830`, `9 repetidas fixas do concurso 3830`, `repetidas entre 8 e 10 do concurso 3830` (incluindo variantes como `do concurso anterior` e `dezenas repetidas`).
  - Mantida compatibilidade retroativa com os campos estruturados da API (`reference_count`, `reference_contest`, `repeat_mode`).
- **Interface (`frontend/src/Generation.tsx`):**
  - Removido o quadro **Repetição de um Concurso**, eliminando conflitos entre texto e controles paralelos.
  - Atualizado o modelo **Referência Fixa** para preencher `Gere 10 jogos; últimos 30 concursos; 9 repetidas fixas do último concurso`, além da dica abaixo do campo e da seção **Regras Aceitas e Limites**.
- **Documentação e Testes:**
  - Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/bets.spec.ts` (validando `9 repetidas do concurso 1` e `8 repetidas fixas do concurso 1`).
- **Validação:** `npm run audit:deliver` aprovado; `tests/generation.spec.ts` (3/3) e `tests/bets.spec.ts` (3/3) aprovados em 390, 768 e 1440 px com Axe WCAG 2.1 AA sem violações. Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.23 19:24**. Sem commit/push.

### Ciclo das Dezenas (Fechamento das 25 Dezenas) em Análises (23/11/2026 19:48)

- **Backend (`backend/src/analytics.rs`):**
  - Implementado `compute_cycles` sobre todo o histórico local a partir do concurso 1, acumulando as 25 dezenas em máscara de bits até fechar o ciclo e reiniciar no concurso seguinte.
  - Adicionados `cycles` (`current`, `total_closed`, `mean_duration`, `min_duration`, `max_duration`, `distribution`, `closed_cycles`) ao payload de `GET /api/analytics`.
  - Quando o último concurso da base fecha exatamente o ciclo (25/25), `current.closed = true` exibe o ciclo recém-concluído avisando que o próximo concurso inicia o próximo ciclo zerado (0/25).
  - Adicionado teste unitário `cycles_track_closing_and_restart`.
- **Interface (`frontend/src/api.ts`, `frontend/src/Analytics.tsx`, `frontend/src/analytics.css`):**
  - Adicionada a seção **Ciclo das Dezenas** em **Análises** com: resumo do ciclo atual, lista de dezenas faltantes + botão **Copiar Faltantes**, volante 5 × 5 destacando em âmbar as dezenas que faltam sair (com tooltip do concurso de primeira ocorrência para as sorteadas), resumo estatístico histórico (fechados, média, mínimo, máximo), tabela de distribuição por duração e tabela paginada dos últimos ciclos fechados.
  - Incluída nota descritiva de independência estatística dos sorteios e definição em **Como os Indicadores são Calculados**.
- **Documentação e Testes:**
  - Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/analytics.spec.ts` (6/6 cenários aprovados em desktop, tablet e mobile com Axe WCAG 2.1 AA sem violações).
- **Validação:** `npm run audit:deliver` aprovado e serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.23 19:48**. Sem commit/push.

### Rateio Oficial Automático (14 e 15 Acertos) (23/11/2026 20:24)

- **API da Caixa e Banco (`backend/src/source.rs`, `backend/src/domain.rs`, `backend/src/schema.sql`, `backend/src/storage.rs`):**
  - Confirmado na resposta oficial da Caixa o campo `listaRateioPremio` (`faixa: 1` = 15 acertos, `faixa: 2` = 14 acertos, valor em `valorPremio`).
  - Adicionadas as colunas `prize_15_cents` e `prize_14_cents` em `results` (migração `user_version = 6` com backup automático prévio via `VACUUM INTO`).
  - `source::decode` extrai e converte para centavos os prêmios oficiais de 14 e 15 acertos (ignorando `0.0` quando acumulado), gravados automaticamente em `storage::apply` (inclusive preenchendo colunas ausentes em concursos já existentes com as mesmas dezenas).
- **Cálculo de Ganho (`backend/src/bets.rs`, `frontend/src/Bets.tsx`):**
  - Evoluído `compute_gain_cents` para calcular automaticamente o ganho de 11 a 15 acertos (15 a 20 dezenas) usando `results.prize_14_cents` e `results.prize_15_cents`, mantendo `bets.prize_cents` manual como sobrescrita de exceção.
  - Em `Bets.tsx`, o botão **Editar** para 14/15 acertos agora pré-preenche o campo com o valor oficial calculado quando ainda não há edição manual.
- **Documentação e Testes:**
  - Atualizado `Docs/MANUAL-DO-USUARIO.md`.
  - `npm run audit:deliver` aprovado e `node scripts/backend.mjs test --release` aprovado (**30/30 testes Rust**, incluindo `validates_official_configuration_and_payload` e `compute_gain_uses_official_rateio_for_14_and_15_hits`).
  - Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.23 20:24**. Sem commit/push.

### Exibição da Premiação (15 a 11 Acertos) em Revisar Importação (24/11/2026 07:27)

- **Backend (`backend/src/domain.rs`, `backend/src/source.rs`):**
  - Adicionado `PrizeTier` (`hits`, `winners`, `prize_cents`) e `prize_tiers` em `Draw`, populado em `source::decode` a partir de `listaRateioPremio` (`faixa` 1 a 5, `numeroDeGanhadores` e `valorPremio`) ordenado de 15 para 11 acertos.
- **Interface (`frontend/src/api.ts`, `frontend/src/Results.tsx`, `frontend/src/results.css`):**
  - Na seção **Concursos Antes da Inclusão** de **Revisar Importação**, exibido o quadro **Premiação · Concurso N** com as 5 faixas (`15` a `11 acertos`), indicando `Não houve acertador` quando `winners === 0` ou `N apostas ganhadoras, valor` em formato pt-BR.
- **Testes e Validação:** `npm run audit:deliver` aprovado, teste Rust `validates_official_configuration_and_payload` e Playwright `tests/results-dates.spec.ts` aprovados. Serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.24 07:27**. Sem commit/push.

### Filtro por Acertos e Botão Limpar Seleção em Minhas Apostas (24/11/2026 07:36)

- **Backend (`backend/src/bets.rs`):**
  - Adicionado parâmetro `hits` em `GET /api/bets` aceitando `winning` / `11+`, `pending` ou quantidade exata (`0` a `15`), aplicado sobre o resumo (`total`, `paid_cents`, `gain_cents`, contagens), a tabela paginada e a exportação CSV.
- **Interface (`frontend/src/Bets.tsx`):**
  - Reorganizada a barra de filtros de **Minhas Apostas** em ordem linear: **Concurso da Aposta** · **Data Prevista** · **Acertos** (Todos, Premiadas 11 a 15, Aguardando Resultado e 15 a 5 acertos) · **Buscar Apostas** (primário) · **Limpar Seleção** (secundário, limpa filtros ativos e apostas marcadas).
- **Documentação e Testes:** Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/bets.spec.ts`. `npm run audit:deliver` aprovado e serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.24 07:36**. Sem commit/push.

### Persistência da Premiação no SQLite e Painel Abaixo de O Volante (24/11/2026 07:49)

- **Banco e Backend (`backend/src/schema.sql`, `backend/src/storage.rs`, `backend/src/lib.rs`):**
  - Adicionada a coluna `prize_tiers_json TEXT` em `results` (migração `user_version = 7` com backup automático prévio via `VACUUM INTO`).
  - `storage::apply` grava as 5 faixas (`15` a `11 acertos`) automaticamente em novas importações e preenche lacunas em concursos existentes; `storage::decode` devolve `prize_tiers` diretamente do SQLite sem novas consultas à Caixa.
  - Criado o endpoint `POST /api/results/{contest}/prizes` (`storage::save_prize_tiers`) para buscar na Caixa uma única vez concursos antigos ainda sem premiação gravada, validar as dezenas e persistir `prize_tiers_json`, `prize_15_cents` e `prize_14_cents` no SQLite.
- **Interface (`frontend/src/Results.tsx`, `frontend/src/results.css`):**
  - Substituído o espaço abaixo de **O Volante** pelo painel **Premiação · Concurso N** (`/impeccable`), mostrando as 5 faixas (`15` a `11 acertos`) com valor em destaque e quantidade de apostas ganhadoras (ou `Acumulou / Não houve acertador`), além do botão **Buscar e Salvar da Caixa** quando um concurso antigo ainda não tiver premiação gravada.
- **Documentação e Testes:** Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/results-dates.spec.ts`. `npm run audit:deliver` aprovado e serviço local ativo em `http://127.0.0.1:4780` na **Versão: 2026.11.24 07:49**. Sem commit/push.
- **Ajuste visual (24/11/2026 18:30, `/impeccable`):** Destacado o botão **Buscar e Salvar da Caixa** no painel **Premiação · Concurso N** (`frontend/src/Results.tsx`, `frontend/src/results.css`), passando para estilo primário azul em largura total (`.button-primary.board-prize-action`) com ícone `ArrowDownToLine`, diferenciando claramente a ação principal do botão secundário **Limpar Volante**. Sem commit/push.
- **Ajuste visual (24/11/2026 18:48):** Removida a legenda redundante `"Concurso N · 15 dezenas marcadas"` abaixo de **O Volante** quando há concurso selecionado (mantendo apenas o cabeçalho acima) e destacado `"Salvo no banco local."` em azul (`--color-link`) com ícone de confirmação `Check` (SVG) no início (`frontend/src/Results.tsx`, `frontend/src/results.css`). Sem commit/push.

### Histórico das Dezenas entre Concursos em Minhas Apostas (25/11/2026)

- **Backend (`backend/src/bets.rs`):**
  - Criado o endpoint `POST /api/bets/history` recebendo os IDs selecionados, deduplicando por `mask` (mesmo conjunto exato de dezenas) e consultando todas as apostas históricas daquelas dezenas no SQLite (com `results` para data do sorteio e rateio de 14/15 acertos).
  - Retorna os grupos ordenados por mais vezes jogadas, melhor acerto e premiadas, com resumo por conjunto (`times_played`, `best_hits`, `winning_count`, `paid_cents`, `gain_cents`) e lista de concursos (`contest`, `draw_date`, `actual_date`, `hits`, `price_cents`, `gain_cents`, `selected`).
- **Interface (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`, `/impeccable`):**
  - Adicionado o botão **Histórico das Dezenas (N)** no cabeçalho de **Apostas Registradas**, habilitado para 1 ou mais apostas selecionadas (inclusive de concursos diferentes ou pendentes).
  - Criado modal nativo `<dialog>` com cabeçalho e rodapé fixos, filtro **Somente repetidos (2+)**, exibição única das dezenas por conjunto, resumo financeiro/acertos, tabela compacta de concursos e seleção em lote com **Repetir Selecionados** integrado ao painel de duplicação.
- **Documentação e Testes:** Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/bets.spec.ts` (390, 768 e 1440 px). Sem commit/push.
- **Ajuste visual (25/11/2026 18:04):** Alterado o botão **Comparar Apostas** na barra de **Apostas Registradas** de `button-primary` para `button-secondary` (`frontend/src/Bets.tsx`), uniformizando os botões de ação da tabela e mantendo o destaque primário azul apenas em **Buscar Apostas**. Sem commit/push.
- **Correção de layout no modal (25/11/2026 18:16):** Adicionados `flex-shrink: 0` em `.bet-history-group` e `min-height: 0` em `.bet-history-body` (`frontend/src/analytics.css`), corrigindo o encolhimento/recorte vertical das métricas e da tabela de concursos quando há múltiplos conjuntos no modal **Histórico das Dezenas**. Sem commit/push.
- **Ajuste de cabeçalho e espaçamento (25/11/2026 18:29):** Substituído o texto `"Selecionar"` no cabeçalho da tabela de **Minhas Apostas** pelo ícone SVG `CheckSquare` (com rótulo acessível `sr-only` e `title`) e reduzida a largura/espaçamento entre a coluna de seleção (`36px`) e **Dezenas Jogadas** (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`). Sem commit/push.
- **Ordenação crescente das dezenas por concurso (25/11/2026 18:36):** Em `GET /api/bets` (`backend/src/bets.rs`), a ordenação dentro de cada concurso (`b.contest DESC`) passou a organizar os volantes em ordem crescente pelas dezenas jogadas (`group_concat(printf('%02d', value), '-')` via `json_each(b.numbers)`), tanto na listagem paginada quanto na exportação CSV. Sem commit/push.

### Botão Palpite IA em Criar Jogo Manualmente (25/11/2026 18:56)

- **Backend (`backend/src/generation.rs`):**
  - Criado o endpoint `POST /api/generation/palpite` que avalia a janela recente (30 concursos) combinada ao histórico completo (pares, primos, moldura, Fibonacci, repetidas, soma e classes Q/N/F), sorteia aleatoriamente (com semente UUID) um jogo inédito de 15 dezenas dentro dessas faixas (evitando repetir jogos já sorteados no histórico ou já adicionados à lista) e devolve as 15 dezenas com resumo descritivo dos indicadores.
- **Interface (`frontend/src/Bets.tsx`, `frontend/src/analytics.css`):**
  - Adicionado o botão **Palpite IA** (primário com ícone `Sparkles`) na barra de ações de **Criar Jogo Manualmente**, preenchendo o volante interativo e o espelho em tempo real, permitindo edição livre das dezenas antes de clicar em **+ Adicionar Outro Jogo**.
- **Documentação e Testes:** Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/bets.spec.ts`. Sem commit/push.
- **Documentação de empacotamento Windows (25/11/2026 19:28):** Criado `Docs/EMPACOTAMENTO-WINDOWS.md` registrando a análise de portabilidade, opções de empacotamento (`.zip` portátil, instalador Inno Setup `.exe` e Tauri v2), migração do SQLite para outro PC e cuidados com SmartScreen. Sem alterações de código; sem commit/push.

### Abrir Qualquer Tela na Mesma Aba ou em Nova Aba (28/11/2026)

- **Navegação (`frontend/src/App.tsx`, `frontend/src/styles.css`):**
  - Sincronizada a página ativa com a query string `?page=` (`results`, `analytics`, `combinations`, `generation`, `simulations`, `bets`, `validation`) via `history.pushState` + `popstate`, permitindo abrir qualquer tela diretamente pela URL e usar Voltar/Avançar do navegador.
  - Adicionado ícone discreto `ExternalLink` (`<a href="?page=..." target="_blank" rel="noopener noreferrer">`) ao lado de todos os itens de página no menu lateral, preservando o clique principal na mesma aba.
- **Documentação e Testes:** Atualizados `Docs/MANUAL-DO-USUARIO.md` e `tests/foundation.spec.ts` (390, 768 e 1440 px + verificação dos links de nova aba e abertura direta em `/?page=analytics`). Sem commit/push.
- **Separador entre concursos e ordenação em Gerar Jogos (28/11/2026 20:46):** Reforçado o contraste entre blocos de concursos consecutivos na tabela de **Minhas Apostas** (`frontend/src/analytics.css`: alternância `0.205` vs `0.18` e divisória `2px solid oklch(0.5 0.09 255)` com respiro superior em `.is-contest-boundary`) e ordenada a lista de **Jogos Gerados** em ordem crescente pelas dezenas (`games.sort_unstable_by_key(|g| g.numbers)` em `backend/src/generation.rs`). Sem commit/push.
- **Adensamento da tabela de Jogos Gerados (28/11/2026 20:51):** Reduzido o preenchimento horizontal das colunas de indicadores em `.generation-output .combo-table` (`padding: 9px 8px`, `font-size: 0.75rem`, margens externas `16px` em `frontend/src/generation.css`), eliminando o excesso de espaço entre colunas e mantendo toda a grade mais compacta e legível. Sem commit/push.
- **Volante da Posição em Distribuição no Volante (08/12/2026):** Adicionado o painel **Volante da Posição** (`#positions-composition`) ao lado da tabela **Distribuição no Volante** (`frontend/src/Analytics.tsx`, `frontend/src/IndicatorBoard.tsx`), seguindo o mesmo layout em 2 colunas de **Indicadores por Concurso** e **Distribuição dos Indicadores**. Inicia em **Linha 1** (`01` a `05`) e destaca todas as dezenas da linha (`rows-0..4`) ou coluna (`columns-0..4`) selecionada por clique ou teclado. Atualizado `tests/indicator-composition.spec.ts`. Sem commit/push.
- **Remoção do seletor Coincidência Histórica Máxima em Gerar Jogos (12/12/2026):** Removido o `<select>` redundante **Coincidência Histórica Máxima** de `frontend/src/Generation.tsx` (e `.generation-overlap-control` de `frontend/src/generation.css`), mantendo o controle diretamente pelo texto (`no máximo N dezenas em comum com qualquer concurso do histórico`, de 10 a 14, padrão 14) com exemplo explícito na ajuda abaixo do textarea. Atualizados `tests/generation.spec.ts`, `Docs/MANUAL-DO-USUARIO.md` e `DESIGN.md`. Sem commit/push.
- **Análise técnica e estatística do projeto (12/12/2026):** Criado `Docs/ANALISE-E-MELHORIAS-ESTATISTICAS.md` com diagnóstico baseado no código atual e em consultas somente leitura ao SQLite local (`3.852` concursos, `142` apostas), propondo melhorias priorizadas para padrões de análise, geração de apostas e conferência. Sem alterações de código; sem commit/push.
- **Implementação das melhorias de Análise, Geração, Simulações e Conferência + Painel MCH 12/13/14 (12/12/2026):**
  - **SQLite (`user_version = 8`, backup automático pré-migração `VACUUM INTO`):** adicionadas colunas de rastreabilidade (`origin_type`, `strategy_name`, `rules_summary`) em `bets` e criadas tabelas `saved_strategies` e `saved_simulations` (`backend/src/schema.sql`, `backend/src/storage.rs`).
  - **Análises e Combinações (`analytics.rs`, `combinations.rs`, `Analytics.tsx`, `IndicatorBoard.tsx`, `Combinations.tsx`):** adicionadas referências teóricas hipergeométricas (`Teórico %`, `Teórico`) e `z-score`, atraso médio/máximo por dezena, novos indicadores (`Múltiplos de 3`, `Amplitude`, `Maior Salto`, `Quadrantes`, `Diagonais`, `Finais 0–9` e extremos de linhas/colunas), além de `Lift (Obs/Esp)`, `Último`, `Atraso` e ordenação por atraso em Combinações.
  - **Geração (`generation.rs`, `Generation.tsx`, `generation.css`):** adicionado painel **Coincidência Histórica Máxima (MCH) · Todo o Histórico** exibindo MCH 12, 13 e 14 com destaque (`Maior %`) para o maior percentual; corrigido o viés *in-sample* de Q/N/F em `suggest`/`palpite` (calibração *out-of-sample* unificada + aviso de fallback); adicionados fast-path por bitmask, filtro de diversificação entre jogos (`no máximo N dezenas em comum entre jogos`), regras de ciclo (`incluir faltantes do ciclo`), jogos de 15 a 20 dezenas, diagnóstico de seletividade e custo em **Confira as Regras**, saúde do lote gerado, biblioteca de **Estratégias Salvas** e **Fechamento / Desdobramento (16 a 20 dezenas)**.
  - **Simulações (`simulations.rs`, `Simulations.tsx`):** ampliado limite para 250 alvos / 45 s, adicionado baseline analítico hipergeométrico, ROI financeiro retrospectivo, modo **Walk-Forward Adaptativo** e persistência no SQLite para comparação A/B.
  - **Conferência e Minhas Apostas (`bets.rs`, `Bets.tsx`, `Results.tsx`):** corrigido `base15_expr`/`price_expr` para usar `COALESCE(r.draw_date, b.draw_date)`, leitura de faixas reais de `prize_tiers_json` com selo/botão **Buscar Rateio** quando 14/15 estiver pendente, desmembramento de faixas em 16–20 dezenas, **Teimosinha** (1 a 24 concursos), **Repetir Último Concurso**, **Atualizar Rateios**, **Testar no Histórico**, remoção de vigências extras de preço, filtro e rastreabilidade por estratégia, painel **Perfil e Diagnóstico da Carteira** e resumo imediato de premiadas/ganho pós-importação. Sem commit/push.
- **Ajuste de largura do texto em Confira as Regras (12/12/2026):** Alterado `.generation-body p` em `frontend/src/generation.css` para `max-width: none`, permitindo que os parágrafos informativos ocupem toda a largura útil do quadro. Sem commit/push.
- **Coluna Hist. Pessoal e resumo da carteira em Jogos Gerados (14/12/2026):** Cruzamento dos jogos gerados com `bets` (`backend/src/generation.rs`, `frontend/src/Generation.tsx`, `frontend/src/generation.css`), exibindo a coluna compacta **Hist. Pessoal** (repetições exatas + melhor acerto, alerta de ≥ 13 iguais a apostas pendentes ou maior coincidência com apostas anteriores) e o resumo de jogos inéditos/repetidos/pendentes em **Saúde do lote gerado**. Sem commit/push.
- **Resumo em tempo real no Fechamento / Desdobramento (14/12/2026):** Adicionada faixa `.wheel-live-summary` em `frontend/src/Generation.tsx` exibindo em tempo real a quantidade de dezenas marcadas (e quantas faltam até 16), a quantidade exata de cartões e o valor estimado em reais (pela tabela vigente `/api/bets/prices`) tanto para o fechamento escolhido (`G14`/`G13`) quanto para o desdobramento completo. Sem commit/push.
- **Refino visual e estimativa exata de premiação no Fechamento (14/12/2026, `/impeccable`):** Texto introdutório em 100% da largura do box, rótulo **Garantia (se 15 sorteadas estiverem no grupo)** destacado em âmbar negrito (`--color-warning`), removida a linha duplicada de jogos/valor em `.wheel-output` e adicionado cálculo exato (`backend/src/generation.rs`) de mínimo, média e máximo de cartões premiados (11, 12, 13, 14 e 15 acertos) + retorno fixo 11–13 caso as 15 sorteadas estejam no grupo escolhido. Sem commit/push.
- **Largura total (100% do box) nos blocos de texto informativos (15/12/2026):** Removido o teto `max-width: 75ch`/`68ch` para `max-width: none` em `.combo-definitions p` (`combinations.css`), `.generation-reproduction p` (`generation.css`), `.analysis-conclusion p`, `.analysis-definitions dl`, `.repetition-summary p` e `.bet-history-header p` (`analytics.css`), `.date-note` (`results.css`) e `.validation-instructions p` (`styles.css`). Sem commit/push.
- **Pacote portátil autocontido para Windows (18/12/2026):**
  - **Backend (`backend/src/main.rs`):** Adicionadas as funções `resolve_frontend_dir()` (`LOTOFACIL_FRONTEND_DIR` -> `<exe_dir>/web` -> `<exe_dir>/frontend/dist` -> `CARGO_MANIFEST_DIR/../frontend/dist`) e `resolve_seed_workbook()` (`<exe_dir>/Lotofácil.xlsx`, `<exe_dir>/Lotofacil.xlsx`, `<exe_dir>/Docs/Lotofácil.xlsx` -> fallback de dev), eliminando a dependência exclusiva de caminhos de compilação.
  - **Empacotamento (`scripts/package-portable.mjs`, `package.json`, `Docs/EMPACOTAMENTO-WINDOWS.md`):** Adicionado o script `npm run package:portable` que gera `.local/dist/LotoFacil-Portatil-AAAA-MM-DD.zip` com `lotofacil-server.exe`, `web/`, `VERSION`, `Iniciar-LotoFacil.bat`, `Parar-LotoFacil.bat`, `Iniciar-LotoFacil.ps1` portátil e `LEIA-ME.txt`, sem incluir o banco SQLite pessoal do desenvolvedor. Validado em teste isolado fora do repositório (`LOTOFACIL_PORT=4789`, `LOTOFACIL_DATA_DIR` temporário). Sem commit/push.
- **Resumo proporcional em tempo real no Fechamento / Desdobramento (21/12/2026):**
  - **Interface (`frontend/src/Generation.tsx`, `frontend/src/generation.css`):** Adicionado o painel **Composição do Grupo** ao lado do volante 5×5 em **Fechamento / Desdobramento (16 a 20 Dezenas)**, exibindo em 2 colunas (`Ref. Análise` e `Seu Jogo`) a contagem e o percentual proporcional para **Pares**, **Ímpares**, **Miolo**, **Moldura (Janela)**, **Primos**, **Fibonacci**, **Quentes**, **Neutras** e **Frias**, atualizado a cada dezena selecionada a partir de `/api/analytics?window=last&count=30`. Sem commit/push.
- **Jogo Manual bidirecional + Wizard 16–20 e Dezenas alinhadas no Fechamento (21/12/2026):**
  - **Minhas Apostas (`frontend/src/Bets.tsx`, `frontend/src/styles.css`, `frontend/src/lottery-slip.css`):** O volante direito (**Espelho do Volante · Conferência**) passou a usar botões interativos sincronizados com o volante Caixa à esquerda, permitindo marcar/desmarcar de 15 a 20 dezenas em qualquer um dos dois volantes.
  - **Gerar Jogos (`frontend/src/Generation.tsx`, `frontend/src/generation.css`):** Adicionado o **Wizard · Análise** (`16`, `17`, `18`, `19`, `20`) abaixo do volante 5×5 para sugerir um grupo alinhado à proporção histórica e pesos da análise; removida a palavra `(Janela)` de **Moldura**; adicionada a coluna alinhada **Dezenas** em **Composição do Grupo** com mini-botões interativos de cada indicador que destacam em azul as dezenas marcadas no fechamento. Sem commit/push.
- **Premiação exata recolhível e jogos do Fechamento com modal Caixa (21/12/2026):**
  - **Gerar Jogos (`frontend/src/Generation.tsx`, `frontend/src/generation.css`):** Convertido o bloco **Premiação exata** do fechamento em `<details className="wheel-outcomes">` recolhível/expansível; padronizada a tabela de jogos gerados do fechamento com seleção individual/em lote, paginação completa (30/página) e clique no índice (`01.`) abrindo o mesmo modal volante padrão da Caixa (`Anterior`/`Próximo`/marcação automática). Sem commit/push.
  - **Indicadores completos no Fechamento (`backend/src/generation.rs`, `frontend/src/Generation.tsx`, `frontend/src/generation.css`):** Enriquecido `POST /api/generation/wheel` com `detailed_games`, `batch_stats` e `reference_contest`; tabela do fechamento passou a exibir `MCH` (com dezenas em âmbar), `Hist. Pessoal`, `Pares`, `Ímpares`, `Primos`, `Moldura`, `Miolo`, `Fibonacci`, `Soma`, `Quentes`, `Neutras`, `Frias`, `Rep/Ref`, legenda e saúde do lote no mesmo padrão visual de **Jogos Gerados**. Sem commit/push.
- **Script de backup e pacote portátil sob demanda (22/12/2026):**
  - Criado `Backup-LotoFacil.ps1` na raiz do projeto (menu interativo + switches `-SomenteApp`, `-ComBanco`, `-SomenteBanco`, `-Compilar`, `-AbrirPasta`) e atualizado `Docs/EMPACOTAMENTO-WINDOWS.md`. Gerados novo `.zip` portátil limpo (`.local/dist/LotoFacil-Portatil-2026-12-22.zip`) e pacote completo com banco SQLite consistente (`%LOCALAPPDATA%\LotoFacil\backups\LotoFacil-NovoPC-...zip`, fora do OneDrive). Sem commit/push.
- **Botão Outro Lote em Gerar Jogos (22/12/2026):**
  - **Backend (`backend/src/generation.rs`):** Adicionados `next_batch` em `Confirm` e `batch_number`, `total_checked` e `can_next_batch` em `Run`, permitindo avançar o cursor determinístico na permutação afim pelo total de candidatos já percorridos (`prior_checked`), gerando lotes subsequentes sem repetir nenhum jogo anterior enquanto houver espaço disponível.
  - **Interface (`frontend/src/Generation.tsx`) e Testes (`tests/generation.spec.ts`):** Adicionado botão **Outro Lote** no cabeçalho de **Jogos Gerados** (ao lado de **Copiar Jogos** e **Exportar CSV**), habilitado quando `can_next_batch` for verdadeiro e na mesma revisão do histórico. Sem commit/push.
- **Correção de formatação e Clippy para o CI (22/12/2026):**
  - Corrigidos 3 avisos de `cargo clippy --release --all-targets -- -D warnings` (`manual-range-contains` em `backend/src/analytics.rs`, `needless-range-loop` em `backend/src/bets.rs` e `manual-map` em `backend/src/generation.rs`) e aplicado `cargo fmt --all` no backend Rust. Validados localmente `format:check`, `npm run check`, `npm run build`, `cargo fmt --check`, `cargo clippy` e `cargo test --release --no-run`. Sem commit/push.
- **Filtro de coincidência máxima com Histórico Pessoal (23/12/2026):**
  - **Backend (`backend/src/generation.rs`):** Adicionado `max_personal_overlap` (9 a 14) em `Rules` e `personal_bets_count` em `Preview`; parser passa a aceitar `no máximo N dezenas em comum com minhas apostas` / `com o histórico pessoal` / `no histórico pessoal`, com rejeição rápida por bitmask antes de `evaluate`.
  - **Interface (`frontend/src/Generation.tsx`) e Testes (`tests/generation.spec.ts`):** Exibição em **Confira as Regras** (com aviso quando `≤ 10` e `≥ 30` apostas salvas) e ajuda atualizada. Sem commit/push.
- **Estimativa do próximo concurso na tela de Resultados (22/12/2026):**
  - **Backend (`backend/src/source.rs`):** Adicionada a leitura do campo oficial `valorEstimadoProximoConcurso` em `Caixa::next_contest()` (helper `decode_next`) como `estimated_prize_cents` opcional em `NextContest`, com teste unitário validando valor presente e zerado. Sem alteração de schema SQLite.
  - **Frontend (`frontend/src/api.ts`, `frontend/src/Results.tsx`, `frontend/src/results.css`):** Adicionado o bloco `.board-next-prize` na barra lateral direita (`.board-panel`), logo abaixo de `✓ Salvo no banco local.` (e visível também sem concurso selecionado), consultando `GET /api/bets/next` ao carregar a página e após atualizações da base. Exibe número do próximo concurso, valor estimado em reais (tabular, cor verde das faixas de prêmio), data prevista e estado de carregamento/erro com opção `Tentar novamente`. Sem commit/push.
