# Testes da Importação e da Base Local

## Verificações Automatizadas

```powershell
npm.cmd run check
npm.cmd run format:check
npm.cmd run build
npm.cmd run test:backend
npm.cmd run test:e2e
```

Os testes Rust usam SQLite temporário e fonte HTTP simulada, sem acessar a Caixa. São executados no perfil release, igual ao serviço local. Para Clippy: configure `CARGO_TARGET_DIR` como os scripts e execute `cargo clippy --release --manifest-path backend/Cargo.toml --all-targets -- -D warnings`.

Playwright inicia Vite próprio em 5173; encerre outra instância dessa porta antes. Instale Chromium com `npx.cmd playwright install chromium`. Os endpoints são simulados nesses testes e não alteram o SQLite real. A integração com o Rust e com a Caixa é validada separadamente.

## Roteiro Conjunto

1. Abrir `http://127.0.0.1:4780` e conferir a versão do rodapé. Comparar com o arquivo `VERSION`.
2. Rolar a área central: cabeçalho e rodapé devem continuar visíveis. No celular, arrastar a tabela horizontalmente; a página inteira não deve rolar para os lados.
3. Em base vazia, usar **Buscar na Caixa**. Aguardar o resumo; o total do banco ainda não deve mudar antes da confirmação.
4. Conferir novos, repetidos, inválidos e divergências. Confirmar e conferir o total e os primeiros/últimos concursos. Para descartar, usar **Descartar** antes de gravar.
5. Reimportar o mesmo XLSX. Esperado: zero novos, todos repetidos e total inalterado após concluir a revisão.
6. Usar **Atualizar Resultados**. Se não houver sorteio novo, esperado: zero inclusões. Havendo novos ou lacunas, somente eles serão consultados e apresentados para revisão.
7. Buscar concurso 1, conferir suas 15 dezenas com a fonte; limpar o filtro e navegar por **Mais Antigos** e **Mais Recentes**.
8. Durante leitura, usar **Cancelar Leitura**. Nenhum resultado deve ser gravado. Em revisão, **Descartar** também não grava. A gravação já iniciada é atômica e deve terminar.
9. Simular falha de internet antes de uma consulta: mensagem recuperável e histórico preservado. Não editar o banco real para testar rollback ou lacunas; os testes automatizados usam banco isolado para esses cenários.
10. Reiniciar o serviço e recarregar: os concursos permanecem. Prévia não confirmada precisa ser refeita depois do reinício.
11. Abrir ajuda por teclado, fechar por Escape e conferir retorno do foco. Usar o roteiro **Validar Esta Etapa**; suas marcações são temporárias.
12. Conferir a planilha original intacta e o SQLite fora do repositório/OneDrive. Backup manual exige encerrar o serviço e copiar a pasta completa dos dados.

## Evidência de 26/10/2026

- 16 testes Rust aprovados: domínio, XLSX, rollback provocado por trigger SQLite, cancelamento, duplicação, divergências, persistência/reabertura, paginação, revisão obrigatória, exclusão mútua e atualização incremental com fonte local simulada.
- O teste incremental registra requisições: com concursos locais 1 e 3 e último oficial 5, consulta somente 2 e 4, reutilizando o 5 já recebido; após confirmar, nova atualização não consulta concursos individuais novamente.
- 13 testes Playwright aprovados: estado vazio, falhas, timeout, versão incompatível, ajuda, roteiro, versão fixa, cabeçalho/rodapé, revisão/confirmacão, extensão inválida e acessibilidade nos tamanhos 1440/768/390 px.
- Carga real pela aplicação, com download direto da Caixa: 3.813 novos, zero inválidos e zero divergências; total 3.813, concursos 1 a 3813, zero lacunas, revisão de dados 1.
- Reimportação do XLSX original pela interface: zero novos, 3.813 repetidos. Confirmação não alterou total nem revisão dos dados.
- Atualização real: zero concursos novos nesta consulta; total e revisão preservados.
- Busca do concurso 1 aprovada. Capturas reais desktop/tablet/celular inspecionadas; teste de rolagem confirmou cabeçalho/rodapé estáveis e sem overflow horizontal da página.
- TypeScript, frontend build, testes release e Clippy aprovados. O perfil debug encontrou bloqueio 4551 da política Windows; a política não foi alterada.
- Revisão final `2026.10.26 20:09`: serviço reiniciado, 3.813 concursos e revisão 1 preservados. `PRAGMA integrity_check` retornou `ok`; tabela de resultados com exatamente 16 colunas. Axe também executado com dados reais nos três tamanhos, sem violações nas regras configuradas, sem erros JavaScript e sem overflow horizontal da página.

