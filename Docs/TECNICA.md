# Documentação Técnica

## Arquitetura e Versão

Rust/Axum/Tokio e SQLite via SQLx 0.8, Calamine para XLSX e Reqwest com TLS nativo (certificados do Windows). React/TypeScript/Vite com ícones Lucide. Bind exclusivo `127.0.0.1:4780`; desenvolvimento usa Vite 5173 e proxy `/api`, sem CORS permissivo. Backend de desenvolvimento e testes usam perfil release, validado no Windows sob a política de Controle de Aplicativo existente.

`VERSION` é a fonte única da data/hora da revisão. `npm run version:audit` grava `AAAA.MM.DD HH:MM` em America/Sao_Paulo. Frontend importa como texto; Rust incorpora no binário. A interface rejeita backend de outra revisão, prevenindo mistura de entregas. Respostas locais usam `Cache-Control: no-store`. Atualizar a versão exige compilar os dois e reiniciar; builds repetidos sem nova auditoria não alteram a versão automaticamente.

Cabeçalho, conteúdo e rodapé usam grid `auto minmax(0,1fr) auto` dentro de `100dvh`. `main` concentra a rolagem vertical; tabela concentra a horizontal quando necessário. Produção ainda resolve assets a partir do checkout usado na compilação; distribuição independente continua na etapa 8.

## Persistência

Banco padrão `%LOCALAPPDATA%/LotoFacil/lotofacil.db`; `LOTOFACIL_DATA_DIR` permite diretório absoluto fora do OneDrive. O esquema atual usa `PRAGMA user_version=3`, com migração transacional automática do esquema 1; versões futuras são recusadas por este binário. WAL, busy timeout de dez segundos e pool de quatro conexões.

- `results`: chave `contest` e `n01`…`n15`, em ordem estritamente crescente, entre 1 e 25. Guarda também `draw_date`, data civil ISO YYYY-MM-DD; não guarda prêmios ou local.
- `metadata`: revisão inteira dos dados, incrementada quando concursos novos são incluídos ou datas ausentes são preenchidas.
- `imports`: origem da operação, data/hora UTC e resumo JSON das contagens/ocorrências, sem planilha completa ou caminho do arquivo local.

A gravação reconsulta os dados dentro de uma transação, preserva existentes e grava inclusões, revisão e resumo atomicamente. Falhas provocam rollback. O serviço serializa importações/revisões; não há substituição de divergências. Uma importação manual pode ter conteúdo não oficial: a interface informa a fonte e não certifica autenticidade do arquivo.

## Importação e Atualização

XLSX de até 10 MB, tratado em memória, com processamento Calamine fora da tarefa HTTP. Busca uma tabela única com `Concurso` e `Bola1`…`Bola15`, até as primeiras 20 linhas de cada aba; mapeia cabeçalhos e rejeita cabeçalhos duplicados. Não depende da dimensão declarada pelo arquivo. Aceita inteiros numéricos ou strings como `01`, rejeita decimais não inteiros e dezenas repetidas. Duplicatas iguais são contadas; versões divergentes do mesmo concurso no arquivo são excluídas da gravação.

O adaptador consulta a configuração oficial e aceita apenas HTTPS em servidores `servicebusN.caixa.gov.br/portaldeloterias`, sem credenciais, query ou redirecionamento. Cada requisição tem limite de 30 segundos, conexão de dez segundos e até três tentativas para falhas de transporte, HTTP 429 ou 5xx. Download limitado a 10 MB. Não há relaxamento TLS.

Carga inicial: download XLSX. Atualização: consulta último concurso, calcula ausentes entre 1 e ele e busca somente os faltantes, reutilizando o resultado do último concurso já recebido. Sequencial, intervalo de 250 ms, limite de 500 concursos por atualização individual; acima disso orienta baixar o histórico XLSX. Uma falha na coleta não grava resultados parciais. A atualização não faz reconciliação de concursos já presentes; para localizar divergências use importação/releitura do histórico completo.

## Contratos HTTP

As mutações exigem `x-lotofacil-client: local-ui`, também em uploads, impedindo submissões simples de outras origens no navegador. Isso não é autenticação; acesso continua restrito a loopback. Cliente externo autorizado no mesmo computador também precisa enviar esse cabeçalho.

