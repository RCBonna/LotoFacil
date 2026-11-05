# Plano de Construção e Testes Conjuntos

## Decisões Confirmadas

Aplicação web pessoal no Windows, acessível somente por loopback, sem login. Backend Rust/Axum/Tokio, frontend React/TypeScript/Vite e persistência futura em SQLite com SQLx. XLSX será lido com Calamine. Jogos simples de 15 dezenas; interpretação local de texto com interface substituível por IA opcional no futuro. Nenhum commit/push sem solicitação.

Cada etapa funcional termina em validação conjunta antes da seguinte. Os testes automatizados do agente são evidência técnica, não substituem o aceite do usuário.

## Etapas e Critérios de Aceite

| Etapa | Entrega | Teste Conjunto | Estado |
| --- | --- | --- | --- |
| 1 | Plano, contexto do produto e documentação inicial | Revisar escopo, sequência e critérios | Documentação preparada; aguarda revisão |
| 2 | Base Rust + React e tela de primeira utilização | Iniciar, verificar conexão, navegar nas informações e encerrar | Usuário autorizou avanço em 26/10/2026; acrescidos cabeçalho/rodapé fixos e versão |
| 3 | Carga inicial e atualização incremental em SQLite | Importar, repetir, preencher lacuna e provocar falha de rede | Usuário autorizou avanço; dados preservados |
| 4 | Indicadores e comparação de janelas | Conferir manualmente exemplos conhecidos | Implementada, com conferência independente; aguarda auditoria do usuário |
| 5 | Combinações de 2 a 15 dezenas | Comparar contagens, desempenho e cancelamento | Implementada em 27/10/2026; aguarda validação conjunta |
| 6 | Interpretação de texto e geração | Conferir regras, jogos únicos e incompatibilidades | Implementada em 27/10/2026; aguarda validação conjunta |
| 7 | Testes retrospectivos e referência aleatória | Verificar cronologia e reprodutibilidade | Implementada em 04/11/2026; aguarda validação conjunta |
| 8 | Revisão e distribuição local | Instalação limpa, backup, restauração e revisão visual | Planejada |

### Etapa 2 — Base Executável

- Backend em `127.0.0.1:4780`, com saúde e estado da aplicação em JSON; sem abrir SQLite ou importar resultados nesta etapa.
- Frontend em `127.0.0.1:5173` no desenvolvimento, com proxy `/api`; produção servida pelo próprio backend.
- Tela de resultados com estado vazio real, conexão verificável, referência estática do volante e explicação das próximas etapas.
- Scripts de inicialização/encerramento, dependências com arquivos de lock e documentação de instalação.
- Aceite: abrir a tela, verificar conexão, desligar o backend, receber mensagem recuperável e reconectar após reinício. Conferir teclado, celular e ausência de dados de demonstração.

### Etapa 3 — Dados e Atualização