## Etapa 4 — Indicadores e Iniciador

### Validação Conjunta

1. Copiar `Iniciar-LotoFacil.ps1` para outra pasta e executar com PowerShell: deve abrir o navegador após o serviço responder. Reexecutar deve reutilizar o mesmo processo.
2. Executar com `-Parar`, conferir encerramento e iniciar novamente. Dados confirmados devem permanecer. `-SemNavegador` deve iniciar sem abrir outra aba.
3. Em Análises, conferir a janela padrão de 30 concursos e o comparativo geral. Aplicar histórico completo, quantidade personalizada e intervalo por concurso.
4. Selecionar somente o concurso 1 e conferir cada contagem com suas dezenas no histórico. Fibonacci usa 1 uma vez, e 1 não é primo.
5. Escolher uma dezena que não apareceu na janela: atraso exato deve ficar não aferido. Mapa e tabela devem selecionar o mesmo detalhe.
6. Conferir distribuição de pares/ímpares, primos, moldura/miolo, Fibonacci, soma, sequências e repetidas. Médias por linha/coluna devem somar 15, ressalvado arredondamento.
7. Intervalo invertido ou quantidade zero devem ser recusados. Janela sem registros deve orientar ajustar os filtros/importar.
8. Cabeçalho, rodapé e versão devem permanecer visíveis ao rolar até as definições. Tabelas devem rolar horizontalmente sem alargar a página no celular.

### Referência Independente

Com Python 3 disponível e serviço iniciado, sem importação em andamento:

```powershell
python tests/reference_analytics.py
```

Opcionalmente informe `--database 'C:\Pasta\lotofacil.db'` e `--url 'http://127.0.0.1:4780'`. O script abre SQLite em modo somente leitura e compara fórmulas independentes com a API em sete janelas, incluindo histórico completo, últimos N, concurso único e intervalo vazio. Python é ferramenta opcional de validação, não dependência da aplicação.

Evidência desta entrega: 19 testes Playwright aprovados; TypeScript/build e Clippy aprovados; referência independente passou em sete janelas para cada uma de três bases (real com 3.813 concursos; temporária com concursos 1 e 3; temporária vazia). As bases temporárias ficaram fora do projeto; a base real permaneceu em revisão 1 com 3.813 concursos. Axe com dados reais não encontrou violações nas regras configuradas em desktop/tablet/celular.

O novo executável de testes unitários Rust foi compilado, mas o Windows bloqueou sua execução com erro 4551. Os 22 testes definidos na suíte atual não foram executados nesta revisão; não confundir com os 16 aprovados na entrega anterior. Nenhuma política de segurança foi alterada.

## Auditoria do Usuário

Validação técnica não substitui a auditoria do usuário. Registrar versão exibida, observações, eventuais erros e decisão de avançar para os indicadores da etapa 4.

## Validação da Etapa 5

Com o serviço local ativo: `python tests/reference_combinations.py` usa somente biblioteca padrão e a API; não grava no SQLite. Confere os 14 tamanhos em três concursos reais, todas as páginas, contagens e desempates via itertools/Counter independente, cache, zero, vazio, validação e cancelamento; depois mede ranking k8 completo. Não execute simultaneamente com outra consulta de combinações, pois compartilham o único slot.

`npm run test:e2e`: 22 testes aprovados em 27/10/2026; três novos testes usam o backend real para consulta específica e Axe em 390/768/1440 px. A suíte Rust atual tem 24 testes definidos; compilou, porém a execução do harness não concluiu e foi interrompida, sem aprovação. Clippy passou com `--release --all-targets -- -D warnings`.

## Paginação — 27/10/2026

`tests/pagination.spec.ts` verifica Início/Fim nas duas listas, retorno à página anterior após salto, total de páginas, estados desabilitados e ausência de overflow em 390/1440 px, usando o serviço real. Conferência manual: Resultados → Fim deve mostrar o concurso 1 no final; Início deve voltar aos mais recentes. Em Combinações, calcule ranking de pares e navegue entre extremidades.

Resultado: 24 testes Playwright aprovados na entrega 2026.10.27 07:28, incluindo os dois novos cenários de atalhos. API conferida com página final e parâmetros inválidos; TypeScript, builds, Clippy e Prettier aprovados.

## Geração — Etapa 6

