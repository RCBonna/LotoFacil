import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const versionPath = path.join(root, 'VERSION');
const frontendDistDir = path.join(root, 'frontend', 'dist');
const frontendIndex = path.join(frontendDistDir, 'index.html');
const targetDir = process.env.CARGO_TARGET_DIR
  ? path.resolve(process.env.CARGO_TARGET_DIR)
  : path.join(
      process.env.LOCALAPPDATA || path.join(root, '.local'),
      'LotoFacil',
      'build',
      'target'
    );
const serverBinary = path.join(targetDir, 'release', 'lotofacil-server.exe');

if (!fs.existsSync(versionPath)) {
  console.error('Arquivo VERSION não encontrado na raiz do projeto.');
  process.exit(1);
}
if (!fs.existsSync(frontendIndex) || !fs.existsSync(serverBinary)) {
  console.error('Build de produção ausente. Execute antes: npm run build e npm run build:backend');
  console.error(`Esperado frontend: ${frontendIndex}`);
  console.error(`Esperado backend:  ${serverBinary}`);
  process.exit(1);
}

const rawVersion = fs.readFileSync(versionPath, 'utf8').trim();
const dateMatch = rawVersion.match(/(\d{4})\.(\d{2})\.(\d{2})/);
const dateStamp = dateMatch
  ? `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`
  : new Date().toISOString().slice(0, 10);

const distRoot = path.join(root, '.local', 'dist');
const packageDir = path.join(distRoot, 'LotoFacil-Portatil');
const zipPath = path.join(distRoot, `LotoFacil-Portatil-${dateStamp}.zip`);

fs.rmSync(packageDir, { recursive: true, force: true });
fs.rmSync(zipPath, { force: true });
fs.mkdirSync(packageDir, { recursive: true });

fs.copyFileSync(serverBinary, path.join(packageDir, 'lotofacil-server.exe'));
fs.copyFileSync(versionPath, path.join(packageDir, 'VERSION'));
fs.cpSync(frontendDistDir, path.join(packageDir, 'web'), { recursive: true });

const optionalWorkbook = path.join(root, 'Docs', 'Lotofácil.xlsx');
if (fs.existsSync(optionalWorkbook)) {
  fs.copyFileSync(optionalWorkbook, path.join(packageDir, 'Lotofácil.xlsx'));
}

const toCrlf = (text) => text.replace(/\r?\n/g, '\r\n');

