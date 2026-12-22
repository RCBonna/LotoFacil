#requires -Version 5.1
<#
.SYNOPSIS
Gera pacotes portateis (.zip) e backups consistentes do banco SQLite do LotoFacil.
.EXAMPLE
.\Backup-LotoFacil.ps1
.EXAMPLE
.\Backup-LotoFacil.ps1 -SomenteApp
.EXAMPLE
.\Backup-LotoFacil.ps1 -ComBanco
.EXAMPLE
.\Backup-LotoFacil.ps1 -SomenteBanco
.EXAMPLE
.\Backup-LotoFacil.ps1 -Compilar -ComBanco -AbrirPasta
#>
[CmdletBinding()]
param(
    [string]$ProjectPath = '',
    [switch]$SomenteApp,
    [switch]$ComBanco,
    [switch]$SomenteBanco,
    [switch]$Compilar,
    [switch]$AbrirPasta
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$port = if ($env:LOTOFACIL_PORT) { [int]$env:LOTOFACIL_PORT } else { 4780 }
$serviceUrl = "http://127.0.0.1:$port"

function Resolve-ProjectPath {
    param([string]$Requested)
    if ($Requested -and (Test-Path -LiteralPath (Join-Path $Requested 'package.json'))) {
        return (Resolve-Path -LiteralPath $Requested).Path
    }
    if ($PSScriptRoot -and (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'package.json'))) {
        return (Resolve-Path -LiteralPath $PSScriptRoot).Path
    }
    $fallback = "C:\Users\rcbon\OneDrive\Apps\LotoF$([char]0x00E1)cil"
    if (Test-Path -LiteralPath (Join-Path $fallback 'package.json')) {
        return (Resolve-Path -LiteralPath $fallback).Path
    }
    throw 'Pasta do projeto LotoFacil nao encontrada. Informe -ProjectPath.'
}

function Resolve-DataRoot {
    if ($env:LOTOFACIL_DATA_DIR) { return $env:LOTOFACIL_DATA_DIR }
    $defaultRoot = Join-Path $env:LOCALAPPDATA 'LotoFacil'
    $codexRoot = Join-Path $env:LOCALAPPDATA 'Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\LotoFacil'
    if (-not (Test-Path -LiteralPath (Join-Path $defaultRoot 'lotofacil.db')) -and (Test-Path -LiteralPath (Join-Path $codexRoot 'lotofacil.db'))) {
        return $codexRoot
    }
    return $defaultRoot
}

function Get-ServiceHealth {
    try {
        $health = Invoke-RestMethod -Uri "$serviceUrl/api/health" -TimeoutSec 2 -ErrorAction Stop
        if ($health.status -eq 'ok') { return $health }
    } catch { }
    return $null
}

function Invoke-BuildApp {
    param([string]$Root)
    Write-Host 'Parando servico local para recompilar...'
    Get-Process -Name 'lotofacil-server' -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Sleep -Milliseconds 400

    Push-Location $Root
    try {
        & npm run build | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar o frontend (npm run build).' }
        & npm run build:backend | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar o backend (npm run build:backend).' }
    } finally {
        Pop-Location
    }
}

function Invoke-PortableAppPackage {
    param([string]$Root)
    Push-Location $Root
    try {
        & node scripts/package-portable.mjs | Out-Host
        if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o pacote portatil (scripts/package-portable.mjs).' }
    } finally {
        Pop-Location
    }
    $version = (Get-Content -LiteralPath (Join-Path $Root 'VERSION') -Raw -Encoding UTF8).Trim()
    $dateStamp = if ($version -match '(\d{4})\.(\d{2})\.(\d{2})') {
        "$($Matches[1])-$($Matches[2])-$($Matches[3])"
    } else {
        (Get-Date -Format 'yyyy-MM-dd')
    }
    $zipPath = Join-Path $Root ".local\dist\LotoFacil-Portatil-$dateStamp.zip"
    if (-not (Test-Path -LiteralPath $zipPath -PathType Leaf)) {
        throw "Arquivo esperado nao encontrado: $zipPath"
    }
    return $zipPath
}

