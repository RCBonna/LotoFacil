# Manual do Usuário

## Versão e Navegação

Para iniciar pela Área de Trabalho, copie `Iniciar-LotoFacil.ps1` e use **Executar com PowerShell**. O arquivo abre o navegador quando o serviço estiver pronto. Executá-lo novamente reutiliza a instância existente; para parar, use o parâmetro `-Parar`. Detalhes em [Instalação](INSTALACAO.md).

O rodapé exibe `Versão: AAAA.MM.DD HH:MM`, identificando a entrega para sua auditoria no horário de São Paulo. O valor é fixo e só muda em uma nova revisão entregue; não é o horário atual nem o horário da última importação.

Cabeçalho e rodapé permanecem visíveis; role o conteúdo central para percorrer o histórico. No celular, a tabela pode ser rolada horizontalmente para conferir todas as dezenas. Use Tab/Shift+Tab para navegar, Enter/Espaço para ativar e Escape para fechar a ajuda.

## Primeira Importação

1. Confira **Serviço conectado**.
2. Clique em **Buscar na Caixa**, ou use **Importar Planilha** para escolher o XLSX oficial baixado pelo portal (máximo 10 MB).
3. Aguarde a leitura. Durante a consulta, você pode usar **Cancelar Leitura**.
4. Confira novos, repetidos, inválidos e divergências. Expanda **Ver ocorrências** para ler os motivos.
5. Clique em **Confirmar Importação** para gravar somente concursos novos e válidos, ou **Descartar** para não gravar nada.

O arquivo original não é alterado. A tabela de resultados guarda concurso, data do sorteio e as 15 dezenas ordenadas. O aplicativo valida a estrutura de uma planilha manual, mas não certifica sua origem. Use arquivos baixados da Caixa.

Dezenas repetidas no mesmo concurso, valores fora de 1 a 25 e linhas incompletas são rejeitados. Concursos já existentes com dezenas iguais são repetidos e não são incluídos novamente. Se as dezenas forem diferentes, a divergência é informada e o registro existente é preservado. Não há substituição automática.

## Atualizar Resultados

Depois da carga inicial, **Atualizar Resultados** consulta o último concurso da Caixa e busca somente os novos e as lacunas existentes. Revise e confirme. Se não houver novos concursos, use **Concluir Revisão**; a quantidade de resultados permanece igual.

Para reler o arquivo completo e verificar divergências em concursos já presentes, use **Buscar Histórico na Caixa** ou importe novamente a planilha. Se houver mais de 500 ausentes, o aplicativo orienta a carga completa por XLSX, evitando milhares de consultas individuais.

Somente uma leitura ou revisão pode ficar ativa. Conclua ou descarte antes de iniciar outra. Depois de iniciada a gravação, aguarde a transação terminar.

## Consultar Concursos

O histórico apresenta até 30 concursos por página, em ordem decrescente. Use **Mais Antigos** e **Mais Recentes**, ou **Buscar Concurso** com um número exato. **Limpar** volta ao histórico. D01 a D15 indicam as posições das dezenas em ordem crescente, e não a ordem física do sorteio.

O volante 5 × 5 começa sem seleção. Clique na linha de um concurso para visualizar suas 15 dezenas, ou use o botão do número pelo teclado.

## Falhas e Recuperação

Em falhas de rede ou da Caixa, o histórico existente permanece disponível. A leitura incompleta não é gravada. Falhas durante a gravação revertem a transação inteira.

Se perder o acompanhamento, use **Retomar Acompanhamento**. Recarregar a tela recupera a tarefa ativa enquanto o serviço continua ligado. Reiniciar o serviço descarta prévias não confirmadas: selecione a fonte novamente. Os resultados já gravados permanecem no SQLite.

Se **Serviço indisponível** aparecer, inicie o backend da mesma entrega e clique em **Verificar Conexão**. Uma versão de tela diferente do serviço também exige recarregar após reiniciar.

## Análises

Abra **Análises**, escolha a janela e clique em **Aplicar Filtros**. As opções são histórico completo, últimos 30 concursos disponíveis, quantidade personalizada ou intervalo pelo número dos concursos. O resumo mostra o intervalo efetivo e a quantidade disponível, que pode ser menor que a solicitada.

- **Frequência das Dezenas:** vezes e percentual de concursos em que a dezena saiu. **Geral %** usa o histórico completo da mesma revisão; **Δ p.p.** é a diferença em pontos percentuais.
- **Mais/Menos Frequentes:** todos os empates são exibidos. Ordenação por frequência desempata pela dezena crescente.
- **Atraso:** quantidade de concursos desde a última ocorrência até o final da janela. “—” significa não aferido, por ausência na janela ou lacunas depois da última ocorrência. O detalhe informa também quantas observações disponíveis não tiveram a dezena.
- **Mapa de Frequências:** clique em uma dezena ou no número da tabela para ver ocorrências, última ocorrência na janela e atraso. Não é uma seleção de aposta.
- **Classes:** ranking da janela com 8 quentes, 9 neutras e 8 frias; empates por dezena crescente. São classes operacionais e não indicam chance maior no próximo sorteio.
- **Indicadores por Concurso:** médias da janela e gerais, mínimo/máximo, quantidades mais comuns e amostra válida. Valores empatados em “Mais Comum” são mostrados juntos.
- **Distribuição dos Indicadores:** escolha o indicador para ver suas quantidades, frequência e percentuais. Cada indicador usa sua própria amostra válida.
- **Distribuição no Volante:** médias por linha e coluna do volante 5 × 5.
- **Conferência por Concurso:** até dez exemplos recentes da janela, com as contagens calculadas. As dezenas podem ser conferidas no histórico; no desktop, também no texto de apoio do número do concurso.
- **Resumo Descritivo:** inclui Fibonacci, sem atribuir peso preditivo ou garantia de resultado.