| Método e Caminho | Contrato |
| --- | --- |
| `GET /api/health` | `{status:"ok", version:"0.1.0", review_version:"AAAA.MM.DD HH:MM"}` |
| `GET /api/status` | `{phase:"data",storage_ready:true,import_available:true,summary:{total,first_contest,last_contest,missing,revision,last_import_at,dates_missing}}` |
| `GET /api/results?before=N&contest=N` | `{rows:[{contest,numbers:[15 inteiros]}],next_before:N|null}`; até 30, ordem decrescente, busca opcional exata |
| `GET /api/analytics?window=last&count=30` | Indicadores da janela e comparação com o histórico na mesma revisão; também aceita `window=all` ou `window=range&from=N&to=N` |
| `POST /api/imports/file` | Corpo binário XLSX, até 10 MB; inicia tarefa e retorna seu estado |
| `POST /api/imports/official` | Inicia download/revisão do histórico completo |
| `POST /api/imports/update` | Inicia consulta incremental; base vazia usa XLSX |
| `GET /api/tasks/current` | Última tarefa desta execução ou `null` |
| `GET /api/tasks/{id}` | Estado, fonte, mensagem, progresso e resumo opcional |
| `POST /api/tasks/{id}/confirm` | Somente em revisão; inicia gravação transacional |
| `POST /api/tasks/{id}/cancel` | Cancela leitura ou descarta revisão; gravação já iniciada não é interrompida |

Tarefa: `{id,state,source,message,done,total,report}`. Estados: `running`, `review`, `applying`, `cancelling`, `completed`, `failed`, `cancelled`. Resumo: `new`, `unchanged`, `rejected`, `conflicts`, `added`, `issues`, `issues_truncated`. Até 100 ocorrências são retornadas, com linha, concurso e motivo, sem as dezenas rejeitadas completas. O progresso é indeterminado durante download; incremental informa concursos consultados.

Tarefa e prévia ficam em memória e não sobrevivem ao reinício. A tela recupera a tarefa corrente ao carregar; após reinício, uma prévia precisa ser refeita. Dados já confirmados permanecem no SQLite. Só uma tarefa/revisão pode ficar ativa; nova operação retorna 409 enquanto houver trabalho pendente. Não há fila persistente nesta etapa.

Erro de domínio: `{code,message}` com HTTP 400/403/404/409/500 conforme o caso. Rejeições dos extractors Axum (por exemplo, upload acima do limite) podem ser texto HTTP 413; o cliente apresenta mensagem recuperável. API ausente retorna JSON 404; asset ausente retorna 404, sem fallback HTML indevido.

## Interface e Testes

Verificação de conexão com limite de oito segundos. Tarefa ativa é consultada a cada 700 ms, sem repetir a importação. Retomar acompanhamento consulta o estado existente. Paginação por cursor e filtro por concurso; dados e cabeçalhos numéricos alinhados à direita.

Testes Rust cobrem validação, XLSX, persistência, rollback, cancelamento, concorrência/revisão, fonte HTTP simulada, preenchimento de lacunas sem reconsulta de existentes e idempotência. Playwright cobre estados, revisão/confirmação, extensão inválida, versão, chrome fixo, teclado e acessibilidade automatizada. Integração real com a Caixa é verificação separada dos testes determinísticos.

Backup/restauração integrados serão entregues antes da distribuição; nesta etapa, somente cópia consistente com o serviço encerrado, conforme Instalação. Combinações, geração e IA externa ainda não têm endpoints.

## Motor de Indicadores — Etapa 4

`backend/src/analytics.rs` contém funções puras. `Storage::snapshot()` lê revisão e resultados na mesma transação; janela e histórico são calculados a partir desse snapshot único, sem alteração de dados, acesso à Caixa ou cache persistido.

Janela: `all`, `last` (padrão 30 disponíveis) e `range` inclusivo. Quantidades entre 1 e 1.000.000, intervalos positivos e ordenados; combinações ambíguas de parâmetros são recusadas. O intervalo efetivo, amostra e lacunas internas são informados. Atrasos não são inferidos fora da janela.

Resposta contém:

- `data_revision`, `window` e `historical_window`: modo, quantidade solicitada quando aplicável, quantidade observada, primeiro/último concurso e lacunas entre esses limites efetivos.
- `selected` e `historical`: amostra, métricas e médias/distribuições por linha/coluna. Cada métrica tem `key`, `samples`, `mean`, `min`, `max`, `modes` (todos os empates) e `distribution` com valor, contagem e percentual.
- `frequencies`: dezena, contagem e percentual da janela, contagem/percentual geral, diferença em pontos percentuais, última ocorrência na janela, atraso exato ou null, número de observações desde a ocorrência (ou janela inteira se ausente) e classe.
- `examples`: até dez concursos mais recentes da janela, com dezenas e seus indicadores.

