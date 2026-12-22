# Empacotamento e Instalação em Outro Computador Windows

Documento de análise e opções para distribuir e instalar o **LotoFácil** em outros computadores com Windows 10/11, sem exigir que o computador de destino tenha Node.js, Rust, Python ou SQLite instalados.

## 1. Situação Atual e Pré-requisitos de Portabilidade

A arquitetura do projeto já facilita muito o empacotamento: o backend compila para um binário nativo Rust (`lotofacil-server.exe`) com SQLite embutido e grava o banco automaticamente em `%LOCALAPPDATA%\LotoFacil\lotofacil.db` (fora do OneDrive).

Para que o executável funcione de forma independente em outro PC Windows, existem apenas **2 pontos de acoplamento** com o ambiente de desenvolvimento a resolver:

1. **Caminhos fixados na compilação (`backend/src/main.rs`):**
   - Atualmente `frontend/dist` e `Docs/Lotofácil.xlsx` são resolvidos a partir de `env!("CARGO_MANIFEST_DIR")`, que aponta para a pasta de código do computador onde o binário foi compilado.
   - **Ajuste necessário:** resolver os arquivos em relação ao diretório do próprio executável (`std::env::current_exe()`) ou **embutir `frontend/dist` dentro do próprio `lotofacil-server.exe`** (por exemplo com `rust-embed`), gerando um executável autocontido (~10–15 MB).
