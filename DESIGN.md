# Sistema Visual

## Direção

Ferramenta analítica para uma pessoa concentrada no histórico, no computador pessoal Windows; o tema escuro solicitado reduz a luminosidade da superfície durante consultas prolongadas. Estratégia contida: superfícies neutras escuras, azul nas ações e seleções, cores semânticas somente quando informativas.

A direção azul escuro/cinza/preto confirmada pelo usuário prevalece sobre a semente aleatória âmbar sugerida pelo script de paleta da skill.

## Tokens

Tokens reais em `frontend/src/styles.css`, todos em OKLCH. Fundo quase preto, navegação azul escuro, superfícies em dois níveis, texto claro e azul de ação com texto branco. Sem gradientes decorativos, vidro ou sombras amplas.

## Tipografia e Espaçamento

Fonte de sistema: Segoe UI, system-ui, sans-serif. Escala fixa em rem, números tabulares e conteúdo numérico alinhado à direita em tabelas. Títulos em Title Case português; textos corridos com capitalização normal.

Escala de espaço: base de 4 px (4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 48 e 64 px), com ajustes ópticos em ícones e bordas. Cantos de 6 a 12 px; sem cartões aninhados. Separadores e contraste de superfície estruturam a informação.

## Estrutura e Componentes

Navegação lateral no desktop; navegação horizontal adaptada no celular. Cabeçalho e rodapé permanecem no viewport por linhas de grid; somente `main` rola verticalmente. Rodapé mostra `Versão: AAAA.MM.DD HH:MM`, a partir do arquivo VERSION, sem relógio dinâmico. O volante 5 × 5 começa sem seleção e destaca as 15 dezenas ao escolher um concurso do histórico, identificado por número/data. Linha e botão indicam seleção; mudança de consulta limpa a seleção. Desktop mantém o painel visível ao rolar; celular leva ao painel após escolher.

Resultados usam tabela compacta de concurso + 15 dezenas, valores e cabeçalhos numéricos alinhados à direita. No celular, somente a tabela tem rolagem horizontal. Importação usa resumo linear com expansão das ocorrências e confirmação explícita; não há modal bloqueando o fluxo de trabalho.

Análises reutiliza tabelas compactas e apresenta filtros de janela, frequências e mapa 5 × 5 interativo. O mapa seleciona a dezena de detalhe, sem sugerir jogos. Quentes/neutras/frias usam legenda Q/N/F e texto, além da cor. Comparação de médias, distribuição percentual e exemplos por concurso ficam em seções sucessivas no conteúdo central. Definições são expansíveis. Nenhuma estatística aparece sem identificar amostra, intervalo e revisão dos dados.

Botões e links têm foco, hover e estado ocupado. As funções futuras aparecem identificadas como próximas etapas, sem botões que simulem funções implementadas. Atualização do status de conexão é uma ação real.

## Movimento e Acessibilidade

Transições de cor de 160 ms; nenhuma animação de entrada. Respeitar `prefers-reduced-motion`. Texto normal com contraste mínimo 4,5:1 e foco distinguível. Usar texto e ícones junto às cores de status. Testar 390, 768 e 1440 px.

## Tela de Combinações

Reutiliza os filtros e superfícies de Análises: formulário linear, consulta específica progressiva, resumo de amostra/revisão, tabela compacta e paginação. Grupo é uma sequência textual; contagem e percentual ficam alinhados à direita. Cancelamento aparece durante execução; progresso nativo tem nome acessível. Tabela rola horizontalmente quando necessário, sem deslocar cabeçalho/rodapé do viewport. Sem novas cores ou dependências visuais.

## Tela de Geração

Fluxo linear: texto e exemplos → revisão explícita → confirmação → jogos e exportação. A revisão mostra janela/revisão, fixas/excluídas, intervalos e classes congeladas. Trechos desconhecidos aparecem em lista de correções e bloqueiam o botão de confirmação. Tabela compacta com dezenas e indicadores, rolagem horizontal local e paginação com Início/Fim. Mensagens distinguem conclusão, cancelamento e entrega parcial. Mantidos tokens e controles existentes, foco visível e cabeçalho/rodapé fixos; textarea e conteúdo longo adaptam-se ao viewport.

A revisão da geração também mostra o teto de coincidência histórica e o intervalo/amostra completos comparados. O quarto exemplo combina pares, ímpares, primos e teto 13; a tabela inclui maior coincidência por jogo. Avisos de lacunas deixam explícita a cobertura do histórico local.

Os modelos de geração têm nomes descritivos e seleção com aria-pressed, destaque e marca; editar o texto remove a seleção. A análise de repetição entre concursos ocupa seção própria antes das frequências, com tabela numérica, amostra de pares e explicação de lacunas/referência teórica. Reutilizados tokens, controles e tratamento responsivo existentes.

Resultados acrescenta Data do Sorteio como coluna compacta alinhada à direita. Última importação fica em linha discreta abaixo das ações. A revisão de até 10 novos concursos usa tabela focável para data/dezenas, com rolagem horizontal local. Nenhum modal novo; confirmação continua explícita e cabeçalho/rodapé fixos.