Chaves: `evens`, `odds`, `primes`, `frame`, `core`, `fibonacci`, `sum`, `longest_run`, `consecutive_pairs`, `repeated`. Médias e percentuais usam somente amostras válidas; a repetição não tem amostra se o concurso imediatamente anterior não estiver presente no snapshot. O antecessor pode estar fora da janela selecionada. Não usar o concurso disponível anterior como substituto de um ID ausente.

Primos e Fibonacci seguem os conjuntos documentados no manual. Borda do 5 × 5 define moldura; nove interiores definem miolo. Maior sequência é o comprimento máximo; pares consecutivos conta diferenças de 1 entre vizinhos ordenados. Exemplo 01,02,03: comprimento três e dois pares.

Frequência percentual usa concursos da janela como denominador, não total de bolas; portanto, somar as frequências percentuais das 25 dezenas resulta em 1.500% (antes de arredondamentos). Classes: frequência decrescente, empate por dezena crescente; 8/9/8. Janela vazia não produz classes nem médias artificiais; a interface mostra estado vazio. Atraso é exato somente quando toda a sequência de concursos após a última ocorrência na janela está presente; caso contrário retorna null. `observed_delay` conta observações conhecidas, sem inventar concursos ausentes.

Comparativo geral inclui a janela selecionada e usa somente dados já importados; é descritivo. Resultados não são probabilidades preditivas. Análises não geram ou persistem jogos.

## Iniciador PowerShell

`Iniciar-LotoFacil.ps1` é autônomo, compatível com Windows PowerShell 5.1 e codificado com BOM. Localiza o projeto pelo parâmetro absoluto, executável release por diretórios conhecidos e dados existentes. Não depende da pasta em que o PS1 foi copiado nem de Node/Cargo no PATH para uma compilação existente.

Usa Start-Process com janela oculta, logs em arquivos distintos de stdout/stderr e espera de saúde por até 20 segundos. Verifica revisão antes de reutilizar a instância; não substitui silenciosamente outro serviço. `-Parar` verifica saúde e caminho do executável associado à porta antes de encerrar. `-SemNavegador` facilita execução sem abrir aba. Não altera políticas do Windows.

Na etapa 4, a compilação dos testes Rust e o Clippy passaram, mas a execução do novo harness de testes foi bloqueada pelo Controle de Aplicativo (4551). Não declarar a suíte Rust atual como aprovada. A aplicação release executou; os cálculos foram conferidos pela API com referência independente em Python, incluindo bases temporárias com lacunas e vazias. Ver evidências no diário.

## Etapa 5 — Motor de Combinações

`backend/src/combinations.rs`: router com estado próprio compartilhado, snapshot SQLite consistente e trabalho em `spawn_blocking`. Grupos usam máscaras u32 de 25 bits; subgrupos enumerados pelo método de incremento binário e indexados por soma combinatória (tabela binomial pré-calculada). Vetor de contagem limitado a C(25,k), no máximo 5.200.300 entradas u32 (~20 MiB). Máscaras e pares de ranking também limitados por esse universo; memória de trabalho dos vetores fica abaixo de 100 MiB, além do histórico e overhead do processo. Cache anterior liberado no início; somente um cálculo ativo. Não há mudança de schema ou escrita no banco.

- `POST /api/combinations`: JSON `{window:"last",count:30,k:2,numbers:[1,2]}`. `numbers` opcional; ausência seleciona ranking. Outras janelas seguem `/analytics`. Retorna `{cached:boolean}`. Repetição do último cálculo completo com parâmetros idênticos reutiliza cache; concorrência retorna 409.
- `GET /api/combinations?page=0`: `{job,rows,page,has_more}`; `job` nulo antes do primeiro cálculo. Estado running/completed/cancelled, processed/total, revisão, janela, k, probability, expected, groups e message. Cada linha contém numbers/count/percentage. Paginação fixa de 30.
- `POST /api/combinations/cancel`: sinaliza cancelamento cooperativo, observado entre concursos e antes da publicação. Ordenação final não é interrompida no meio; resultados cancelados são descartados. Todas as mutações exigem o cabeçalho local existente.

Ranking só contém grupos observados; consulta específica mantém linha de zero ocorrências inclusive em janela vazia. Cada concurso conta no máximo uma vez por grupo. Desempate lexicográfico crescente. Probabilidade uniforme C(25-k,15-k)/C(25,15), expected=probability*samples. Cache somente do último resultado, chave por parâmetros e revisão; sobrevive à navegação, não ao reinício. A UI avisa quando a revisão consultada ficou antiga.

## Paginação Direta dos Resultados