Primos: 02, 03, 05, 07, 11, 13, 17, 19 e 23. Fibonacci: 01, 02, 03, 05, 08, 13 e 21, contando 1 uma vez. Moldura são as 16 posições da borda; miolo, as nove internas. Repetidas compara com o concurso imediatamente anterior, mesmo fora da janela; sem esse registro, o indicador não entra na amostra. Maior sequência mede o maior trecho consecutivo; pares consecutivos conta vizinhos com diferença 1.

As definições completas ficam no final da tela. Análises são consultas locais, sem downloads ou alterações no SQLite. O comparativo geral inclui a própria janela selecionada e não é um teste preditivo.

## Validação Conjunta

**Validar Esta Etapa** contém um roteiro de revisão. Marcações ficam somente nesta sessão e não avançam automaticamente o produto. A próxima etapa, após a auditoria dos indicadores, será analisar combinações de dezenas.

Veja [Instalação](INSTALACAO.md), [Testes](TESTES.md) e [Plano de Construção](PLANO-DE-CONSTRUCAO.md).

## Combinações de Dezenas

Abra **Combinações**, escolha janela (recentes, completo ou intervalo), tamanho de 2 a 15 e tipo de consulta. Em **Grupo Específico**, informe exatamente a quantidade escolhida, com números distintos de 1 a 25 separados por espaço, vírgula ou ponto e vírgula. Clique em **Calcular Combinações**.

O grupo conta uma ocorrência sempre que todas as suas dezenas estão presentes no mesmo concurso. A consulta específica pode mostrar zero; o ranking mostra somente grupos observados, ordenados por ocorrência decrescente e dezenas crescentes nos empates. Use **Anterior/Próxima** para páginas de 30 linhas.

A tela informa amostra, intervalo efetivo, lacunas e revisão. A referência uniforme indica a chance teórica de inclusão daquele grupo em um sorteio e a contagem esperada na amostra; não é previsão. O progresso conta concursos processados; a ordenação final ainda pode levar tempo após atingir o total. **Cancelar Cálculo** descarta resultados parciais. O cálculo continua ao navegar para outra tela; volta a aparecer ao retornar. Reiniciar o serviço descarta cálculos/cache, preservando o histórico.

Para validar: selecione apenas um concurso, consulte um par presente nele (contagem 1), depois um par com dezena ausente (0). Teste o ranking de 15 dezenas e confira o conjunto completo. Teste histórico completo com 8 dezenas e cancele durante o processamento.

## Atalhos de Paginação

Resultados e Combinações oferecem **Início**, página anterior, indicador **Página X de Y**, página seguinte e **Fim**. Início abre a primeira página; Fim abre a última diretamente, sem percorrer páginas intermediárias. Os atalhos ficam desabilitados na extremidade correspondente. Em Resultados, a ordem continua do concurso mais recente ao mais antigo e a busca por concurso mantém sua própria lista filtrada.

Na lista de Combinações, a coluna **Por Concurso** sempre apresenta percentuais com duas casas decimais, por exemplo **66,67%** e **60,00%**. O arredondamento é somente de exibição.

## Gerar Jogos por Texto — Etapa 6

1. Abra **Gerar Jogos** e escreva o pedido ou use um dos quatro exemplos.
2. Informe uma **Semente Opcional** para repetir um experimento. Sem semente, o serviço cria uma automaticamente.
3. Clique em **Interpretar Texto**. Confira quantidade, janela efetiva, fixas, excluídas, filtros, revisão e classes congeladas. A janela padrão são os últimos 30 concursos.
4. Se houver trecho desconhecido ou conflito, corrija o texto e interprete novamente. Nenhum trecho desconhecido é descartado silenciosamente.
5. Clique em **Confirmar Regras e Gerar**. Confira os indicadores de cada jogo. Use **Copiar Jogos** ou **Exportar CSV** para guardar.

Exemplos aceitos:

- `Gere 10 jogos usando os últimos 30 concursos, com 7 quentes, 5 neutras e 3 frias`
- `Gere 10 jogos com 8 pares, entre 4 e 6 primos, mantendo 01 e 13 e excluindo 25`
- `Gere 20 jogos; histórico completo; fibonacci entre 3 e 5; soma entre 180 e 220`
- `Gere 10 jogos; concursos 100 a 200; fixas 01 13; excluir 25; linha1 entre 2 e 4; coluna2 entre 1 e 4`

Vocabulário dos filtros: pares, ímpares, primos, moldura, miolo, fibonacci, soma, sequência (maior sequência consecutiva), consecutivos (quantidade de pares adjacentes), repetidas, quentes, neutras, frias, linha1–linha5 e coluna1–coluna5. Use `8 pares`, `pares 8`, `entre 4 e 6 primos` ou `primos entre 4 e 6`. Para fixas/excluídas, use listas de dezenas; separe instruções por ponto e vírgula para evitar ambiguidades. É um interpretador local de vocabulário definido, sem IA externa. Expressões fora desse vocabulário devem ser reescritas.

