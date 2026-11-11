# Instalação e Execução no Windows

## Pré-requisitos

- Node.js 22.12 ou superior (recomendado Node 24), com npm.
- Rust 1.99.1 via rustup; o arquivo `rust-toolchain.toml` fixa a toolchain.
- Microsoft Visual Studio Build Tools com ferramentas C++ x64/x86 e Windows SDK.
- Navegador moderno (Edge, Chrome ou Firefox).

Instale Rust pelo [instalador oficial](https://rust-lang.org/tools/install/). As exigências de compilação Windows constam na [documentação MSVC do Rust](https://rust-lang.github.io/rustup/installation/windows-msvc.html). Durante esta etapa foi instalado Rust no perfil local, sem modificar o PATH global. Os scripts procuram Cargo em `%USERPROFILE%/.cargo/bin` automaticamente.

## Iniciador para a Área de Trabalho

Copie `Iniciar-LotoFacil.ps1`, da raiz do projeto, para a Área de Trabalho. Clique com o botão direito e escolha **Executar com PowerShell**. Compatível com Windows PowerShell 5.1 e PowerShell 7; arquivo em UTF-8 com BOM para preservar o caminho com acento.

O iniciador usa o executável release já compilado, aguarda a saúde do serviço e abre `http://127.0.0.1:4780` no navegador padrão. Não compila nem muda a versão a cada uso. Não precisa de Node/Cargo no PATH para iniciar uma versão compilada. Reutiliza o serviço quando a revisão corresponde ao arquivo VERSION e informa conflito se outra revisão/serviço ocupar a porta.

```powershell
# Iniciar sem abrir o navegador
.\Iniciar-LotoFacil.ps1 -SemNavegador

# Parar o serviço reconhecido do LotoFácil
.\Iniciar-LotoFacil.ps1 -Parar
```

O caminho padrão do projeto está no parâmetro `ProjectPath`. Se mover o projeto, ajuste-o (ou passe `-ProjectPath 'C:\Pasta\LotoFacil'`) e recompile o backend para atualizar o caminho dos assets. A cópia do PS1 pode ficar em qualquer pasta; a aplicação e os assets continuam no projeto.

Logs de inicialização ficam na pasta `logs` dos dados locais. O iniciador respeita `LOTOFACIL_DATA_DIR`; na ausência, usa a pasta padrão e, se necessário, localiza dados anteriores no cache local do Codex para não criar uma base vazia inadvertidamente. Não modifica a política de execução nem pede administrador. A parada confere o executável antes de encerrar o processo.

## Desenvolvimento pelo Terminal

No PowerShell, na raiz do projeto:

```powershell
cd 'C:\Users\rcbon\OneDrive\Apps\LotoFácil'
npm.cmd ci
npm.cmd run dev
```

Abra [http://127.0.0.1:5173](http://127.0.0.1:5173). O backend atende apenas em `127.0.0.1:4780`. A primeira compilação pode demorar; a tela pode abrir antes do backend. Aguarde a mensagem do servidor e clique em **Verificar Conexão**.

Encerre com **Ctrl+C** no mesmo terminal. O script encerra os processos filhos que iniciou. Não feche apenas a aba do navegador esperando desligar os serviços.

### Executar em Terminais Separados

Para testar indisponibilidade e reconexão, use:

```powershell
# Terminal 1
npm.cmd run dev:backend
```

```powershell
# Terminal 2
npm.cmd run dev:frontend
```

Encerre cada terminal com Ctrl+C. Depois de reiniciar o backend, use **Verificar Conexão** na tela. Os scripts de desenvolvimento executam o backend no perfil release, a mesma configuração validada para a execução local.

## Compilar e Executar a Versão Local

Encerre a instância anterior antes de compilar: no Windows o executável em uso não pode ser substituído. Para uma nova entrega de auditoria, atualize primeiro a versão:

```powershell
npm.cmd run version:audit
npm.cmd run build
npm.cmd run build:backend
npm.cmd start
```

Abra [http://127.0.0.1:4780](http://127.0.0.1:4780). Nessa modalidade o Rust serve o frontend compilado e a API no mesmo endereço. Execute a partir deste checkout; a distribuição independente de instalador/executável será tratada na etapa 8.

## Dados e Artefatos

O banco é criado em `%LOCALAPPDATA%/LotoFacil/lotofacil.db`, com arquivos WAL/SHM do SQLite. O XLSX original não é alterado e o download é processado em memória. `LOTOFACIL_DATA_DIR` permite um diretório absoluto alternativo fora do OneDrive, configurado antes de iniciar o serviço. Não aponte para o repositório.

Artefatos Rust ficam em `%LOCALAPPDATA%/LotoFacil/build/target`; um `CARGO_TARGET_DIR` explicitamente configurado tem precedência. O arquivo `VERSION` na raiz contém somente a data/hora da revisão; o comando `version:audit` usa America/Sao_Paulo.

Para uma cópia de segurança manual nesta etapa, encerre o serviço com Ctrl+C e copie o diretório completo dos dados para um local seguro fora do repositório. Para restaurar, com o serviço encerrado, preserve a pasta atual e recoloque a cópia completa. Backup e restauração integrados, com validação automática, continuam previstos antes da distribuição da etapa 8; não copie somente o `.db` com o serviço em execução.

## Problemas Conhecidos e Recuperação

- **Erro de certificado npm:** em Node 24, habilite a confiança nos certificados instalados do Windows somente para a sessão: `$env:NODE_USE_SYSTEM_CA = '1'`; repita `npm.cmd ci`. Não desative `strict-ssl` ou a validação TLS.
- **Cargo não encontrado:** confirme `%USERPROFILE%/.cargo/bin/cargo.exe` ou instale Rust. Não é necessário modificar o PATH para os scripts do projeto.
- **Ferramentas MSVC ausentes:** instale o workload C++ e Windows SDK no Visual Studio Installer.
- **Erro 4551 do Controle de Aplicativo:** o serviço release executa, mas o novo harness dos testes Rust também foi bloqueado, inclusive em release. Não confundir compilação com aprovação da suíte. Consulte [Assinatura de Código](ASSINATURA-DE-CODIGO.md); nenhuma política foi alterada.
- **Porta ocupada:** encerre a instância anterior deste projeto. A aplicação falha explicitamente em vez de mudar silenciosamente de porta.
- **Serviço indisponível:** verifique o terminal do backend; a tela espera até oito segundos e permite nova tentativa.
- **Versão incompatível:** pare instâncias antigas e reinicie frontend/backend do mesmo checkout.

## Combinações — Instalação e Recursos

Etapa 5 não adiciona dependências, serviços externos ou migração SQLite. Atualize frontend e backend juntos seguindo o procedimento de versão acima. Motor usa memória transitória limitada pelo universo de grupos de 25 dezenas; reserve memória livre para cerca de 100 MiB de vetores, além do runtime, histórico e navegador. Não precisa preparar novas pastas; reinício apaga somente cálculos/cache.

## Atualização de Paginação

Sem novas dependências ou migração de banco. Para os atalhos Início/Fim em Resultados, recompilar e reiniciar frontend/backend juntos: a interface usa o novo parâmetro `page` da API local. Seguir o procedimento de atualização de versão desta documentação.

## Geração de Jogos — Atualização

Etapa 6 usa o mesmo Rust/React, sem novos pacotes, chaves, serviços externos ou migração do SQLite. Recompile e reinicie frontend/backend juntos seguindo o procedimento de versão. Exportações CSV são salvas pelo navegador no local escolhido; jogos não são persistidos automaticamente no banco. A geração usa uma thread de trabalho, no máximo 30 segundos por execução e 10.000 jogos em memória; o histórico oficial não é alterado.

## Proteção Histórica da Geração

Atualize frontend e backend juntos e reinicie seguindo o procedimento de versão. Algoritmo v2 adiciona bloqueio padrão de jogos já sorteados e teto opcional de coincidência histórica, sem migração nem novas dependências. A geração mantém uma máscara u32 por concurso em memória; o custo de CPU aumenta com o histórico e a quantidade de candidatos, respeitando o orçamento de execução existente.

## Atualização dos Modelos e da Análise de Repetição

Sem novas dependências, migração ou serviço externo. Recompile frontend/backend e reinicie conforme o procedimento de versão. A seção nova reutiliza a API de indicadores existente; a recompilação do backend mantém a mesma versão de auditoria do frontend.

## Atualização para Banco com Datas (Esquema 2)

Encerre o serviço e faça uma cópia consistente do diretório de dados antes da primeira inicialização desta versão. Recompile frontend/backend juntos e reinicie pelo procedimento de versão. A migração 1→2 é automática e transacional; o binário antigo recusa o esquema 2. Para voltar à versão antiga, preserve o banco atual e restaure a cópia anterior completa com o serviço parado; não tente remover a coluna manualmente.

Dados continuam em LOCALAPPDATA/LotoFacil, fora do OneDrive. Registros antigos começam com data ausente; Atualizar Resultados oferece preenchimento pelo XLSX oficial, com revisão/confirmacão. Não exige novos pacotes do produto. O teste isolado `tests/reference_dates.py` usa Python e openpyxl apenas para gerar as planilhas de teste, além do backend release compilado e porta 4780 livre; não modifica o banco pessoal.

Nesta entrega foi criada cópia anterior à migração em `%LOCALAPPDATA%/LotoFacil/backups/before-dates-20261028-073252-0.db`, validada por integrity_check. O histórico oficial foi conferido e as 3.815 datas preenchidas, sem inclusão de concursos nem alteração das dezenas.

## Atualização do Volante Interativo

Sem novas dependências, migrações ou alteração dos dados. Recompile frontend/backend e reinicie conforme o procedimento de versão. A seleção é temporária da página; recarregar ou sair da tela a descarta.

## Atualização com Simulações Retrospectivas

Sem novas dependências ou migração de banco. Compile frontend/backend juntos com versão de auditoria e reinicie pelo procedimento existente. A simulação roda localmente em thread de trabalho, com até 100 alvos/1.000 jogos por alvo/100.000 candidatos por alvo/30 s globais. Exportações CSV/JSON são salvas pelo navegador; resultados ficam em memória até nova execução ou reinício. Não altera resultados oficiais nem registra apostas.

O teste isolado `tests/reference_simulations.py` usa somente Python padrão, o backend release já compilado e a porta 4780 livre. Pare o serviço pessoal antes desse teste; o script cria SQLite temporário fora do OneDrive, usa LOTOFACIL_DATA_DIR, encerra seu processo e remove o temporário no final. Depois inicie novamente o serviço pessoal. Não execute testes de interface real enquanto o fixture isolado estiver ocupando a mesma porta.

## Atualização dos Volantes de Análise

Sem dependências novas ou migração de dados. Recompile frontend/backend e reinicie pelo procedimento de versão para atualizar os dois volantes de composição. O backend é recompilado para incorporar a versão da auditoria; seus contratos e cálculos permanecem os mesmos.

## Atualização Visual dos Volantes

Sem dependências, migração ou configuração nova. O cabeçalho/trevo e as cores fazem parte do frontend compilado; usa fontes locais com fallback. Compile frontend/backend e reinicie pelo procedimento de versão para carregar o visual compartilhado. A recompilação do backend mantém o carimbo da auditoria alinhado.


## Atualização com Apostas (Esquema 3)

Pare o serviço e faça backup consistente do SQLite antes de atualizar. A primeira inicialização migra automaticamente o esquema 1/2 para 3, preservando resultados/datas e acrescentando apostas. Binários anteriores recusam esquema 3; para voltar, preserve a base atual e restaure uma cópia anterior com o binário correspondente. Inclua o arquivo SQLite completo nos backups, pois ele agora contém também jogos apostados e conferência de acertos. Não copie apenas a tabela results. Internet com certificado confiável é necessária para consultar e reconfirmar o próximo concurso antes de salvar apostas; consultar apostas já salvas é local.


## Automação de Entrega e Backups Online

Para preparar uma nova entrega de auditoria em um único comando (carimbar `VERSION`, checar tipos, lint, formatação e compilar frontend e backend):

```powershell
npm.cmd run audit:deliver
```

Com o serviço em execução, você também pode criar um backup consistente a qualquer momento clicando em **Criar Backup Agora** na tela **Resultados**, que utiliza `VACUUM INTO` e valida o arquivo gerado em `%LOCALAPPDATA%/LotoFacil/backups/` sem interromper o servidor.