`GET /api/results?page=N&contest=N` aceita índice de página iniciado em zero (até 33.333), com LIMIT 30/OFFSET e ordem por concurso decrescente. Não combinar `page` com `before`; a combinação retorna 400. O cursor `before` permanece compatível com clientes anteriores. O frontend calcula o total de páginas pela contagem do resumo, sem supor continuidade dos números de concurso. Em Combinações, o total é calculado pelo número de grupos retornado pelo motor, mantendo o endpoint existente.

## Etapa 6 — Geração Reproduzível

`backend/src/generation.rs`: interpretador local com tokenização pt-BR normalizada e reconhecimento de quantidade, janela, fixas/excluídas e filtros exatos/intervalos. Tokens desconhecidos, regras duplicadas, intervalos inválidos, pares/ímpares ou moldura/miolo incompatíveis, categorias que não totalizam 15 e limites individuais incompatíveis com as dezenas disponíveis impedem a confirmação. As interseções de múltiplos filtros restantes são resolvidas por enumeração, podendo resultar em entrega parcial/zero. Nenhuma IA, dependência nova ou migração SQLite.

- `POST /api/generation/preview` recebe `{text,seed?}`; retorna id, texto, semente, algoritmo, revisão, janela efetiva, rules `{quantity,fixed,excluded,bounds}`, issues, classes[25] e reference. Regras e snapshot da classificação ficam no servidor; somente o último preview é confirmável. Janela vazia bloqueia geração.
- `POST /api/generation` recebe `{id}`; exige preview sem issues e revisão ainda atual; retorna id da execução. Regras enviadas pelo cliente não substituem as regras revisadas no servidor. 409 em preview expirado, revisão antiga ou concorrência.
- `GET /api/generation` retorna null ou a última execução `{id,state,preview,checked,space,games,message}`. Estados running/completed/partial/cancelled. Jogos contêm numbers, indicators e contagens hot/neutral/cold. O campo contest de indicators é uma referência hipotética para calcular repetição, não um resultado oficial ou previsão de concurso.
- `POST /api/generation/cancel`: sinal cooperativo; mantém jogos já encontrados. Mutações usam o cabeçalho local existente.

Algoritmo `combinadic-affine-v1`: universo C(quantidade disponível,15-fixas), até C(25,15)=3.268.760 candidatos. FNV-1a 64 bits da semente determina início e passo; passo ajustado até ser coprimo ao tamanho do universo. Percorre cada índice no máximo uma vez por permutação afim, decodifica por unranking lexicográfico, une fixas e aplica filtros. Não é amostragem uniforme de todas as possíveis listas de jogos; é uma seleção determinística para experimentos, sem garantia preditiva. Sem duplicatas e sem materializar todo o universo em memória. Trabalho em spawn_blocking, até 30 s ou 10.000 jogos; progresso atualizado a cada 2.048 candidatos. Memória retém no máximo um preview e uma execução com até 10.000 jogos, substituídos no próximo trabalho; sem gravação de apostas ou resultados.

Reprodução exige mesma semente, regras, versão do algoritmo, classes e concurso de referência; corte por relógio pode alterar comprimento do resultado parcial. CSV UTF-8 com BOM e separador ponto e vírgula inclui parâmetros e indicadores, campos entre aspas e neutralização de prefixos interpretáveis como fórmulas. A cópia para área de transferência contém somente as dezenas. Classes derivam do snapshot consistente SQLite; repetidas compara com o último concurso efetivo da janela selecionada, salvo a opção de 9 repetidas com referência explícita (último da base ou concurso escolhido).

## Coincidência Histórica — Algoritmo v2

`Rules.max_historical_overlap` é obrigatório e assume 14. O parser reconhece `no máximo N dezenas em comum com qualquer concurso do histórico` (N=10..14) e `sem repetir jogos anteriores`. Não é possível permitir 15. A prévia expõe `history_window` e mantém internamente máscaras u32 de todos os concursos do mesmo snapshot SQLite, não serializadas; a janela de indicadores permanece independente.

Depois dos filtros de indicadores, cada candidato é comparado com as máscaras históricas por popcount da interseção. A busca rejeita no primeiro resultado acima do teto; para jogos aceitos, registra o máximo exato em `Game.historical_overlap`. Nenhum resultado completo de 15 já presente pode ser emitido. O tempo de comparação integra o orçamento da geração (verificado entre candidatos) e o cancelamento permanece cooperativo. Comparação por conjunto, independente da ordenação.

Versão do algoritmo passa a `combinadic-affine-v2`, pois a regra padrão altera a sequência de jogos aceitos. Reprodução requer também o histórico completo correspondente à revisão; o CSV registra teto, máximo por jogo e resumo do histórico comparado, mas não incorpora todo o banco. Sem novo endpoint, dependência ou migração. A interface exibe teto e histórico da revisão, máximo por jogo e um quarto exemplo com pares/ímpares/primos.