**Repetidas** compara cada jogo com o último concurso disponível da janela escolhida, identificado na revisão. Classes quentes/neutras/frias usam a classificação 8/9/8 daquela janela, congelada para a execução, com desempate por dezena crescente. Fibonacci é somente uma contagem/filtro opcional.

Cada jogo tem 15 dezenas distintas, ordenadas e de 1 a 25. Nenhum jogo se repete na mesma execução. Limites: 10.000 jogos e 30 segundos. Se o universo acabar, o tempo terminar ou você cancelar, os jogos válidos já encontrados são mantidos e o motivo aparece. Alguns conflitos entre múltiplos filtros só são comprovados pela busca: isso pode resultar em zero jogos ou entrega parcial.

A mesma semente, regras, algoritmo, referência e classes congeladas reproduzem a sequência. Um corte por tempo pode mudar a quantidade parcial. O CSV registra as dezenas, todos os indicadores, regras, janela, classes, referência, revisão, semente, algoritmo e estado da entrega. A semente sozinha não garante reprodução se os dados ou regras mudarem. Os jogos e a última revisão ficam na memória do serviço, sem alteração do histórico; nova geração substitui a anterior e reiniciar o serviço os descarta. Exporte para guardar.

Os jogos são simulações: não registram apostas na Caixa e não têm vantagem probabilística demonstrada. Os testes retrospectivos com referência aleatória ainda pertencem à etapa 7.

## Limite de Coincidência com o Histórico

Jogos idênticos a qualquer concurso já presente no histórico local são sempre bloqueados, mesmo sem escrever essa regra. A regra padrão permite **no máximo 14 dezenas em comum** com cada concurso anterior.

Para restringir mais, acrescente ao texto:

`no máximo 13 dezenas em comum com qualquer concurso do histórico`

Aceita limites de **10 a 14**. Máximo 13 exclui coincidências de 14 e 15; máximo 12 exclui 13, 14 e 15, e assim por diante. **Máximo 14** exclui somente jogos idênticos. Também aceita `sem repetir jogos anteriores` para declarar a proteção padrão. Limites explícitos repetidos ou fora da faixa bloqueiam a confirmação.

O **Exemplo 4** combina 8 pares, 7 ímpares, entre 4 e 6 primos e máximo 13 dezenas em comum. Confira a regra em **Confira as Regras** antes de gerar. A coluna **MCH** (Maior Coincidência Histórica) mostra o maior número de dezenas em comum encontrado para cada jogo e o concurso correspondente (em caso de empate, o mais recente), destacando essas dezenas em âmbar na linha do jogo. O CSV registra também **Concurso MCH** e **Dezenas MCH**, além da regra e do histórico comparado.

A comparação usa **todos os concursos disponíveis no SQLite**, não apenas a janela escolhida para frequências e indicadores. A revisão informa amostra, intervalo e eventuais lacunas do histórico comparado. Concursos ainda não importados não podem ser considerados; mantenha o histórico atualizado. Limites baixos podem impedir qualquer jogo ou atingir os 30 segundos, com entrega parcial e motivo. Excluir jogos anteriores não demonstra vantagem de acerto.

A reprodução agora também depende do mesmo histórico completo, além das regras, semente, classes e referência. Exportações antigas com algoritmo v1 não têm essa proteção; novas gerações identificam algoritmo v2.

## Modelos de Texto e Seleção

Os botões descrevem o conteúdo, começando por **Análise × Estatísticas** (1º botão da lista), seguido de **Quentes e Frias**, **Fixas e Primos**, **Fibonacci e Soma**, **Pares e Histórico** e **Referência Fixa**. Ao clicar, o botão fica destacado e com marca de seleção; a mensagem abaixo identifica o modelo ativo. Selecionar outro modelo transfere a marcação. Ao editar o texto, todos ficam sem marcação, mesmo se você voltar a digitar o texto original. Alterar somente a semente não remove a seleção do modelo. O navegador guarda automaticamente o último texto em **Descreva os Jogos** e o último botão de modelo selecionado ao alternar de tela ou reabrir a página.

### Modelo Dinâmico: Análise × Estatísticas

Ao clicar em **Análise × Estatísticas**, o sistema avalia em tempo real as estatísticas da **janela recente** (últimos 30 concursos disponíveis) combinadas com o **histórico geral** no SQLite e gera automaticamente um texto de regras compatível com o interpretador local, contemplando:

- **Classes térmicas (Quentes / Neutras / Frias):** faixas em torno da composição média observada nos sorteios da janela recente, garantindo que os intervalos permitam somar 15 dezenas.
- **Pares, Primos, Moldura, Fibonacci e Repetidas:** faixas modais ponderadas entre a distribuição percentual recente (peso 65%) e a distribuição histórica geral (peso 35%).
- **Soma das Dezenas:** intervalo centrado na média ponderada entre a janela recente e o histórico completo.
- **Coincidência Histórica:** teto padrão de no máximo 14 dezenas em comum com qualquer concurso do histórico.

Logo abaixo dos botões de modelo, um quadro informativo resume os números apurados na síntese (concursos avaliados, revisão da base, médias da soma e faixas modais). O texto gerado pode ser livremente editado antes de clicar em **Interpretar Texto**. Trata-se de uma síntese descritiva do histórico para experimentação e não altera a equiprobabilidade dos sorteios futuros.

## Repetição entre Concursos Consecutivos