Com o serviço ativo e sem outra geração: `python tests/reference_generation.py` confere três textos com filtros, contagens calculadas independentemente, fixas/excluídas, repetição da mesma semente, classes recentes recalculadas a partir dos resultados, conflitos, trechos desconhecidos, limites de quantidade, 10.000 jogos únicos, universo com apenas um jogo e cancelamento. Não grava no SQLite; substitui somente a geração/cache em memória.

`tests/generation.spec.ts` usa o serviço real para interpretar, confirmar e gerar; verifica CSV com parâmetros e 10 linhas, indicadores, bloqueio de texto desconhecido e invalidação da revisão ao editar. Inclui Axe e overflow em 390/768/1440 px. A primeira execução detectou região de tabela sem acesso pelo teclado; corrigida com foco e nome acessível. Os 24 cenários anteriores passaram. Testes Rust novos compilados, sem aprovação de execução do harness nesta etapa.

Resultado final da etapa 6: 24 cenários anteriores aprovados e três cenários novos aprovados após a correção, incluindo Axe nas três resoluções e conferência do conteúdo CSV. Builds, TypeScript, Clippy e Prettier aprovados. Serviço final 2026.10.27 07:56, base oficial preservada.

## Coincidência Histórica

`python tests/reference_historical_overlap.py` consulta todo o histórico local pela API e calcula interseções de conjuntos independentemente. Verifica bloqueio padrão de um sorteio antigo fora da janela selecionada, geração de 40 jogos com pares/ímpares/primos/teto 13, máximo exato por jogo, tetos 10..14 com candidato fixo e rejeição de limites inválidos/duplicados. Não altera o SQLite. Execute sem outra geração concorrente.

Os cenários de `generation.spec.ts` passam a usar o Exemplo 4, conferir o teto na revisão, a coluna de coincidência e os metadados de comparação no CSV, mantendo testes Axe em 390/768/1440 px.

Resultado: referência independente aprovada contra 3.814 concursos e suíte completa com 27 testes de interface aprovada. TypeScript, builds e Clippy aprovados. Versão final 2026.10.27 14:51.

## Seleção de Modelos e Repetição

`generation.spec.ts` verifica seleção por nome descritivo, troca do modelo ativo, preservação da seleção ao alterar a semente e remoção ao editar texto, além dos cenários anteriores.

`repetition.spec.ts` confere a nova tabela real contra os histogramas da API para k=5..15, referência uniforme de 9 igual a 32,15%, Axe e screenshot. Testes de análise existentes também cobrem regiões novas em 390/768/1440 px. Fórmula conferida por combinação matemática; amostra real atual 3.813 pares válidos, 1.237 com repetição 9.

Resultado: 28 testes de interface aprovados na versão 2026.10.27 15:02. `python tests/reference_repetition.py` também aprovado: recalcula interseções pelo histórico real sem usar o cálculo da API, confere histograma/média e normalização da distribuição teórica. Builds/TypeScript/Prettier aprovados; não houve mudança de domínio Rust além do carimbo da versão.

## Datas de Resultados

Com serviço pessoal parado e porta 4780 livre: `python tests/reference_dates.py` inicia o release com diretório temporário fora do OneDrive e encerra ao final. Gera XLSX com openpyxl; valida migração v1→v2, datas ISO/ptBR/Excel, ano bissexto, rejeição de data inválida, conservação de números, preenchimento de datas, timestamp só após confirmação, conflitos, cancelamento, idempotência e prévias com 10/11 novos. Aprovado nesta entrega.

`results-dates.spec.ts` usa API simulada para conferir data civil na tabela, horário UTC convertido para São Paulo com segundos, prévia de 10 antes de confirmar e ausência de detalhes com 11. O banco real não recebe as planilhas simuladas.

Resultado final da entrega de datas: 30 testes Playwright aprovados, integração isolada de datas/migração aprovada e sete janelas da referência independente de indicadores aprovadas. Base real conferida contra backup: concursos/dezenas idênticos, 3.815 datas preenchidas, integrity_check ok. Axe real sem violações nas regras testadas em 390/1440 px. Versão 2026.10.28 07:34.

## Seleção no Volante

`board-selection.spec.ts` usa os resultados reais para conferir estado inicial sem marcação, clique na data da linha, correspondência exata das 15 dezenas, troca de concurso pelo teclado, aria-pressed, limpeza e remoção ao paginar. Axe e overflow em 390/768/1440 px, com screenshots. Não grava no SQLite.

Resultado final: 33 cenários de interface aprovados nesta entrega (25 na regressão e oito reexecutados após reiniciar o backend). Seletores de status antigos passaram a apontar explicitamente ao painel de conexão, preservando a legenda viva do volante. Axe e seleção real aprovados em 390/768/1440 px. Versão 2026.10.28 07:54.