## Seleção de Modelos e Distribuição de Repetições

`Generation.tsx` mantém `selectedExample` separado do texto. Clique no modelo carrega texto e marca índice; edição manual zera seleção. Botões descritivos usam `aria-pressed`, estilo primário e sinal visual, com mensagem de modelo ativo; semente não interfere na marcação.

O botão **Análise × Estatísticas** (`selectedExample === 5`) aciona `POST /api/generation/suggest`, que calcula sobre o snapshot SQLite (janela recente de 30 concursos vs histórico geral) as faixas modais ponderadas (65% janela recente + 35% histórico geral) de `evens`, `primes`, `frame`, `fibonacci`, `repeated`, intervalo da `sum` em torno da média ponderada e equilíbrio térmico `hot`/`neutral`/`cold`. Retorna `{text, summary, window, historical_window}`, preenchendo o campo de texto com uma expressão 100% compatível com `generation::parse` e exibindo o resumo estatístico em `.generation-analysis-summary`.

`Repetition.tsx` apresenta os dados `repeated` já retornados por `/analytics`, com amostras do indicador (não total de concursos). Sem endpoint/schema novos. Tabela cobre k=5..15, incluindo todos os valores solicitados 7..14; usa o histograma existente de pares com Id anterior n−1, sem ligar sorteios separados por lacunas. Na janela, o antecessor pode estar fora dela, conforme contrato anterior.

Referência uniforme hipergeométrica: P(K=k)=C(15,k)·C(10,15−k)/C(25,15), k=5..15, média 9. Exatamente 9: 32,15439493875353%. Percentuais históricos usam o denominador de pares válidos; referência não é estimativa histórica nem probabilidade de premiação. Valores teóricos positivos abaixo de 0,01% recebem `<0,01`. Região de tabela rotulada e focável para rolagem por teclado.

## Datas — Migração 1 → 2

Migração em `Storage::open`: cria tabelas quando necessário; para user_version 1, adiciona `results.draw_date TEXT` nullable, preservando concurso/dezenas; atualiza user_version para 3 no mesmo commit. Data civil normalizada ISO, sem conversão de fuso. Campo null representa registro legado/arquivo sem data; não se inventam datas.

XLSX reconhece Data Sorteio, Data do Sorteio ou Data. Aceita texto DD/MM/AAAA, ISO YYYY-MM-DD e célula ExcelDateTime (incluindo calendário 1904 tratado pelo Calamine); valida calendário gregoriano/ano 1900..2100. Campo presente inválido/vazio rejeita a linha. JSON oficial lê dataApuracao. Arquivo sem coluna mantém compatibilidade com data null.

A comparação distingue novo, igual, data ausente preenchível e divergência: só preenche null se as dezenas coincidirem exatamente. Data já preenchida conflitante não é sobrescrita; número/15 dezenas divergentes preservam todo o registro. Inclusões, preenchimentos, revisão e log são atômicos. Report inclui dates_completed e preview_draws (somente novos, lista completa quando new<=10; vazia para mais de 10). A revisão UI exibe as linhas antes da confirmação.

`summary.last_import_at` é MAX(imports.created_at), em UTC; `dates_missing` conta draw_date null. A UI formata importação em America/Sao_Paulo com segundos. A data do sorteio usa formatação civil sem Date/UTC para evitar deslocamento de dia.

Atualização com legado sem datas usa uma leitura XLSX completa para enriquecimento, em vez de consultas individuais em massa; quando não houver pendências, mantém o plano incremental anterior. Preenchimento de datas também incrementa revision e invalida snapshots antigos de geração/análises.

## Seleção Visual de Concursos

`Results.tsx` mantém Draw selecionado apenas no estado React. Clique na linha ou no botão semântico do concurso chama selectDraw; Enter/Espaço usam ativação nativa do botão. Botão com aria-pressed e linha destacada; volante é uma imagem acessível com descrição completa das dezenas e legenda dinâmica. Não são 25 controles de aposta.

Cada consulta de resultados limpa seleção antes de carregar (página, filtro, revisão ou reconexão). Limpar Volante zera o estado. Em largura até 1100 px, scrollIntoView leva ao painel após selecionar; acima disso o aside é sticky dentro da área central, mantendo cabeçalho/rodapé fixos. Sem endpoint, alteração de schema ou gravação.

## Simulações — Contratos e Cronologia

