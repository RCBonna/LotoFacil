# Diagnóstico e Guia de Adaptação para Servidor Linux

Este documento apresenta o diagnóstico técnico completo do que precisa ser alterado no projeto **LotoFácil** para executá-lo em uma distribuição Linux (ex.: Ubuntu Server, Debian, Fedora, Arch ou Alpine/Container) atuando como servidor.

---

## 1. Resumo Executivo do Diagnóstico

O núcleo da aplicação (Rust/Axum/Tokio/SQLx/Calamine e React/TypeScript/Vite) já utiliza tecnologias multiplataforma. Além disso, no Linux **não existe o bloqueio do Smart App Control do Windows (erro 4551)**, o que significa que `cargo test` executa toda a suíte unitária nativa sem restrições.

Contudo, existem **7 acoplamentos específicos ao ambiente desktop Windows** no código-fonte, nos scripts e na configuração de rede que impedem ou limitam a execução imediata como servidor Linux.

| # | Componente / Arquivo | Situação Atual (Windows Desktop) | O que precisa mudar para Servidor Linux | Prioridade |
| --- | --- | --- | --- | --- |
| 1 | `backend/src/main.rs` (`data_directory`) | Exige `LOTOFACIL_DATA_DIR` ou `LOCALAPPDATA` (variável exclusiva do Windows). | Adicionar fallback padrão Linux (`XDG_DATA_HOME`, `~/.local/share/lotofacil` ou `/var/lib/lotofacil`). | **Alta (Bloqueante)** |
| 2 | `backend/src/main.rs` (`address`) | Bind fixo em `127.0.0.1:4780` (`Ipv4Addr::LOCALHOST`). | Permitir configurar host e porta via ambiente (`LOTOFACIL_HOST=0.0.0.0`, `LOTOFACIL_PORT=4780`). | **Alta (Modo Servidor)** |
| 3 | `backend/src/main.rs` (`frontend` e `workbook`) | Usa `env!("CARGO_MANIFEST_DIR")` (caminho fixado na máquina de compilação). | Ler `LOTOFACIL_STATIC_DIR` / `LOTOFACIL_SEED_FILE` ou resolver relativo ao executável (`current_exe()`). | **Alta (Deploy)** |
| 4 | `backend/Cargo.toml` (`reqwest`) | Usa feature `native-tls` (SChannel no Windows, OpenSSL dinâmico no Linux). | Migrar para `rustls-tls` (elimina dependência de `libssl-dev` e variações de OpenSSL entre distros) ou instalar `pkg-config libssl-dev ca-certificates`. | **Média/Alta** |
| 5 | `backend/src/main.rs` (Sinais UNIX) | Aguarda apenas `tokio::signal::ctrl_c()` (`SIGINT`). | Adicionar escuta a `SIGTERM` (`tokio::signal::unix::signal`), sinal padrão usado pelo `systemd` e pelo Docker para encerramento limpo do WAL. | **Média/Alta** |
| 6 | `backend/src/lib.rs` (Segurança de Rede) | Sem autenticação; valida apenas o header `x-lotofacil-client: local-ui`. | Expor via Reverse Proxy com HTTPS + autenticação (Caddy/Nginx) ou VPN (Tailscale/WireGuard), ou adicionar token/Basic Auth. | **Alta (Exposição)** |
| 7 | `tests/reference_*.py` e `Iniciar-LotoFacil.ps1` | Scripts Python usam `os.environ['LOCALAPPDATA']`, `.exe` e `subprocess.CREATE_NO_WINDOW`. Iniciador é PowerShell + WMI/CIM. | Tornar os scripts Python multiplataforma (`sys.platform`) e substituir o `.ps1` por unit `systemd` (`lotofacil.service`). | **Média** |

---

## 2. Diagnóstico Detalhado por Arquivo

### 2.1. Diretório de Dados (`backend/src/main.rs`, linhas 73–95)
- **Problema:** Quando `LOTOFACIL_DATA_DIR` não está definida, `data_directory()` busca `std::env::var_os("LOCALAPPDATA")`. No Linux essa variável não existe, abortando a inicialização.
- **Mudança necessária:**
  ```rust
  fn data_directory() -> Result<PathBuf, Box<dyn std::error::Error>> {
      let path = if let Some(directory) = std::env::var_os("LOTOFACIL_DATA_DIR") {
          PathBuf::from(directory)
      } else if let Some(local_app_data) = std::env::var_os("LOCALAPPDATA") {
          PathBuf::from(local_app_data).join("LotoFacil")
      } else if let Some(xdg_data) = std::env::var_os("XDG_DATA_HOME") {
          PathBuf::from(xdg_data).join("lotofacil")
      } else if let Some(home) = std::env::var_os("HOME") {
          PathBuf::from(home).join(".local/share/lotofacil")
      } else {
          PathBuf::from("/var/lib/lotofacil")
      };
      // ...
  ```