const portablePs1 = `#requires -Version 5.1
<#
.SYNOPSIS
Gerencia o servico local portatil do LotoFacil.
.EXAMPLE
.\\Iniciar-LotoFacil.ps1 -Iniciar
.EXAMPLE
.\\Iniciar-LotoFacil.ps1 -SemNavegador
.EXAMPLE
.\\Iniciar-LotoFacil.ps1 -Parar
#>
[CmdletBinding()]
param(
    [switch]$Iniciar,
    [switch]$SemNavegador,
    [switch]$Parar
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$appRoot = if ($PSScriptRoot) { (Resolve-Path -LiteralPath $PSScriptRoot).Path } else { (Get-Location).Path }
$binaryPath = Join-Path $appRoot 'lotofacil-server.exe'
$webIndexPath = Join-Path $appRoot 'web\\index.html'
$versionFile = Join-Path $appRoot 'VERSION'
$port = if ($env:LOTOFACIL_PORT) { [int]$env:LOTOFACIL_PORT } else { 4780 }
$serviceUrl = "http://127.0.0.1:$port"

function Get-ServiceHealth {
    try {
        $health = Invoke-RestMethod -Uri "$serviceUrl/api/health" -TimeoutSec 1 -ErrorAction Stop
        if ($health.status -eq 'ok' -and $health.PSObject.Properties['review_version']) { return $health }
    } catch { }
    return $null
}

function Open-Browser {
    param([string]$Url)
    $candidates = @(
        (Join-Path $env:ProgramFiles 'Google\\Chrome\\Application\\chrome.exe'),
        (Join-Path \${env:ProgramFiles(x86)} 'Google\\Chrome\\Application\\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\\Chrome\\Application\\chrome.exe'),
        (Join-Path $env:ProgramFiles 'Microsoft\\Edge\\Application\\msedge.exe'),
        (Join-Path \${env:ProgramFiles(x86)} 'Microsoft\\Edge\\Application\\msedge.exe')
    ) | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) }
    $browser = $candidates | Select-Object -First 1
    if ($browser) {
        Start-Process -FilePath $browser -ArgumentList $Url | Out-Null
    } else {
        Start-Process -FilePath $Url | Out-Null
    }
}

function Stop-LotoFacilService {
    $health = Get-ServiceHealth
    $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $listener) {
        Write-Output 'O servico ja esta parado.'
        return
    }
    if (-not $health) {
        throw "A porta $port esta ocupada por outro servico. Nenhum processo foi encerrado."
    }
    $serviceProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
    if (-not $serviceProcess -or -not $serviceProcess.ExecutablePath -or
        -not [string]::Equals($binaryPath, $serviceProcess.ExecutablePath, [StringComparison]::OrdinalIgnoreCase)) {
        throw "O processo na porta $port nao corresponde ao executavel desta pasta ($binaryPath). Nenhum processo foi encerrado."
    }
    Stop-Process -Id $listener.OwningProcess -ErrorAction Stop
    Write-Output 'LotoFacil encerrado. Os resultados e apostas permanecem salvos no SQLite.'
}

function Start-LotoFacilService {
    param([bool]$OpenBrowserWindow)

    if (-not (Test-Path -LiteralPath $binaryPath -PathType Leaf)) {
        throw "Executavel nao encontrado: $binaryPath"
    }
    if (-not (Test-Path -LiteralPath $webIndexPath -PathType Leaf)) {
        throw "Arquivos da interface nao encontrados em: $(Join-Path $appRoot 'web')"
    }

    $expectedVersion = if (Test-Path -LiteralPath $versionFile -PathType Leaf) {
        (Get-Content -LiteralPath $versionFile -Raw -Encoding UTF8).Trim()
    } else {
        ''
    }

    $health = Get-ServiceHealth
    $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
    $startedProcess = $null

    try {
        if ($health) {
            if ($expectedVersion -and $health.review_version -ne $expectedVersion) {
                throw "Ha outra versao em execucao ($($health.review_version)). Execute Parar-LotoFacil.bat antes de iniciar $expectedVersion."
            }
            Write-Output "Servico ja iniciado. Versao: $($health.review_version)"
        } else {
            if ($listener) { throw "A porta $port esta ocupada por outro programa." }
            $dataRoot = if ($env:LOTOFACIL_DATA_DIR) { $env:LOTOFACIL_DATA_DIR } else { Join-Path $env:LOCALAPPDATA 'LotoFacil' }
            $logRoot = Join-Path $dataRoot 'logs'
            New-Item -ItemType Directory -Path $logRoot -Force | Out-Null
            $logStamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
            $stdoutPath = Join-Path $logRoot "servico-$logStamp.log"
            $stderrPath = Join-Path $logRoot "servico-$logStamp.err.log"

            $startedProcess = Start-Process -FilePath $binaryPath -WorkingDirectory $appRoot -WindowStyle Hidden -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath -PassThru
            $watch = [Diagnostics.Stopwatch]::StartNew()
            do {
                Start-Sleep -Milliseconds 250
                $health = Get-ServiceHealth
                if ($health) { break }
                if ($startedProcess.HasExited) { throw "O servico encerrou durante a inicializacao. Veja $stderrPath" }
            } while ($watch.Elapsed.TotalSeconds -lt 20)
            if (-not $health) { throw "O servico nao ficou pronto em 20 segundos. Veja $stderrPath" }
            Write-Output "LotoFacil iniciado. Versao: $($health.review_version)"
            Write-Output "Banco SQLite: $(Join-Path $dataRoot 'lotofacil.db')"
            Write-Output "Logs: $logRoot"
        }
        Write-Output $serviceUrl
        if ($OpenBrowserWindow) { Open-Browser -Url $serviceUrl }
    } catch {
        if ($startedProcess -and -not $startedProcess.HasExited) {
            Stop-Process -Id $startedProcess.Id -ErrorAction SilentlyContinue
        }
        throw
    }
}

try {
    if ($Parar) {
        Stop-LotoFacilService
        exit 0
    }
    if ($Iniciar -or $SemNavegador) {
        Start-LotoFacilService -OpenBrowserWindow (-not $SemNavegador)
        exit 0
    }

    while ($true) {
        Clear-Host
        $health = Get-ServiceHealth
        $statusText = if ($health) { "ATIVO (Versao: $($health.review_version))" } else { 'PARADO' }
        Write-Host '=============================================' -ForegroundColor Cyan
        Write-Host '       LotoFacil - Versao Portatil           ' -ForegroundColor Cyan
        Write-Host '=============================================' -ForegroundColor Cyan
        Write-Host "  Status:   $statusText" -ForegroundColor $(if ($health) { 'Green' } else { 'Yellow' })
        Write-Host "  Endereco: $serviceUrl"
        Write-Host '---------------------------------------------'
        Write-Host '  [1] Iniciar servico e abrir no navegador'
        Write-Host '  [2] Abrir no navegador'
        Write-Host '  [3] Parar servico'
        Write-Host '  [0] Sair'
        Write-Host '============================================='
        $choice = (Read-Host 'Escolha uma opcao').Trim()
        Write-Host ''
        try {
            switch ($choice) {
                '1' {
                    Start-LotoFacilService -OpenBrowserWindow $true
                    Read-Host 'Pressione Enter para voltar ao menu' | Out-Null
                }
                '2' {
                    if (-not (Get-ServiceHealth)) {
                        Start-LotoFacilService -OpenBrowserWindow $true
                    } else {
                        Open-Browser -Url $serviceUrl
                    }
                    Read-Host 'Pressione Enter para voltar ao menu' | Out-Null
                }
                '3' {
                    Stop-LotoFacilService
                    Read-Host 'Pressione Enter para voltar ao menu' | Out-Null
                }
                '0' { exit 0 }
                default {
                    Write-Host 'Opcao invalida.' -ForegroundColor Yellow
                    Start-Sleep -Seconds 1
                }
            }
        } catch {
            Write-Host "Erro: $_" -ForegroundColor Red
            Read-Host 'Pressione Enter para voltar ao menu' | Out-Null
        }
    }
} catch {
    Write-Error $_ -ErrorAction Continue
    if (-not ($Parar -or $Iniciar -or $SemNavegador)) {
        Read-Host 'Pressione Enter para fechar' | Out-Null
    }
    exit 1
}
`;