`backend/src/simulations.rs` mantém um review/run em memória com snapshot consistente do SQLite. Nenhum schema/registro histórico é alterado. `POST /api/simulations/preview` recebe `{text,from,to,seed?}`; valida o parser compartilhado, intervalo de no máximo 100 IDs, até 1.000 jogos por alvo e treino fixo anterior ao primeiro alvo. Retorna id, rules, training WindowQuery, revisão, sementes, algoritmos, quantidade de alvos existentes/ausentes e issues; o BTreeMap congelado não é serializado. Não usa acertos futuros para validar regras.

`POST /api/simulations` recebe `{id}`, confere review atual sem issues e revisão ainda vigente, bloqueia concorrência e executa em spawn_blocking. `GET /api/simulations` retorna null ou run com status/progresso, contadores de alvos comparados/ignorados, total de jogos por grupo, histogramas [0..15] e metadados/estatísticas por alvo. `POST /api/simulations/cancel` sinaliza AtomicBool. `GET /api/simulations/export` retorna o run terminal com campo games por alvo, incluindo tickets `{numbers,hits}` de estratégia/baseline; bloqueia durante execução. Todas as mutações usam o cabeçalho local existente.

Algoritmo `walk-forward-v1`: para cada alvo t, extrai exclusivamente history.range(..t). Só esse prefixo entra em `generation::backtest_games`, que ainda rejeita chaves >=t. Geração reutiliza parser, indicadores e filtros da geração avulsa, com permutação afim/unranking; classes vêm de analytics sobre o prefixo e janela escolhida. Teto de coincidência usa todo o prefixo, excluindo o próprio alvo e futuros. Referência de repetidas é t−1; se faltar e houver filtro, retorna alvo ignorado. Dados reais do alvo entram apenas depois da geração, na interseção para pontuar.

A estratégia usa até min(C(disponíveis,15−fixas),100.000) candidatos por alvo, sem repetição. Raiz da semente recebe sufixos `|target:t|strategy` e `|target:t|baseline`, separados por domínio e independentes dos resultados. Trial registra janela/classes/referência, tamanho do histórico anterior, candidatos, universo e motivo; não duplica jogos na resposta comum.

Referência `splitmix64-rejection-unrank-v1`: FNV-1a 64 da semente inicializa SplitMix64; amostra ranks no universo C(25,15) por rejection sampling (sem viés de módulo), rejeitando ranks repetidos, e decodifica por unranking lexicográfico. Sem filtros de estratégia, fixas/excluídas ou veto histórico. A quantidade é exatamente a obtida pela estratégia no mesmo alvo. É uma amostra pseudoaleatória reproduzível sem reposição por alvo, diferente da travessia afim usada pela estratégia.

Run é pareado por alvo: só publica a linha após gerar e pontuar ambos os grupos. Cancelamento/30s globais descartam o alvo incompleto e mantêm os concluídos. Alvos com quantidade reduzida e lacunas ficam explícitos; histogramas e denominadores usam somente jogos efetivamente pontuados. A memória é limitada a 100 alvos × 1.000 tickets × 2 grupos, além do snapshot/metadados; a resposta comum omite tickets e a exportação os acrescenta. Novo run/reinício substitui o resultado; sem persistência de simulações nesta etapa.

Frontend `Simulations.tsx`/simulations.css reaproveita formulários, superfícies e tabelas. Revisão explícita é invalidada ao editar; exporta resumo CSV com proteção contra fórmula e JSON de auditoria. A interface distingue parcial/cancelado, alvos ausentes/ignorados, população de treino e quantidade pareada. Paginação de 30 alvos com Início/Fim. Não calcula retorno financeiro, significância ou otimização automática.

## Volantes de Composição dos Indicadores

`IndicatorBoard.tsx` é uma referência visual 5×5 para os conjuntos fixos: evens, odds, primes, frame, core e fibonacci. Valores são derivados do universo 1..25 (primos/Fibonacci definidos explicitamente), sem acesso ou escrita de dados. Soma/sequências/pares consecutivos/repetição retornam null: nenhuma marcação e explicação, sem inventar um conjunto a partir de médias/histogramas.

`Analytics.tsx` mantém compositionKey separado de metricKey. O primeiro seleciona linha/botão na tabela de indicadores; o segundo continua controlando a distribuição e agora também seu volante. Cada painel tem id próprio e imagem acessível com números marcados, rótulo/contagem e aviso de composição fixa. Botões de linha usam aria-pressed/aria-controls; clique na linha e ativação nativa por teclado selecionam o mesmo indicador.

Os painéis reutilizam analysis-grid (duas colunas >1200px, empilhados abaixo), com aside sticky somente em desktop e rolagem até o volante em telas menores. Selecionados usam preenchimento e peso; os números não têm sublinhado. Nenhuma mudança de API, estatística, geração ou SQLite.

