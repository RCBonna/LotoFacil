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
