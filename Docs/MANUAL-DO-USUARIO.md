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

O arquivo original não é alterado. A tabela de resultados guarda somente concurso e as 15 dezenas ordenadas. O aplicativo valida a estrutura de uma planilha manual, mas não certifica sua origem. Use arquivos baixados da Caixa.

Dezenas repetidas no mesmo concurso, valores fora de 1 a 25 e linhas incompletas são rejeitados. Concursos já existentes com dezenas iguais são repetidos e não são incluídos novamente. Se as dezenas forem diferentes, a divergência é informada e o registro existente é preservado. Não há substituição automática.

## Atualizar Resultados

Depois da carga inicial, **Atualizar Resultados** consulta o último concurso da Caixa e busca somente os novos e as lacunas existentes. Revise e confirme. Se não houver novos concursos, use **Concluir Revisão**; a quantidade de resultados permanece igual.

Para reler o arquivo completo e verificar divergências em concursos já presentes, use **Buscar Histórico na Caixa** ou importe novamente a planilha. Se houver mais de 500 ausentes, o aplicativo orienta a carga completa por XLSX, evitando milhares de consultas individuais.

Somente uma leitura ou revisão pode ficar ativa. Conclua ou descarte antes de iniciar outra. Depois de iniciada a gravação, aguarde a transação terminar.

## Consultar Concursos

O histórico apresenta até 30 concursos por página, em ordem decrescente. Use **Mais Antigos** e **Mais Recentes**, ou **Buscar Concurso** com um número exato. **Limpar** volta ao histórico. D01 a D15 indicam as posições das dezenas em ordem crescente, e não a ordem física do sorteio.

O volante 5 × 5 ao lado é apenas uma referência estática, sem dezenas selecionadas.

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
