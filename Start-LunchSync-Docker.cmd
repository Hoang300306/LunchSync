@echo off
setlocal
cd /d "%~dp0"
docker info --format "{{.ServerVersion}}" >nul
if errorlevel 1 (
  echo Open Docker Desktop and wait for the Linux engine to start.
  goto failed
)
if exist ".env" goto launch
rem Never replace a password for an existing database.
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $old=docker volume ls --filter name=lunchsync_lunchsync-db --quiet; if ($LASTEXITCODE -ne 0) {exit 1}; if ($old) {throw 'Restore the original .env file for the existing LunchSync database.'}; $config=[IO.File]::ReadAllText((Join-Path $PWD '.env.example')).Replace('POSTGRES_PASSWORD=', 'POSTGRES_PASSWORD=' + [guid]::NewGuid().ToString('N')); Set-Content -LiteralPath '.env' -Value $config -Encoding ASCII -NoNewline"
if errorlevel 1 goto failed
:launch
docker compose up -d --wait --wait-timeout 180
if errorlevel 1 goto failed
docker compose ps
if errorlevel 1 goto failed
powershell.exe -NoProfile -NonInteractive -Command "$port=docker compose port web 80; if ($LASTEXITCODE -ne 0) {exit 1}; $url='http://localhost:' + ($port.Split(':')[-1]); if ((Invoke-RestMethod -Uri ($url+'/api/health') -TimeoutSec 10 -ErrorAction Stop).ok -ne $true) {exit 1}; Write-Host ('Open LunchSync at ' + $url + '/')"
if errorlevel 1 goto failed
exit /b 0
:failed
echo Unable to start LunchSync. See docs\RUNBOOK.md for setup.
pause
exit /b 1