## Tela de Simulações

Fluxo: regras e intervalo alvo → revisão da configuração → execução → comparação de acertos e conferência por alvo. Reutiliza tema, controles e tabelas compactas existentes. Destaque para 11–15 acertos, com distribuição completa expansível; denominadores de jogos e estados parciais explícitos. Metadados/classes/sementes por alvo em detalhes, exportações CSV/JSON. Tabelas horizontais são regiões focáveis, sem deslocar header/footer. Não mistura frequência histórica com probabilidade de premiação e não oferece ajuste automático de filtros com base nos alvos.

Indicadores por Concurso e Distribuição dos Indicadores têm volantes independentes ao lado, seguindo a composição do mapa existente. Seleção por linha/botão e pelo seletor, respectivamente. Conjuntos fixos recebem destaque; indicadores dependentes de concurso permanecem neutros com explicação. A composição mostra o universo do indicador, sem representar médias ou resultados inventados; mesma grade, paleta e padrão responsivo.

Volantes usam uma superfície própria inspirada na imagem fornecida: papel branco, cabeçalho magenta, trevo de quatro pétalas e wordmark itálico, faixa de marcas e área amarelo-claro. A paleta especial fica restrita aos volantes; a aplicação mantém seu tema escuro. Grade/ordem dos números preservadas. Seleções magenta e Q/N/F legíveis mantêm os sinais de estado; elementos decorativos não entram na navegação acessível. Componente compartilhado garante a mesma identidade nos quatro painéis.

Números selecionados dos volantes usam preenchimento magenta e negrito, sem sublinhado, conforme ajuste solicitado pelo usuário. Links/botões de seleção nas tabelas mantêm sua indicação interativa.


Em Gerar Jogos, “Conferir Classes Congeladas” usa o azul dos títulos expansíveis. Ao expandir, a grade tem três linhas (Quentes, Neutras, Frias) e 26 colunas: tipo + posições 01 a 25. Somente a linha da classe contém a dezena destacada; demais células vazias. Espaço de 16 px após o título e rolagem horizontal local em telas estreitas.


Todos os títulos expansíveis (summary) seguem o azul de link, incluindo ajuda de Combinações, regras de Geração, configuração/distribuição/detalhes de Simulações e ocorrências de importação. A seta acompanha a mesma cor; teclado e foco preservados.


A grade de classes congeladas tem contornos cinza em todas as células e dezenas centralizadas; os rótulos permanecem alinhados à esquerda.


## Registro de Apostas

Gerar Jogos inclui opção explícita de 9 repetidas, seletor de referência e concurso condicional; alterações invalidam revisão/saída. Seleção de apostas usa caixas na tabela e seleção de todos; confirmação pessoal só depois de consultar número/data oficiais. Minhas Apostas reutiliza tabelas compactas, filtro, paginação Início/Fim e estados reais vazio/carregando/erro. Acertos têm cor azul e identificação acessível; sorteadas ausentes do jogo aparecem em caixas na segunda linha. Rolagem horizontal restrita à tabela, cabeçalho/rodapé fixos. Sem registro automático de apostas ao gerar jogos.


### Quantidade e Composição da Referência

A opção de referência aceita exatamente 8, 9 ou 10 dezenas do último concurso da base local ou de um concurso escolhido. As outras 7, 6 ou 5 dezenas vêm obrigatoriamente de fora desse concurso. “Variar por jogo” permite subconjuntos diferentes (podem repetir). “Escolher automaticamente e fixar em todos” escolhe um único subconjunto pela semente, respeitando fixas e exclusões do texto, e mantém esse subconjunto em todos os jogos. A revisão mostra as dezenas escolhidas; a escolha não recebe peso preditivo. Outros filtros continuam ativos e podem gerar incompatibilidade ou entrega parcial; alterar a semente permite outra escolha reproduzível, sem garantir que todas as sementes produzam subconjuntos diferentes. Não há seleção manual do subconjunto nesta etapa. Alterar quantidade/modo/referência invalida os passos anteriores. O modo fixo tem universo menor: sem outras restrições, no máximo 120/210/252 jogos para 8/9/10 dezenas, respectivamente.


O exemplo “Referência Fixa” preenche 10 jogos/últimos 30 concursos e ativa 9 dezenas fixas automáticas do último concurso da base. Quantidade/modo/concurso podem ser alterados nos controles; a marcação do modelo é removida ao personalizar esses campos. Outros exemplos restauram referência desativada para não herdar regras do modelo fixo.


Minhas Apostas substitui a lista textual de acertos pela linha “Sorteadas que faltaram”, com caixas para as dezenas sorteadas que ficaram fora do jogo. A primeira linha mantém as 15 apostadas e os acertos em azul, com identificação acessível por dezena. GET /api/bets inclui missed (resultado menos aposta, ordenado); pendentes não mostram a linha, 15 acertos mostram “Nenhuma”. Sem gravação extra ou migração.


