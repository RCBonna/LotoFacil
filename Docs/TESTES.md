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
