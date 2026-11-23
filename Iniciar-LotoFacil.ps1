#requires -Version 5.1
<#
.SYNOPSIS
Gerencia o servico local do LotoFacil (menu interativo para iniciar, abrir no Chrome ou parar).
.EXAMPLE
.\Iniciar-LotoFacil.ps1
.EXAMPLE
.\Iniciar-LotoFacil.ps1 -Iniciar
.EXAMPLE
.\Iniciar-LotoFacil.ps1 -SemNavegador
.EXAMPLE
.\Iniciar-LotoFacil.ps1 -Parar
#>
[CmdletBinding()]
param(
    [string]$ProjectPath = '',
    [switch]$Iniciar,
    [switch]$SemNavegador,
    [switch]$Parar
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$port = if ($env:LOTOFACIL_PORT) { [int]$env:LOTOFACIL_PORT } else { 4780 }
$serviceUrl = "http://127.0.0.1:$port"

function Resolve-ProjectPath {
    param([string]$Requested)
    if ($Requested -and (Test-Path -LiteralPath (Join-Path $Requested 'VERSION'))) {
        return (Resolve-Path -LiteralPath $Requested).Path
    }
    if ($PSScriptRoot -and (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'VERSION'))) {
        return (Resolve-Path -LiteralPath $PSScriptRoot).Path
    }
    $fallback = "C:\Users\rcbon\OneDrive\Apps\LotoF$([char]0x00E1)cil"
    if (Test-Path -LiteralPath (Join-Path $fallback 'VERSION')) {
        return (Resolve-Path -LiteralPath $fallback).Path
    }
    throw "Projeto nao encontrado. Informe -ProjectPath apontando para a pasta do LotoFacil."
}

function Get-ServiceHealth {
    try {
        $health = Invoke-RestMethod -Uri "$serviceUrl/api/health" -TimeoutSec 1 -ErrorAction Stop
        if ($health.status -eq 'ok' -and $health.PSObject.Properties['review_version']) { return $health }
    } catch { }
    return $null
}

function Get-BinaryCandidates {
    $defaultRoot = Join-Path $env:LOCALAPPDATA 'LotoFacil'
    $codexRoot = Join-Path $env:LOCALAPPDATA 'Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\LotoFacil'
    $candidates = @()
    if ($env:CARGO_TARGET_DIR) { $candidates += Join-Path $env:CARGO_TARGET_DIR 'release\lotofacil-server.exe' }
    $candidates += Join-Path $defaultRoot 'build\target\release\lotofacil-server.exe'
    $candidates += Join-Path $codexRoot 'build\target\release\lotofacil-server.exe'
    return $candidates
}

function Open-InChrome {
    param([string]$Url)
    $chromeCandidates = @(
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
    ) | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) }
    $chrome = $chromeCandidates | Select-Object -First 1
    if ($chrome) {
        Start-Process -FilePath $chrome -ArgumentList $Url | Out-Null
    } else {
        Start-Process -FilePath $Url | Out-Null
    }
}

function Stop-LotoFacilService {
    $binaryCandidates = Get-BinaryCandidates
    $health = Get-ServiceHealth
    $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $listener) {
        Write-Output 'O servico ja esta parado.'
        return
    }
    if (-not $health) {
        throw "A porta $port esta ocupada por um servico nao reconhecido. Nenhum processo foi encerrado."
    }
    $serviceProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
    if (-not $serviceProcess -or -not $serviceProcess.ExecutablePath -or
        -not ($binaryCandidates | Where-Object { [string]::Equals($_, $serviceProcess.ExecutablePath, [StringComparison]::OrdinalIgnoreCase) })) {
        throw "O executavel na porta $port nao corresponde ao LotoFacil deste ambiente. Nenhum processo foi encerrado."
    }
    Stop-Process -Id $listener.OwningProcess -ErrorAction Stop
    Write-Output 'LotoFacil encerrado. Os resultados permanecem no SQLite.'
}