Jogos Gerados mostra numeração com no mínimo dois dígitos (01, 02… 10; 100 e maiores preservados). Dezenas fixas, tanto do texto quanto do subconjunto automático, aparecem em azul e negrito, conforme as regras congeladas da geração; a legenda abaixo da tabela identifica esse destaque. Cópia/CSV continuam com dezenas sem formatação visual.


Na geração concluída com quantidade inferior à solicitada, a mensagem de estado/quantidade aparece em vermelho e negrito. Durante a execução e nas entregas completas, a apresentação normal é mantida. As siglas MCH e Rep/Ref ficam em negrito na legenda.


Na revisão de geração, Dezenas e Subconjunto automático começam em linhas próprias. Os filtros Quentes/Neutras/Frias ficam nos rótulos das linhas de Classes Congeladas (quantidade exata, intervalo ou — sem filtro), sem repetição acima. A semente foi removida dos resumos principais e continua em Opções de Reprodução, recolhida inicialmente, e no CSV; os cálculos permanecem iguais.


Minhas Apostas permite filtrar por Data Prevista em lista com as datas distintas das apostas salvas, da mais recente para a mais antiga, ou Todas as Datas. Pode combinar com concurso; Buscar Apostas aplica os filtros e retorna à primeira página. API GET /api/bets aceita draw_date ISO, valida a data e retorna dates independente do filtro, além de total/rows. Sem migração. Na legenda de geração, somente as siglas MCH e Rep/Ref receberam branco e negrito.

Em Minhas Apostas, jogos apurados do mesmo concurso podem ser selecionados para abrir um painel de comparação abaixo da tabela, sem modal. Cada aposta selecionada mostra dois volantes: a aposta, com acertos em verde e dezenas não sorteadas em vermelho; e o resultado oficial, com suas 15 dezenas. A comparação também mostra dezenas ausentes e indicadores de composição lado a lado. A cor sempre vem acompanhada de texto, apostas pendentes não podem ser selecionadas e telas estreitas empilham os volantes.

A tabela de Minhas Apostas usa espaçamento compacto próprio para linhas e dezenas, sem alterar as demais tabelas. O botão de comparação fica no cabeçalho de Apostas Registradas, ao lado da contagem; abaixo da tabela permanece somente o estado da seleção.

As sete colunas de Minhas Apostas usam dimensões explícitas para manter cabeçalhos e valores alinhados. Dezenas Jogadas é textual e fica à esquerda; concurso, datas, acertos e registro mantêm alinhamento numérico à direita. Em celular, a largura mínima preserva essa relação dentro da rolagem horizontal local.

Ao acionar Comparar Apostas, o painel de comparação recém-aberto recebe rolagem programática até seu título no conteúdo central. A rolagem é suave, exceto quando a preferência de redução de movimento estiver ativa.

Na tabela de Jogos Gerados, o índice clicável abre um diálogo nativo de referência para preenchimento manual no app Caixa. O diálogo recria a lógica visual do volante móvel em seis colunas, com as 15 dezenas do jogo preenchidas em magenta; não é um canal de aposta nem altera a seleção do jogo para registro.

Os índices clicáveis dos jogos usam texto branco sublinhado, não azul: azul fica reservado ao significado das dezenas fixas/destacadas na tabela.

Em Minhas Apostas, o cabeçalho de Apostas Registradas inclui Exportar CSV, Comparar Apostas e Excluir em lote (com confirmação inline), além da faixa Resumo das Apostas (total, aguardando, conferidas e 11 a 15 acertos). Na coluna Dezenas Jogadas, à direita das dezenas, cada aposta apresenta um termômetro vetorial de ondas rotacionado em -90° com 7 estágios cromáticos OKLCH de frio a quente (8 a 14 acertos), neutro quando pendente e fogos animados para 15 acertos. Em Gerar Jogos, o botão Análise × Estatísticas lidera a lista de modelos, preenchendo regras sintetizadas da janela recente vs histórico geral com resumo em largura total; o limite de coincidência histórica (10 a 14, padrão 14) é informado diretamente no texto das regras. Em Resultados, Criar Backup Agora gera cópia consistente via VACUUM INTO.

Em Fechamento / Desdobramento (16 a 20 Dezenas), o volante 5 × 5 e o **Wizard · Análise** (`16` a `20`) formam um workbench de duas colunas no desktop com o quadro **Composição do Grupo** ao lado, exibindo as dezenas alinhadas de cada indicador (com marcação em azul para as selecionadas) e comparando em tempo real a proporção histórica da análise (Pares, Ímpares, Miolo, Moldura, Primos, Fibonacci, Quentes, Neutras e Frias) com a seleção atual do usuário. Em Minhas Apostas (Criar Jogo Manualmente), tanto o volante Caixa à esquerda quanto o Espelho do Volante à direita são interativos e sincronizados. Em Jogos Gerados, o cabeçalho inclui o botão secundário **Outro Lote** ao lado de **Copiar Jogos** e **Exportar CSV**, habilitado quando a permutação afim ainda possui espaço para gerar novos jogos distintos. As regras textuais também aceitam limite máximo de coincidência com o histórico pessoal (`no máximo N dezenas em comum com minhas apostas`, de 9 a 14).