## Simulações Retrospectivas

Com o serviço pessoal parado: `python tests/reference_simulations.py`. Usa Python padrão e backend release em SQLite temporário, sem tocar no banco pessoal. Verifica:

- Acertos e histogramas por interseção independente, regras e classes recalculadas sobre o passado.
- Quantidade igual por alvo, jogos únicos e mesma sequência na repetição da semente.
- Referência SplitMix64/rejection/unranking reproduzida em Python.
- Mutação do alvo e de registros futuros sem alterar os jogos gerados para os alvos anteriores/atuais.
- Possibilidade de 15 acertos quando o alvo ainda não ocorreu no passado (sem vazamento pelo veto histórico).
- Entrega parcial com um único jogo possível, lacunas, predecessor ausente, revisão expirada, regras desconhecidas e cancelamento.

Aprovado em 04/11/2026. Não foi necessário alterar a política Windows ou executar o harness Rust.

`tests/simulations.spec.ts` usa o banco pessoal somente para leitura/simulação: três alvos, cinco jogos por grupo em cada um, revisão/execução, regras inválidas, exportação de resumo CSV e JSON com todos os jogos, cronologia, Axe e ausência de overflow em 390/768/1440 px. Suíte completa de 36 cenários aprovada nesta etapa; após ajustar os textos/checklist da validação, cenários específicos foram rechecados na versão final. Rustfmt/Clippy/TypeScript/builds/Prettier aprovados.

O orçamento global de 30 s é imposto por relógio e pode mudar o último alvo concluído em máquinas diferentes; não foi necessário atingir 30 s nos cenários aprovados. A comparação usa somente alvos pareados já concluídos e registra processamento parcial.

## Composição dos Indicadores

`indicator-composition.spec.ts` confere as seis listas exatas em cada volante, independência entre resumo e distribuição, ausência de marcação para quatro indicadores sem grupo fixo, teclado, seleção, Axe e overflow em 390/768/1440 px. Usa análises reais sem gravação no histórico. Validação mantém a diferença entre conjunto possível de um indicador e dezenas sorteadas de um concurso.

Resultado final: suíte com 39 testes de interface aprovada, com três novos cenários de composição nas resoluções 390/768/1440 px. Axe sem violações nas regras testadas e conferência visual dos dois painéis. Versão 2026.11.04 20:46, serviço recompilado/reiniciado; não houve alteração de cálculo/API/SQLite nesta atualização.

## Aparência dos Volantes

Entrega 2026.11.04 21:23: 39 testes Playwright existentes aprovados após a superfície LotterySlip, com contraste/Axe, teclado, seleção, ordem/contagem das dezenas e overflow em 390/768/1440 px. Capturas específicas conferidas para cabeçalho, trevo, fundo amarelo-claro, seleções magenta e categorias Q/N/F. Build/TypeScript/Prettier aprovados; API/cálculos/SQLite não alterados.


## Apostas e Referência de 9 Dezenas

`tests/reference_bets.py` requer porta 4780 livre e openpyxl; usa banco temporário fora do OneDrive e consulta real à Caixa somente para os metadados do próximo concurso (teste de rede separado das asserções de contagem). Nunca execute fixtures no banco pessoal. Confere migração 2→3, referência última/específica, exatamente 9, ausência/conflito, cadastro/duplicatas/alvo obsoleto, descarte da revisão, acertos 5/15, persistência e reimportação idempotente. Não substitui comprovação de aposta nem verifica valores de prêmio. Rust unit harness continua sujeito à limitação local do Windows registrada anteriormente.


Referências 8/9/10: integração isolada cobre 12 cenários (quantidade × modo × referência), subconjunto comum no modo fixo, diversidade permitida no variável, complementos externos exatos, fixas/exclusões, repetição com mesma semente e limite de universo. Interface confere troca de quantidade/modo, revisão e limpeza dos passos em 390/768/1440 px.

## Oráculos Unificados e Testes em Porta Isolada

Os scripts de referência em Python aceitam `LOTOFACIL_PORT`, `LOTOFACIL_BASE_URL` e `LOTOFACIL_API_URL`:

```powershell
# Executa os 5 oráculos somente leitura contra o serviço ativo (porta 4780 por padrão)
npm.cmd run test:reference

# Executa também os 3 testes de integração em bancos temporários na porta 4781, sem precisar parar a porta 4780
npm.cmd run test:reference:all
```