2. **Lançador (`Iniciar-LotoFacil.ps1`):**
   - Atualmente procura o executável na pasta de build local (`%LOCALAPPDATA%\LotoFacil\build\target\release\`) e o arquivo `VERSION` na pasta do repositório.
   - **Ajuste necessário:** no pacote distribuído, apontar para o `.exe` localizado na própria pasta de instalação (ou permitir que o próprio executável abra o navegador e ofereça encerramento simples, por exemplo via ícone na bandeja do Windows).

## 2. Opções de Empacotamento para Windows

### Opção 1 — Pacote Portátil `.zip` (Mais rápida)

- **Como funciona:** descompactar uma pasta pronta (ex.: `C:\LotoFacil`) contendo `LotoFacil.exe` (com o frontend embutido ou pasta `web/` ao lado), um lançador simples (`Iniciar-LotoFacil.bat` ou atalho) e, opcionalmente, `Lotofácil.xlsx` para carga inicial.
- **Prós:** implementação simples; não exige privilégios de administrador; atualização trivial substituindo o executável.
- **Contras:** não cria atalhos no Menu Iniciar/Área de Trabalho nem entrada de desinstalação automaticamente.

### Opção 2 — Instalador Windows `.exe` com Inno Setup *(Recomendada)*

- **Como funciona:** gera um único instalador `LotoFacil-Setup-AAAA.MM.DD.exe` com assistente padrão do Windows (*Avançar → Concluir*), instalando por padrão em `%LOCALAPPDATA%\Programs\LotoFacil` (sem exigir permissão de administrador).
- **O que o instalador entrega:**
  - Atalhos automáticos no Menu Iniciar e (opcionalmente) na Área de Trabalho.
  - Entrada em *Aplicativos Instalados / Adicionar ou Remover Programas* no Windows.
  - Encerramento automático de instância anterior durante atualizações.
  - Preservação do banco `%LOCALAPPDATA%\LotoFacil\lotofacil.db` e dos backups durante atualizações ou desinstalação.
  - Geração automatizável via script local (`npm run package:win`) ou diretamente em *GitHub Actions / Releases*.
- **Contras:** continua abrindo a interface no navegador (Chrome/Edge) em `http://127.0.0.1:4780`.

### Opção 3 — Aplicativo Desktop Nativo com Tauri v2

- **Como funciona:** empacota o mesmo frontend React e o backend Rust dentro de uma janela nativa do Windows usando WebView2 (já presente no Windows 10/11), gerando instalador `.msi` ou `.exe` (NSIS).
- **Prós:** experiência 100% de aplicativo desktop nativo, sem janela de terminal, sem aba de navegador e sem depender da porta fixa `4780`.
- **Contras:** exige maior esforço inicial de adaptação (camada de janela, ciclo de vida do processo e integração Tauri).

## 3. Migração dos Dados (Histórico e Apostas) para Outro PC

1. No computador atual, abra a aba **Resultados** e clique em **Criar Backup Agora**.
2. Copie o arquivo `.db` gerado em `%LOCALAPPDATA%\LotoFacil\backups\`.
3. No computador de destino, salve esse arquivo como `%LOCALAPPDATA%\LotoFacil\lotofacil.db` (criando a pasta `LotoFacil` em `%LOCALAPPDATA%` se ainda não existir).
4. Ao iniciar o app no novo computador, todo o histórico oficial, premiações salvas, vigências de preços e apostas registradas estarão disponíveis imediatamente.

## 4. Pontos de Atenção no Windows de Destino

- **Windows Defender SmartScreen:** sem um certificado comercial de assinatura de código (*Code Signing*), o Windows pode exibir *"O Windows protegeu o computador"* na primeira execução no outro PC. Basta clicar em **Mais informações → Executar assim mesmo**.
- **Regra do OneDrive:** manter o banco SQLite sempre em `%LOCALAPPDATA%\LotoFacil\` (fora de pastas sincronizadas pelo OneDrive) para evitar corrupção por bloqueio de arquivo.

## 5. Sequência Recomendada de Implementação

1. Ajustar `backend/src/main.rs` para embutir `frontend/dist` no executável (ou resolver relativo a `current_exe()`) e buscar `Lotofácil.xlsx` opcional ao lado do binário. *(Implementado em 18/12/2026 com resolução de `web/` e `Lotofácil.xlsx` relativos a `current_exe()` e fallbacks de desenvolvimento).*
2. Criar script de empacotamento para gerar o **`.zip` portátil (Opção 1)** e, futuramente, o **instalador Inno Setup `.exe` (Opção 2)**.
3. Opcionalmente, publicar os instaladores automaticamente via workflow no GitHub Releases.

## 6. Como Gerar o Pacote Portátil `.zip` (Implementado)

Na raiz do projeto, após compilar o frontend e o backend em release:

```powershell
npm run version:audit
npm run build
npm run build:backend
npm run package:portable
```

O script [scripts/package-portable.mjs](../scripts/package-portable.mjs) cria a pasta `.local/dist/LotoFacil-Portatil/` (ignorada pelo Git) e gera o arquivo `.local/dist/LotoFacil-Portatil-AAAA-MM-DD.zip` contendo:

- `lotofacil-server.exe` (servidor HTTP + motor de análises, geração, simulações e SQLite embutido)
- `web/` (build de produção do frontend React/Vite)
- `VERSION` (revisão da auditoria)
- `Iniciar-LotoFacil.bat`, `Parar-LotoFacil.bat` e `Iniciar-LotoFacil.ps1` (lançador portátil sem caminhos hardcoded)
- `LEIA-ME.txt` (instruções de uso, SmartScreen, primeira importação oficial e local do SQLite)
- `Lotofácil.xlsx` (incluído automaticamente se existir em `Docs/Lotofácil.xlsx`)

> O banco pessoal `%LOCALAPPDATA%\LotoFacil\lotofacil.db` **nunca** é incluído no pacote portátil. No computador de destino, ele é criado automaticamente fora do OneDrive e o usuário pode importar os resultados oficiais diretamente na aba **Resultados** (**Importar Histórico Oficial**).

## 7. Script `Backup-LotoFacil.ps1` (Pacote Portátil e Backup Sob Demanda)

Para gerar o pacote portátil ou um backup completo para novo computador a qualquer momento sem lembrar dos comandos, utilize [Backup-LotoFacil.ps1](../Backup-LotoFacil.ps1):

- **Modo interativo:** `.\Backup-LotoFacil.ps1` abre um menu com 4 opções:
  1. **Pacote Portátil do App** (`.local\dist\LotoFacil-Portatil-AAAA-MM-DD.zip`, sem dados pessoais).
  2. **Pacote Completo para Novo PC** (`%LOCALAPPDATA%\LotoFacil\backups\LotoFacil-NovoPC-AAAA-MM-DD-HHMM.zip`, fora do OneDrive, com o app + `backup-dados\lotofacil.db` consistente via `VACUUM INTO` + `Restaurar-Dados.bat`).
  3. **Somente Backup do Banco SQLite** (`.db` consistente em `%LOCALAPPDATA%\LotoFacil\backups\`).
  4. **Recompilar App e gerar Pacote Portátil limpo**.
- **Parâmetros diretos:** `-SomenteApp`, `-ComBanco`, `-SomenteBanco`, `-Compilar`, `-AbrirPasta`.