function Start-LotoFacilService {
    param(
        [string]$ResolvedProject,
        [bool]$OpenBrowser
    )
    $expectedVersion = (Get-Content -LiteralPath (Join-Path $ResolvedProject 'VERSION') -Raw -Encoding UTF8).Trim()
    $defaultRoot = Join-Path $env:LOCALAPPDATA 'LotoFacil'
    $codexRoot = Join-Path $env:LOCALAPPDATA 'Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\LotoFacil'
    $binaryCandidates = Get-BinaryCandidates
    $binaryPath = $binaryCandidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    $health = Get-ServiceHealth
    $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
    $startedProcess = $null

    try {
        if ($health) {
            if ($health.review_version -ne $expectedVersion) {
                throw "Ha outra revisao em execucao ($($health.review_version)). Encerre-a antes de iniciar $expectedVersion."
            }
            Write-Output "Servico ja iniciado. Versao: $expectedVersion"
        } else {
            if ($listener) { throw "A porta $port esta ocupada. Nenhum novo processo foi iniciado." }
            if (-not $binaryPath -or -not (Test-Path -LiteralPath (Join-Path $ResolvedProject 'frontend\dist\index.html'))) {
                throw 'Versao compilada nao encontrada. Na pasta do projeto, execute npm run build e npm run build:backend. Consulte Docs/INSTALACAO.md.'
            }
            $dataRoot = $env:LOTOFACIL_DATA_DIR
            if (-not $dataRoot) {
                $dataRoot = $defaultRoot
                if (-not (Test-Path -LiteralPath (Join-Path $defaultRoot 'lotofacil.db')) -and (Test-Path -LiteralPath (Join-Path $codexRoot 'lotofacil.db'))) {
                    $dataRoot = $codexRoot
                }
            }
            $logRoot = Join-Path $dataRoot 'logs'
            New-Item -ItemType Directory -Path $logRoot -Force | Out-Null
            $logStamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
            $stdoutPath = Join-Path $logRoot "servico-$logStamp.log"
            $stderrPath = Join-Path $logRoot "servico-$logStamp.err.log"
            $previousDataRoot = $env:LOTOFACIL_DATA_DIR
            try {
                $env:LOTOFACIL_DATA_DIR = $dataRoot
                $startedProcess = Start-Process -FilePath $binaryPath -WorkingDirectory $ResolvedProject -WindowStyle Hidden -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath -PassThru
            } finally {
                $env:LOTOFACIL_DATA_DIR = $previousDataRoot
            }
            $watch = [Diagnostics.Stopwatch]::StartNew()
            do {
                Start-Sleep -Milliseconds 250
                $health = Get-ServiceHealth
                if ($health) { break }
                if ($startedProcess.HasExited) { throw "O servico encerrou durante a inicializacao. Veja $stderrPath" }
            } while ($watch.Elapsed.TotalSeconds -lt 20)
            if (-not $health) { throw "O servico nao ficou pronto em 20 segundos. Veja $stderrPath" }
            if ($health.review_version -ne $expectedVersion) {
                throw 'O executavel esta desatualizado. Recompile frontend/backend e inicie novamente.'
            }
            Write-Output "LotoFacil iniciado. Versao: $expectedVersion"
            Write-Output "Logs: $logRoot"
        }
        Write-Output $serviceUrl
        if ($OpenBrowser) { Open-InChrome -Url $serviceUrl }
    } catch {
        if ($startedProcess -and -not $startedProcess.HasExited) {
            Stop-Process -Id $startedProcess.Id -ErrorAction SilentlyContinue
        }
        throw
    }
}

try {
    $resolvedProject = Resolve-ProjectPath -Requested $ProjectPath

    if ($Parar) {
        Stop-LotoFacilService
        exit 0
    }

    if ($Iniciar -or $SemNavegador) {
        Start-LotoFacilService -ResolvedProject $resolvedProject -OpenBrowser (-not $SemNavegador)
        exit 0
    }

    # Modo menu interativo (quando executado diretamente sem parametros de acao)
    while ($true) {
        Clear-Host
        $health = Get-ServiceHealth
        $statusText = if ($health) { "ATIVO (Versao: $($health.review_version))" } else { 'PARADO' }
        Write-Host '=============================================' -ForegroundColor Cyan
        Write-Host '       LotoFacil - Controle do Servico       ' -ForegroundColor Cyan
        Write-Host '=============================================' -ForegroundColor Cyan
        Write-Host "  Status:   $statusText" -ForegroundColor $(if ($health) { 'Green' } else { 'Yellow' })
        Write-Host "  Endereco: $serviceUrl"
        Write-Host '---------------------------------------------'
        Write-Host '  [1] Iniciar servico e abrir no Chrome'
        Write-Host '  [2] Abrir no Chrome'
        Write-Host '  [3] Parar servico (baixar)'
        Write-Host '  [0] Sair'
        Write-Host '============================================='
        $choice = (Read-Host 'Escolha uma opcao').Trim()
        Write-Host ''
        try {
            switch ($choice) {
                '1' {
                    Start-LotoFacilService -ResolvedProject $resolvedProject -OpenBrowser $true
                    Read-Host 'Pressione Enter para voltar ao menu' | Out-Null
                }
                '2' {
                    if (-not (Get-ServiceHealth)) {
                        Write-Host 'Servico parado. Iniciando antes de abrir no Chrome...' -ForegroundColor Yellow
                        Start-LotoFacilService -ResolvedProject $resolvedProject -OpenBrowser $true
                    } else {
                        Open-InChrome -Url $serviceUrl
                        Write-Host "Abrindo $serviceUrl no Chrome..." -ForegroundColor Green
                    }
                    Read-Host 'Pressione Enter para voltar ao menu' | Out-Null
                }
                '3' {
                    Stop-LotoFacilService
                    Read-Host 'Pressione Enter para voltar ao menu' | Out-Null
                }
                '0' {
                    exit 0
                }
                default {
                    Write-Host 'Opcao invalida. Escolha 1, 2, 3 ou 0.' -ForegroundColor Yellow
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