Em **Análises**, a seção **Repetição entre Concursos Consecutivos** mostra quantas dezenas do concurso anterior reapareceram no seguinte: 1→2, 2→3, 3→4 etc. A tabela inclui 7 a 14 dezenas e também 5, 6 e 15 para cobrir todo o intervalo possível. Mostra ocorrências e percentual da janela, percentual do histórico e referência matemática, com amostras válidas explícitas.

Somente concursos consecutivos pelo número são comparados. O primeiro concurso e os concursos sem antecessor disponível não entram no denominador. O anterior pode estar fora da janela escolhida. Essa análise é diferente do teto da geração, que compara um candidato contra todos os concursos históricos.

Na conferência em 27/10/2026, a base de 3.814 concursos continha 3.813 pares válidos: exatamente 9 dezenas repetiram em 1.237 pares (32,44%). Sob sorteios independentes e uniformes, a referência para exatamente 9 é 32,15%, e a média de repetição é 9 dezenas. Os valores históricos mudam com a atualização da base. Frequência não garante repetição no próximo concurso. Referências menores que 0,01% aparecem como `<0,01` na tabela para não aparentarem zero.

## Datas e Última Importação

O Histórico de Concursos mostra **Data do Sorteio** ao lado do número, no formato DD/MM/AAAA. Essa é a data oficial do sorteio, não a data em que você importou. Os dados anteriores ao recurso são preservados; datas ainda ausentes aparecem como **Não informada**.

Se houver datas antigas ausentes, **Atualizar Resultados** baixa o XLSX oficial completo para preenchê-las de uma só vez, sem duplicar concursos ou alterar suas dezenas. Confira o resumo e confirme. Nas atualizações seguintes, com todas as datas presentes, volta à busca somente dos concursos novos e lacunas. Datas já preenchidas com informação divergente são preservadas e sinalizadas, sem correção silenciosa. Uma planilha antiga sem coluna de data continua aceita; se a coluna existir, datas vazias ou inválidas rejeitam a linha.

Quando houver de **1 a 10 concursos novos**, a revisão apresenta número, data e as 15 dezenas de cada um **antes de incluir no SQLite**. Acima de 10, mantém o resumo e a confirmação, sem listar todos. Não mostrar linhas quando não há concursos novos é esperado, inclusive em preenchimento apenas de datas.

A informação **Última importação confirmada** aparece ao abrir Resultados, com dia, mês, ano, hora, minuto e segundo, no horário de Brasília. Vem do SQLite e permanece após reiniciar. Uma consulta, falha ou revisão descartada não atualiza esse horário; uma confirmação concluída o atualiza, mesmo sem novos concursos. Sem importações confirmadas, a tela informa isso explicitamente.

## Selecionar um Concurso no Volante

Em **Resultados**, clique em qualquer ponto da linha de um concurso ou no seu número. As 15 dezenas ficam marcadas no volante e a identificação mostra concurso e data do sorteio. A linha também fica destacada. Para usar pelo teclado, dê foco ao botão do número e pressione Enter ou Espaço.

O volante começa sem seleção. **Limpar Volante** remove a marcação; mudar página, busca ou revisão da base também limpa a seleção. No computador, ele acompanha a rolagem da lista; em telas menores, selecionar um concurso leva a visualização até o volante. Esse recurso é somente visual e não modifica jogos nem o SQLite.

## Simulações Retrospectivas — Etapa 7

1. Abra **Simulações**. Informe as regras da estratégia, o primeiro/último concurso alvo e uma semente opcional. A quantidade no texto é **por concurso**, não o total do experimento.
2. Clique em **Revisar Simulação**. Confira alvos disponíveis/ausentes, revisão, janela de treinamento, fixas/excluídas, filtros, teto histórico e semente.
3. Clique em **Confirmar e Simular**. A execução percorre os alvos em ordem de concurso e compara as duas estratégias. Use **Cancelar Simulação** se necessário.
4. Confira **Acertos de 11 a 15**, a distribuição completa e a tabela por concurso. Abra **Conferir Alvo** para janela efetiva, amostra, lacunas, classes, referência e sementes específicas.
5. Exporte **Resumo CSV** para comparação tabular e **Experimento JSON** para preservar configuração, jogos e acertos completos. Resultados ficam em memória; outra execução ou reinício os substitui.

Exemplo: `Gere 10 jogos; últimos 30 concursos; 8 pares; entre 4 e 6 primos`, avaliando um intervalo de concursos já presente no SQLite. Sem janela no texto, usa os últimos 30 anteriores. Também aceita histórico completo (sempre limitado ao passado) e intervalo fixo de treino, desde que termine antes do primeiro alvo. As regras reconhecidas são as mesmas da geração, inclusive teto histórico de 10..14; nenhuma informação de alvo/futuro é usada para gerar ou classificar.

**Repetidas na simulação** compara com o concurso alvo−1, inclusive fora da janela de treino. Se esse registro faltar e a regra exigir repetidas, o alvo é ignorado e recebe motivo. Isso difere da geração avulsa, cuja referência é o último concurso da janela selecionada. Alvos sem treino não são comparados; alvos ausentes aparecem na contagem da revisão e não são inventados. Janela recente pode ter menos registros do que o solicitado: a amostra efetiva fica explícita por alvo.

**Comparação justa de quantidade:** a referência aleatória recebe exatamente o número de jogos válidos encontrados pela estratégia naquele alvo, mesmo em entrega parcial. O aleatório é sem filtros, amostrado entre todos os jogos de 15 dentre 25, sem duplicatas dentro do alvo. Cada grupo tem jogos únicos; um jogo pode reaparecer em alvos diferentes. O melhor acerto por alvo e as médias/distribuições usam a quantidade efetiva, não a solicitada.