function Invoke-DatabaseBackup {
    $dataRoot = Resolve-DataRoot
    $backupDir = Join-Path $dataRoot 'backups'
    New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

    $health = Get-ServiceHealth
    if ($health) {
        $headers = @{ 'x-lotofacil-client' = 'local-ui' }
        $info = Invoke-RestMethod -Uri "$serviceUrl/api/backups" -Method Post -Headers $headers -TimeoutSec 30 -ErrorAction Stop
        $fullPath = Join-Path $backupDir $info.filename
        if (Test-Path -LiteralPath $fullPath -PathType Leaf) {
            $sizeMb = [Math]::Round($info.bytes / 1MB, 2)
            Write-Host "Backup SQLite consistente criado: $fullPath ($sizeMb MB)"
            Write-Host "Concursos: $($info.total_results) | Apostas: $($info.total_bets)"
            return [PSCustomObject]@{
                Path         = $fullPath
                TotalResults = $info.total_results
                TotalBets    = $info.total_bets
            }
        }
        Write-Warning "Backup criado pela API ($($info.filename)), mas fora de $backupDir. Usando banco local de $dataRoot."
    }

    $dbPath = Join-Path $dataRoot 'lotofacil.db'
    if (-not (Test-Path -LiteralPath $dbPath -PathType Leaf)) {
        throw "Banco SQLite nao encontrado em $dbPath"
    }
    $walPath = "$dbPath-wal"
    if ((Test-Path -LiteralPath $walPath -PathType Leaf) -and ((Get-Item -LiteralPath $walPath).Length -gt 0)) {
        throw "O arquivo WAL ($walPath) possui dados pendentes enquanto o servico parece parado. Inicie o servico antes de fazer o backup para garantir integridade."
    }
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $destPath = Join-Path $backupDir "backup-offline-$stamp.db"
    Copy-Item -LiteralPath $dbPath -Destination $destPath -Force
    $sizeMb = [Math]::Round((Get-Item -LiteralPath $destPath).Length / 1MB, 2)
    Write-Host "Backup SQLite offline copiado: $destPath ($sizeMb MB)"
    return [PSCustomObject]@{
        Path         = $destPath
        TotalResults = $null
        TotalBets    = $null
    }
}

