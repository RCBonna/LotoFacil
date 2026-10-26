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