Limites iniciais: **100 concursos alvo por intervalo, 1.000 jogos por alvo, 100.000 candidatos por alvo e 30 segundos para o experimento inteiro**. Se o universo ou orçamento de candidatos acabar, o alvo pode ter menos jogos (ou zero). Se atingir o tempo global ou cancelar, descarta somente o alvo ainda incompleto e preserva os já comparados; quantidade e motivos ficam visíveis. Resultado parcial não significa que todas as regras eram incompatíveis.

Guarde a semente, o JSON e os dados correspondentes à revisão para repetir. O orçamento por candidatos é determinístico; um corte por relógio pode alterar o último alvo que conseguiu terminar. O CSV é um resumo; o JSON contém os jogos dos dois grupos e permite conferir cada acerto contra o sorteio registrado. A exportação não contém cópia integral do histórico de treinamento.

A referência é uma realização aleatória, que pode oscilar. Não se calcula premiação ou significância estatística, não se ajustam filtros automaticamente e desempenho passado não demonstra vantagem futura. Escolha as regras antes de olhar os resultados dos alvos: selecionar só as configurações que foram bem no mesmo intervalo favorece conclusões enganosas.

## Volantes dos Indicadores

Em **Análises**, os quadros **Indicadores por Concurso** e **Distribuição dos Indicadores** têm seu próprio volante de composição.

- Em Indicadores por Concurso, clique na linha ou no nome de um indicador; pelo teclado, use o botão do nome. A linha selecionada fica destacada e o volante acompanha a escolha.
- Na Distribuição dos Indicadores, use o seletor Indicador. O volante correspondente acompanha esse seletor, independentemente da seleção no primeiro quadro.

Pares, Ímpares, Primos, Moldura, Miolo e Fibonacci têm conjuntos fixos de 12, 13, 9, 16, 9 e 7 dezenas, respectivamente, no universo 1..25. O volante representa esse conjunto completo, **não um concurso sorteado, a média ou uma quantidade da distribuição**. Assim, Moldura marca as 16 posições da borda, mesmo quando uma linha da distribuição informa que um sorteio teve 8 ou 9 dezenas da moldura.

Soma, Maior Sequência, Pares Consecutivos e Repetidas do Anterior dependem de um concurso (ou par de concursos); para eles, o volante fica sem marcações e explica que não há conjunto fixo. Para visualizar um sorteio específico, use a seleção de concurso em Resultados.

Em telas estreitas, o volante aparece abaixo da tabela; selecionar um indicador leva a visualização até ele. No desktop, permanece ao lado e acompanha a rolagem dentro do quadro. O Mapa de Frequências original mantém sua própria interação.

## Aparência dos Volantes

Todos os volantes agora têm acabamento inspirado no exemplo enviado: cabeçalho magenta, trevo vetorial, nome LOTOFÁCIL em itálico, marcas decorativas e área de números em amarelo-claro. A ordem e a grade 5 × 5 continuam iguais.

Em Resultados e nas composições dos indicadores, as dezenas marcadas usam preenchimento magenta escuro, texto claro e negrito, sem sublinhado. No mapa de frequências, tons leves de dourado/azul/verde continuam diferenciando classes, com as letras Q/N/F e a legenda; a dezena selecionada recebe destaque magenta. A aparência não muda dados nem a interpretação da composição.


## Reinício da Configuração de Geração

Alterar o texto, selecionar um exemplo ou modificar a semente limpa a revisão, os jogos, a paginação e as mensagens anteriores. É necessário interpretar e confirmar novamente. A interface deixa de consultar a execução antiga até iniciar uma nova geração; os dados históricos no SQLite não são alterados.


Em Gerar Jogos, “Conferir Classes Congeladas” usa o azul dos títulos expansíveis. Ao expandir, a grade tem três linhas (Quentes, Neutras, Frias) e 26 colunas: tipo + posições 01 a 25. Somente a linha da classe contém a dezena destacada; demais células vazias. Espaço de 16 px após o título e rolagem horizontal local em telas estreitas.


Todos os títulos expansíveis (summary) seguem o azul de link, incluindo ajuda de Combinações, regras de Geração, configuração/distribuição/detalhes de Simulações e ocorrências de importação. A seta acompanha a mesma cor; teclado e foco preservados.


A grade de classes congeladas tem contornos cinza em todas as células e dezenas centralizadas; os rótulos permanecem alinhados à esquerda.


## Apostas e Conferência de Acertos

1. Em Gerar Jogos, marque “Usar dezenas de um concurso de referência”, escolha 8, 9 ou 10 e o modo variável ou fixo automático. Escolha o último concurso da base local ou informe um concurso específico. Atualize Resultados antes se desejar usar o último resultado publicado pela Caixa. Na revisão, confira o concurso, suas 15 dezenas e a quantidade de Repetidas escolhida. O limite de coincidência com todo o histórico continua independente e pode tornar a configuração inviável. Textos com outra quantidade de repetidas geram conflito explícito.
2. Gere os jogos. Marque na tabela somente os jogos que você realmente apostou; a caixa no cabeçalho seleciona todos os jogos da geração, inclusive outras páginas.
3. Em “Registrar Apostas Realizadas”, consulte o próximo concurso na Caixa. Confira número e data prevista do sorteio, marque a confirmação de que já apostou esses jogos e use “Salvar Apostas no SQLite”. O sistema reconsulta a Caixa ao salvar; se número/data mudarem, consulte novamente. Falha de rede impede salvar sem inventar concurso/data.
4. Abra “Minhas Apostas” para consultar jogos, concurso, data prevista, data efetiva do sorteio e data/hora do registro no horário de Brasília. Jogos aguardam o resultado; repetir o mesmo jogo/concurso não duplica o registro. Gerações não registradas continuam temporárias.
5. Em Resultados, atualize e confirme a importação. A mesma transação confere as apostas pendentes de todos os concursos já presentes na base, incluindo concursos preenchidos por importação manual. O resumo informa quantas apostas foram conferidas. “Minhas Apostas” mostra o total de acertos e as dezenas acertadas. Apenas consultar ou descartar a revisão não altera os acertos.