### 2.2. Endereço de Escuta / Bind (`backend/src/main.rs`, linha 15)
- **Problema:** `SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), 4780)` aceita conexões apenas da própria máquina (`127.0.0.1`).
  - Se o servidor Linux usar um proxy reverso local (Nginx/Caddy na mesma máquina), manter `127.0.0.1:4780` é o ideal e mais seguro.
  - Se o serviço rodar dentro de um container Docker ou for acessado diretamente pela rede local (LAN), ele **precisa** escutar em `0.0.0.0:4780` (ou no IP da interface).
- **Mudança necessária:**
  ```rust
  let host: IpAddr = std::env::var("LOTOFACIL_HOST")
      .ok()
      .and_then(|v| v.parse().ok())
      .unwrap_or(IpAddr::V4(Ipv4Addr::LOCALHOST));
  let port: u16 = std::env::var("LOTOFACIL_PORT")
      .ok()
      .and_then(|v| v.parse().ok())
      .unwrap_or(4780);
  let address = SocketAddr::new(host, port);
  ```

### 2.3. Caminhos de Assets e Planilha Inicial (`backend/src/main.rs`, linhas 16 e 51–54)
- **Problema:**
  - `PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../frontend/dist")` fixa em tempo de compilação o caminho onde o `cargo build` foi executado. Em um servidor Linux onde o binário fica em `/opt/lotofacil/lotofacil-server` e os assets em `/opt/lotofacil/frontend/dist`, o caminho de compilação pode não existir.
  - Linux possui sistema de arquivos *case-sensitive* (`Docs/Lotofácil.xlsx` difere de `docs/lotofacil.xlsx`).
- **Mudança necessária:**
  - Permitir `LOTOFACIL_FRONTEND_DIR` (com fallback para `./frontend/dist` relativo ao diretório de trabalho ou ao `current_exe()`, e por último `CARGO_MANIFEST_DIR`).
  - Permitir `LOTOFACIL_SEED_XLSX` para o arquivo XLSX inicial.

### 2.4. Encerramento Gracioso via `SIGTERM` no Linux (`backend/src/main.rs`, linhas 35–40)
- **Problema:** O código atual usa apenas `tokio::signal::ctrl_c()`, que captura `SIGINT`. No Linux, gerenciadores de serviço (`systemd stop`) e orquestradores (`docker stop`) enviam **`SIGTERM`**. Sem capturar `SIGTERM`, o processo é encerrado abruptamente sem fechar o pool SQLite (`storage.pool.close().await`), deixando arquivos `-wal` e `-shm` pendentes de checkpoint.
- **Mudança necessária:**
  ```rust
  async fn shutdown_signal() {
      let ctrl_c = async {
          let _ = tokio::signal::ctrl_c().await;
      };
      #[cfg(unix)]
      let terminate = async {
          if let Ok(mut signal) = tokio::signal::unix::signal(
              tokio::signal::unix::SignalKind::terminate(),
          ) {
              signal.recv().await;
          }
      };
      #[cfg(not(unix))]
      let terminate = std::future::pending::<()>();
      tokio::select! {
          _ = ctrl_c => {},
          _ = terminate => {},
      }
  }
  ```

### 2.5. Dependência TLS e Certificados da Caixa (`backend/Cargo.toml`, linha 17)
- **Problema:** `reqwest` está configurado com `features = ["json", "native-tls"]`.
  - No Linux, `native-tls` depende da biblioteca C `OpenSSL` (`libssl-dev` e `pkg-config` no build, `libssl3` e `ca-certificates` no runtime).
  - Recomenda-se fortemente trocar `native-tls` por `rustls-tls` (ou `rustls-tls-native-roots`) em `backend/Cargo.toml`:
    ```toml
    reqwest = { version = "0.12", default-features = false, features = ["json", "rustls-tls-native-roots"] }
    ```
  - Isso elimina a dependência de OpenSSL no build Linux, permite compilação estática (`x86_64-unknown-linux-musl`) e mantém o uso dos certificados raiz do sistema (`ca-certificates`).

### 2.6. Scripts de Teste e Automação (`scripts/runtime.mjs` e `tests/reference_*.py`)
- **`scripts/runtime.mjs`:** Já possui tratamento para Linux (`process.platform === 'win32' ? 'cargo.exe' : 'cargo'` e fallback `~/.cache/LotoFacil/build/target`). Porém, ao encerrar `cargo run` no Linux com `child.kill('SIGTERM')`, o processo filho `lotofacil-server` pode continuar rodando se não for encerrado o grupo de processos ou se o `cargo` não repassar o sinal a tempo.
- **`tests/reference_bets.py`, `tests/reference_dates.py` e `tests/reference_simulations.py`:**
  Possuem três incompatibilidades diretas com Linux:
  1. `ROOT = Path(os.environ['LOCALAPPDATA']) / 'LotoFacil'` → falha com `KeyError: 'LOCALAPPDATA'`.
  2. `exe = ROOT / 'build/target/release/lotofacil-server.exe'` → no Linux o binário não tem extensão `.exe`.
  3. `creationflags = subprocess.CREATE_NO_WINDOW` → atributo inexistente no Python para Linux (`AttributeError`).
  - **Correção nos scripts Python:**
    ```python
    IS_WIN = os.name == 'nt'
    ROOT = Path(os.environ.get('LOCALAPPDATA', Path.home() / '.cache')) / 'LotoFacil'
    EXE_NAME = 'lotofacil-server.exe' if IS_WIN else 'lotofacil-server'
    exe = Path(os.environ.get('CARGO_TARGET_DIR', ROOT / 'build/target')) / 'release' / EXE_NAME
    popen_kwargs = {'creationflags': subprocess.CREATE_NO_WINDOW} if IS_WIN else {}
    ```