## Superfície Compartilhada dos Volantes

`LotterySlip.tsx` envolve as grades existentes de Results, frequência e IndicatorBoard. Renderiza cabeçalho visual com trevo SVG de quatro pétalas, wordmark em fonte de sistema itálica e faixa de marcas decorativas; conteúdo decorativo fica aria-hidden. Preserva os elementos/handlers/rótulos acessíveis das 25 dezenas e a ordenação original.

`lottery-slip.css` é importado após os estilos anteriores e limita as cores ao namespace .lottery-slip, com tokens OKLCH para magenta, tinta, papel e fundo amarelo-claro. Seleções e classes Q/N/F mantêm texto e sinais de estado, com ajustes de contraste/foco para a superfície clara. Wrappers recebem posicionamento equivalente às grades nas composições responsivas existentes. Não usa imagem remota, fontes externas, biblioteca nova ou API adicional.


## Reinício da Configuração de Geração

Alterar o texto, selecionar um exemplo ou modificar a semente limpa a revisão, os jogos, a paginação e as mensagens anteriores. É necessário interpretar e confirmar novamente. A interface deixa de consultar a execução antiga até iniciar uma nova geração; os dados históricos no SQLite não são alterados.


Em Gerar Jogos, “Conferir Classes Congeladas” usa o azul dos títulos expansíveis. Ao expandir, a grade tem três linhas (Quentes, Neutras, Frias) e 26 colunas: tipo + posições 01 a 25. Somente a linha da classe contém a dezena destacada; demais células vazias. Espaço de 16 px após o título e rolagem horizontal local em telas estreitas.


## Referência Explícita e Apostas — Esquema 3

POST /api/generation/preview aceita nine_repeated (default false) e reference_contest opcional. Quando ativo, fixa bounds.repeated=9 e usa concurso informado ou maior chave do snapshot completo, independentemente da janela de frequência. Referência ausente e filtro textual conflitante são issues bloqueantes. Revisão registra concurso/dezenas, bounds e revisão; CSV já exporta esses dados. Simulações mantêm o contrato cronológico t−1, sem essa opção.

GET /api/bets/next consulta configuração oficial e /api/lotofacil com HTTPS validado, lendo numeroConcursoProximo e dataProximoConcurso; retorna contest, draw_date ISO, latest_contest e source. Não estima datas nem assume número+1. POST /api/bets recebe contest, draw_date, games (1–10.000 arrays de 15 inteiros) e confirmed=true. Valida/canonicaliza as dezenas, reconsulta metadados oficiais, rejeita alvo/data obsoletos e concurso já presente nos resultados locais. Grava em transação com UNIQUE(contest,mask), sem sobrescrever duplicatas. Requer cabeçalho local existente. Não aceita nem usa dados financeiros.

GET /api/bets?page=0&contest= opcional: 30 registros, total, ordem por concurso/registro/id. Cada registro retorna números, data prevista, created_at UTC, hits nullable, checked_at UTC, actual_date e matched. Dados saem de snapshot transacional. Interface converte timestamps para America/Sao_Paulo, preservando datas civis.

Migração transacional para esquema 3 adiciona bets e índice por concurso; mantém resultados e importações. Bets contém id, contest, draw_date, created_at, numbers JSON canônico, mask de 25 bits, source oficial, hits e checked_at. Máscara/números são validados pelo domínio antes da gravação. Em Storage::apply, bets::settle calcula popcount(bet_mask & result_mask) de pendentes com resultado local e atualiza os acertos antes do commit da importação. Resultados, acertos, revisão e log são atômicos. Report.bets_checked tem default 0 para logs antigos; reimportação não repontua registros conferidos. Divergências de importação continuam preservando o resultado existente.


### Referência Variável ou Fixa com 8–10 Dezenas

Preview aceita reference_count=8|9|10 (null desativa) e repeat_mode=variable|fixed. Mantida compatibilidade de nine_repeated=true como count9. Se count explícito existir, tem precedência. ReferenceSelection registra count/mode/fixed no snapshot. Conflito com bound textual diferente é bloqueante. Variable só aplica bound exato e mantém seleção por jogo. Fixed considera fixas que pertencem à referência como obrigatórias, remove excluídas do pool, escolhe o restante por unranking a partir de hash da semente + reference-fixed-v1 + concurso + quantidade, adiciona escolhidas às fixas e restantes da referência às excluídas. O gerador existente então varia somente o complemento externo; demais filtros/histórico continuam ativos. Escolha não otimiza indicadores nem assegura viabilidade conjunta; validações individuais e resultado parcial continuam explícitos. CSV acrescenta modo e subconjunto automático; reprodução inclui regras congeladas/seed/reference. Não houve migração SQLite ou nova dependência. Simulações permanecem inalteradas, com referência t−1.