Fontes oficiais: [portal da Lotofácil](https://loterias.caixa.gov.br/Paginas/Lotofacil.aspx) e [configuração do servidor](https://loterias.caixa.gov.br/Style%20Library/json/params.txt). Em 26/10/2026 a configuração apontou para `https://servicebus3.caixa.gov.br/portaldeloterias`; o download `/api/resultados/download?modalidade=Lotof%C3%A1cil` retornou HTTP 200 com XLSX. Os endpoints são integração observada do portal, sem garantia contratual de estabilidade.

- Carga inicial por XLSX oficial; importação manual como alternativa. Preservar a planilha original e mapear por `Concurso` e `Bola1` a `Bola15`, sem depender da dimensão declarada.
- Tabela de resultados com concurso como chave primária com data do sorteio e 15 dezenas inteiras, ordenadas, distintas e entre 1 e 25. Metadados operacionais em tabela separada, sem campos de premiação.
- Validar antes da gravação; rejeitar linhas inválidas com motivo. Aplicar inserções válidas em transação e apresentar resumo antes/depois.
- Atualização manual busca último concurso e somente os novos/lacunas. Não duplicar nem sobrescrever divergências silenciosamente. Divergências identificadas por importação/reconciliação serão apresentadas para revisão.
- Controlar concorrência, tempo de rede e tentativas; manter o histórico em falhas. Não fazer milhares de consultas silenciosas em uma carga inicial.
- SQLite em `%LOCALAPPDATA%/LotoFacil`, fora do OneDrive. Implementar backup consistente com SQLite e restauração validada antes da distribuição.
- Aceite: primeira carga completa; nova carga sem inclusões; novos concursos; lacunas; linha inválida; divergência; rollback e indisponibilidade da Caixa.

### Etapa 4 — Indicadores

Janelas: histórico completo, últimos 30, quantidade personalizada e intervalo por concurso. Mostrar intervalo efetivo, quantidade de observações e versão dos dados; manter os filtros por número de concurso.

- Frequência absoluta, percentual por concurso e atraso em concursos; desempates por dezena crescente.
- Pares/ímpares e primos `{2,3,5,7,11,13,17,19,23}`.
- Moldura: borda do volante 5 × 5 (16 posições); miolo: nove posições internas.
- Fibonacci: presença em `{1,2,3,5,8,13,21}`, contando 1 uma única vez.
- Quentes/neutras/frias: ordenar frequência decrescente e dividir em 8/9/8, desempate pela dezena crescente. Explicar que é uma classificação operacional, inclusive em empate.
- Soma, sequências consecutivas, linhas/colunas e repetição frente ao concurso imediatamente anterior. Não inventar repetição quando o anterior não estiver disponível.
- Comparar histórico e janela recente; frequência passada não altera a probabilidade teórica de uma combinação específica em sorteio uniforme.

### Etapa 5 — Combinações

Contar grupos de tamanho 2 a 15 presentes juntos em cada sorteio, independentemente das outras dezenas. Permitir grupo específico e ranking por tamanho. Não persistir todas as combinações possíveis.

Usar máscaras de 25 bits, processamento por tamanho, cache por janela/versão e paginação. Empregar tarefas em segundo plano canceláveis, com progresso e limites de memória. Consultas específicas também devem retornar zero ocorrências. Sob sorteio uniforme, a probabilidade de inclusão de um grupo de tamanho k é `C(25-k,15-k)/C(25,15)`; frequência esperada é essa probabilidade multiplicada pela quantidade de concursos da janela.

### Etapa 6 — Texto e Geração

Exemplo: “Gere 10 jogos usando os últimos 30 concursos, com 7 quentes, 5 neutras e 3 frias”. Mostrar regras reconhecidas para confirmação antes de gerar. Aceitar quantidade, janela, fixas/excluídas e limites dos indicadores implementados; não ignorar trechos desconhecidos.

Validar conflitos no backend. Gerar jogos únicos com 15 dezenas e semente reproduzível; copiar e exportar CSV. Limite inicial: 10.000 jogos e 30 segundos de processamento, informando resultados parciais e motivo. Fibonacci será filtro opcional, sem peso preditivo inventado. Registrar regras, versão dos dados e algoritmo. A IA externa ficará somente como extensão arquitetural, sem chave ou integração nesta primeira versão.

### Etapa 7 — Simulações

Avaliar cada concurso usando apenas os anteriores; congelar classificações e regras antes do alvo. Comparar com o mesmo número de jogos aleatórios únicos, registrar sementes e distribuição de acertos. Não ajustar filtros com base nos resultados da janela de avaliação. Relatar aderência histórica e resultados experimentais, sem prometer ganho ou chamar pontuação heurística de probabilidade.

## Contratos e Testes

Contratos locais documentados em `Docs/TECNICA.md`. Futuras operações longas retornarão identificador, progresso, cancelamento e erro recuperável. A UI sempre distinguirá carregamento, vazio, indisponível e resultado parcial.

Testes de domínio com exemplos calculáveis; integração com SQLite temporário e servidor Caixa simulado; teste real da fonte separado dos testes determinísticos; testes da interface para recuperação de conexão e fluxo completo. Verificações de segurança e performance serão proporcionais à etapa.

## Registro de Aceite

Antes de cada nova entrega para auditoria, atualizar `VERSION` com `npm run version:audit`, no fuso America/Sao_Paulo, recompilar e reiniciar. O valor fixo exibido é `Versão: AAAA.MM.DD HH:MM`. Cabeçalho e rodapé ficam no viewport e a área central rola.

Para cada etapa: data, versão/estado local, comandos executados, evidência, resultado esperado, resultado observado, erros, correção e aceite do usuário. Atualizar diário, manual, documentação técnica e instalação quando o comportamento mudar.


## Extensão Autorizada — Apostas e Conferência

Solicitada em 05/11/2026: referência de exatamente 9 dezenas (último da base/concurso escolhido), registro explícito dos jogos apostados para próximo concurso/data oficiais e conferência ao importar. Entrega única desse fluxo, antes de avançar à distribuição. Aceite conjunto: gerar e conferir referência; selecionar somente jogos apostados; consultar alvo oficial; salvar e repetir sem duplicar; reiniciar; importar resultado e conferir acertos manualmente.