function New-FullNewPcPackage {
    param([string]$Root)
    $null = Invoke-PortableAppPackage -Root $Root
    $stagingSrc = Join-Path $Root '.local\dist\LotoFacil-Portatil'
    $dbBackup = Invoke-DatabaseBackup

    $dataRoot = Resolve-DataRoot
    $backupDir = Join-Path $dataRoot 'backups'
    $stamp = Get-Date -Format 'yyyy-MM-dd-HHmm'
    $stagingRoot = Join-Path $backupDir "_staging_$stamp"
    $packageDir = Join-Path $stagingRoot 'LotoFacil-Portatil'
    $zipPath = Join-Path $backupDir "LotoFacil-NovoPC-$stamp.zip"

    try {
        New-Item -ItemType Directory -Path $packageDir -Force | Out-Null
        Copy-Item -Path (Join-Path $stagingSrc '*') -Destination $packageDir -Recurse -Force

        $dbStageDir = Join-Path $packageDir 'backup-dados'
        New-Item -ItemType Directory -Path $dbStageDir -Force | Out-Null
        Copy-Item -LiteralPath $dbBackup.Path -Destination (Join-Path $dbStageDir 'lotofacil.db') -Force

        $restoreBat = @"
@echo off
setlocal
set "DEST_DIR=%LOCALAPPDATA%\LotoFacil"
set "SRC_DB=%~dp0backup-dados\lotofacil.db"

if not exist "%SRC_DB%" (
    echo Arquivo de backup nao encontrado: "%SRC_DB%"
    pause
    exit /b 1
)

if not exist "%DEST_DIR%" mkdir "%DEST_DIR%"

if exist "%DEST_DIR%\lotofacil.db" (
    set "BKP_NAME=lotofacil-antes-restauracao-%DATE:~-4%%DATE:~3,2%%DATE:~0,2%-%TIME:~0,2%%TIME:~3,2%.db"
    set "BKP_NAME=%BKP_NAME: =0%"
    copy /y "%DEST_DIR%\lotofacil.db" "%DEST_DIR%\%BKP_NAME%" >nul
    echo Backup de seguranca salvo em "%DEST_DIR%\%BKP_NAME%"
)

copy /y "%SRC_DB%" "%DEST_DIR%\lotofacil.db" >nul
if %ERRORLEVEL% NEQ 0 (
    echo Falha ao copiar o banco SQLite para "%DEST_DIR%".
    pause
    exit /b 1
)

echo.
echo Dados restaurados com sucesso em: "%DEST_DIR%\lotofacil.db"
echo Agora execute Iniciar-LotoFacil.bat para abrir o LotoFacil.
pause
"@
        [System.IO.File]::WriteAllText((Join-Path $packageDir 'Restaurar-Dados.bat'), ($restoreBat -replace "`r?`n", "`r`n"), [System.Text.Encoding]::ASCII)

        Compress-Archive -LiteralPath $packageDir -DestinationPath $zipPath -Force
        $zipSizeMb = [Math]::Round((Get-Item -LiteralPath $zipPath).Length / 1MB, 2)
        Write-Host ''
        Write-Host 'Pacote completo para novo computador gerado (fora do OneDrive):' -ForegroundColor Green
        Write-Host "  ZIP:     $zipPath ($zipSizeMb MB)"
        if ($null -ne $dbBackup.TotalResults) {
            Write-Host "  Dados:   $($dbBackup.TotalResults) concursos | $($dbBackup.TotalBets) apostas"
        }
        Write-Host '  No novo PC: extraia o ZIP, execute Restaurar-Dados.bat e depois Iniciar-LotoFacil.bat.'
        return $zipPath
    } finally {
        if (Test-Path -LiteralPath $stagingRoot) {
            Remove-Item -LiteralPath $stagingRoot -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}

try {
    $resolvedRoot = Resolve-ProjectPath -Requested $ProjectPath

    if ($Compilar) {
        Invoke-BuildApp -Root $resolvedRoot
    }

    if ($SomenteApp) {
        $zip = Invoke-PortableAppPackage -Root $resolvedRoot
        if ($AbrirPasta) { Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$zip`"" | Out-Null }
        exit 0
    }
    if ($ComBanco) {
        $zip = New-FullNewPcPackage -Root $resolvedRoot
        if ($AbrirPasta) { Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$zip`"" | Out-Null }
        exit 0
    }
    if ($SomenteBanco) {
        $bkp = Invoke-DatabaseBackup
        if ($AbrirPasta) { Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$($bkp.Path)`"" | Out-Null }
        exit 0
    }

    while ($true) {
        Clear-Host
        $dataRoot = Resolve-DataRoot
        Write-Host '==========================================================' -ForegroundColor Cyan
        Write-Host '        LotoFacil - Backup e Pacote Novo Computador       ' -ForegroundColor Cyan
        Write-Host '==========================================================' -ForegroundColor Cyan
        Write-Host "  Projeto: $resolvedRoot"
        Write-Host "  Dados:   $dataRoot"
        Write-Host '----------------------------------------------------------'
        Write-Host '  [1] Pacote Portatil do App (.zip limpo, sem dados pessoais)'
        Write-Host '  [2] Pacote Completo para Novo PC (.zip com App + SQLite)'
        Write-Host '  [3] Somente Backup do Banco SQLite (.db consistente)'
        Write-Host '  [4] Recompilar App e gerar Pacote Portatil limpo'
        Write-Host '  [0] Sair'
        Write-Host '=========================================================='
        $choice = (Read-Host 'Escolha uma opcao').Trim()
        Write-Host ''
        try {
            switch ($choice) {
                '1' {
                    $zip = Invoke-PortableAppPackage -Root $resolvedRoot
                    Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$zip`"" | Out-Null
                    Read-Host 'Pressione Enter para voltar ao menu' | Out-Null
                }
                '2' {
                    $zip = New-FullNewPcPackage -Root $resolvedRoot
                    Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$zip`"" | Out-Null
                    Read-Host 'Pressione Enter para voltar ao menu' | Out-Null
                }
                '3' {
                    $bkp = Invoke-DatabaseBackup
                    Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$($bkp.Path)`"" | Out-Null
                    Read-Host 'Pressione Enter para voltar ao menu' | Out-Null
                }
                '4' {
                    Invoke-BuildApp -Root $resolvedRoot
                    $zip = Invoke-PortableAppPackage -Root $resolvedRoot
                    Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$zip`"" | Out-Null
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
    if (-not ($SomenteApp -or $ComBanco -or $SomenteBanco)) {
        Read-Host 'Pressione Enter para fechar' | Out-Null
    }
    exit 1
}