O registro é uma declaração pessoal, não uma compra nem confirmação de aposta na Caixa. A conferência considera jogos simples de 15 dezenas; não calcula valores de prêmio. Os jogos salvos permanecem após reiniciar o serviço e são incluídos no backup integral do SQLite. Não há edição/exclusão de apostas nesta etapa.


### Quantidade e Composição da Referência

A opção de referência aceita exatamente 8, 9 ou 10 dezenas do último concurso da base local ou de um concurso escolhido. As outras 7, 6 ou 5 dezenas vêm obrigatoriamente de fora desse concurso. “Variar por jogo” permite subconjuntos diferentes (podem repetir). “Escolher automaticamente e fixar em todos” escolhe um único subconjunto pela semente, respeitando fixas e exclusões do texto, e mantém esse subconjunto em todos os jogos. A revisão mostra as dezenas escolhidas; a escolha não recebe peso preditivo. Outros filtros continuam ativos e podem gerar incompatibilidade ou entrega parcial; alterar a semente permite outra escolha reproduzível, sem garantir que todas as sementes produzam subconjuntos diferentes. Não há seleção manual do subconjunto nesta etapa. Alterar quantidade/modo/referência invalida os passos anteriores. O modo fixo tem universo menor: sem outras restrições, no máximo 120/210/252 jogos para 8/9/10 dezenas, respectivamente.


O exemplo “Referência Fixa” preenche 10 jogos/últimos 30 concursos e ativa 9 dezenas fixas automáticas do último concurso da base. Quantidade/modo/concurso podem ser alterados nos controles; a marcação do modelo é removida ao personalizar esses campos. Outros exemplos restauram referência desativada para não herdar regras do modelo fixo.


Na tabela de Jogos Gerados, MCH significa Maior Coincidência Histórica; a legenda aparece abaixo da grade. A exportação CSV mantém o nome completo.


Na tabela de Jogos Gerados, Rep/Ref = Repetidas da Referência; a legenda acompanha MCH abaixo da grade quando esse indicador estiver presente.


Minhas Apostas substitui a lista textual de acertos pela linha “Sorteadas que faltaram”, com caixas para as dezenas sorteadas que ficaram fora do jogo. A primeira linha mantém as 15 apostadas e os acertos em azul, com identificação acessível por dezena. GET /api/bets inclui missed (resultado menos aposta, ordenado); pendentes não mostram a linha, 15 acertos mostram “Nenhuma”. Sem gravação extra ou migração.


Jogos Gerados mostra numeração com no mínimo dois dígitos (01, 02… 10; 100 e maiores preservados). Dezenas fixas, tanto do texto quanto do subconjunto automático, aparecem em azul e negrito, conforme as regras congeladas da geração; a legenda abaixo da tabela identifica esse destaque. Cópia/CSV continuam com dezenas sem formatação visual.


Na geração concluída com quantidade inferior à solicitada, a mensagem de estado/quantidade aparece em vermelho e negrito. Durante a execução e nas entregas completas, a apresentação normal é mantida. As siglas MCH e Rep/Ref ficam em negrito na legenda.


Na revisão de geração, Dezenas e Subconjunto automático começam em linhas próprias. Os filtros Quentes/Neutras/Frias ficam nos rótulos das linhas de Classes Congeladas (quantidade exata, intervalo ou — sem filtro), sem repetição acima. A semente foi removida dos resumos principais e continua em Opções de Reprodução, recolhida inicialmente, e no CSV; os cálculos permanecem iguais.


Minhas Apostas permite filtrar por Data Prevista em lista com as datas distintas das apostas salvas, da mais recente para a mais antiga, ou Todas as Datas. Pode combinar com concurso; Buscar Apostas aplica os filtros e retorna à primeira página. API GET /api/bets aceita draw_date ISO, valida a data e retorna dates independente do filtro, além de total/rows. Sem migração. Na legenda de geração, somente as siglas MCH e Rep/Ref receberam branco e negrito.

### Comparar Apostas Conferidas

Em **Minhas Apostas**, marque uma ou mais apostas já apuradas do mesmo concurso e use **Comparar Apostas**. O painel abaixo da tabela mostra, para cada aposta, seu volante e o volante do resultado oficial: verde identifica acertos e vermelho identifica dezenas apostadas que não foram sorteadas. Abaixo, confira as dezenas divergentes e pares, ímpares, primos, moldura, miolo, Fibonacci e soma dos dois jogos. Apostas pendentes não podem ser selecionadas. A comparação é apenas uma conferência e não calcula prêmios.

### Volante para Preenchimento no App Caixa

