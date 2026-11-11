# LotoFácil

Simulador local e ferramenta de análise estatística da Lotofácil, em construção por etapas.

## Estado Atual

Etapas 1 a 7 e extensão de Apostas implementadas: dados em SQLite (esquema 3 com datas de sorteio e registro/conferência de apostas), análises por janela histórica, combinações de 2 a 15 dezenas, geração de jogos por texto com regras verificáveis e simulações retrospectivas com referência aleatória pareada. Cabeçalho/rodapé fixos e versão de auditoria no rodapé. A planilha de referência em `Docs` permanece intacta.

## Iniciar

No Windows, copie [Iniciar-LotoFacil.ps1](Iniciar-LotoFacil.ps1) para a Área de Trabalho e use **Executar com PowerShell**. O iniciador abre o navegador, reutiliza uma instância existente e não exige terminal aberto. Para encerrar, execute o mesmo arquivo com `-Parar`. Veja [Instalação](Docs/INSTALACAO.md).

Com Node e Rust instalados conforme [Instalação](Docs/INSTALACAO.md):

```powershell
npm ci
npm run dev
```

Abra [http://127.0.0.1:5173](http://127.0.0.1:5173). Encerre com Ctrl+C. Na primeira execução, aguarde a compilação Rust e use **Verificar Conexão**.

Antes de uma nova entrega para auditoria, encerre o serviço, execute `npm run version:audit`, compile frontend/backend e reinicie. A versão é um registro fixo da entrega em horário de São Paulo, compartilhado pela tela e pela API.

## Documentação

- [Plano de Construção e Testes Conjuntos](Docs/PLANO-DE-CONSTRUCAO.md)
- [Instalação](Docs/INSTALACAO.md)
- [Manual do Usuário](Docs/MANUAL-DO-USUARIO.md)
- [Documentação Técnica](Docs/TECNICA.md)
- [Roteiro de Testes](Docs/TESTES.md)
- [Diário do Projeto](Docs/DIARIO.md)
- [Estado Atual e Continuidade](Docs/CONTINUIDADE.md)
- [Assinatura de Código e Bloqueio do Windows](Docs/ASSINATURA-DE-CODIGO.md)
- [Avaliação, Melhorias e Automações](Docs/MELHORIAS-E-AUTOMACOES.md)
- [Diagnóstico e Adaptação para Servidor Linux](Docs/SERVIDOR-LINUX.md)
- [Contexto do Produto](PRODUCT.md) e [Sistema Visual](DESIGN.md)

Frequência passada não é garantia de resultado futuro. O produto não realiza apostas nem integra pagamentos.

SQLite, planilhas locais, credenciais e artefatos de compilação não fazem parte do repositório. Após clonar, siga a instalação e importe os resultados oficiais. O XLSX original existente nesta máquina permanece preservado localmente.

## Combinações Disponíveis

Etapa 5: ranking e consulta específica de grupos de 2 a 15 dezenas, com janelas, paginação, progresso e cancelamento. Consulte o manual para conferência conjunta; geração de jogos segue na etapa 6. A referência independente está em `tests/reference_combinations.py`.

## Etapa 6 Disponível

Gerar Jogos interpreta texto localmente, apresenta regras para confirmação e produz jogos únicos com semente reproduzível. Oferece indicadores, cancelamento, cópia e CSV. Limites: 10.000 jogos/30 segundos. Consulte o manual para o vocabulário aceito e a referência independente em `tests/reference_generation.py`. Testes retrospectivos e referência aleatória continuam na etapa 7.

Novas gerações bloqueiam jogos já sorteados no histórico local. O texto permite limitar coincidência a 10–14 dezenas contra qualquer concurso do histórico completo; o Exemplo 4 combina esse limite com pares/ímpares/primos. A regra e o maior valor observado por jogo aparecem na revisão/tabela/CSV.

Resultados inclui data do sorteio no SQLite e na tabela. Atualizações com até 10 concursos novos mostram data e dezenas antes da confirmação; a página informa última importação confirmada em horário de Brasília. Esquema 3 com migração automática; consulte Instalação antes de voltar a versões antigas.

## Simulações Disponíveis

Etapa 7: experimentos retrospectivos com regras congeladas, treinamento somente em concursos anteriores a cada alvo e referência pseudoaleatória sem filtros com igual número de jogos. Revisão, progresso, cancelamento, distribuição de acertos e exportação CSV/JSON. Consulte o manual para limites e metodologia e `tests/reference_simulations.py` para conferência independente em banco isolado.


## Apostas Disponíveis

Gerar Jogos permite exatamente 9 dezenas de um concurso de referência (último da base ou escolhido). Após apostar, selecione os jogos, consulte próximo concurso/data oficiais e confirme o registro local. Minhas Apostas guarda os jogos e mostra acertos depois da importação confirmada dos resultados. Registro pessoal, sem envio de aposta ou cálculo de prêmio; consulte Manual e Instalação sobre backup e esquema 3.


## Ajustes de Geração e Acompanhamento

Minhas Apostas permite filtrar por Data Prevista em uma lista das datas salvas, mostrar em caixas as sorteadas que faltaram e comparar apostas apuradas de um mesmo concurso com o resultado oficial. Na geração, fixas ficam destacadas, entregas parciais aparecem em vermelho e a revisão reúne filtros de classes na tabela congelada. Reprodução por semente continua disponível nas opções recolhidas e no CSV. Consulte o Manual do Usuário para os controles e o Diário para as validações de cada entrega.
