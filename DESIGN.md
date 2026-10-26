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

Navegação lateral no desktop; navegação horizontal adaptada no celular. Cabeçalho e rodapé permanecem no viewport por linhas de grid; somente `main` rola verticalmente. Rodapé mostra `Versão: AAAA.MM.DD HH:MM`, a partir do arquivo VERSION, sem relógio dinâmico. O volante é uma referência estática 5 × 5, sem representar sorteio ou seleção.

Resultados usam tabela compacta de concurso + 15 dezenas, valores e cabeçalhos numéricos alinhados à direita. No celular, somente a tabela tem rolagem horizontal. Importação usa resumo linear com expansão das ocorrências e confirmação explícita; não há modal bloqueando o fluxo de trabalho.

Análises reutiliza tabelas compactas e apresenta filtros de janela, frequências e mapa 5 × 5 interativo. O mapa seleciona a dezena de detalhe, sem sugerir jogos. Quentes/neutras/frias usam legenda Q/N/F e texto, além da cor. Comparação de médias, distribuição percentual e exemplos por concurso ficam em seções sucessivas no conteúdo central. Definições são expansíveis. Nenhuma estatística aparece sem identificar amostra, intervalo e revisão dos dados.

Botões e links têm foco, hover e estado ocupado. As funções futuras aparecem identificadas como próximas etapas, sem botões que simulem funções implementadas. Atualização do status de conexão é uma ação real.

## Movimento e Acessibilidade

Transições de cor de 160 ms; nenhuma animação de entrada. Respeitar `prefers-reduced-motion`. Texto normal com contraste mínimo 4,5:1 e foco distinguível. Usar texto e ícones junto às cores de status. Testar 390, 768 e 1440 px.