### 2.7. Segurança e Concorrência como Servidor
- **Autenticação e HTTPS:** O app foi projetado para loopback sem login. Ao rodar como servidor Linux acessível na rede ou internet, **não exponha a porta 4780 diretamente sem proteção**:
  - **Opção A (Rede Local / Uso Pessoal Remoto):** Usar **Tailscale** ou **WireGuard** e fazer bind apenas no IP da VPN (`100.x.y.z:4780`), mantendo acesso criptografado e restrito aos seus dispositivos sem precisar alterar o código.
  - **Opção B (Reverse Proxy HTTPS):** Manter o backend em `127.0.0.1:4780` no Linux e colocar **Caddy** ou **Nginx** na frente com TLS e `basicauth`.
- **Estado em Memória (Single-User vs. Multi-User):**
  - Os módulos de importação, combinações, geração e simulações usam um único slot global em memória (`Mutex<Slot>`). Para uso pessoal como servidor (acessado pelo proprietário via computador/celular), isso funciona perfeitamente — inclusive permite iniciar uma simulação no desktop e acompanhar o progresso pelo celular. Se o servidor for compartilhado por múltiplos usuários simultâneos independentes, será necessário isolar os slots por sessão/usuário.

---

## 3. Passo a Passo para Implantar em uma Distro Linux (Ubuntu / Debian)

### 3.1. Pacotes do Sistema
```bash
sudo apt update
sudo apt install -y build-essential pkg-config libssl-dev ca-certificates tzdata curl git
```
*(Se migrar para `rustls-tls`, `libssl-dev` e `pkg-config` deixam de ser necessários).*

### 3.2. Instalar Rust e Node.js
```bash
# Rust (respeitará automaticamente o rust-toolchain.toml do projeto)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"

# Node.js 22+ (ex.: via fnm ou NodeSource)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

### 3.3. Compilação da Aplicação
```bash
git clone git@github.com:RCBonna/LotoFacil.git
cd LotoFacil

npm ci
npm run build
npm run build:backend
```
No Linux, o script `scripts/runtime.mjs` colocará o binário compilado em `~/.cache/LotoFacil/build/target/release/lotofacil-server` (ou no `CARGO_TARGET_DIR` definido).

### 3.4. Executar como Serviço do Sistema (`systemd`)
Crie o usuário e os diretórios de produção:
```bash
sudo useradd --system --home /var/lib/lotofacil --shell /usr/sbin/nologin lotofacil
sudo mkdir -p /opt/lotofacil/frontend /var/lib/lotofacil
sudo cp -r frontend/dist /opt/lotofacil/frontend/dist
sudo cp VERSION /opt/lotofacil/VERSION
sudo cp ~/.cache/LotoFacil/build/target/release/lotofacil-server /opt/lotofacil/lotofacil-server
sudo chown -R lotofacil:lotofacil /opt/lotofacil /var/lib/lotofacil
```

Arquivo `/etc/systemd/system/lotofacil.service`:
```ini
[Unit]
Description=Servidor LotoFácil (Análise e Simulação)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=lotofacil
Group=lotofacil
WorkingDirectory=/opt/lotofacil
Environment="LOTOFACIL_DATA_DIR=/var/lib/lotofacil"
Environment="LOTOFACIL_HOST=127.0.0.1"
Environment="LOTOFACIL_PORT=4780"
Environment="RUST_LOG=info"
Environment="TZ=America/Sao_Paulo"
ExecStart=/opt/lotofacil/lotofacil-server
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/var/lib/lotofacil

[Install]
WantedBy=multi-user.target
```

Ativação e comandos equivalentes ao `Iniciar-LotoFacil.ps1`:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now lotofacil
sudo systemctl status lotofacil
sudo journalctl -u lotofacil -f
```

### 3.5. Proxy Reverso com Caddy (HTTPS + Autenticação Básica)
Se quiser acessar de outros dispositivos na rede/internet com segurança, instale o Caddy (`sudo apt install caddy`) e configure `/etc/caddy/Caddyfile`:
```caddyfile
lotofacil.seudominio.local {
    basicauth * {
        usuario $2a$14$HASH_BCRYPT_GERADO_PELO_CADDY
    }
    reverse_proxy 127.0.0.1:4780
}
```
*(O frontend e a API já operam na mesma origem `/api`, portanto não há necessidade de configurar CORS).*