const startBat = `@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Iniciar-LotoFacil.ps1" -Iniciar
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Nao foi possivel iniciar o LotoFacil. Verifique as mensagens acima.
    pause
    exit /b %ERRORLEVEL%
)
`;

const stopBat = `@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Iniciar-LotoFacil.ps1" -Parar
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Nao foi possivel parar o LotoFacil. Verifique as mensagens acima.
    pause
    exit /b %ERRORLEVEL%
)
timeout /t 2 >nul
`;

const readmeTxt = `LotoFácil - Pacote Portátil para Windows (Versão ${rawVersion})
================================================================

1. COMO INSTALAR E EXECUTAR
   - Extraia todo o conteúdo do arquivo .zip para uma pasta no seu computador
     (por exemplo: C:\\Programas\\LotoFacil).
   - Evite extrair dentro de pastas sincronizadas pelo OneDrive se não quiser
     sincronizar os arquivos do programa.
   - Dê um duplo clique em: Iniciar-LotoFacil.bat
   - O navegador abrirá automaticamente em: http://127.0.0.1:4780

2. AVISO DO WINDOWS DEFENDER SMARTSCREEN
   - Como este aplicativo não possui assinatura digital comercial, o Windows
     pode exibir o alerta "O Windows protegeu o computador".
   - Para executar: clique em "Mais informações" e depois em "Executar assim mesmo".

3. PRIMEIRA EXECUÇÃO (IMPORTAÇÃO DOS RESULTADOS)
   - Este pacote portátil não inclui apostas nem dados pessoais do autor.
   - Ao abrir o aplicativo pela primeira vez, acesse a aba "Resultados" e
     clique em "Importar Histórico Oficial" para baixar e atualizar os
     concursos oficiais da Caixa Econômica Federal diretamente no banco local.
   - Observação: é necessária conexão com a internet para buscar os concursos
     na API oficial da Caixa; após importados, todas as análises funcionam
     localmente.

4. COMO ENCERRAR O SERVIÇO
   - Fechar a aba do navegador não encerra o servidor em segundo plano.
   - Para encerrar o serviço com segurança, dê um duplo clique em:
     Parar-LotoFacil.bat

5. ONDE SEUS DADOS FICAM SALVOS
   - Seus concursos, estratégias salvas, simulações e apostas ficam salvos em:
     %LOCALAPPDATA%\\LotoFacil\\lotofacil.db
   - Os logs de execução ficam em:
     %LOCALAPPDATA%\\LotoFacil\\logs
   - Nenhum dado é enviado para terceiros.
`;

fs.writeFileSync(
  path.join(packageDir, 'Iniciar-LotoFacil.ps1'),
  `\uFEFF${toCrlf(portablePs1)}`,
  'utf8'
);
fs.writeFileSync(path.join(packageDir, 'Iniciar-LotoFacil.bat'), toCrlf(startBat), 'utf8');
fs.writeFileSync(path.join(packageDir, 'Parar-LotoFacil.bat'), toCrlf(stopBat), 'utf8');
fs.writeFileSync(path.join(packageDir, 'LEIA-ME.txt'), `\uFEFF${toCrlf(readmeTxt)}`, 'utf8');

execFileSync(
  'powershell.exe',
  [
    '-NoProfile',
    '-Command',
    `Compress-Archive -LiteralPath '${packageDir.replace(/'/g, "''")}' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`,
  ],
  { stdio: 'inherit' }
);

const countFiles = (dir) => {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      total += countFiles(path.join(dir, entry.name));
    } else {
      total += 1;
    }
  }
  return total;
};

const fileCount = countFiles(packageDir);
const zipSizeMb = (fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2);
console.log(`Pacote portátil gerado com sucesso:`);
console.log(`  Pasta:    ${packageDir}`);
console.log(`  ZIP:      ${zipPath}`);
console.log(`  Arquivos: ${fileCount}`);
console.log(`  Tamanho:  ${zipSizeMb} MB`);
console.log(`  Versão:   ${rawVersion}`);
