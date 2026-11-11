#requires -Version 5.1
<#
.SYNOPSIS
Inicia o LotoFacil local. Pode ser copiado para a Area de Trabalho.
.EXAMPLE
.\Iniciar-LotoFacil.ps1
.EXAMPLE
.\Iniciar-LotoFacil.ps1 -Parar
#>
[CmdletBinding()]
param(
    [string]$ProjectPath = 'C:\Users\rcbon\OneDrive\Apps\LotoFácil',
    [switch]$SemNavegador,
    [switch]$Parar
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$port = if ($env:LOTOFACIL_PORT) { [int]$env:LOTOFACIL_PORT } else { 4780 }
$serviceUrl = "http://127.0.0.1:$port"
$startedProcess = $null

function Get-ServiceHealth {
    try {
        $health = Invoke-RestMethod -Uri "$serviceUrl/api/health" -TimeoutSec 1 -ErrorAction Stop
        if ($health.status -eq 'ok' -and $health.PSObject.Properties['review_version']) { return $health }
    } catch { }
    return $null
}

try {
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectPath 'VERSION'))) {
        throw "Projeto nao encontrado em '$ProjectPath'. Informe -ProjectPath com a pasta correta."
    }
    $ProjectPath = (Resolve-Path -LiteralPath $ProjectPath).Path
    $expectedVersion = (Get-Content -LiteralPath (Join-Path $ProjectPath 'VERSION') -Raw -Encoding UTF8).Trim()
    $defaultRoot = Join-Path $env:LOCALAPPDATA 'LotoFacil'
    $codexRoot = Join-Path $env:LOCALAPPDATA 'Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\LotoFacil'
    $binaryCandidates = @()
    if ($env:CARGO_TARGET_DIR) { $binaryCandidates += Join-Path $env:CARGO_TARGET_DIR 'release\lotofacil-server.exe' }
    $binaryCandidates += Join-Path $defaultRoot 'build\target\release\lotofacil-server.exe'
    $binaryCandidates += Join-Path $codexRoot 'build\target\release\lotofacil-server.exe'
    $binaryPath = $binaryCandidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    $health = Get-ServiceHealth
    $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1

    if ($Parar) {
        if (-not $listener) { Write-Output 'O servico ja esta parado.'; exit 0 }
        if (-not $health) { throw "A porta $port esta ocupada por um servico nao reconhecido. Nenhum processo foi encerrado." }
        $serviceProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
        if (-not $serviceProcess -or -not $serviceProcess.ExecutablePath -or
            -not ($binaryCandidates | Where-Object { [string]::Equals($_, $serviceProcess.ExecutablePath, [StringComparison]::OrdinalIgnoreCase) })) {
            throw "O executavel na porta $port nao corresponde ao LotoFacil deste ambiente. Nenhum processo foi encerrado."
        }
        Stop-Process -Id $listener.OwningProcess -ErrorAction Stop
        Write-Output 'LotoFacil encerrado. Os resultados permanecem no SQLite.'
        exit 0
    }

    if ($health) {
        if ($health.review_version -ne $expectedVersion) { throw "Ha outra revisao em execucao ($($health.review_version)). Encerre-a antes de iniciar $expectedVersion." }
        Write-Output "Servico ja iniciado. Versao: $expectedVersion"
    } else {
        if ($listener) { throw "A porta $port esta ocupada. Nenhum novo processo foi iniciado." }
        if (-not $binaryPath -or -not (Test-Path -LiteralPath (Join-Path $ProjectPath 'frontend\dist\index.html'))) {
            throw 'Versao compilada nao encontrada. Na pasta do projeto, execute npm run build e npm run build:backend. Consulte Docs/INSTALACAO.md.'
        }
        $dataRoot = $env:LOTOFACIL_DATA_DIR
        if (-not $dataRoot) {
            $dataRoot = $defaultRoot
            # Fora do Codex, o Windows pode expor os dados anteriores no cache do aplicativo.
            if (-not (Test-Path -LiteralPath (Join-Path $defaultRoot 'lotofacil.db')) -and (Test-Path -LiteralPath (Join-Path $codexRoot 'lotofacil.db'))) { $dataRoot = $codexRoot }
        }
        $logRoot = Join-Path $dataRoot 'logs'
        New-Item -ItemType Directory -Path $logRoot -Force | Out-Null
        $logStamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
        $stdoutPath = Join-Path $logRoot "servico-$logStamp.log"
        $stderrPath = Join-Path $logRoot "servico-$logStamp.err.log"
        $previousDataRoot = $env:LOTOFACIL_DATA_DIR
        try {
            $env:LOTOFACIL_DATA_DIR = $dataRoot
            $startedProcess = Start-Process -FilePath $binaryPath -WorkingDirectory $ProjectPath -WindowStyle Hidden -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath -PassThru
        } finally { $env:LOTOFACIL_DATA_DIR = $previousDataRoot }
        $watch = [Diagnostics.Stopwatch]::StartNew()
        do {
            Start-Sleep -Milliseconds 250
            $health = Get-ServiceHealth
            if ($health) { break }
            if ($startedProcess.HasExited) { throw "O servico encerrou durante a inicializacao. Veja $stderrPath" }
        } while ($watch.Elapsed.TotalSeconds -lt 20)
        if (-not $health) { throw "O servico nao ficou pronto em 20 segundos. Veja $stderrPath" }
        if ($health.review_version -ne $expectedVersion) { throw 'O executavel esta desatualizado. Recompile frontend/backend e inicie novamente.' }
        Write-Output "LotoFacil iniciado. Versao: $expectedVersion"
        Write-Output "Logs: $logRoot"
    }
    Write-Output $serviceUrl
    if (-not $SemNavegador) { Start-Process -FilePath $serviceUrl }
} catch {
    if ($startedProcess -and -not $startedProcess.HasExited) { Stop-Process -Id $startedProcess.Id -ErrorAction SilentlyContinue }
    Write-Error $_ -ErrorAction Continue
    exit 1
}