Minhas Apostas substitui a lista textual de acertos pela linha “Sorteadas que faltaram”, com caixas para as dezenas sorteadas que ficaram fora do jogo. A primeira linha mantém as 15 apostadas e os acertos em azul, com identificação acessível por dezena. GET /api/bets inclui missed (resultado menos aposta, ordenado); pendentes não mostram a linha, 15 acertos mostram “Nenhuma”. Sem gravação extra ou migração.


Minhas Apostas permite filtrar por Data Prevista em lista com as datas distintas das apostas salvas, da mais recente para a mais antiga, ou Todas as Datas. Pode combinar com concurso; Buscar Apostas aplica os filtros e retorna à primeira página. API GET /api/bets aceita draw_date ISO, valida a data e retorna dates independente do filtro, além de total/rows. Sem migração. Na legenda de geração, somente as siglas MCH e Rep/Ref receberam branco e negrito.

A comparação de apostas é exclusivamente de frontend: reutiliza `numbers`, `matched` e `missed` já retornados por `GET /api/bets`; o resultado oficial é a união ordenada de `matched` e `missed`. A seleção fica na página atual, aceita somente apostas apuradas do mesmo concurso e é limpa ao trocar página ou filtros. Indicadores de composição são calculados localmente para cada par aposta/resultado, sem endpoint, migração ou escrita no SQLite.

## Automação, Backups Online e Melhorias de Apostas

- **Configuração de Rede e Seed Seguro (`backend/src/main.rs`):** O servidor lê `LOTOFACIL_HOST` (padrão `127.0.0.1`) e `LOTOFACIL_PORT` (padrão `4780`). A carga inicial automática da planilha local (`seed_default_data`) só ocorre quando `LOTOFACIL_DATA_DIR` não está definido (ou quando `LOTOFACIL_AUTO_SEED=1`), evitando popular diretórios temporários de testes isolados ou sobrescrever bases reais.
- **Backups Online via `VACUUM INTO` (`backend/src/storage.rs`):**
  - Na abertura do banco (`Storage::open`), caso `user_version` seja `1` ou `2`, o sistema gera automaticamente um backup `before-migration-v{versão}-*.db` na subpasta `backups/` antes de aplicar a migração para o esquema 3.
  - `POST /api/backups` (protegido pelo cabeçalho `x-lotofacil-client: local-ui`) executa `VACUUM INTO` para gerar um snapshot consistente mesmo com o banco em modo WAL ativo, verifica `PRAGMA integrity_check` em conexão somente leitura e retém os 20 backups manuais mais recentes (`prune_manual_backups`).
- **Resumo, Exportação e Exclusão de Apostas (`backend/src/bets.rs`):**
  - `GET /api/bets` inclui o objeto `summary` (`total`, `pending`, `checked`, `hits_11`..`hits_15`) calculado sobre o filtro ativo (`contest` e `draw_date`), além de aceitar `export=true` (limite de até 10.000 registros) para exportação CSV completa.
  - `POST /api/bets/delete` (`{ids: [...]}`) remove em lote transacional as apostas selecionadas (e `POST /api/bets/{id}/delete` remove por ID individual).
  - `POST /api/generation/preview` aceita `max_historical_overlap` opcional (`10..=14`), permitindo que o seletor visual de **Coincidência Histórica Máxima** (`13` ou `14`) defina o limite sem exigir a cláusula textual, sinalizando conflito explícito caso o texto especifique outro teto diferente.
- **Scripts de Automação e CI:**
  - `npm run audit:deliver` (`scripts/deliver.mjs`): encerra a instância local (quando permitido), carimba `VERSION`, roda `npm run check`, `npm run format:check`, `cargo clippy --release --all-targets -- -D warnings`, `npm run build` e `npm run build:backend`.
  - `npm run test:reference` e `npm run test:reference:all` (`scripts/run-references.mjs`): executam os oráculos Python de referência; os testes isolados (`reference_dates.py`, `reference_simulations.py`, `reference_bets.py`) usam a porta `4781` (`LOTOFACIL_PORT`), permitindo rodá-los sem parar o serviço principal na porta `4780`.
  - `.github/workflows/ci.yml`: executa `cargo fmt --check`, `cargo clippy`, `cargo test --release`, `npm run check`, `npm run format:check` e `npm run build` em `ubuntu-latest`, contornando o bloqueio 4551 do Smart App Control no Windows para os binários de teste unitário.

