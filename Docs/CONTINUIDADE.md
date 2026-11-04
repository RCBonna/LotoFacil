# Estado Atual e Continuidade

## Entrega Atual

Interface: `Versão: 2026.10.28 07:54`. Etapas 1 a 6 implementadas: estrutura Rust/React, importação e atualização incremental SQLite, indicadores, comparação de janelas combinações de 2 a 15 dezenas e geração por texto. Iniciador PowerShell copiável para a Área de Trabalho disponível na raiz.

O usuário solicitou a publicação em `RCBonna/LotoFacil` em 26/10/2026. A implementação foi publicada em `main`, commit `0754aacd803ea52dd5c185ba9a8ab606a8c095e9`, com hash remoto conferido. Nenhuma mudança funcional acompanha esta atualização documental; a versão da interface permanece a mesma.

## Dados Locais

Última conferência: 3.815 concursos, de 1 a 3815, sem lacunas, revisão dos dados 4, todas as datas preenchidas; esquema 2. SQLite fora do repositório/OneDrive. Banco, planilha original e artefatos gerados não são publicados; um clone precisa importar novamente os dados oficiais ou utilizar um backup local consistente.

## Validação

- 27 cenários de interface aprovados (24 anteriores e 3 novos), além de TypeScript, builds, formatação, Clippy e revisão visual.
- Referência independente em sete janelas sobre a base real e bases temporárias com lacunas e vazia.
- A suíte Rust atual, com 27 testes definidos, compila, mas a execução atual não concluiu e foi interrompida. Smart App Control bloqueou execuções anteriores (4551); a causa atual não foi confirmada. Não relatar aprovação dessa suíte sem uma execução comprovada.
- Assinatura de código e alteração das políticas Windows não implementadas. Ver [Assinatura de Código](ASSINATURA-DE-CODIGO.md).

## Próximo Passo

Após validação conjunta da geração, implementar a etapa 7: testes retrospectivos com cronologia correta e comparação com referência aleatória reproduzível. Não avançar antes do aceite do usuário.

Antes de cada entrega funcional para auditoria: encerrar o serviço, executar `npm run version:audit`, compilar frontend/backend, reiniciar e verificar que as revisões coincidem. Usar Impeccable em alterações de telas e manter diário, manuais e instalação atualizados.


## Atualização em 27/10/2026

Etapa 5 implementada localmente, sem commit/push. Consulta específica, ranking 2–15, janelas, progresso/cancelamento e cache. 22 testes de interface e referência independente de combinações aprovados. A execução Rust atual não concluiu. Próxima etapa: interpretação de texto e geração, somente após validação conjunta desta entrega. Consulte o diário para evidências e o arquivo VERSION para a versão atual.

Paginação atualizada: Resultados e Combinações têm Início/Fim e Página X de Y. Entrega de auditoria: `Versão: 2026.10.27 07:28`; continua aguardando validação conjunta da etapa 5.


## Etapa 6 em 27/10/2026

Geração por texto implementada, sem commit/push. Consulte manual e técnica para gramática, semente e exportação CSV. Regras e jogos ficam na memória; exporte para guardar. Histórico oficial preservado. Referência independente de geração aprovada; testes de interface registrados no diário. Próxima etapa 7 aguarda validação conjunta.

## Atualização da Geração em 27/10/2026

Versão: 2026.10.27 14:49. Bloqueio padrão de jogo idêntico ao histórico, teto textual 10..14 e Exemplo 4 disponíveis. Algoritmo v2; reprodução agora exige também o mesmo histórico completo. Sem migração/commit/push; etapa 7 continua aguardando validação conjunta.

Entrega final do limite histórico: 2026.10.27 14:51; 27 testes de interface e referência independente aprovados.


Atualização 15:02: modelos com nomes descritivos/seleção removida ao editar; seção de repetição entre concursos consecutivos em Análises. 28 testes de interface e referência independente aprovados. Nenhum commit/push.


## Entrega de Datas em 28/10/2026

Data do sorteio no SQLite e tabela, prévia completa de até 10 novos e última importação com segundos/fuso São Paulo. Backup pré-migração em LOCALAPPDATA/LotoFacil/backups. Migração 1→2 e preenchimento oficial de 3.815 datas concluídos sem mudar concursos/dezenas. 30 testes de interface, integração isolada e referência independente de análises aprovados. Serviço ativo na versão 07:34. Sem commit/push.


Volante selecionável em Resultados: clique/teclado marca o concurso/data e 15 dezenas, limpeza e reset por consulta. Versão 2026.10.28 07:54, serviço ativo; 33 cenários de interface aprovados. SQLite não alterado nesta atualização. Sem commit/push.