Em **Gerar Jogos**, clique no número do jogo, como **01** ou **02**, para abrir um volante de referência. As 15 dezenas daquele jogo aparecem preenchidas em magenta na grade de seis colunas, facilitando a marcação manual no aplicativo da Caixa. Use **Anterior** e **Próximo** para percorrer a lista sem fechar o volante; cada jogo aberto ou navegado já fica marcado para salvar (com opção de desmarcar no próprio diálogo). Abrir esse volante não envia dados e não comprova uma aposta na Caixa.

### Backup Online, Resumo, Exportação e Exclusão de Apostas

- **Criar Backup Agora (Resultados):** Na tela **Resultados**, o botão **Criar Backup Agora** gera um snapshot consistente do banco SQLite usando `VACUUM INTO` (sem precisar parar o serviço), valida a integridade (`PRAGMA integrity_check`) e grava o arquivo em `%LOCALAPPDATA%/LotoFacil/backups/` (mantendo os 20 backups manuais mais recentes).
- **Premiação Salva por Concurso (Resultados):** As 5 faixas oficiais de premiação da Caixa (`15` a `11 acertos`, quantidade de apostas ganhadoras e valor) são gravadas no SQLite ao importar resultados. Ao clicar em qualquer concurso na tabela **Histórico de Concursos**, a premiação aparece logo abaixo de **O Volante** (sem consultar a Caixa novamente); para concursos antigos sem premiação gravada, o botão **Buscar e Salvar da Caixa** consulta uma única vez e grava localmente.
- **Filtros por Concurso, Data Prevista, Acertos e Limpar Seleção (Minhas Apostas):** Combine os filtros de **Concurso da Aposta**, **Data Prevista** e **Acertos** (Todos, Premiadas 11 a 15, Aguardando Resultado ou quantidade exata de 5 a 15 acertos) e clique em **Buscar Apostas**. O botão **Limpar Seleção** limpa simultaneamente os filtros ativos e quaisquer apostas marcadas na tabela.
- **Resumo de Apostas, Valor Pago e Valor Ganho (Minhas Apostas):** Quando há apostas registradas, a faixa de resumo exibe **Total**, **Aguardando**, **Conferidas**, **11 a 15 acertos** e, ao final, **Valor pago** (em vermelho, soma das apostas do filtro ativo conforme a vigência da data de registro) e **Valor ganho** (em verde, soma dos prêmios fixos de 11, 12 e 13 acertos e dos valores oficiais de rateio da Caixa gravados na importação para 14 e 15 acertos). A grade também exibe a coluna **Ganho**, permitindo informar ou editar manualmente o valor como exceção em apostas com 14 ou 15 acertos.
- **Tabela de Preços e Vigência (Minhas Apostas):** O botão **Tabela de Preços** abre o painel com os valores vigentes (em formato pt-BR com ponto de milhar, alinhados à direita) para **15, 16, 17, 18, 19 e 20 dezenas** (base inicial de 3,50 para 15 dezenas) e permite cadastrar novas vigências a partir de uma data (`Válido a partir de`), preservando intacto o valor pago das apostas registradas antes dessa data.
- **Exportar CSV (Minhas Apostas):** O botão **Exportar CSV** no cabeçalho de **Apostas Registradas** baixa todas as apostas correspondentes ao filtro atual em formato CSV (UTF-8 com BOM e proteção contra injeção de fórmulas).
- **Exclusão Múltipla em Dois Passos (Minhas Apostas):** A coluna **Selecionar** marca apostas tanto para **Comparar** (quando todas as selecionadas já estão conferidas e pertencem ao mesmo concurso) quanto para **Duplicar** ou **Excluir** (qualquer aposta, inclusive pendentes ou de concursos diferentes). Ao selecionar uma ou mais apostas, o botão **Excluir (N)** ao lado de **Duplicar** e **Comparar** fica habilitado; clique nele e depois em **Confirmar Exclusão (N)** (ou **Cancelar**).
- **Duplicar Apostas Selecionadas e Registro Retroativo (Minhas Apostas):** Ao selecionar um ou mais jogos na tabela e clicar em **Duplicar (N)** (ou ao criar jogos em **Criar Jogo**), escolha entre **Próximo concurso** (consulta oficial na Caixa) ou **Concurso anterior** (registro retroativo para manter seu histórico). No modo **Concurso anterior**, informe o número do concurso (ex.: `3834`): se ele já constar na base local, a data oficial do sorteio da Caixa é preenchida automaticamente, o preço segue a vigência daquela data e as apostas são conferidas imediatamente ao salvar.
- **Histórico das Dezenas entre Concursos (Minhas Apostas):** Ao selecionar uma ou mais apostas na tabela (mesmo de concursos diferentes ou pendentes) e clicar em **Histórico das Dezenas (N)**, abre-se um modal que agrupa cada conjunto único de dezenas (exibindo as dezenas apenas uma vez), ordenado por mais vezes jogadas e melhor acerto. Para cada conjunto, mostra o selo **Jogado N vezes** (ou **Jogado 1 vez**), o resumo (**Melhor acerto**, **Premiadas (11–15)**, **Total pago** e **Total ganho**) e a lista de todos os concursos em que aquelas mesmas dezenas foram apostadas (concurso, data, acertos e ganho). Inclui o filtro **Somente repetidos (2+)** e permite marcar os conjuntos desejados e clicar em **Repetir Selecionados** para abrir o fluxo de duplicação diretamente com esses jogos.
- **Criar Jogo Manualmente e Palpite IA (Minhas Apostas):** O botão **Criar Jogo** no cabeçalho de **Apostas Registradas** abre um painel inline com dois volantes lado a lado: à esquerda, o volante interativo no formato do aplicativo da Caixa (grade em 6 colunas) para marcar de **15 a 20 dezenas** (exibindo o custo vigente em tempo real); à direita, o **Espelho do Volante · Conferência** (grade 5 × 5 do volante físico) atualizado em tempo real. O botão **Palpite IA** avalia as análises da janela recente (últimos 30 concursos) combinadas com o histórico geral (pares, primos, moldura, Fibonacci, repetidas do último concurso, soma, classes Q/N/F e exclusão de jogos já sorteados ou já na lista) e preenche aleatoriamente 15 dezenas no volante, que você pode editar livremente antes de clicar em **+ Adicionar Outro Jogo** e registrar. É uma síntese descritiva do histórico e não altera a probabilidade do sorteio.
- **Termômetro de Ondas e Fogos de 15 Acertos (Minhas Apostas):** À direita das dezenas jogadas (entre **Dezenas Jogadas** e **Concurso**), um ícone de ondas voltado para a direita (-90°) exibe a escala térmica de acertos de **8 a 14** (do azul frio no ponto inicial, passando por ciano, verde, amarelo, âmbar e laranja até o vermelho-magenta quente em 14 acertos). Em apostas pendentes, as ondas permanecem neutras; ao atingir **15 acertos**, o ícone muda para uma animação comemorativa de fogos de artifício.
- **Repetição de Concurso direto no Texto (Gerar Jogos):** Todas as regras de repetição são informadas diretamente no campo **Descreva os Jogos** (sem quadro separado): `repetidas entre 8 e 10` (último concurso, variando por jogo), `9 repetidas fixas do último concurso` (escolhe 9 dezenas do último concurso e fixa em todos os jogos) ou `9 repetidas fixas do concurso 3830` (concurso específico). O botão de modelo **Referência Fixa** já preenche um exemplo pronto.
- **Ciclo das Dezenas (Análises):** Calcula sequencialmente a partir do concurso 1 quando todas as 25 dezenas foram sorteadas ao menos uma vez, reiniciando a contagem no concurso seguinte. Exibe o ciclo atual (dezenas faltantes com botão **Copiar Faltantes** e volante 5 × 5 destacando em âmbar as dezenas que ainda não saíram), estatísticas históricas (duração média, mínima, máxima e distribuição por duração) e tabela paginada de ciclos fechados. É um indicador descritivo do histórico e não altera a probabilidade teórica dos próximos sorteios.
- **Coincidência Histórica Máxima (Gerar Jogos):** O limite de coincidência histórica (de 10 a 14 dezenas; padrão 14) é informado diretamente no texto de **Descreva os Jogos** (por exemplo, `no máximo 13 dezenas em comum com qualquer concurso do histórico`), evitando conflitos com seletores separados.
- **Abrir qualquer tela na mesma aba ou em nova aba do navegador:** No menu lateral, clicar no nome da página (**Resultados**, **Análises**, **Combinações**, **Gerar Jogos**, **Simulações**, **Minhas Apostas** ou **Validar Esta Etapa**) abre na mesma aba e atualiza a URL (`?page=...`). Ao lado direito de cada item, o ícone de janela externa abre a tela diretamente em uma **nova aba** do navegador, permitindo consultar **Análises** e **Gerar Jogos** ou **Minhas Apostas** lado a lado.
- **Painel MCH 12/13/14, Seletividade, Diversificação, Estratégias Salvas e Fechamento (Gerar Jogos):** No topo de **Gerar Jogos**, o painel **Coincidência Histórica Máxima (MCH) · Todo o Histórico** mostra a contagem e o percentual histórico de MCH 12, 13 e 14 sobre todos os concursos, destacando o maior percentual (**Maior %**). O interpretador aceita também diversificação (`no máximo 12 dezenas em comum entre jogos`), faltantes do ciclo (`incluir faltantes do ciclo`) e jogos combinados (`com 16 dezenas`), exibindo seletividade histórica e custo estimado antes de gerar, além de biblioteca de **Estratégias Salvas** e **Fechamento / Desdobramento (16 a 20 dezenas)**.
- **Referência Hipergeométrica, z-score e Novos Indicadores (Análises e Combinações):** As tabelas de **Análises** agora incluem **Teórico %**, **z-score**, atraso médio/máximo por dezena, **Múltiplos de 3**, **Amplitude**, **Maior Salto**, **Quadrantes**, **Diagonais** e **Finais 0–9**. Em **Combinações**, o ranking inclui **Lift (Obs/Esp)**, **Último**, **Atraso** e ordenação por **Maior Atraso**.
- **Simulações Adaptativas, ROI e Comparação A/B (Simulações):** Suporta até 250 alvos, modo **Walk-Forward Adaptativo**, baseline analítico hipergeométrico, cálculo de **ROI retrospectivo** e gravação no SQLite para comparação A/B.
- **Perfil da Carteira, Teimosinha, Teste no Histórico e Rastreabilidade (Minhas Apostas):** Permite filtrar apostas por estratégia, registrar **Teimosinha** (1 a 24 concursos consecutivos), repetir o último concurso em 1 clique, testar jogos contra todo o histórico, atualizar rateios pendentes na Caixa, remover vigências extras de preço e consultar o painel **Perfil e Diagnóstico da Carteira** (real vs. esperado, saldo acumulado e sobreposição de pendentes).

